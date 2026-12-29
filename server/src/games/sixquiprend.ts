// 6 Qui Prend (6 nimmt!) - a language-free card game. Cards 1–104 each carry
// "bull head" penalties. Every turn all players secretly pick a card; cards are
// then placed left-to-right in ascending order onto four rows. Lay the 6th card
// in a row and you scoop its 5 cards (their bulls). Play a card lower than every
// row and you must take a whole row of your choice. Fewest bulls wins, after one
// round or, if the host set a target, once someone's total reaches it.

import type { Player } from "../../../shared/src/types.js";
import {
  bullHeads,
  type GameAction,
  type SixPlayerPublic,
  type SixQuiPrendAction,
  type SixQuiPrendView,
  type SixTurnEntry,
} from "../../../shared/src/games.js";
import {
  sanitizeScoreTarget,
  SIX_TARGETS,
  type MatchInfo,
  type ScoreTargetSettings,
} from "../../../shared/src/settings.js";
import type { ActionContext, GameEngine } from "./engine.js";
import { bankRound, lowest, newMatch } from "./match.js";
import { NEXT_ROUND_MS } from "./turnClock.js";

const HAND_SIZE = 10;
const ROWS = 4;
const ROW_LIMIT = 5; // a 6th card scoops the row
/** Once half the table has picked, the others get this long before the server
 *  plays a random card for them. No clock runs before that. */
const STRAGGLER_MS = 45_000;
/** Time to pick a row to take; then the cheapest one is taken. */
const TAKE_ROW_MS = 30_000;
/** Clients replay the last turn card by card before showing the round's scores. */
const REPLAY_MS = 700;

interface SixState {
  rows: number[][];
  hands: Record<string, number[]>;
  chosen: Record<string, number | null>;
  /** Bull heads taken this round. */
  bulls: Record<string, number>;
  match: MatchInfo;
  order: string[];
  /** "done" without `over` = between two rounds. */
  phase: "choosing" | "takeRow" | "done";
  /** Cards still to resolve this turn, ascending. */
  queue: { pid: string; card: number }[];
  pending: { playerId: string; card: number } | null;
  /** Everything revealed this turn, ascending. */
  turnCards: { playerId: string; card: number }[];
  /** End of the current countdown, or null when none runs. */
  deadline: number | null;
  duration: number;
  lastTurn: SixTurnEntry[];
  /** Rows snapshot captured at the start of the current resolution (for replay). */
  lastStartRows: number[][];
  turn: number;
  totalTurns: number;
  over: boolean;
  winnerId: string | null;
  winnerIds: string[];
}

