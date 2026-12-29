// Gartic - one player draws a secret word while everyone races to guess it in
// the chat. Faster guesses score more; the drawer earns a bonus per correct
// guesser. Drawing pixels travel on a separate real-time channel (draw ops),
// kept out of the heavy room snapshot.

import type { Player } from "../../../shared/src/types.js";
import type {
  DrawOp,
  GameAction,
  GarticAction,
  GarticChoice,
  GarticMessage,
  GarticView,
} from "../../../shared/src/games.js";
import { undoDrawOp } from "../../../shared/src/games.js";
import type { ActionContext, GameEngine, InitOptions } from "./engine.js";
import { editDistance, fold, foldNoArticle } from "./text.js";
import { wordChoices } from "./garticWords.js";
import { sanitizeGartic, type GarticSettings } from "../../../shared/src/settings.js";

const DRAW_MS = 80_000;
const CHOOSE_MS = 15_000; // the drawer's window to pick one of two words
/** The reveal moves on by itself, so an absent host can't freeze the game. */
const REVEAL_MS = 10_000;
const DRAWER_BONUS = 20;
const MAX_OPS = 6000;
const MAX_MESSAGES = 40;

interface GarticState {
  language: InitOptions["language"];
  order: string[];
  /** How many times each player draws, and which lap we're on (1-based). */
  laps: number;
  lap: number;
  phase: "choosing" | "drawing" | "reveal" | "done";
  drawerIndex: number;
  /** Set when the current drawer left mid-turn: their id, until the next turn. */
  goneDrawer: string | null;
  round: number;
  totalRounds: number;
  word: string;
  choices: GarticChoice[];
  /** Words already offered this game - never offered twice. */
  usedWords: Set<string>;
  /** Letter positions of the word in the order they'd be given as hints. */
  hintOrder: number[];
  hints: number;
  deadline: number;
  scores: Record<string, number>;
  guessed: Set<string>;
  /** How long each finder took this turn, in ms. */
  foundMs: Record<string, number>;
  /** Points won this turn, per player. */
  gained: Record<string, number>;
  messages: GarticMessage[];
  ops: DrawOp[];
  over: boolean;
  winnerId: string | null;
  winnerIds: string[];
}

let msgSeq = 0;

const drawerId = (s: GarticState) => s.goneDrawer ?? s.order[s.drawerIndex % s.order.length];

const isLetter = (ch: string) => /\p{L}/u.test(ch);

/** "_" per letter; spaces, hyphens and apostrophes stay, as do hinted letters. */
function maskWord(s: GarticState): string {
  const shown = new Set(s.hintOrder.slice(0, s.hints));
  return [...s.word].map((ch, i) => (isLetter(ch) && !shown.has(i) ? "_" : ch)).join("");
}

/** Letters given away by now: half of the allowance at half-time, the rest at
 *  the last quarter. Short words get one or none, long expressions up to four. */
function hintsDue(s: GarticState, now: number): number {
  const allowance = Math.min(4, Math.floor(s.hintOrder.length / 4));
  const left = (s.deadline - now) / DRAW_MS;
  if (left <= 0.25) return allowance;
  if (left <= 0.5) return Math.ceil(allowance / 2);
  return 0;
}

