// Codenames - two teams race to contact all their agents. Each team's spymaster
// (who alone sees the key) gives a one-word clue + a number; their operatives
// guess words on the 5×5 grid. Hit the assassin and you lose instantly.

import type { Player } from "../../../shared/src/types.js";
import type {
  CodenamesAction,
  CodenamesCardColor,
  CodenamesEvent,
  CodenamesMember,
  CodenamesTeam,
  CodenamesView,
  DrawOp,
  GameAction,
} from "../../../shared/src/games.js";
import type { ActionContext, GameEngine, InitOptions } from "./engine.js";
import { pickCodenamesWords } from "./codenamesWords.js";
import { fold } from "./text.js";

const other = (t: CodenamesTeam): CodenamesTeam => (t === "red" ? "blue" : "red");

/** After this long without a clue or a flipped card, the other team or the host
 *  may skip the turn: one player away from their phone can't freeze the game. */
const SKIP_AFTER_MS = 120_000;

/** Cap on the shared waiting-room whiteboard's stored strokes. */
const MAX_OPS = 6000;

interface CNState {
  phase: "setup" | "clue" | "guess" | "over";
  words: string[];
  key: CodenamesCardColor[];
  revealed: (CodenamesCardColor | null)[];
  members: Record<string, { team: CodenamesTeam | null; role: "spymaster" | "operative" }>;
  order: string[];
  turnTeam: CodenamesTeam;
  clue: { word: string; count: number } | null;
  guessesLeft: number;
  /** Operative votes this turn: playerId → card index. Cleared each reveal/turn. */
  votes: Record<string, number>;
  remaining: { red: number; blue: number };
  winner: CodenamesTeam | null;
  endReason: "swept" | "assassin" | "forfeit" | null;
  clueLog: { team: CodenamesTeam; word: string; count: number }[];
  /** Why the last clue was refused; cleared by the next accepted one. */
  clueError: "empty" | "onBoard" | null;
  last: CodenamesEvent | null;
  /** When the current step (clue or guess) last moved, epoch ms. */
  movedAt: number;
  /** Shared whiteboard strokes - a place for the waiting team to doodle while
   *  the other team plays. Purely cosmetic; never affects the game. */
  ops: DrawOp[];
}

/** Who's allowed to draw on the waiting-room whiteboard: anyone with a team,
 *  except the team currently taking its turn (they're busy playing). Before the
 *  game kicks off (setup) everyone may doodle. */
function mayDraw(state: CNState, pid: string): boolean {
  const me = state.members[pid];
  if (!me || me.team == null) return false;
  if (state.phase === "setup") return true;
  return me.team !== state.turnTeam;
}

function buildKey(startTeam: CodenamesTeam): CodenamesCardColor[] {
  const cells: CodenamesCardColor[] = [
    ...Array(9).fill(startTeam),
    ...Array(8).fill(other(startTeam)),
    ...Array(7).fill("neutral"),
    "assassin",
  ];
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  return cells;
}

/** Each team needs ≥1 spymaster and ≥1 operative to begin. */
function teamsReady(state: CNState): boolean {
  const has = (team: CodenamesTeam, role: "spymaster" | "operative") =>
    state.order.some((id) => state.members[id].team === team && state.members[id].role === role);
  return (
    has("red", "spymaster") && has("red", "operative") &&
    has("blue", "spymaster") && has("blue", "operative")
  );
}

const teamIds = (state: CNState, team: CodenamesTeam) =>
  state.order.filter((id) => state.members[id].team === team);

/** One spymaster per team: hand the role to `pid`, the previous one steps down. */
function makeSpymaster(state: CNState, pid: string) {
  const team = state.members[pid].team;
  if (team)
    for (const id of teamIds(state, team))
      if (state.members[id].role === "spymaster") state.members[id].role = "operative";
  state.members[pid].role = "spymaster";
}

const validIndex = (i: unknown): i is number =>
  typeof i === "number" && Number.isInteger(i) && i >= 0 && i < 25;

