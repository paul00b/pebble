// Bomb Party - the live-turn game. A bomb passes around the circle; the holder
// must type a real word containing the given syllable before the fuse runs out.
//
// The fuse is the same for everybody within a lap, so nobody loses to a short
// draw; it tightens lap after lap toward the host's guaranteed minimum, and
// relaxes when the bomb blows. A solved syllable is replaced; an unsolved one
// stays for the next player until it has blown up `syllableMaxAge` times.
// Server owns the timer; clients just animate toward `deadline`.

import type { Player } from "../../../shared/src/types.js";
import type {
  BombPartyAction,
  BombPartyStats,
  BombPartyView,
  BombRejectReason,
  GameAction,
  Language,
} from "../../../shared/src/games.js";
import type { ActionContext, GameEngine, InitOptions } from "./engine.js";
import {
  exampleWords,
  judgeWord,
  normalize,
  noteRefusedWord,
  preload,
  randomPrompt,
} from "./dictionary.js";
import {
  BOMB_BONUS_ALPHABET,
  sanitizeBombParty,
  type BombPartySettings,
} from "../../../shared/src/settings.js";

/** Time on top of the guaranteed minimum during the first lap. */
const FUSE_SPREAD_MS = 10_000;
/** What's left of that extra time after each lap without an explosion. */
const LAP_DECAY = 0.85;
/** The extra time never shrinks below this. */
const MIN_SPREAD_MS = 2_000;
/** The bomb really blows this long after the announced deadline, so a word sent
 *  at the last instant isn't lost to network latency. */
export const FUSE_GRACE_MS = 400;
/** Syllables aren't repeated within this many draws. */
const PROMPT_MEMORY = 30;
const MAX_WORD_LENGTH = 60;
const EXAMPLE_COUNT = 3;
const BONUS_SET = new Set(BOMB_BONUS_ALPHABET);

interface BombState {
  language: Language;
  order: string[]; // alive players, in seating order
  eliminated: string[];
  current: string;
  prompt: string;
  /** How many explosions the current syllable has caused. */
  promptAge: number;
  /** Latest player the current syllable blew up on, if any. */
  promptVictim: string | null;
  recentPrompts: string[];
  typed: string;
  deadline: number;
  fuseStart: number;
  /** Clean passes since the last explosion - drives the tightening fuse. */
  passes: number;
  lives: Record<string, number>;
  used: Set<string>;
  /** Bonus-alphabet letters banked per player (resets when the bonus fires). */
  letters: Record<string, Set<string>>;
  /** Most recent accepted word per player (for the floating chip). */
  recent: BombPartyView["recent"];
  stats: Record<string, BombPartyStats>;
  lastEvent?: BombPartyView["lastEvent"];
  missed?: BombPartyView["missed"];
  round: number;
  over: boolean;
  winnerId: string | null;
  /** Host-configured rules, baked in at init (so mid-game changes don't apply). */
  minWordsPerPrompt: number;
  minTurnMs: number;
  syllableMaxAge: number;
  startLives: number;
  maxLives: number;
}

