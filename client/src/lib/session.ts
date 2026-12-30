// Local guest identity, persisted so a refresh reclaims the same seat.
// (Designed to coexist with optional accounts later: an account would simply
//  supply the same fields from the server instead of localStorage.)

import { SPIRITS, toSpirit, type PlayerIdentity } from "@shared";

const KEY = "pebble.identity.v1";

/** Tiles behind the pebbles: far enough apart to tell eight people from each other,
 *  light enough for the dark stones to stand out. */
export const COLORS = [
  "#7fd1c0", "#86bdf0", "#a893ec", "#f09cc0",
  "#f0b45c", "#9ccb74", "#ec7f78", "#e6dcc4",
];

function randomOf<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** The session id is the key to our seat, so it has to be unguessable.
 *  (`randomUUID` only exists on https / localhost, `getRandomValues` everywhere.) */
function newSessionId(): string {
  if ("randomUUID" in crypto) return crypto.randomUUID();
  const bytes = (crypto as Crypto).getRandomValues(new Uint8Array(16));
  return "s_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function freshIdentity(): PlayerIdentity {
  return {
    sessionId: newSessionId(),
    name: "",
    avatar: randomOf(SPIRITS),
    color: randomOf(COLORS),
  };
}

export function loadIdentity(): PlayerIdentity {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayerIdentity>;
      if (typeof parsed.sessionId === "string" && parsed.sessionId.length >= 6) {
        const id = { ...freshIdentity(), ...parsed } as PlayerIdentity;
        return { ...id, avatar: toSpirit(id.avatar) };
      }
    }
  } catch {
    /* ignore corrupt storage */
  }
  const id = freshIdentity();
  saveIdentity(id);
  return id;
}

export function saveIdentity(identity: PlayerIdentity): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(identity));
  } catch {
    /* storage may be unavailable (private mode); identity still works in-memory */
  }
}
