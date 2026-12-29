// In-memory authoritative room store. The server is the single source of truth:
// it owns every room's state, mutates it in response to validated events, and
// notifies listeners to re-broadcast. No database - rooms are ephemeral.

import { randomBytes } from "node:crypto";
import { generateRoomCode } from "./roomCode.js";
import { ENGINES } from "./games/registry.js";
import { randomWord } from "./games/garticWords.js";
import { cleanAction, cleanText } from "./validate.js";
import type { GameEngine } from "./games/engine.js";
import type { RoomSnapshot, RoomUpdate } from "../../shared/src/protocol.js";
import {
  DEFAULT_SETTINGS,
  GAMES,
  gameById,
  sanitizeSettings,
  type AllSettings,
  type ChatMessage,
  type DrawOp,
  type GameId,
  type GameView,
  type Language,
  type Player,
  type PlayerIdentity,
  type RoomState,
} from "../../shared/src/index.js";

const envMs = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

/**
 * How long an absent player keeps their seat. Phones cut the socket as soon as
 * the screen locks or the player answers a text, so these are generous - but a
 * table must never sit waiting on someone who is gone. (Env overrides exist so
 * the socket tests don't have to wait for real minutes.)
 */
export const TIMING = {
  /** Lobby: the seat costs nothing to lose, rejoining is one tap. */
  lobbyGrace: envMs("LOBBY_GRACE_MS", 90_000),
  /** Mid-game: the hand / score is worth holding on to… */
  gameGrace: envMs("GAME_GRACE_MS", 180_000),
  /** …unless nothing has moved at the table for this long: then the absent
   *  player is most likely the one everybody waits for. */
  stall: envMs("STALL_MS", 60_000),
  /** An absent host hands over the controls, and gets them back on return. */
  hostAwayGame: envMs("HOST_AWAY_GAME_MS", 15_000),
  hostAwayLobby: envMs("HOST_AWAY_LOBBY_MS", 40_000),
  /** Nobody connected at all (host off sharing the link, shared wifi drop):
   *  keep the room itself around for a while. */
  emptyRoom: envMs("EMPTY_ROOM_MS", 10 * 60_000),
  /** How long a kicked player is refused. */
  kickBan: envMs("KICK_BAN_MS", 5 * 60_000),
};

/** Max chat lines retained per room. */
const CHAT_HISTORY = 50;
/** Max lobby-whiteboard ops retained (oldest dropped past this). */
const MAX_BOARD_OPS = 8000;
/** Hard cap on seats, whatever the game (latecomers wait for the next round). */
const MAX_ROOM_PLAYERS = 16;
/** Safety valve: more live rooms than this is abuse, not a party. */
const MAX_ROOMS = 2000;
/** Consecutive engine failures before a broken game is sent back to the lobby. */
const MAX_FAULTS = 5;

/** Public player id: random, so it says nothing about the secret session. */
const newPlayerId = () => `p_${randomBytes(6).toString("hex")}`;

const freshSettings = (): AllSettings =>
  JSON.parse(JSON.stringify(DEFAULT_SETTINGS)) as AllSettings;

/**
 * Turn-based games whose seating *is* the turn order. For these we shuffle the
 * players on every fresh game so hitting "rejouer" doesn't replay the exact
 * same rotation (team-based / simultaneous games are deliberately excluded).
 */
const TURN_BASED_GAMES: ReadonlySet<GameId> = new Set<GameId>([
  "bombparty",
  "skyjo",
  "uno",
  "complots",
  "loveletter",
  "chateau",
  "exploding",
]);

/** Fisher-Yates shuffle, in place. */
function shuffleInPlace<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