export const bombParty: GameEngine<BombState> = {
  init(players: Player[], now: number, opts: InitOptions): BombState {
    const language: Language = opts.language;
    const rules: BombPartySettings = sanitizeBombParty(
      (opts.settings ?? {}) as Partial<BombPartySettings>
    );
    preload(language);
    const order = players.map((p) => p.id);
    const lives: BombState["lives"] = {};
    const letters: BombState["letters"] = {};
    const stats: BombState["stats"] = {};
    for (const id of order) {
      lives[id] = rules.startLives;
      letters[id] = new Set();
      stats[id] = { words: 0, longest: "", fastestMs: null, explosions: 0 };
    }
    const state: BombState = {
      language,
      order,
      eliminated: [],
      current: order[0], // the room already shuffled the seats
      prompt: "",
      promptAge: 0,
      promptVictim: null,
      recentPrompts: [],
      typed: "",
      deadline: 0,
      fuseStart: now,
      passes: 0,
      lives,
      used: new Set(),
      letters,
      recent: {},
      stats,
      round: 1,
      over: false,
      winnerId: null,
      minWordsPerPrompt: rules.minWordsPerPrompt,
      minTurnMs: rules.minTurnSec * 1000,
      syllableMaxAge: rules.syllableMaxAge,
      startLives: rules.startLives,
      maxLives: rules.maxLives,
    };
    newPrompt(state, now);
    giveBomb(state, order[0], now);
    return state;
  },

  action(state, playerId, action: GameAction, ctx: ActionContext): boolean {
    if (state.over || playerId !== state.current) return false;
    const a = action as BombPartyAction;
    const now = ctx.now;

    if (a.type === "type") {
      if (typeof a.value !== "string") return false;
      const typed = a.value.slice(0, MAX_WORD_LENGTH);
      if (typed === state.typed) return false;
      state.typed = typed;
      return true;
    }

    if (a.type === "submit") {
      if (typeof a.word !== "string") return false;
      const word = a.word.slice(0, MAX_WORD_LENGTH).trim().replace(/\s+/g, " ");
      if (!normalize(word)) return false;

      const verdict = judgeWord(state.language, word, state.prompt);
      if (!verdict.ok) {
        if (verdict.reason === "unknown") noteRefusedWord(state.language, word);
        return refuse(state, word, verdict.reason, now);
      }
      if (state.used.has(verdict.key)) return refuse(state, word, "used", now);

      // Valid! Bank the word + alphabet progress, pass the bomb onward.
      const syllable = state.prompt;
      const match = findSyllable(word, verdict.key, syllable);
      state.used.add(verdict.key);
      const bonus = bankLetters(state, playerId, verdict.key);
      countWord(state.stats[playerId], word, now - state.fuseStart);
      state.recent[playerId] = { word, syllable, match, at: now };
      state.lastEvent = { type: "valid", playerId, word, syllable, match, bonus, at: now };
      state.passes += 1;
      newPrompt(state, now);
      giveBomb(state, nextAlive(state.order, playerId), now);
      return true;
    }

    return false;
  },

  tick(state, now): boolean {
    if (state.over || now < state.deadline + FUSE_GRACE_MS) return false;

    // Boom. Current holder loses a life; the bomb moves on with a fresh fuse.
    const exploded = state.current;
    const nextId = nextAlive(state.order, exploded);
    state.lives[exploded] = Math.max(0, (state.lives[exploded] ?? 0) - 1);
    state.stats[exploded].explosions += 1;
    state.lastEvent = { type: "explode", playerId: exploded, syllable: state.prompt, at: now };
    state.promptAge += 1;
    state.promptVictim = exploded;
    state.passes = 0;

    if (state.lives[exploded] <= 0) {
      state.order = state.order.filter((id) => id !== exploded);
      state.eliminated.push(exploded);
    }
    if (endIfAlone(state, now)) return true;

    // Whoever inherits the bomb faces the same tricky syllable, unless it has
    // already claimed enough victims.
    if (state.promptAge >= state.syllableMaxAge) newPrompt(state, now);
    state.round += 1;
    giveBomb(state, nextId, now);
    return true;
  },

  onLeave(state, playerId, now): boolean {
    if (state.over) return false;
    const idx = state.order.indexOf(playerId);
    if (idx < 0) return false;

    state.order = state.order.filter((id) => id !== playerId);
    state.eliminated.push(playerId);
    if (endIfAlone(state, now)) return true;

    if (playerId === state.current) {
      // Hand the bomb to whoever now sits in that seat, with a fair fresh fuse.
      newPrompt(state, now);
      giveBomb(state, state.order[idx % state.order.length], now);
    }
    return true;
  },

  isOver: (state) => state.over,

  view(state): BombPartyView {
    const alphabet: Record<string, string> = {};
    for (const id of state.order) {
      alphabet[id] = [...(state.letters[id] ?? [])].sort().join("");
    }
    return {
      kind: "bombparty",
      language: state.language,
      prompt: state.prompt,
      order: state.order,
      current: state.current,
      typed: state.typed,
      deadline: state.deadline,
      fuseStart: state.fuseStart,
      lives: state.lives,
      startLives: state.startLives,
      maxLives: state.maxLives,
      alphabet,
      recent: state.recent,
      lastEvent: state.lastEvent,
      round: state.round,
      eliminated: state.eliminated,
      missed: state.missed,
      syllableAge: state.promptAge,
      over: state.over,
      winnerId: state.winnerId,
      stats: state.over ? state.stats : undefined,
    };
  },
};

