// Petit Bac - the simultaneous-round game. A letter + fixed categories; everyone
// races to fill an answer for each that starts with the letter. A round ends on
// the timer or when someone slams "Stop!". Clients live-sync their answers as
// they type, so a Stop captures everyone's partial answers, not just the
// stopper's. The table then *reviews* answers category by category on a fast
// (~20s) per-category timer. The default verdict is automatic: right first letter
// = counts, wrong first letter = refused. A majority of votes overturns it, either
// way. Identical answers are judged together, so the vote is about the word, not
// about who wrote it. Categories nobody filled are skipped, and once everyone taps
// "ready" the timer is cut short. A counted answer scores 2 if no one else gave
// the same one, 1 if shared, 0 if blank/refused.

import type { Player } from "../../../shared/src/types.js";
import type {
  GameAction,
  PetitBacAction,
  PetitBacCell,
  PetitBacReviewCell,
  PetitBacStage,
  PetitBacView,
} from "../../../shared/src/games.js";
import type { ActionContext, GameEngine, InitOptions } from "./engine.js";
import {
  PB_BOUNDS,
  PB_CATEGORIES,
  PB_DEFAULT_CATEGORIES,
  type PetitBacSettings,
} from "../../../shared/src/settings.js";
import { fold, foldNoArticle, startsWithLetter } from "./text.js";

const WRITE_MS = 100_000;
/** Fast, forced per-category review window. */
const REVIEW_MS = 20_000;
/** The reveal moves on by itself, so an absent host can't freeze the game. */
const REVEAL_MS = 45_000;
const TOTAL_ROUNDS = 4;
/** Long custom lists get extra writing time past this many categories. */
const BASE_CATEGORIES = 8;
const EXTRA_CATEGORY_MS = 8_000;
// Skip awkward letters (K, Q, U, W, X, Y, Z) so every round is playable.
const LETTERS = "ABCDEFGHIJLMNOPRSTV";

interface PBState {
  letter: string;
  /** Letters not played yet this game, shuffled - no repeats. */
  letterBag: string[];
  categories: string[];
  /** Minimum seconds before a player may Stop / lock in. */
  minWriteSec: number;
  round: number;
  totalRounds: number;
  stage: PetitBacStage;
  deadline: number;
  /** Length of the current timed stage, in ms. */
  duration: number;
  /** Earliest epoch-ms a Stop/submit is accepted (deadline minus the write
   *  window's head start; set per round from {@link minWriteSec}). */
  canStopAt: number;
  players: string[]; // participating player ids
  answers: Record<string, string[]>; // playerId -> answer per category
  submitted: Set<string>;
  stoppedBy: string | null;
  /** Category currently under review (vote stage). */
  reviewIndex: number;
  /** Who contests the default verdict on an answer, keyed by {@link answerKey}
   *  → set of voter ids. A majority overturns it. */
  votes: Record<string, Set<string>>;
  /** Players done with the current review category / reveal. */
  ready: Set<string>;
  scores: Record<string, number>;
  reveal?: PetitBacCell[][];
  roundScores?: Record<string, number>;
  over: boolean;
}

const clampInt = (v: unknown, lo: number, hi: number, fallback: number): number => {
  const n = typeof v === "number" && Number.isFinite(v) ? Math.round(v) : fallback;
  return Math.min(hi, Math.max(lo, n));
};

function drawLetter(state: PBState): string {
  if (state.letterBag.length === 0) state.letterBag = [...LETTERS];
  const i = Math.floor(Math.random() * state.letterBag.length);
  return state.letterBag.splice(i, 1)[0];
}

const answerOf = (state: PBState, playerId: string, category: number): string =>
  (state.answers[playerId]?.[category] ?? "").trim();

function setTimer(state: PBState, now: number, ms: number) {
  state.duration = ms;
  state.deadline = now + ms;
}

const letterOk = (state: PBState, playerId: string, category: number): boolean =>
  startsWithLetter(answerOf(state, playerId, category), state.letter);

/** Identifies an answer whoever wrote it: "Le Mans" and "mans" are one word, and
 *  get one verdict. Empty for a blank. */
function answerKey(state: PBState, playerId: string, category: number): string {
  const word = foldNoArticle(answerOf(state, playerId, category));
  // For an L, "Le Mans" passes and "Mans" doesn't: not the same case to judge.
  return word && `${category}:${letterOk(state, playerId, category) ? "ok" : "off"}:${word}`;
}

const filledCount = (answers: string[] | undefined): number =>
  (answers ?? []).filter((a) => fold(a).length > 0).length;

/** Votes that overturn a verdict: a majority of the players other than its
 *  author. Always at least 1. */
function votesNeeded(state: PBState): number {
  return Math.max(1, Math.floor((state.players.length - 1) / 2) + 1);
}