interface Room {
  code: string;
  phase: RoomState["phase"];
  hostId: string;
  selectedGame: GameId;
  /** Per-player game votes (keyed by player id). */
  votes: Map<string, GameId>;
  gameLanguage: Language;
  /** Host-configured rules for every game. */
  settings: AllSettings;
  /** Lobby whiteboard: shared strokes + the "draw this" prompt word. */
  boardOps: DrawOp[];
  boardWord: string;
  /** Keyed by public player id. */
  players: Map<string, Player>;
  /** Secret session → public player id. The session id is what reclaims a seat,
   *  so it must never appear in a snapshot. Outlives the seat, so someone who
   *  comes back later is still "the same person" to the room. */
  ids: Map<string, string>;
  /** Live socket ids per player (same person in two tabs = two sockets). */
  sockets: Map<string, Set<string>>;
  /** When each currently absent player dropped (epoch ms). */
  awaySince: Map<string, number>;
  /** Host who dropped and gets the controls back on return. */
  awayHostId?: string;
  /** Kicked sessions → epoch ms until which they are refused. */
  bans: Map<string, number>;
  /** Players dealt into the current game. Others in the room only watch. */
  participants: Set<string>;
  /** Last time the game moved (used to spot a table stuck on an absentee). */
  lastProgress: number;
  /** Consecutive engine failures. */
  faults: number;
  /** Heavy, rarely-changing parts still owed to clients (see takeUpdate). */
  chatDirty: boolean;
  settingsDirty: boolean;
  chat: ChatMessage[];
  version: number;
  /** Active game engine + its authoritative state (only while phase==="playing"). */
  engine?: GameEngine<unknown>;
  gameState?: unknown;
  /** Turn order used by the previous turn-based game, so the next one differs. */
  lastOrder?: string[];
}

/** A refusal: an i18n key + params the client localizes. */
export type Refusal = { ok: false; reason: string; params?: Record<string, string | number> };
const refuse = (reason: string, params?: Refusal["params"]): Refusal => ({ ok: false, reason, params });

export interface RoomListeners {
  /** The room changed: broadcast it. */
  onChange(code: string): void;
  /** This player lost their seat; `reason` is an i18n key for them. */
  onRemoved(code: string, playerId: string, reason: string): void;
  /** Something worth a toast for everybody in the room (i18n key). */
  onNotice(code: string, key: string, params?: Record<string, string | number>): void;
}

