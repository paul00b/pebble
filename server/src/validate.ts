// Everything a client sends is untrusted. These helpers turn raw payloads into
// well-typed, bounded values (or null when they make no sense) before they reach
// a room or an engine. No I/O, no state - except the tiny rate limiter below.

import { ENGINES } from "./games/registry.js";
import type { DrawOp, GameAction, GameId, Language, SandboxOp } from "../../shared/src/index.js";
import type { PlayerIdentity } from "../../shared/src/index.js";

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Control characters plus the invisible bidi overrides that can flip a whole UI line. */
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

/** One tidy line of text: no control characters, single spaces, capped by code
 *  point so an emoji is never cut in half. */
export function cleanText(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  const line = v.slice(0, max * 8).replace(INVISIBLE, " ").replace(/\s+/g, " ").trim();
  return [...line].slice(0, max).join("");
}

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
export const isColor = (v: unknown): v is string => typeof v === "string" && HEX_COLOR.test(v);

export const isGameId = (v: unknown): v is GameId =>
  typeof v === "string" && Object.prototype.hasOwnProperty.call(ENGINES, v);

export const isLanguage = (v: unknown): v is Language => v === "fr" || v === "en";

/** Room codes are typed by hand: forgive case, spaces and dashes. */
export const cleanCode = (v: unknown): string =>
  typeof v === "string" ? v.slice(0, 40).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) : "";

export function cleanIdentity(raw: unknown): PlayerIdentity | null {
  if (!isObject(raw)) return null;
  const { sessionId } = raw;
  if (typeof sessionId !== "string" || sessionId.length < 6 || sessionId.length > 100) return null;
  const avatar = cleanText(raw.avatar, 8);
  return {
    sessionId,
    name: cleanText(raw.name, 24),
    // An avatar is an emoji: anything holding plain letters is not one.
    avatar: avatar && !/[a-z<>]/i.test(avatar) ? avatar : "🐧",
    color: isColor(raw.color) ? raw.color : "#6ee7d6",
  };
}

export const cleanPatch = (v: unknown): Record<string, unknown> | null => (isObject(v) ? v : null);

const TOOLS = new Set(["line", "rect", "ellipse"]);

/** Coordinates are normalized to the canvas; strokes may overshoot it a little. */
export function cleanDrawOp(raw: unknown): DrawOp | null {
  if (!isObject(raw)) return null;
  if (raw.t === "clear") return { t: "clear" };
  if (!isColor(raw.c)) return null;
  const s = finite(raw.s) ? { s: clamp(Math.floor(raw.s), 0, 1e6) } : {};
  const at = (v: number) => clamp(v, -1, 2);
  if (raw.t === "fill") {
    return finite(raw.x) && finite(raw.y) ? { t: "fill", x: at(raw.x), y: at(raw.y), c: raw.c, ...s } : null;
  }
  if (typeof raw.t !== "string" || !TOOLS.has(raw.t)) return null;
  const { x0, y0, x1, y1, w } = raw;
  if (!finite(x0) || !finite(y0) || !finite(x1) || !finite(y1) || !finite(w)) return null;
  return {
    t: raw.t as "line",
    x0: at(x0), y0: at(y0), x1: at(x1), y1: at(y1),
    c: raw.c,
    w: clamp(w, 0, 0.5),
    ...s,
  };
}

export function cleanSandboxOp(raw: unknown): SandboxOp | null {
  if (!isObject(raw)) return null;
  if (raw.t === "clear") return { t: "clear" };
  if (raw.t !== "spawn" || !finite(raw.s) || !finite(raw.x) || !finite(raw.c) || !finite(raw.a)) return null;
  return {
    t: "spawn",
    s: clamp(Math.floor(raw.s), 0, 50),
    x: clamp(raw.x, 0, 1),
    c: clamp(Math.floor(raw.c), 0, 50),
    a: clamp(raw.a, -10, 10),
  };
}

export function cleanConfetti(raw: unknown): { x: number; y: number; color?: string } | null {
  if (!isObject(raw) || !finite(raw.x) || !finite(raw.y)) return null;
  return {
    x: clamp(raw.x, 0, 1),
    y: clamp(raw.y, 0, 1),
    color: isColor(raw.color) ? raw.color : undefined,
  };
}

/** Action fields naming a player. Engines use them to index plain objects. */
const PLAYER_FIELDS = new Set(["playerId", "target", "targetId"]);
/** Fields with a closed set of values, checked here once for every engine. */
const ENUM_FIELDS: Record<string, ReadonlySet<unknown>> = {
  team: new Set(["red", "blue", null]),
  role: new Set(["spymaster", "operative", null]),
};
const MAX_FIELDS = 12;
const MAX_LIST = 40;
const MAX_STRING = 300;

/**
 * Give engines an action they can trust structurally: a flat object with a
 * string `type`, whole finite numbers, bounded strings and short string lists.
 * Whether the move is *legal* stays each engine's business.
 */
export function cleanAction(raw: unknown, isPlayer: (id: string) => boolean): GameAction | null {
  if (!isObject(raw) || typeof raw.type !== "string" || raw.type.length > 32) return null;
  const entries = Object.entries(raw);
  if (entries.length > MAX_FIELDS) return null;
  const out: Record<string, unknown> = {};
  for (const [key, v] of entries) {
    if (v === undefined) continue;
    if (key === "__proto__") return null;
    if (ENUM_FIELDS[key] && !ENUM_FIELDS[key].has(v)) return null;
    if (PLAYER_FIELDS.has(key) && v !== null && !(typeof v === "string" && isPlayer(v))) return null;
    if (typeof v === "string") out[key] = v.slice(0, MAX_STRING);
    else if (typeof v === "number") {
      if (!Number.isSafeInteger(v)) return null;
      out[key] = v;
    } else if (typeof v === "boolean" || v === null) out[key] = v;
    else if (Array.isArray(v)) {
      out[key] = v.slice(0, MAX_LIST).map((s) => (typeof s === "string" ? s.slice(0, MAX_STRING) : ""));
    } else return null;
  }
  return out as unknown as GameAction;
}

/** Token bucket: `burst` events at once, then `perSec` sustained. */
export class RateLimiter {
  private buckets = new Map<string, { tokens: number; at: number }>();

  allow(kind: string, burst: number, perSec: number, now = Date.now()): boolean {
    const b = this.buckets.get(kind) ?? { tokens: burst, at: now };
    b.tokens = Math.min(burst, b.tokens + (Math.max(0, now - b.at) / 1000) * perSec);
    b.at = now;
    this.buckets.set(kind, b);
    if (b.tokens < 1) return false;
    b.tokens -= 1;
    return true;
  }
}