function beginRound(state: PBState, round: number, now: number) {
  state.round = round;
  state.letter = drawLetter(state);
  state.stage = "writing";
  const extra = Math.max(0, state.categories.length - BASE_CATEGORIES) * EXTRA_CATEGORY_MS;
  setTimer(state, now, WRITE_MS + extra);
  state.canStopAt = now + state.minWriteSec * 1000;
  state.answers = {};
  state.submitted = new Set();
  state.stoppedBy = null;
  state.reviewIndex = 0;
  state.votes = {};
  state.ready = new Set();
  state.reveal = undefined;
  state.roundScores = undefined;
}

/** Writing is over - hand the table off to fast, category-by-category voting. */
function startReview(state: PBState, now: number) {
  state.votes = {};
  state.stage = "review";
  openCategory(state, 0, now);
}

/** Put the next category with at least one answer up for review, starting at
 *  `from`. When none is left, tally the round. */
function openCategory(state: PBState, from: number, now: number) {
  let c = from;
  while (
    c < state.categories.length &&
    state.players.every((id) => fold(answerOf(state, id, c)).length === 0)
  )
    c++;
  state.ready = new Set();
  if (c >= state.categories.length) {
    finalizeScores(state, now);
    return;
  }
  state.reviewIndex = c;
  setTimer(state, now, REVIEW_MS);
}

/** Leave the reveal: next round, or the final scoreboard. */
function leaveReveal(state: PBState, now: number) {
  if (state.round >= state.totalRounds) {
    state.stage = "done";
    state.over = true;
  } else {
    beginRound(state, state.round + 1, now);
  }
}

function advance(state: PBState, now: number) {
  if (state.stage === "review") openCategory(state, state.reviewIndex + 1, now);
  else if (state.stage === "reveal") leaveReveal(state, now);
}

/** Every player's answer in a category, with its verdict and points right now. */
function judge(state: PBState, category: number): PetitBacReviewCell[] {
  const cells = state.players.map((id) => {
    const key = answerKey(state, id, category);
    const voterIds = [...(state.votes[key] ?? [])];
    const ok = letterOk(state, id, category);
    const overturned = voterIds.length >= votesNeeded(state);
    return { playerId: id, answer: answerOf(state, id, category), letterOk: ok, valid: key !== "" && ok !== overturned, voterIds, key };
  });
  // Uniqueness among the answers still standing, whatever their first letter.
  const word = (c: { playerId: string }) => foldNoArticle(answerOf(state, c.playerId, category));
  const counts = new Map<string, number>();
  for (const c of cells) if (c.valid) counts.set(word(c), (counts.get(word(c)) ?? 0) + 1);
  return cells.map((c) => ({ ...c, points: !c.valid ? 0 : counts.get(word(c)) === 1 ? 2 : 1 }));
}

/** Score every category from the (manually reviewed) validities, then reveal. */
function finalizeScores(state: PBState, now: number) {
  const reveal: PetitBacCell[][] = [];
  const roundScores: Record<string, number> = {};
  for (const id of state.players) roundScores[id] = 0;

  state.categories.forEach((_cat, c) => {
    const cells: PetitBacCell[] = judge(state, c).map(({ playerId, answer, valid, points }) => {
      roundScores[playerId] += points;
      return { playerId, answer, points, valid, unique: points === 2 };
    });
    reveal.push(cells);
  });

  for (const id of state.players) state.scores[id] += roundScores[id];
  state.reveal = reveal;
  state.roundScores = roundScores;
  state.stage = "reveal";
  state.ready = new Set();
  setTimer(state, now, REVEAL_MS);
}

