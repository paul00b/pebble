// Skyjo - keep your 3×4 grid as low as possible. Each turn: draw from the deck
// (then keep-and-replace, or discard-and-flip) or take the discard (and replace).
// Three equal face-up cards in a column clear it. When someone reveals their
// whole grid the round ends after everyone's last turn; lowest total wins, and
// the player who ended it gets doubled if they aren't strictly lowest. One round,
// or several until someone's total reaches the target set by the host.

import type { Player } from "../../../shared/src/types.js";
import type {
  GameAction,
  SkyjoAction,
  SkyjoCell,
  SkyjoPlayerPublic,
  SkyjoView,
} from "../../../shared/src/games.js";
import {
  sanitizeScoreTarget,
  SKYJO_TARGETS,
  type MatchInfo,
  type ScoreTargetSettings,
} from "../../../shared/src/settings.js";
import type { GameEngine } from "./engine.js";
import { bankRound, lowest, newMatch } from "./match.js";
import { EVERYONE, NEXT_ROUND, withTurnClock, type Clocked } from "./turnClock.js";

const COLS = 4;
const ROWS = 3;
const SIZE = COLS * ROWS; // 12

interface Cell {
  value: number;
  up: boolean;
  gone: boolean; // cleared column
}

interface SkyjoState extends Clocked {
  deck: number[];
  discard: number[];
  grids: Record<string, Cell[]>;
  order: string[];
  /** "done" without `over` = between two rounds. */
  phase: "flip2" | "turn" | "done";
  currentId: string;
  stage: "await" | "resolveDraw";
  held: number | null;
  closerId: string | null;
  /** Who closed the previous round: they open this one. */
  openerId: string | null;
  /** Scores of the round that just ended, closer penalty included. */
  finalScores: Record<string, number> | null;
  match: MatchInfo;
  over: boolean;
  winnerId: string | null;
  winnerIds: string[];
}

function buildDeck(): number[] {
  const deck: number[] = [];
  const add = (v: number, n: number) => {
    for (let i = 0; i < n; i++) deck.push(v);
  };
  add(-2, 5);
  add(-1, 10);
  add(0, 15);
  for (let v = 1; v <= 12; v++) add(v, 10);
  shuffle(deck);
  return deck;
}

function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const live = (cells: Cell[]) => cells.filter((c) => !c.gone);

function draw(state: SkyjoState): number {
  if (state.deck.length === 0) {
    const top = state.discard.pop();
    state.deck = shuffle(state.discard);
    state.discard = top != null ? [top] : [];
  }
  return state.deck.pop()!;
}