function shuffle<T>(a: T[]): T[] {
  const out = a.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A guess counts despite a missing article or, on longer words, a typo. */
function isMatch(guess: string, word: string): boolean {
  if (fold(guess) === fold(word)) return true;
  const g = foldNoArticle(guess);
  const w = foldNoArticle(word);
  if (g === w) return true;
  const tolerance = w.length >= 14 ? 2 : w.length >= 8 ? 1 : 0;
  return tolerance > 0 && editDistance(g, w) <= tolerance;
}

/** Wrong, but worth a private "so close!". */
function isClose(guess: string, word: string): boolean {
  const g = foldNoArticle(guess);
  const w = foldNoArticle(word);
  if (g.length < 3 || w.length < 4) return false;
  if (g.length >= 4 && w.includes(g)) return true;
  return editDistance(g, w) <= (w.length >= 8 ? 2 : 1);
}

function nonDrawers(s: GarticState): string[] {
  const d = drawerId(s);
  return s.order.filter((id) => id !== d);
}

/** Open a fresh turn in the "choosing" phase: the drawer gets two word options
 *  and 15s to pick one (else the turn passes on, see {@link advanceTurn}). */
function beginRound(s: GarticState, now: number) {
  s.word = "";
  s.goneDrawer = null;
  s.hintOrder = [];
  s.hints = 0;
  s.choices = wordChoices(s.language, s.usedWords);
  for (const c of s.choices) s.usedWords.add(c.word);
  s.deadline = now + CHOOSE_MS;
  s.guessed = new Set();
  s.foundMs = {};
  s.gained = {};
  s.messages = [];
  s.ops = [];
  s.phase = "choosing";
}

/** End the drawing: show the word for a few seconds. */
function reveal(s: GarticState, now: number) {
  s.choices = [];
  s.phase = "reveal";
  s.deadline = now + REVEAL_MS;
}

function finish(s: GarticState) {
  s.phase = "done";
  s.over = true;
  const best = Math.max(...s.order.map((id) => s.scores[id] ?? 0));
  s.winnerIds = s.order.filter((id) => (s.scores[id] ?? 0) === best);
  s.winnerId = s.winnerIds[0] ?? null;
}

/** Move to the next drawer, or end the game after the last lap. Used by the
 *  host's "next", by the reveal timer and by the automatic skip when a drawer
 *  doesn't pick in time. */
function advanceTurn(s: GarticState, now: number) {
  if (s.round >= s.totalRounds) {
    finish(s);
    return;
  }
  s.round += 1;
  s.drawerIndex += 1;
  if (s.drawerIndex >= s.order.length) {
    s.drawerIndex = 0;
    s.lap += 1;
  }
  beginRound(s, now);
}

export const gartic: GameEngine<GarticState> = {
  init(players: Player[], now: number, opts: InitOptions): GarticState {
    const order = players.map((p) => p.id);
    const scores: Record<string, number> = {};
    for (const id of order) scores[id] = 0;
    const { laps } = sanitizeGartic((opts.settings ?? {}) as Partial<GarticSettings>);
    const s: GarticState = {
      language: opts.language,
      order,
      laps,
      lap: 1,
      phase: "drawing",
      drawerIndex: 0,
      goneDrawer: null,
      round: 1,
      totalRounds: order.length * laps, // one lap: everyone draws once
      word: "",
      choices: [],
      usedWords: new Set(),
      hintOrder: [],
      hints: 0,
      deadline: 0,
      scores,
      guessed: new Set(),
      foundMs: {},
      gained: {},
      messages: [],
      ops: [],
      over: false,
      winnerId: null,
      winnerIds: [],
    };
    beginRound(s, now);
    return s;
  },

  action(state, pid, action: GameAction, ctx: ActionContext): boolean {
    if (state.over) return false;
    const a = action as GarticAction;

    if (a.type === "choose") {
      if (state.phase !== "choosing" || pid !== drawerId(state)) return false;
      const choice = state.choices[a.index];
      if (!choice) return false;
      state.word = choice.word;
      state.hintOrder = shuffle(
        [...choice.word].map((ch, i) => (isLetter(ch) ? i : -1)).filter((i) => i >= 0)
      );
      state.choices = [];
      state.deadline = ctx.now + DRAW_MS;
      state.phase = "drawing";
      return true;
    }

    if (a.type === "guess") {
      if (state.phase !== "drawing") return false;
      if (!state.order.includes(pid) || pid === drawerId(state) || state.guessed.has(pid))
        return false;
      const text = String(a.text).trim().slice(0, 60);
      if (!text) return false;

      const correct = isMatch(text, state.word);
      if (correct) {
        state.guessed.add(pid);
        const left = Math.max(0, state.deadline - ctx.now);
        const pts = Math.max(10, Math.round((left / DRAW_MS) * 100));
        state.foundMs[pid] = DRAW_MS - left;
        award(state, pid, pts);
        award(state, drawerId(state), DRAWER_BONUS);
        push(state, { playerId: pid, text: "", correct: true });
        // Everyone (besides the drawer) has it → end early.
        if (nonDrawers(state).every((id) => state.guessed.has(id))) reveal(state, ctx.now);
      } else {
        push(state, { playerId: pid, text, correct: false, close: isClose(text, state.word) });
      }
      return true;
    }

    if (a.type === "next") {
      if (state.phase !== "reveal" || !ctx.isHost) return false;
      advanceTurn(state, ctx.now);
      return true;
    }
    return false;
  },

  tick(state, now): boolean {
    if (state.over) return false;
    // The drawer dawdled past the 15s pick window - skip to the next player.
    if (state.phase === "choosing" && now >= state.deadline) {
      advanceTurn(state, now);
      return true;
    }
    if (state.phase === "drawing") {
      if (now >= state.deadline) {
        reveal(state, now);
        return true;
      }
      const due = hintsDue(state, now);
      if (due > state.hints) {
        state.hints = due;
        return true;
      }
      return false;
    }
    if (state.phase === "reveal" && now >= state.deadline) {
      advanceTurn(state, now);
      return true;
    }
    return false;
  },

  onLeave(state, pid, now): boolean {
    const i = state.order.indexOf(pid);
    if (i < 0) return false;
    if (state.over) {
      state.order.splice(i, 1);
      return true;
    }
    const wasDrawer = pid === drawerId(state);
    state.order.splice(i, 1);
    state.guessed.delete(pid);
    if (state.order.length < 2) {
      finish(state);
      return true;
    }
    // Step back so the next turn lands on whoever followed the leaver. For the
    // drawer this can be -1: `goneDrawer` stands in until then.
    if (i <= state.drawerIndex) state.drawerIndex -= 1;
    if (wasDrawer) state.goneDrawer = pid;
    // Turns still owed: the rest of this lap, then the full laps after it.
    const left =
      state.order.length - 1 - state.drawerIndex + (state.laps - state.lap) * state.order.length;
    state.totalRounds = state.round + left;

    if (wasDrawer && (state.phase === "drawing" || state.phase === "choosing")) {
      // Drawer bailed mid-round → show the word (if picked) and move on.
      if (!state.word) state.word = state.choices[0]?.word ?? "";
      reveal(state, now);
    } else if (state.phase === "drawing" && nonDrawers(state).every((id) => state.guessed.has(id))) {
      // The only player still searching just left.
      reveal(state, now);
    }
    return true;
  },

  isOver: (state) => state.over,

  // Drawing side-channel (kept out of the broadcast view).
  drawOps: (state) => state.ops,
  applyDrawOp(state, pid, op: DrawOp): boolean {
    if (state.phase !== "drawing" || pid !== drawerId(state)) return false;
    if (!op) return false;
    // A clear is kept as an op, with what came before, so it can be undone. A
    // half-full buffer is really emptied instead.
    if (op.t === "clear" && state.ops.length > MAX_OPS / 2) state.ops = [];
    if (state.ops.length < MAX_OPS) state.ops.push(op);
    return true;
  },
  undoDraw(state, pid): boolean {
    if (state.phase !== "drawing" || pid !== drawerId(state) || state.ops.length === 0) return false;
    undoDrawOp(state.ops);
    return true;
  },

  view: (state) => garticView(state, null),
  playerView: (state, pid) => garticView(state, pid),
};

function award(state: GarticState, pid: string, pts: number) {
  state.scores[pid] = (state.scores[pid] ?? 0) + pts;
  state.gained[pid] = (state.gained[pid] ?? 0) + pts;
}

function push(state: GarticState, m: Omit<GarticMessage, "id" | "name">) {
  state.messages.push({ id: `m${msgSeq++}`, name: "", ...m });
  if (state.messages.length > MAX_MESSAGES)
    state.messages.splice(0, state.messages.length - MAX_MESSAGES);
}

function garticView(state: GarticState, viewer: string | null): GarticView {
  const d = drawerId(state);
  const youGuessed = viewer != null && state.guessed.has(viewer);
  const showWord = viewer === d || youGuessed || state.phase !== "drawing";
  const isDrawer = viewer === d;
  return {
    kind: "gartic",
    phase: state.phase,
    drawerId: d,
    round: state.round,
    totalRounds: state.totalRounds,
    deadline: state.deadline,
    duration:
      state.phase === "choosing" ? CHOOSE_MS : state.phase === "reveal" ? REVEAL_MS : DRAW_MS,
    word: showWord ? state.word : maskWord(state),
    wordMasked: !showWord,
    choices: isDrawer && state.phase === "choosing" ? state.choices : [],
    players: state.order.map((id) => ({
      id,
      score: state.scores[id] ?? 0,
      guessed: state.guessed.has(id),
      gained: state.gained[id] ?? 0,
      foundMs: state.foundMs[id],
    })),
    // "close" would tip everyone else off, so only its author gets the flag.
    messages: state.messages.map(({ close, ...m }) =>
      close && m.playerId === viewer ? { ...m, close } : m
    ),
    youAreDrawer: viewer === d,
    youGuessed,
    over: state.over,
    winnerId: state.winnerId,
    winnerIds: state.winnerIds,
  };
}