export const petitBac: GameEngine<PBState> = {
  init(players: Player[], now: number, opts: InitOptions): PBState {
    const ids = players.map((p) => p.id);
    const scores: Record<string, number> = {};
    for (const id of ids) scores[id] = 0;
    const cfg = (opts.settings ?? {}) as Partial<PetitBacSettings>;
    // A valid custom list wins; otherwise fall back to the language defaults.
    const categories =
      Array.isArray(cfg.categories) && cfg.categories.length >= PB_CATEGORIES.min
        ? cfg.categories
        : PB_DEFAULT_CATEGORIES[opts.language];
    const minWriteSec = clampInt(
      cfg.minWriteSec,
      PB_BOUNDS.minWriteSec.min,
      PB_BOUNDS.minWriteSec.max,
      45
    );
    const state: PBState = {
      letter: "",
      letterBag: [...LETTERS],
      categories,
      minWriteSec,
      round: 0,
      totalRounds: clampInt(cfg.rounds, PB_BOUNDS.rounds.min, PB_BOUNDS.rounds.max, TOTAL_ROUNDS),
      stage: "writing",
      deadline: 0,
      duration: 0,
      canStopAt: 0,
      players: ids,
      answers: {},
      submitted: new Set(),
      stoppedBy: null,
      reviewIndex: 0,
      votes: {},
      ready: new Set(),
      scores,
      over: false,
    };
    beginRound(state, 1, now);
    return state;
  },

  action(state, playerId, action: GameAction, ctx: ActionContext): boolean {
    if (state.over || !state.players.includes(playerId)) return false;
    const a = action as PetitBacAction;

    const clampAnswers = (answers: string[]) =>
      (Array.isArray(answers) ? answers : []).slice(0, state.categories.length).map((s) => String(s).slice(0, 40));

    if (a.type === "draft") {
      // Live answer sync while writing - keeps everyone's partial answers on the
      // server so a Stop/timeout captures them.
      if (state.stage !== "writing") return false;
      const before = filledCount(state.answers[playerId]);
      state.answers[playerId] = clampAnswers(a.answers);
      return filledCount(state.answers[playerId]) !== before; // the others see the count
    }

    if (a.type === "submit") {
      if (state.stage !== "writing") return false;
      // Hold everyone in until the minimum write time has elapsed.
      if (ctx.now < state.canStopAt) {
        // Still accept the partials (so they're saved) but don't lock in yet.
        state.answers[playerId] = clampAnswers(a.answers);
        return false;
      }
      state.answers[playerId] = clampAnswers(a.answers);
      state.submitted.add(playerId);
      // Everyone locked in → move to review early.
      if (state.players.every((id) => state.submitted.has(id))) startReview(state, ctx.now);
      return true;
    }

    if (a.type === "stop") {
      if (state.stage !== "writing") return false;
      if (ctx.now < state.canStopAt) return false; // min write time not elapsed
      state.stoppedBy = playerId;
      startReview(state, ctx.now);
      return true;
    }

    if (a.type === "toggle") {
      // Contest a verdict (or stop) - only in the category on screen. You may
      // concede your own answer, but not save it when it has the wrong letter.
      if (state.stage !== "review" || a.category !== state.reviewIndex) return false;
      if (!state.players.includes(a.playerId)) return false;
      const key = answerKey(state, a.playerId, a.category);
      if (!key) return false;
      if (!letterOk(state, a.playerId, a.category) && answerKey(state, playerId, a.category) === key) return false;
      const set = state.votes[key] ?? (state.votes[key] = new Set());
      if (set.has(playerId)) set.delete(playerId);
      else set.add(playerId);
      return true;
    }

    if (a.type === "ready") {
      if (state.stage !== "review" && state.stage !== "reveal") return false;
      if (state.ready.has(playerId)) return false;
      state.ready.add(playerId);
      if (state.players.every((id) => state.ready.has(id))) advance(state, ctx.now);
      return true;
    }

    if (a.type === "next") {
      // Host may skip ahead: next category, the tally, or the next round.
      if (!ctx.isHost || (state.stage !== "review" && state.stage !== "reveal")) return false;
      advance(state, ctx.now);
      return true;
    }

    return false;
  },

  tick(state, now): boolean {
    if (state.over) return false;
    if (now < state.deadline) return false;
    if (state.stage === "writing") startReview(state, now);
    else advance(state, now); // this category (or the reveal) is over
    return true;
  },

  onLeave(state, playerId, now): boolean {
    if (state.over) return false;
    const i = state.players.indexOf(playerId);
    if (i < 0) return false;
    state.players.splice(i, 1);
    state.submitted.delete(playerId);
    state.ready.delete(playerId);
    delete state.answers[playerId];
    delete state.scores[playerId];
    for (const voters of Object.values(state.votes)) voters.delete(playerId);
    // Nobody left to compare answers with → straight to the final scores.
    if (state.players.length < 2) {
      state.stage = "done";
      state.over = true;
      return true;
    }
    // If the leaver was the last holdout, the round can move on now.
    if (state.stage === "writing") {
      if (state.players.every((id) => state.submitted.has(id))) startReview(state, now);
    } else if (state.players.every((id) => state.ready.has(id))) {
      advance(state, now);
    }
    return true;
  },

  isOver: (state) => state.over,

  view: (state) => pbView(state, null),
  playerView: (state, playerId) => pbView(state, playerId),
};

function pbView(state: PBState, viewer: string | null): PetitBacView {
  let review: PetitBacView["review"];
  if (state.stage === "review") {
    const c = state.reviewIndex;
    review = {
      index: c,
      total: state.categories.length,
      category: state.categories[c],
      cells: judge(state, c),
      votesNeeded: votesNeeded(state),
    };
  }

  return {
    kind: "petitbac",
    stage: state.stage,
    letter: state.letter,
    categories: state.categories,
    round: state.round,
    totalRounds: state.totalRounds,
    deadline: state.deadline,
    duration: state.duration,
    canStopAt: state.canStopAt,
    filled: Object.fromEntries(state.players.map((id) => [id, filledCount(state.answers[id])])),
    stoppedBy: state.stoppedBy,
    yourAnswers: viewer ? state.answers[viewer] ?? [] : undefined,
    readyIds: [...state.ready],
    review,
    reveal: state.reveal,
    roundScores: state.roundScores,
    scores: state.scores,
    over: state.over,
  };
}