function nextAlive(order: string[], current: string): string {
  return order[(order.indexOf(current) + 1) % order.length];
}

/** Put the bomb in a player's hands with a fresh fuse. */
function giveBomb(state: BombState, playerId: string, now: number): void {
  const laps = Math.floor(state.passes / state.order.length);
  const spread = Math.max(MIN_SPREAD_MS, FUSE_SPREAD_MS * LAP_DECAY ** laps);
  state.current = playerId;
  state.typed = "";
  state.fuseStart = now;
  state.deadline = now + state.minTurnMs + Math.round(spread);
}

/** Take the current syllable out of play and draw the next one. */
function newPrompt(state: BombState, now: number): void {
  revealMissed(state, now);
  state.prompt = randomPrompt(state.language, state.minWordsPerPrompt, state.recentPrompts);
  state.recentPrompts = [...state.recentPrompts, state.prompt].slice(-PROMPT_MEMORY);
  state.promptAge = 0;
}

/** If the outgoing syllable blew somebody up, show what they could have said. */
function revealMissed(state: BombState, now: number): void {
  if (!state.promptVictim) return;
  state.missed = {
    playerId: state.promptVictim,
    syllable: state.prompt,
    examples: exampleWords(state.language, state.prompt, state.used, EXAMPLE_COUNT),
    at: now,
  };
  state.promptVictim = null;
}

/** Last one standing? Close the game. */
function endIfAlone(state: BombState, now: number): boolean {
  if (state.order.length > 1) return false;
  state.over = true;
  state.winnerId = state.order[0] ?? null;
  revealMissed(state, now);
  return true;
}

function refuse(state: BombState, word: string, reason: BombRejectReason, now: number): boolean {
  state.lastEvent = {
    type: reason === "used" ? "used" : "invalid",
    playerId: state.current,
    word,
    reason,
    syllable: state.prompt,
    at: now,
  };
  return true;
}

/** Where the syllable sits in the word as typed, whatever its accents, hyphens
 *  or ligatures. `key` is the accepted word, possibly only a part of `word`. */
function findSyllable(word: string, key: string, syllable: string): [number, number] | undefined {
  let folded = "";
  const origin: number[] = []; // folded index → index in `word`
  for (let i = 0; i < word.length; i++) {
    const f = normalize(word[i]);
    folded += f;
    for (let k = 0; k < f.length; k++) origin.push(i);
  }
  const s = normalize(syllable);
  const at = folded.indexOf(s, Math.max(0, folded.indexOf(key)));
  return at < 0 ? undefined : [origin[at], origin[at + s.length - 1] + 1];
}

function countWord(stats: BombPartyStats, word: string, ms: number): void {
  stats.words += 1;
  if (normalize(word).length > normalize(stats.longest).length) stats.longest = word;
  if (stats.fastestMs === null || ms < stats.fastestMs) stats.fastestMs = ms;
}

/** Add a word's bonus letters; award a life (and reset) when the set completes.
 *  At max lives the full set is kept, ready to pay out after the next loss. */
function bankLetters(state: BombState, playerId: string, key: string): boolean {
  const set = state.letters[playerId];
  for (const ch of key) if (BONUS_SET.has(ch)) set.add(ch);
  if (state.lives[playerId] >= state.maxLives) return false;
  if (!BOMB_BONUS_ALPHABET.every((c) => set.has(c))) return false;
  set.clear();
  state.lives[playerId] += 1;
  return true;
}
