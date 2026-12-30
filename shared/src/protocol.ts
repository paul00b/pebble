// ── Socket.IO event contracts shared by client and server ──────────────────
// Typed event maps so the client and server can never disagree on the wire
// format. Import these into `io<...>()` (server) and `Socket<...>()` (client).

import type { GameId, RoomState, SpiritId } from "./types";
import type { DrawOp, GameAction, Language, SandboxOp } from "./games";

/** Patch to a single game's host-configured rules. */
export interface UpdateSettingsPayload {
  game: GameId;
  /** Partial set of setting values (numbers, or e.g. a custom word list); the
   *  server clamps/sanitizes + validates per game. */
  patch: Record<string, unknown>;
}

/** Identity a client presents when creating or joining a room. */
export interface PlayerIdentity {
  /** Secret, persisted client-side; lets a refresh reclaim the same seat. The
   *  server never sends it to anyone: other players only see `Player.id`. */
  sessionId: string;
  name: string;
  avatar: SpiritId;
  color: string;
}

export interface CreateRoomPayload {
  identity: PlayerIdentity;
  game?: GameId;
  /** Initial game-content language (defaults server-side if omitted). */
  language?: Language;
}

export interface JoinRoomPayload {
  code: string;
  identity: PlayerIdentity;
  /** Only reclaim a seat this session already holds; never take a new one.
   *  Refused with `error.noSeat` when the room exists but we have no seat. */
  resume?: boolean;
}

/** A full room as sent on the wire: the shared state + who is in the game. */
export interface RoomSnapshot extends RoomState {
  /** Ids of the players dealt into the current game (empty in the lobby).
   *  Anyone else in the room arrived late and watches until the next game. */
  participants: string[];
  /** Server time (epoch ms) when this was sent. Phones' clocks can be minutes
   *  off, and every deadline is in server time. */
  now: number;
}

/** A broadcast. The heavy, rarely-changing parts are only present when they
 *  changed; the client keeps its previous copy otherwise. */
export type RoomUpdate = Omit<RoomSnapshot, "chat" | "settings"> &
  Partial<Pick<RoomSnapshot, "chat" | "settings">>;

/** Refusals carry an i18n key (`error.*`) + params, localized by the client. */
export interface ActionResult {
  ok: boolean;
  reason?: string;
  params?: Record<string, string | number>;
}

/** Result of a create/join attempt. `you` is your public player id. */
export type JoinResult =
  | { ok: true; room: RoomSnapshot; you: string }
  | { ok: false; reason: string; params?: Record<string, string | number> };

/** Events the client emits to the server. Callbacks give acknowledgements. */
export interface ClientToServerEvents {
  "room:create": (
    payload: CreateRoomPayload,
    ack: (result: JoinResult) => void
  ) => void;
  "room:join": (
    payload: JoinRoomPayload,
    ack: (result: JoinResult) => void
  ) => void;
  /** Ask for a fresh full snapshot (null if we hold no seat). Doubles as a
   *  liveness probe when a phone wakes up on a possibly dead socket. */
  "room:sync": (ack: (room: RoomSnapshot | null) => void) => void;
  "room:leave": () => void;
  "room:selectGame": (game: GameId) => void;
  /** Toggle this player's vote for a game in the lobby (anyone may vote). */
  "room:vote": (game: GameId) => void;
  /** Host: pick a game at random (weighted by votes when there are any). */
  "room:randomGame": () => void;
  /** Fling synchronized confetti from a point (normalized 0–1 viewport coords). */
  "room:confetti": (burst: { x: number; y: number; color?: string }) => void;
  /** Host sets the game-content language (Bomb Party dict, Petit Bac categories). */
  "room:setLanguage": (language: Language) => void;
  /** Host tweaks a game's rules (start lives, timers, …). */
  "room:updateSettings": (payload: UpdateSettingsPayload) => void;
  "room:start": (ack: (result: ActionResult) => void) => void;
  /** Host returns the room to the lobby (e.g. after a game ends). */
  "room:toLobby": () => void;
  "room:kick": (playerId: string) => void;
  "chat:send": (text: string) => void;
  /** A move within the active game. The server validates against its state. */
  "game:action": (action: GameAction) => void;
  /** Real-time drawing op from the current drawer (Gartic). */
  "draw:op": (op: DrawOp) => void;
  /** Take back the last gesture (Gartic). */
  "draw:undo": () => void;
  /** Ask the server for the current drawing (e.g. after joining mid-round). */
  "draw:request": () => void;
  /** A stroke on the shared lobby whiteboard (anyone can draw). */
  "board:op": (op: DrawOp) => void;
  /** Ask the server for the current lobby whiteboard (late join / reconnect). */
  "board:request": () => void;
  /** Shuffle the lobby whiteboard's "draw this" prompt word. */
  "board:newWord": () => void;
  /** Shared physics sandbox op (host broadcasts state; anyone sends intents). */
  "sandbox:op": (op: SandboxOp) => void;
}

/** Events the server emits to clients. */
export interface ServerToClientEvents {
  /** Authoritative state after a change. Clients render exactly this. */
  "room:state": (room: RoomUpdate) => void;
  /** Transient toast/notice. `key` is an i18n key the client localizes. */
  "room:notice": (notice: {
    kind: "info" | "warn" | "error";
    key: string;
    params?: Record<string, string | number>;
  }) => void;
  /** You no longer have a seat (kicked, seat expired, left from another tab).
   *  `reason` is an i18n key. */
  "room:closed": (reason: string) => void;
  /** A confetti burst relayed from another player (normalized 0–1 coords). */
  "room:confetti": (burst: { x: number; y: number; color?: string }) => void;
  /** A relayed drawing op (Gartic), or the full op list as a sync. */
  "draw:op": (op: DrawOp) => void;
  "draw:undo": () => void;
  "draw:sync": (ops: DrawOp[]) => void;
  /** A relayed lobby-whiteboard stroke, or the full op list as a sync. */
  "board:op": (op: DrawOp) => void;
  "board:sync": (ops: DrawOp[]) => void;
  /** A relayed sandbox op (state broadcast from the host, or an intent). */
  "sandbox:op": (op: SandboxOp) => void;
}

/** Per-socket data the server tracks. */
export interface SocketData {
  roomCode?: string;
  /** Public id of the player this socket speaks for. */
  playerId?: string;
}