export const codenames: GameEngine<CNState> = {
  init(players: Player[], now: number, opts: InitOptions): CNState {
    const startTeam: CodenamesTeam = Math.random() < 0.5 ? "red" : "blue";
    const members: CNState["members"] = {};
    // Auto-balance starting teams so setup is fast: alternate red/blue.
    players.forEach((p, i) => {
      members[p.id] = { team: i % 2 === 0 ? "red" : "blue", role: "operative" };
    });
    // …and give each team a random spymaster, so the host can begin right away.
    // Anyone can still swap teams or take the role during setup.
    for (const team of ["red", "blue"] as const) {
      const ids = players.map((p) => p.id).filter((id) => members[id].team === team);
      if (ids.length) members[ids[Math.floor(Math.random() * ids.length)]].role = "spymaster";
    }
    const settings = (opts.settings ?? {}) as { customWords?: string[] };
    return {
      phase: "setup",
      words: pickCodenamesWords(opts.language, settings.customWords),
      key: buildKey(startTeam),
      revealed: Array(25).fill(null),
      members,
      order: players.map((p) => p.id),
      turnTeam: startTeam,
      clue: null,
      guessesLeft: 0,
      votes: {},
      remaining: { red: startTeam === "red" ? 9 : 8, blue: startTeam === "blue" ? 9 : 8 },
      winner: null,
      endReason: null,
      clueLog: [],
      clueError: null,
      last: null,
      movedAt: now,
      ops: [],
    };
  },

  action(state, pid, action: GameAction, ctx: ActionContext): boolean {
    if (state.phase === "over") return false;
    const a = action as CodenamesAction;
    const me = state.members[pid];
    if (!me) return false;

    if (a.type === "setTeam") {
      if (state.phase !== "setup") return false;
      if (a.team !== "red" && a.team !== "blue") return false;
      if (me.team === a.team) return false;
      me.team = a.team;
      // The new team keeps its own spymaster if it has one.
      const taken = teamIds(state, a.team).some(
        (id) => id !== pid && state.members[id].role === "spymaster"
      );
      if (taken) me.role = "operative";
      return true;
    }
    if (a.type === "setRole") {
      if (state.phase !== "setup") return false;
      if (a.role === "spymaster") makeSpymaster(state, pid);
      else me.role = "operative";
      return true;
    }
    if (a.type === "begin") {
      if (state.phase !== "setup" || !ctx.isHost || !teamsReady(state)) return false;
      state.phase = "clue";
      state.movedAt = ctx.now;
      return true;
    }
    if (a.type === "skip") {
      if (state.phase !== "clue" && state.phase !== "guess") return false;
      if (me.team === state.turnTeam && !ctx.isHost) return false;
      if (ctx.now < state.movedAt + SKIP_AFTER_MS) return false;
      state.last = { type: "skip", team: state.turnTeam, by: pid };
      endTurn(state, ctx.now);
      return true;
    }
    if (a.type === "clue") {
      if (state.phase !== "clue" || me.team !== state.turnTeam || me.role !== "spymaster")
        return false;
      const word = String(a.word ?? "").trim().slice(0, 30);
      const count = Math.max(0, Math.min(9, Math.floor(Number(a.count)) || 0));
      // A clue can't be a word still face-up on the table.
      const onBoard = state.words.some(
        (w, i) => state.revealed[i] === null && fold(w) !== "" && fold(w) === fold(word)
      );
      if (!word || onBoard) {
        state.clueError = word ? "onBoard" : "empty";
        return true;
      }
      state.clueError = null;
      state.clue = { word, count };
      state.clueLog.push({ team: state.turnTeam, word, count });
      // One bonus guess, per the rules. A "0" clue means unlimited guesses: as many
      // as the team has agents left, since finding the last one wins anyway.
      state.guessesLeft = count === 0 ? state.remaining[state.turnTeam] : count + 1;
      state.votes = {};
      state.phase = "guess";
      state.movedAt = ctx.now;
      return true;
    }
    if (a.type === "vote") {
      if (state.phase !== "guess" || me.team !== state.turnTeam || me.role !== "operative")
        return false;
      if (!validIndex(a.index) || state.revealed[a.index] !== null) return false;
      // Click the card you already voted for to retract; otherwise (re)cast.
      if (state.votes[pid] === a.index) delete state.votes[pid];
      else state.votes[pid] = a.index;
      return true;
    }
    if (a.type === "endTurn") {
      if (state.phase !== "guess" || me.team !== state.turnTeam || me.role !== "operative")
        return false;
      state.last = { type: "stop", team: state.turnTeam, by: pid };
      endTurn(state, ctx.now);
      return true;
    }
    if (a.type === "guess") {
      if (state.phase !== "guess" || me.team !== state.turnTeam || me.role !== "operative")
        return false;
      if (!validIndex(a.index) || state.revealed[a.index] !== null) return false;
      // Two steps, on purpose: propose a word, then flip it. Votes are cleared by
      // each flip, so two agents confirming at once can't flip two cards.
      if (state.votes[pid] !== a.index) return false;

      const color = state.key[a.index];
      state.revealed[a.index] = color;
      state.last = { type: "reveal", team: state.turnTeam, index: a.index, color, by: pid };
      state.movedAt = ctx.now;
      state.votes = {}; // resolved a card - clear the slate for the next vote

      if (color === "assassin") {
        state.winner = other(state.turnTeam);
        state.endReason = "assassin";
        state.phase = "over";
        return true;
      }
      if (color === "neutral") {
        endTurn(state, ctx.now);
        return true;
      }
      // A team-colored card.
      state.remaining[color] = Math.max(0, state.remaining[color] - 1);
      if (state.remaining[color] === 0) {
        state.winner = color;
        state.endReason = "swept";
        state.phase = "over";
        return true;
      }
      if (color === state.turnTeam) {
        state.guessesLeft -= 1;
        if (state.guessesLeft <= 0) endTurn(state, ctx.now);
      } else {
        // Helped the other team - turn ends immediately.
        endTurn(state, ctx.now);
      }
      return true;
    }
    return false;
  },

  tick: () => false,

  onLeave(state, pid, now): boolean {
    const gone = state.members[pid];
    if (!gone) return false;
    delete state.members[pid];
    delete state.votes[pid];
    state.order = state.order.filter((id) => id !== pid);
    if (state.order.length === 0 && state.phase !== "over") {
      state.phase = "over";
      state.winner = null;
    }
    // Mid-game, a team that lost its spymaster promotes an operative. If it can't
    // field both roles any more, the other team wins: nobody could ever move.
    if (state.phase === "clue" || state.phase === "guess") {
      const team = gone.team;
      if (team) {
        const ids = teamIds(state, team);
        if (ids.length < 2) {
          state.winner = other(team);
          state.endReason = "forfeit";
          state.phase = "over";
        } else if (!ids.some((id) => state.members[id].role === "spymaster")) {
          makeSpymaster(state, ids[0]);
          delete state.votes[ids[0]];
          state.movedAt = now;
        }
      }
    }
    return true;
  },

  isOver: (state) => state.phase === "over",

  // Waiting-room whiteboard (shared real-time draw side-channel). Only the team
  // that isn't currently playing may draw; strokes persist across turns.
  drawOps: (state) => state.ops,
  applyDrawOp(state, pid, op: DrawOp): boolean {
    if (!op || !mayDraw(state, pid)) return false;
    if (op.t === "clear") state.ops = [];
    else if (state.ops.length < MAX_OPS) state.ops.push(op);
    return true;
  },

  view: (state) => cnView(state, null),
  playerView: (state, pid) => cnView(state, pid),
};