const engine: GameEngine<SkyjoState> = {
  init(players: Player[], _now, opts): SkyjoState {
    const order = players.map((p) => p.id);
    const { scoreTarget } = sanitizeScoreTarget((opts?.settings as Partial<ScoreTargetSettings>) ?? {}, SKYJO_TARGETS);
    return { ...deal(order), order, openerId: null, match: newMatch(order, scoreTarget), over: false, winnerId: null, winnerIds: [] };
  },

  action(state, pid, action: GameAction, ctx): boolean {
    if (action.type === "next") return ctx.isHost && nextRound(state);
    if (state.phase === "done") return false;
    const a = action as SkyjoAction;
    const grid = state.grids[pid];
    if (!grid) return false;
    if (a.type !== "drawDeck" && !Number.isInteger(a.index)) return false;

    // Setup: everyone flips two of their own cards.
    if (state.phase === "flip2") {
      if (a.type !== "flip") return false;
      const cell = grid[a.index];
      const upCount = grid.filter((c) => c.up && !c.gone).length;
      if (!cell || cell.gone || cell.up || upCount >= 2) return false;
      cell.up = true;
      startIfReady(state);
      return true;
    }

    // Turns: only the current player acts.
    if (pid !== state.currentId) return false;

    if (state.stage === "await") {
      if (a.type === "drawDeck") {
        state.held = draw(state);
        state.stage = "resolveDraw";
        return true;
      }
      if (a.type === "takeDiscard") {
        if (state.discard.length === 0) return false;
        const cell = grid[a.index];
        if (!cell || cell.gone) return false;
        const card = state.discard.pop()!;
        replaceCell(state, grid, a.index, card);
        resolveTurn(state, pid);
        return true;
      }
      return false;
    }

    if (state.stage === "resolveDraw" && state.held != null) {
      if (a.type === "keepReplace") {
        const cell = grid[a.index];
        if (!cell || cell.gone) return false;
        replaceCell(state, grid, a.index, state.held);
        state.held = null;
        state.stage = "await";
        resolveTurn(state, pid);
        return true;
      }
      if (a.type === "discardFlip") {
        // Validate before touching anything: a rejected flip must leave the
        // drawn card in hand, or the turn has no way out.
        if (grid.some((c) => !c.gone && !c.up)) {
          const cell = grid[a.index];
          if (!cell || cell.gone || cell.up) return false;
          cell.up = true;
        }
        state.discard.push(state.held);
        state.held = null;
        state.stage = "await";
        resolveTurn(state, pid);
        return true;
      }
    }
    return false;
  },

  tick: () => false,

  onLeave(state, pid): boolean {
    if (!state.grids[pid]) return false;
    const wasCurrent = state.currentId === pid;
    const seat = state.order.indexOf(pid);
    // Their cards go under the discard pile so a long game can't run dry.
    state.discard.unshift(...state.grids[pid].map((c) => c.value));
    if (wasCurrent && state.held != null) state.discard.unshift(state.held);
    delete state.grids[pid];
    state.order = state.order.filter((id) => id !== pid);
    if (state.over) return true;
    if (state.order.length <= 1) {
      // Nobody left to play against. Between rounds, the last one is already banked.
      if (state.phase !== "done") endRound(state);
      endGame(state);
      return true;
    }
    if (state.phase === "done") return true;
    if (state.phase === "flip2") {
      startIfReady(state);
    } else if (wasCurrent) {
      state.held = null;
      passTurn(state, seat); // the next seat slid into the leaver's place
    }
    return true;
  },

  isOver: (state) => state.over,

  view: (state) => skyjoView(state),
};

export const skyjo = withTurnClock(engine, {
  waitingOn: (s) => (s.phase === "flip2" ? EVERYONE : s.phase === "turn" ? s.currentId : NEXT_ROUND),
  autoPlay(s, key, now) {
    if (key === NEXT_ROUND) {
      nextRound(s);
      return;
    }
    const ctx = { now, isHost: false };
    const flipOne = (pid: string, type: "flip" | "discardFlip") => {
      const hidden = s.grids[pid].flatMap((c, i) => (!c.gone && !c.up ? [i] : []));
      const index = hidden.length ? hidden[Math.floor(Math.random() * hidden.length)] : 0;
      engine.action(s, pid, { type, index }, ctx);
    };
    if (s.phase === "flip2") {
      for (const id of [...s.order]) {
        while ((s.phase as string) === "flip2" && flippedCount(s.grids[id]) < 2) flipOne(id, "flip");
      }
      return;
    }
    const pid = s.currentId;
    if (s.stage === "await") engine.action(s, pid, { type: "drawDeck" }, ctx);
    flipOne(pid, "discardFlip");
  },
});

/* ── internals ─────────────────────────────────────────────────────────────── */

/** Everything that starts over with each round. */
function deal(
  order: string[]
): Omit<SkyjoState, "order" | "match" | "over" | "openerId" | "winnerId" | "winnerIds" | "clock"> {
  const deck = buildDeck();
  const grids: Record<string, Cell[]> = {};
  for (const id of order) {
    grids[id] = deck.splice(0, SIZE).map((value) => ({ value, up: false, gone: false }));
  }
  return {
    deck,
    discard: [deck.pop()!],
    grids,
    phase: "flip2",
    currentId: order[0],
    stage: "await",
    held: null,
    closerId: null,
    finalScores: null,
  };
}

function nextRound(state: SkyjoState): boolean {
  if (state.phase !== "done" || state.over) return false;
  state.openerId = state.closerId;
  Object.assign(state, deal(state.order));
  state.match.round += 1;
  return true;
}

const flippedCount = (grid: Cell[]) => grid.filter((c) => c.up && !c.gone).length;

/** Once all players have flipped two: the highest pair starts the first round,
 *  then whoever closed the previous one (official rule). */