let msgCounter = 0;
const nextId = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${(msgCounter++).toString(36)}`;

export class RoomManager {
  private rooms = new Map<string, Room>();
  private listeners: RoomListeners = {
    onChange: () => {},
    onRemoved: () => {},
    onNotice: () => {},
  };

  setListeners(listeners: RoomListeners) {
    this.listeners = listeners;
  }

  has(code: string) {
    return this.rooms.has(code);
  }

  isMember(code: string, playerId: string) {
    return !!this.rooms.get(code)?.players.has(playerId);
  }

  /** Everything but the heavy parts and the game itself. */
  private base(room: Room) {
    return {
      now: Date.now(),
      code: room.code,
      phase: room.phase,
      hostId: room.hostId,
      selectedGame: room.selectedGame,
      votes: Object.fromEntries(room.votes),
      gameLanguage: room.gameLanguage,
      boardWord: room.boardWord,
      players: [...room.players.values()].sort((a, b) => a.joinedAt - b.joinedAt),
      participants: [...room.participants],
      version: room.version,
    };
  }

  /** The game as `playerId` may see it. Spectators get the public view. */
  private gameFor(room: Room, playerId?: string): GameView | null {
    if (!room.engine || room.gameState === undefined) return null;
    return playerId && room.engine.playerView && room.participants.has(playerId)
      ? room.engine.playerView(room.gameState, playerId)
      : room.engine.view(room.gameState);
  }

  /**
   * Serialize a room into the full client-facing snapshot. Pass `forPlayer` to
   * get a personalized game view (hidden hands etc.) for games that support it.
   */
  snapshot(code: string, forPlayer?: string): RoomSnapshot | null {
    const room = this.rooms.get(code);
    if (!room) return null;
    let game: GameView | null = null;
    try {
      game = this.gameFor(room, forPlayer);
    } catch (err) {
      this.logFault(room, "view", err);
    }
    return { ...this.base(room), settings: room.settings, chat: room.chat, game };
  }

  /**
   * What to broadcast after a change: one shared update, or one per player when
   * the game has hidden information. Chat history and settings only travel when
   * they changed - they would otherwise dwarf every Bomb Party keystroke.
   */
  takeUpdate(code: string): { shared?: RoomUpdate; personal?: [string, RoomUpdate][] } {
    const room = this.rooms.get(code);
    if (!room) return {};
    const base: Omit<RoomUpdate, "game"> = this.base(room);
    if (room.chatDirty) base.chat = room.chat;
    if (room.settingsDirty) base.settings = room.settings;
    room.chatDirty = false;
    room.settingsDirty = false;
    try {
      if (!room.engine?.playerView) return { shared: { ...base, game: this.gameFor(room) } };
      const personal = [...room.players.keys()].map((id): [string, RoomUpdate] => [
        id,
        { ...base, game: this.gameFor(room, id) },
      ]);
      return { personal };
    } catch (err) {
      // An engine that can't even draw itself is unplayable: bail out now.
      this.logFault(room, "view", err);
      this.abortGame(room);
      return { shared: { ...base, ...this.base(room), game: null } };
    }
  }

  private touch(room: Room) {
    room.version++;
    this.listeners.onChange(room.code);
  }

  private logFault(room: Room, where: string, err: unknown) {
    console.error(`[engine] ${room.selectedGame} ${where} failed in room ${room.code}`, err);
  }

  /** A game's engine is broken: put everyone back in the lobby, with a word. */
  private abortGame(room: Room) {
    this.clearGame(room);
    this.listeners.onNotice(room.code, "notice.gameCrashed");
    this.touch(room);
  }

  private clearGame(room: Room) {
    room.engine = undefined;
    room.gameState = undefined;
    room.participants.clear();
    room.faults = 0;
    room.phase = "lobby";
  }

  /** A live game: started, and not showing its final results. */
  private inGame(room: Room): boolean {
    if (room.phase !== "playing" || !room.engine || room.gameState === undefined) return false;
    try {
      return !room.engine.isOver(room.gameState);
    } catch {
      return false;
    }
  }

  /** Effective join cap: the game's hard max, tightened by any host setting. */
  private maxPlayersFor(room: Room): number {
    // Mid-game arrivals watch, then play the next one: the game's cap is moot.
    if (room.phase !== "lobby") return MAX_ROOM_PLAYERS;
    const meta = gameById(room.selectedGame);
    if (room.selectedGame === "bombparty") {
      return Math.min(meta.maxPlayers, room.settings.bombparty.maxPlayers);
    }
    return meta.maxPlayers;
  }

  /** Two "Paul" at the table is a mess in every game: the second is "Paul 2". */
  private uniqueName(room: Room | null, wanted: string, selfId: string): string {
    const name = wanted || "Player";
    if (!room) return name;
    const taken = new Set(
      [...room.players.values()].filter((p) => p.id !== selfId).map((p) => p.name.toLowerCase())
    );
    if (!taken.has(name.toLowerCase())) return name;
    for (let n = 2; ; n++) {
      const candidate = `${[...name].slice(0, 21).join("")} ${n}`;
      if (!taken.has(candidate.toLowerCase())) return candidate;
    }
  }

  private makePlayer(room: Room | null, id: string, identity: PlayerIdentity): Player {
    return {
      id,
      name: this.uniqueName(room, identity.name, id),
      avatar: identity.avatar,
      color: identity.color,
      isHost: !room,
      connected: true,
      joinedAt: Date.now(),
    };
  }

  /** `identity` must already be sanitized (see validate.ts). */
  createRoom(
    identity: PlayerIdentity,
    game: GameId = "bombparty",
    language: Language = "fr"
  ): { ok: true; room: RoomSnapshot; you: string } | Refusal {
    if (this.rooms.size >= MAX_ROOMS) return refuse("error.serverFull");
    const code = generateRoomCode(new Set(this.rooms.keys()));
    const host = this.makePlayer(null, newPlayerId(), identity);
    const room: Room = {
      code,
      phase: "lobby",
      hostId: host.id,
      selectedGame: game,
      votes: new Map(),
      gameLanguage: language,
      settings: freshSettings(),
      boardOps: [],
      boardWord: randomWord(language),
      players: new Map([[host.id, host]]),
      ids: new Map([[identity.sessionId, host.id]]),
      sockets: new Map(),
      awaySince: new Map(),
      bans: new Map(),
      participants: new Set(),
      lastProgress: 0,
      faults: 0,
      chatDirty: false,
      settingsDirty: false,
      chat: [],
      version: 0,
    };
    this.rooms.set(code, room);
    return { ok: true, room: this.snapshot(code, host.id)!, you: host.id };
  }

  /**
   * Join (or reconnect to) a room. A matching sessionId reclaims its seat. With
   * `resumeOnly`, a caller without a seat is told so instead of being seated -
   * that's how a shared link tells "welcome back" from "who are you?".
   */
  joinRoom(
    code: string,
    identity: PlayerIdentity,
    resumeOnly = false
  ): { ok: true; room: RoomSnapshot; you: string; isNew: boolean } | Refusal {
    const room = this.rooms.get(code);
    if (!room) return refuse("error.roomNotFound");

    const knownId = room.ids.get(identity.sessionId);
    const existing = knownId ? room.players.get(knownId) : undefined;
    if (existing) {
      if (room.sockets.size === 0) {
        // First one back after everybody dropped: the others get a fair chance
        // to return too, as if they had only just left.
        const now = Date.now();
        for (const id of room.awaySince.keys()) room.awaySince.set(id, now);
        room.lastProgress = now;
      }
      existing.connected = true;
      room.awaySince.delete(existing.id);
      if (identity.name) existing.name = this.uniqueName(room, identity.name, existing.id);
      existing.avatar = identity.avatar;
      existing.color = identity.color;
      if (room.awayHostId === existing.id) this.setHost(room, existing);
      this.touch(room);
      return { ok: true, room: this.snapshot(code, existing.id)!, you: existing.id, isNew: false };
    }

    const bannedUntil = room.bans.get(identity.sessionId) ?? 0;
    if (bannedUntil > Date.now()) return refuse("error.kicked");
    const cap = this.maxPlayersFor(room);
    if (room.players.size >= cap) return refuse("error.roomFull", { max: cap });
    if (resumeOnly) return refuse("error.noSeat");

    const player = this.makePlayer(room, knownId ?? newPlayerId(), identity);
    room.ids.set(identity.sessionId, player.id);
    room.players.set(player.id, player);
    this.touch(room);
    return { ok: true, room: this.snapshot(code, player.id)!, you: player.id, isNew: true };
  }

  /** A socket now speaks for this player. */
  attach(code: string, playerId: string, socketId: string) {
    const room = this.rooms.get(code);
    if (!room) return;
    const set = room.sockets.get(playerId) ?? new Set();
    set.add(socketId);
    room.sockets.set(playerId, set);
  }

  /** A socket is gone. The player is only absent once their last one is; the
   *  seat is then held for a while (see `sweep`). */
  detach(code: string, playerId: string, socketId: string) {
    const room = this.rooms.get(code);
    const player = room?.players.get(playerId);
    if (!room || !player) return;
    const set = room.sockets.get(playerId);
    set?.delete(socketId);
    if (set && set.size > 0) return;
    room.sockets.delete(playerId);
    player.connected = false;
    room.awaySince.set(playerId, Date.now());
    this.touch(room);
  }

  /** Immediate, intentional leave (clicked "Leave"). */
  leave(code: string, playerId: string) {
    this.removePlayer(code, playerId, "notice.leftElsewhere");
  }

  private setHost(room: Room, player: Player) {
    const previous = room.players.get(room.hostId);
    if (previous) previous.isHost = false;
    player.isHost = true;
    room.hostId = player.id;
    if (room.awayHostId === player.id) room.awayHostId = undefined;
  }

  /** Best successor: someone present and in the game, else present, else anyone;
   *  earliest arrival first. */
  private pickHost(room: Room, connectedOnly: boolean): Player | undefined {
    const rank = (p: Player) =>
      (p.connected ? 0 : 2) + (room.participants.size === 0 || room.participants.has(p.id) ? 0 : 1);
    return [...room.players.values()]
      .filter((p) => p.id !== room.hostId && (!connectedOnly || p.connected))
      .sort((a, b) => rank(a) - rank(b) || a.joinedAt - b.joinedAt)[0];
  }

  /** `reason` is the i18n key shown to the removed player's own open tabs. */
  private removePlayer(code: string, playerId: string, reason: string) {
    const room = this.rooms.get(code);
    const player = room?.players.get(playerId);
    if (!room || !player) return;
    room.players.delete(playerId);
    room.sockets.delete(playerId);
    room.awaySince.delete(playerId);
    room.votes.delete(playerId);
    if (room.awayHostId === playerId) room.awayHostId = undefined;
    this.listeners.onRemoved(code, playerId, reason);

    if (room.players.size === 0) {
      this.rooms.delete(code);
      return;
    }
    // Let the active game react to the departure (skip turn, rescore, etc.).
    if (room.participants.delete(playerId) && room.engine && room.gameState !== undefined) {
      const wasLive = this.inGame(room);
      try {
        room.engine.onLeave(room.gameState, playerId, Date.now());
      } catch (err) {
        // The table may be waiting on a player who no longer exists.
        this.logFault(room, "onLeave", err);
        this.abortGame(room);
      }
      room.lastProgress = Date.now();
      if (room.engine && room.participants.size === 0) this.clearGame(room);
      if (wasLive) this.listeners.onNotice(code, "notice.playerLeft", { name: player.name });
    }
    if (room.hostId === playerId) {
      const next = this.pickHost(room, false)!;
      this.setHost(room, next);
      this.listeners.onNotice(code, "notice.newHost", { name: next.name });
    }
    this.touch(room);
  }

  kick(code: string, requesterId: string, targetId: string) {
    const room = this.rooms.get(code);
    const target = room?.players.get(targetId);
    if (!room || !target || room.hostId !== requesterId || requesterId === targetId) return;
    // Kicking someone present means "not you" - they stay out for a while.
    // Kicking an absent player only frees their seat; they may come back.
    if (target.connected) {
      const session = [...room.ids].find(([, id]) => id === targetId)?.[0];
      if (session) room.bans.set(session, Date.now() + TIMING.kickBan);
    }
    this.removePlayer(code, targetId, "notice.kicked");
  }

  selectGame(code: string, requesterId: string, game: GameId) {
    const room = this.rooms.get(code);
    if (!room || room.hostId !== requesterId || room.phase !== "lobby") return;
    room.selectedGame = game;
    this.touch(room);
  }

  /** Toggle a player's vote for a game. Anyone in the lobby may vote. */
  vote(code: string, playerId: string, game: GameId) {
    const room = this.rooms.get(code);
    if (!room || !room.players.has(playerId) || room.phase !== "lobby") return;
    if (room.votes.get(playerId) === game) room.votes.delete(playerId);
    else room.votes.set(playerId, game);
    this.touch(room);
  }

  /** Host picks a game at random - weighted by votes when any have been cast. */
  randomGame(code: string, requesterId: string) {
    const room = this.rooms.get(code);
    if (!room || room.hostId !== requesterId || room.phase !== "lobby") return;
    const voted = [...room.votes.values()];
    // Without votes, only draw games that fit the number of people around.
    const n = [...room.players.values()].filter((p) => p.connected).length;
    const fitting = GAMES.filter((g) => n >= g.minPlayers && n <= g.maxPlayers);
    const pool = voted.length ? voted : (fitting.length ? fitting : GAMES).map((g) => g.id);
    room.selectedGame = pool[Math.floor(Math.random() * pool.length)];
    this.touch(room);
  }

  setLanguage(code: string, requesterId: string, language: Language) {
    const room = this.rooms.get(code);
    if (!room || room.hostId !== requesterId || room.phase !== "lobby") return;
    room.gameLanguage = language;
    // Keep the whiteboard prompt in the room's game-content language.
    room.boardWord = randomWord(language);
    this.touch(room);
  }

  /** Host edits a game's rules. The patch is clamped/validated server-side. */
  updateSettings(
    code: string,
    requesterId: string,
    game: GameId,
    patch: Record<string, unknown>
  ) {
    const room = this.rooms.get(code);
    if (!room || room.hostId !== requesterId || room.phase !== "lobby") return;
    room.settings[game] = sanitizeSettings(game, room.settings[game], patch) as never;
    room.settingsDirty = true;
    this.touch(room);
  }

  start(code: string, requesterId: string): { ok: true } | Refusal {
    const room = this.rooms.get(code);
    if (!room) return refuse("error.roomNotFound");
    if (room.hostId !== requesterId) return refuse("error.hostOnly");
    // A double tap on "start" must not deal the game twice.
    if (this.inGame(room)) return { ok: true };
    const meta = gameById(room.selectedGame);
    const participants = [...room.players.values()]
      .filter((p) => p.connected)
      .sort((a, b) => a.joinedAt - b.joinedAt);
    if (participants.length < meta.minPlayers) {
      return refuse("error.needPlayers", { min: meta.minPlayers });
    }
    if (participants.length > meta.maxPlayers) {
      return refuse("error.tooManyPlayers", { max: meta.maxPlayers });
    }

    // Randomize the turn order for turn-based games, avoiding an exact repeat of
    // the previous game's order so "rejouer" reshuffles who plays after whom.
    if (TURN_BASED_GAMES.has(room.selectedGame) && participants.length > 1) {
      const sameAsLast = (ids: string[]) =>
        room.lastOrder?.length === ids.length &&
        ids.every((id, i) => room.lastOrder![i] === id);
      for (let tries = 0; tries < 10; tries++) {
        shuffleInPlace(participants);
        if (!sameAsLast(participants.map((p) => p.id))) break;
      }
      room.lastOrder = participants.map((p) => p.id);
    }

    const engine = ENGINES[room.selectedGame];
    const now = Date.now();
    try {
      room.gameState = engine.init(participants, now, {
        language: room.gameLanguage,
        settings: room.settings[room.selectedGame],
      });
    } catch (err) {
      this.logFault(room, "init", err);
      this.clearGame(room);
      this.touch(room);
      return refuse("error.startFailed");
    }
    room.engine = engine;
    room.participants = new Set(participants.map((p) => p.id));
    room.lastProgress = now;
    room.faults = 0;
    room.phase = "playing";
    room.votes.clear(); // fresh slate when we next return to the lobby
    this.touch(room);
    return { ok: true };
  }

  /** Route an in-game move into the active engine. Spectators have no say. */
  gameAction(code: string, playerId: string, raw: unknown) {
    const room = this.rooms.get(code);
    if (!room?.engine || room.gameState === undefined || room.phase !== "playing") return;
    // The host runs the table ("next round"…) even if they are only watching.
    const isHost = room.hostId === playerId;
    const action = cleanAction(raw, (id) => room.players.has(id));
    if (!action) return;
    if (!room.participants.has(playerId) && !(isHost && action.type === "next")) return;
    const now = Date.now();
    let changed: boolean;
    try {
      changed = room.engine.action(room.gameState, playerId, action, { now, isHost });
    } catch (err) {
      this.logFault(room, `action "${action.type}"`, err);
      changed = true; // may have half-applied: show everyone where things stand
    }
    // Petit Bac drafts don't change the public view, but someone is playing.
    if (changed || action.type === "draft") room.lastProgress = now;
    if (changed) this.touch(room);
  }

  /** Host sends everyone back to the lobby (e.g. after results). */
  toLobby(code: string, requesterId: string) {
    const room = this.rooms.get(code);
    if (!room || room.hostId !== requesterId || room.phase === "lobby") return;
    this.clearGame(room);
    this.touch(room);
  }

  /** Apply a drawing op (Gartic). Returns true if accepted → relay it. */
  drawOp(code: string, playerId: string, op: DrawOp): boolean {
    const room = this.rooms.get(code);
    if (!room?.engine?.applyDrawOp || room.gameState === undefined || room.phase !== "playing")
      return false;
    try {
      const ok = room.engine.applyDrawOp(room.gameState, playerId, op);
      if (ok) room.lastProgress = Date.now();
      return ok;
    } catch (err) {
      this.logFault(room, "draw", err);
      return false;
    }
  }

  /** The drawer takes back their last gesture. Returns true if accepted → relay it. */
  undoDraw(code: string, playerId: string): boolean {
    const room = this.rooms.get(code);
    if (!room?.engine?.undoDraw || room.gameState === undefined || room.phase !== "playing") return false;
    try {
      return room.engine.undoDraw(room.gameState, playerId);
    } catch (err) {
      this.logFault(room, "undo", err);
      return false;
    }
  }

  /** Current drawing ops for a room (for syncing a late/reconnecting viewer). */
  drawOps(code: string): DrawOp[] {
    const room = this.rooms.get(code);
    if (!room?.engine?.drawOps || room.gameState === undefined) return [];
    return room.engine.drawOps(room.gameState);
  }

  /** A stroke on the shared lobby whiteboard. Any room member may draw. Returns
   *  true if accepted → relay it to everyone else. */
  boardOp(code: string, playerId: string, op: DrawOp): boolean {
    const room = this.rooms.get(code);
    if (!room || !room.players.has(playerId)) return false;
    if (op.t === "clear") {
      room.boardOps = [];
      return true;
    }
    room.boardOps.push(op);
    if (room.boardOps.length > MAX_BOARD_OPS) {
      room.boardOps.splice(0, room.boardOps.length - MAX_BOARD_OPS);
    }
    return true;
  }

  /** The current lobby whiteboard strokes (for late join / reconnect sync). */
  boardOps(code: string): DrawOp[] {
    return this.rooms.get(code)?.boardOps ?? [];
  }

  /** Shuffle the whiteboard's prompt word (any member may do this). */
  newBoardWord(code: string, playerId: string) {
    const room = this.rooms.get(code);
    if (!room || !room.players.has(playerId)) return;
    room.boardWord = randomWord(room.gameLanguage);
    this.touch(room);
  }

  /** Drive every active game's time-based state. Called on a fixed interval.
   *  One broken game must never stop the others' clocks. */
  tickAll(now = Date.now()) {
    for (const room of [...this.rooms.values()]) {
      try {
        this.sweep(room, now);
      } catch (err) {
        console.error(`[rooms] sweep failed in room ${room.code}`, err);
      }
      if (!room.engine || room.gameState === undefined || room.phase !== "playing") continue;
      // Everybody dropped at once: hold the clock rather than play on alone.
      if (room.sockets.size === 0) continue;
      try {
        if (room.engine.tick(room.gameState, now)) {
          room.lastProgress = now;
          this.touch(room);
        }
        room.faults = 0;
      } catch (err) {
        if (room.faults === 0) this.logFault(room, "tick", err);
        if (++room.faults >= MAX_FAULTS) this.abortGame(room);
      }
    }
  }

  /** Give up absent players' seats, and an absent host's controls, in time. */
  private sweep(room: Room, now: number) {
    if (room.awaySince.size === 0) return;
    if (room.awaySince.size === room.players.size) {
      // Nobody left to be held up: keep the whole room for a good while.
      const last = Math.max(...room.awaySince.values());
      if (now - last > TIMING.emptyRoom) this.rooms.delete(room.code);
      return;
    }
    const live = this.inGame(room);
    for (const [id, since] of [...room.awaySince]) {
      const away = now - since;
      const playing = live && room.participants.has(id);
      const stuck = playing && now - Math.max(since, room.lastProgress) > TIMING.stall;
      if (stuck || away > (playing ? TIMING.gameGrace : TIMING.lobbyGrace)) {
        this.removePlayer(room.code, id, "notice.seatExpired");
        continue;
      }
      const hostLimit = room.phase === "playing" ? TIMING.hostAwayGame : TIMING.hostAwayLobby;
      if (id === room.hostId && away > hostLimit) {
        const next = this.pickHost(room, true);
        if (!next) continue;
        const original = room.awayHostId ?? id;
        this.setHost(room, next);
        room.awayHostId = original;
        this.listeners.onNotice(room.code, "notice.newHost", { name: next.name });
        this.touch(room);
      }
    }
  }

  chat(code: string, playerId: string, text: unknown) {
    const room = this.rooms.get(code);
    const player = room?.players.get(playerId);
    if (!room || !player) return;
    const clean = cleanText(text, 280);
    if (!clean) return;
    const msg: ChatMessage = {
      id: nextId("m"),
      playerId: player.id,
      name: player.name,
      avatar: player.avatar,
      text: clean,
      at: Date.now(),
    };
    room.chat.push(msg);
    if (room.chat.length > CHAT_HISTORY) room.chat.splice(0, room.chat.length - CHAT_HISTORY);
    room.chatDirty = true;
    this.touch(room);
  }

  get roomCount() {
    return this.rooms.size;
  }

  /** Live numbers for /health - handy to pick a quiet moment to redeploy. */
  get stats() {
    let players = 0;
    let playing = 0;
    for (const room of this.rooms.values()) {
      players += room.sockets.size;
      if (room.sockets.size > 0 && this.inGame(room)) playing++;
    }
    return { rooms: this.rooms.size, players, playing };
  }
}