function endTurn(state: CNState, now: number) {
  state.turnTeam = other(state.turnTeam);
  state.clue = null;
  state.guessesLeft = 0;
  state.votes = {};
  state.phase = "clue";
  state.clueError = null;
  state.movedAt = now;
}

function cnView(state: CNState, viewer: string | null): CodenamesView {
  const me = viewer ? state.members[viewer] : undefined;
  const isSpymaster = me?.role === "spymaster";
  // Once the game is over the whole table gets to see what was hiding where.
  const showKey = state.phase === "over" || (isSpymaster && state.phase !== "setup");

  const members: CodenamesMember[] = state.order.map((id) => ({
    id,
    team: state.members[id].team,
    role: state.members[id].role,
  }));

  const votes: string[][] = Array.from({ length: 25 }, () => []);
  for (const [id, idx] of Object.entries(state.votes)) {
    if (idx >= 0 && idx < 25) votes[idx].push(id);
  }
  const youVote = viewer != null && viewer in state.votes ? state.votes[viewer] : null;

  return {
    kind: "codenames",
    phase: state.phase,
    words: state.words,
    revealed: state.revealed,
    key: showKey ? state.key.slice() : Array(25).fill(null),
    members,
    turnTeam: state.turnTeam,
    clue: state.clue,
    guessesLeft: state.guessesLeft,
    remaining: state.remaining,
    youTeam: me?.team ?? null,
    youRole: me?.role ?? "operative",
    votes,
    youVote,
    winner: state.winner,
    endReason: state.endReason,
    clueLog: state.clueLog,
    clueError: isSpymaster && me?.team === state.turnTeam ? state.clueError : null,
    last: state.last,
    skipAt:
      state.phase === "clue" || state.phase === "guess" ? state.movedAt + SKIP_AFTER_MS : null,
  };
}