function startIfReady(state: SkyjoState) {
  if (!state.order.every((id) => flippedCount(state.grids[id]) >= 2)) return;
  const sum = (id: string) =>
    state.grids[id].filter((c) => c.up).reduce((s, c) => s + c.value, 0);
  state.currentId =
    state.openerId && state.order.includes(state.openerId)
      ? state.openerId
      : [...state.order].sort((x, y) => sum(y) - sum(x))[0];
  state.phase = "turn";
  state.stage = "await";
}

function replaceCell(state: SkyjoState, grid: Cell[], index: number, card: number) {
  const cell = grid[index];
  state.discard.push(cell.value); // old card to discard (revealed)
  cell.value = card;
  cell.up = true;
}

function clearColumns(grid: Cell[]) {
  for (let col = 0; col < COLS; col++) {
    const idx = [col, col + COLS, col + 2 * COLS];
    const cells = idx.map((i) => grid[i]);
    if (cells.every((c) => !c.gone && c.up) && cells[0].value === cells[1].value && cells[1].value === cells[2].value) {
      for (const c of cells) c.gone = true;
    }
  }
}

const isComplete = (grid: Cell[]) => live(grid).every((c) => c.up);

function resolveTurn(state: SkyjoState, pid: string) {
  clearColumns(state.grids[pid]);
  if (state.closerId === null && isComplete(state.grids[pid])) state.closerId = pid;

  // Closing lap: once someone has shut the round, each player who finishes their
  // final turn flips their whole grid face-up (revealed progressively, so the
  // table fills in one player at a time instead of all at once at the end).
  if (state.closerId !== null) {
    reveal(state.grids[pid]);
  }
  passTurn(state, state.order.indexOf(pid) + 1);
}

/** Turn a whole grid face-up. Columns completed by the reveal still clear. */
function reveal(grid: Cell[]) {
  for (const c of grid) if (!c.gone) c.up = true;
  clearColumns(grid);
}

/** Hand the turn to the first seat from `from` that still has one to play. On the
 *  closing lap a fully revealed grid means that player is finished, which stays
 *  true even if the closer has left the table. */
function passTurn(state: SkyjoState, from: number) {
  state.stage = "await";
  for (let k = 0; k < state.order.length; k++) {
    const id = state.order[(from + k) % state.order.length];
    if (state.closerId !== null && isComplete(state.grids[id])) continue;
    state.currentId = id;
    return;
  }
  endRound(state);
}

function endRound(state: SkyjoState) {
  // Reveal everything and tally.
  const raw: Record<string, number> = {};
  for (const id of state.order) {
    const grid = state.grids[id];
    reveal(grid);
    raw[id] = live(grid).reduce((s, c) => s + c.value, 0);
  }
  // Closer penalty: doubled unless strictly the lowest. Only a positive score
  // doubles, otherwise the "penalty" would reward a negative grid.
  const scores = { ...raw };
  if (state.closerId && raw[state.closerId] > 0 && state.order.length > 1) {
    const closerScore = raw[state.closerId];
    const strictlyLowest = state.order
      .filter((id) => id !== state.closerId)
      .every((id) => closerScore < raw[id]);
    if (!strictlyLowest) scores[state.closerId] = closerScore * 2;
  }
  state.finalScores = scores;
  state.held = null;
  state.phase = "done";
  if (bankRound(state.match, state.order, scores)) endGame(state);
}

function endGame(state: SkyjoState) {
  state.over = true;
  state.winnerIds = lowest(state.order, state.match.totals);
  state.winnerId = state.winnerIds[0] ?? null;
}

function skyjoView(state: SkyjoState): SkyjoView {
  const players: SkyjoPlayerPublic[] = state.order.map((id) => {
    const grid = state.grids[id];
    const cells: SkyjoCell[] = grid.map((c) =>
      c.gone ? null : { up: c.up, value: c.up ? c.value : null }
    );
    const score = grid.filter((c) => !c.gone && c.up).reduce((s, c) => s + c.value, 0);
    return { id, grid: cells, score, complete: isComplete(grid) };
  });
  return {
    kind: "skyjo",
    phase: state.phase,
    players,
    currentId: state.currentId,
    stage: state.stage,
    held: state.held,
    discardTop: state.discard.length ? state.discard[state.discard.length - 1] : null,
    deckCount: state.deck.length,
    closerId: state.closerId,
    finalScores: state.finalScores ?? undefined,
    over: state.over,
    winnerId: state.winnerId,
    winnerIds: state.winnerIds,
    match: state.match,
  };
}