function shuffled(n: number): number[] {
  const a = Array.from({ length: n }, (_, i) => i + 1);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const sumBulls = (cards: number[]) => cards.reduce((s, c) => s + bullHeads(c), 0);

/** Row whose tail is the highest value still below `card`, or -1 if none. */
function pickRow(rows: number[][], card: number): number {
  let best = -1;
  let bestTail = -1;
  rows.forEach((r, i) => {
    const tail = r[r.length - 1];
    if (tail < card && tail > bestTail) {
      bestTail = tail;
      best = i;
    }
  });
  return best;
}

export const sixQuiPrend: GameEngine<SixState> = {
  init(players: Player[], _now, opts): SixState {
    const order = players.map((p) => p.id);
    const { scoreTarget } = sanitizeScoreTarget((opts?.settings as Partial<ScoreTargetSettings>) ?? {}, SIX_TARGETS);
    return { ...deal(order), order, match: newMatch(order, scoreTarget), over: false, winnerId: null, winnerIds: [] };
  },

  action(state, playerId, action: GameAction, ctx: ActionContext): boolean {
    if (state.over) return false;
    if (action.type === "next") return ctx.isHost && nextRound(state);
    const a = action as SixQuiPrendAction;

    if (a.type === "choose") {
      if (state.phase !== "choosing") return false;
      if (!state.order.includes(playerId)) return false;
      if (!state.hands[playerId]?.includes(a.card)) return false;
      state.chosen[playerId] = a.card;
      if (state.order.every((id) => state.chosen[id] != null)) beginResolve(state, ctx.now);
      else updateStragglerClock(state, ctx.now);
      return true;
    }

    if (a.type === "unchoose") {
      // Take a tentatively-played card back into the hand - only possible while
      // still choosing (once everyone has locked in, resolution has begun).
      if (state.phase !== "choosing") return false;
      if (state.chosen[playerId] == null) return false;
      state.chosen[playerId] = null;
      updateStragglerClock(state, ctx.now);
      return true;
    }

    if (a.type === "takeRow") {
      if (state.phase !== "takeRow" || state.pending?.playerId !== playerId) return false;
      if (!state.rows[a.rowIndex]) return false;
      takeRow(state, playerId, a.rowIndex, state.pending.card);
      resolveQueue(state, ctx.now);
      return true;
    }

    return false;
  },

  tick(state, now): boolean {
    if (state.over || state.deadline == null || now < state.deadline) return false;
    if (state.phase === "done") return nextRound(state);
    if (state.phase === "takeRow" && state.pending) {
      takeRow(state, state.pending.playerId, cheapestRow(state), state.pending.card);
      resolveQueue(state, now);
      return true;
    }
    // Play a random card for whoever is still missing.
    for (const id of state.order) {
      const hand = state.hands[id];
      if (state.chosen[id] == null) state.chosen[id] = hand[Math.floor(Math.random() * hand.length)];
    }
    beginResolve(state, now);
    return true;
  },

  onLeave(state, playerId, now): boolean {
    if (state.over) return false;
    if (!state.order.includes(playerId)) return false;

    // If the player who owed a row choice leaves, auto-take the cheapest row.
    if (state.pending?.playerId === playerId)
      takeRow(state, playerId, cheapestRow(state), state.pending.card);

    state.order = state.order.filter((id) => id !== playerId);
    delete state.hands[playerId];
    delete state.chosen[playerId];
    // Their pending pick (if any) is dropped from the queue.
    state.queue = state.queue.filter((q) => q.pid !== playerId);

    // Nobody left to play against → the last one seated wins.
    if (state.order.length < 2) {
      if (state.phase !== "done") bankRound(state.match, state.order, state.bulls);
      finish(state);
      return true;
    }
    if (state.phase === "done") return true; // between rounds: nothing to resume
    if (state.phase === "takeRow") {
      // Someone else may still owe a row choice: only resume if nobody does.
      if (!state.pending) resolveQueue(state, now);
    } else if (state.order.every((id) => state.chosen[id] != null)) {
      beginResolve(state, now);
    } else {
      updateStragglerClock(state, now);
    }
    return true;
  },

  isOver: (state) => state.over,

  view: (state) => publicView(state, null),
  playerView: (state, playerId) => publicView(state, playerId),
};

/* ── internals ─────────────────────────────────────────────────────────────── */

/** Everything that starts over with each round. */
function deal(order: string[]): Omit<SixState, "order" | "match" | "over" | "winnerId" | "winnerIds"> {
  const deck = shuffled(104);
  return {
    hands: Object.fromEntries(order.map((id) => [id, deck.splice(0, HAND_SIZE).sort((a, b) => a - b)])),
    rows: Array.from({ length: ROWS }, () => [deck.pop()!]),
    chosen: Object.fromEntries(order.map((id) => [id, null])),
    bulls: Object.fromEntries(order.map((id) => [id, 0])),
    phase: "choosing",
    queue: [],
    pending: null,
    turnCards: [],
    deadline: null,
    duration: 0,
    lastTurn: [],
    lastStartRows: [],
    turn: 1,
    totalTurns: HAND_SIZE,
  };
}

function nextRound(state: SixState): boolean {
  if (state.phase !== "done" || state.over) return false;
  Object.assign(state, deal(state.order));
  state.match.round += 1;
  return true;
}

const cheapestRow = (state: SixState): number =>
  state.rows.map((r, i) => ({ i, b: sumBulls(r) })).sort((x, y) => x.b - y.b)[0].i;

/** Start the countdown once half the table has picked; drop it if picks are
 *  taken back below that. A running countdown is never extended. */
function updateStragglerClock(state: SixState, now: number) {
  const picked = state.order.filter((id) => state.chosen[id] != null).length;
  if (picked * 2 < state.order.length) state.deadline = null;
  else if (state.deadline == null) {
    state.deadline = now + STRAGGLER_MS;
    state.duration = STRAGGLER_MS;
  }
}

function beginResolve(state: SixState, now: number) {
  state.deadline = null;
  // Snapshot the table before any card lands - the client replays from here.
  state.lastStartRows = state.rows.map((r) => [...r]);
  state.queue = state.order
    .map((pid) => ({ pid, card: state.chosen[pid]! }))
    .sort((x, y) => x.card - y.card);
  state.turnCards = state.queue.map(({ pid, card }) => ({ playerId: pid, card }));
  // Remove chosen cards from hands, clear selections.
  for (const { pid, card } of state.queue) {
    state.hands[pid] = state.hands[pid].filter((c) => c !== card);
  }
  for (const id of state.order) state.chosen[id] = null;
  state.lastTurn = [];
  resolveQueue(state, now);
}

function resolveQueue(state: SixState, now: number) {
  while (state.queue.length) {
    const { pid, card } = state.queue[0];
    const target = pickRow(state.rows, card);
    if (target === -1) {
      // Lower than every row → this player must choose a row to take.
      state.queue.shift();
      state.pending = { playerId: pid, card };
      state.phase = "takeRow";
      state.deadline = now + TAKE_ROW_MS;
      state.duration = TAKE_ROW_MS;
      return;
    }
    state.queue.shift();
    const row = state.rows[target];
    if (row.length >= ROW_LIMIT) {
      const gained = sumBulls(row);
      state.bulls[pid] += gained;
      state.rows[target] = [card];
      state.lastTurn.push({ playerId: pid, card, rowIndex: target, tookRow: true, gained });
    } else {
      row.push(card);
      state.lastTurn.push({ playerId: pid, card, rowIndex: target, tookRow: false, gained: 0 });
    }
  }
  endTurn(state, now);
}

function takeRow(state: SixState, pid: string, rowIndex: number, card: number) {
  const gained = sumBulls(state.rows[rowIndex]);
  state.bulls[pid] += gained;
  state.rows[rowIndex] = [card];
  state.lastTurn.push({ playerId: pid, card, rowIndex, tookRow: true, gained });
  state.pending = null;
  state.deadline = null;
}

/** The game is over: lowest total wins (same as the round's score when single). */
function finish(state: SixState) {
  state.over = true;
  state.phase = "done";
  state.pending = null;
  state.deadline = null;
  state.winnerIds = lowest(state.order, state.match.totals);
  state.winnerId = state.winnerIds[0] ?? null;
}

function endTurn(state: SixState, now: number) {
  const empty = state.order.every((id) => (state.hands[id]?.length ?? 0) === 0);
  state.pending = null;
  if (!empty && state.turn < state.totalTurns) {
    state.turn += 1;
    state.phase = "choosing";
    return;
  }
  if (bankRound(state.match, state.order, state.bulls)) {
    finish(state);
    return;
  }
  state.phase = "done";
  state.duration = NEXT_ROUND_MS;
  state.deadline = now + NEXT_ROUND_MS + state.lastTurn.length * REPLAY_MS;
}

function publicView(state: SixState, viewer: string | null): SixQuiPrendView & { match: MatchInfo } {
  const players: SixPlayerPublic[] = state.order.map((id) => ({
    id,
    bulls: state.bulls[id] ?? 0,
    handCount: state.hands[id]?.length ?? 0,
    hasChosen: state.chosen[id] != null,
  }));
  return {
    kind: "sixquiprend",
    phase: state.phase,
    rows: state.rows,
    turn: state.turn,
    totalTurns: state.totalTurns,
    players,
    hand: viewer ? [...(state.hands[viewer] ?? [])] : [],
    youChose: viewer ? state.chosen[viewer] != null : false,
    youChoseCard: viewer ? state.chosen[viewer] ?? null : null,
    pendingPlayerId: state.pending?.playerId ?? null,
    pendingCard: state.pending?.card ?? null,
    turnCards: state.turnCards.length ? state.turnCards : undefined,
    deadline: state.deadline,
    duration: state.duration,
    lastTurn: state.lastTurn.length ? state.lastTurn : undefined,
    lastStartRows: state.lastStartRows.length ? state.lastStartRows : undefined,
    over: state.over,
    winnerId: state.winnerId,
    winnerIds: state.winnerIds,
    match: state.match,
  };
}
