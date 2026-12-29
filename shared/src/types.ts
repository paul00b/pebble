// ── Core domain types shared by client and server ──────────────────────────
// This is the single source of truth for the shape of a room and its players.

import type { GameView, Language } from "./games";
import type { AllSettings } from "./settings";

/** Identifiers for every game the platform can host. */
export type GameId =
  | "bombparty"
  | "petitbac"
  | "sixquiprend"
  | "codenames"
  | "skyjo"
  | "gartic"
  | "devine9"
  | "spyfall"
  | "complots"
  | "chateau"
  | "loveletter"
  | "uno"
  | "exploding";

/** High-level phase of a room. */
export type RoomPhase = "lobby" | "playing" | "results";

/** A connected (or recently disconnected) participant in a room. */
export interface Player {
  /** Stable per-session id, persisted client-side so a refresh keeps the seat. */
  id: string;
  name: string;
  /** Emoji used as the avatar. */
  avatar: string;
  /** Accent color (hex) chosen for this player. */
  color: string;
  isHost: boolean;
  /** False while the socket is gone but the seat is held during the grace period. */
  connected: boolean;
  /** Order of joining, used for turn order and stable sorting. */
  joinedAt: number;
}

/** Per-game metadata for the lobby game picker. */
export interface GameMeta {
  id: GameId;
  name: string;
  emoji: string;
  minPlayers: number;
  maxPlayers: number;
}

/** A chat message in the room. */
export interface ChatMessage {
  id: string;
  playerId: string;
  name: string;
  avatar: string;
  text: string;
  at: number;
}

/** The full, authoritative state of a room as broadcast to clients. */
export interface RoomState {
  code: string;
  phase: RoomPhase;
  hostId: string;
  selectedGame: GameId;
  /** Per-player game votes (playerId → gameId). Drives the lobby vote bubbles. */
  votes: Record<string, GameId>;
  /** Language of game *content* (Bomb Party dictionary, Petit Bac categories). */
  gameLanguage: Language;
  /** Host-configured rules for every game (the picker shows the selected one). */
  settings: AllSettings;
  /** A drawing prompt for the lobby whiteboard ("draw this while you wait"). */
  boardWord: string;
  players: Player[];
  chat: ChatMessage[];
  /** Public projection of the in-progress game, or null while in the lobby. */
  game: GameView | null;
  /** Bumped on every authoritative change for simple client-side diffing. */
  version: number;
}

/** The catalogue of games, used by the lobby picker. */
export const GAMES: GameMeta[] = [
  {
    id: "bombparty",
    name: "Bomb Party",
    emoji: "💣",
    minPlayers: 2,
    maxPlayers: 16,
  },
  {
    id: "petitbac",
    name: "Petit Bac",
    emoji: "✏️",
    minPlayers: 2,
    maxPlayers: 12,
  },
  {
    id: "sixquiprend",
    name: "6 Qui Prend",
    emoji: "🐂",
    minPlayers: 2,
    maxPlayers: 10,
  },
  {
    id: "codenames",
    name: "Codenames",
    emoji: "🕵️",
    minPlayers: 4,
    maxPlayers: 8,
  },
  {
    id: "skyjo",
    name: "Skyjo",
    emoji: "🃏",
    minPlayers: 2,
    maxPlayers: 8,
  },
  {
    id: "gartic",
    name: "Gartic",
    emoji: "🎨",
    minPlayers: 2,
    maxPlayers: 12,
  },
  {
    id: "devine9",
    name: "Devine 9",
    emoji: "🎯",
    minPlayers: 2,
    maxPlayers: 12,
  },
  {
    id: "spyfall",
    name: "Spyfall",
    emoji: "🔎",
    minPlayers: 3,
    maxPlayers: 10,
  },
  {
    id: "complots",
    name: "Complots",
    emoji: "🎭",
    minPlayers: 3,
    maxPlayers: 6,
  },
  {
    id: "chateau",
    name: "Château Combo",
    emoji: "🏰",
    minPlayers: 2,
    maxPlayers: 5,
  },
  {
    id: "loveletter",
    name: "Love Letter",
    emoji: "💌",
    minPlayers: 2,
    maxPlayers: 6,
  },
  {
    id: "uno",
    name: "Uno",
    emoji: "🎴",
    minPlayers: 2,
    maxPlayers: 10,
  },
  {
    id: "exploding",
    name: "Exploding Kittens",
    emoji: "🐱",
    minPlayers: 2,
    maxPlayers: 5,
  },
];

export const gameById = (id: GameId): GameMeta =>
  GAMES.find((g) => g.id === id) ?? GAMES[0];
