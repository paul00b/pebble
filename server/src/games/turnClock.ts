// AFK safety net for turn-based games without a per-turn timer. Nobody can kick
// a player mid-game, so one connected-but-absent person used to freeze the table
// forever. Wrapping an engine with `withTurnClock` gives every turn a generous
// deadline; past it the server plays a harmless legal move for the absentee.

import type { GameView } from "../../../shared/src/games.js";
import type { GameEngine } from "./engine.js";

/** Time to take a turn before the server plays it. Long on purpose. */
export const TURN_MS = 90_000;
/** Shorter leash once the server already had to play for that player. */
export const AFK_TURN_MS = 20_000;
/** A round scoreboard moves on by itself after this, even if the host is away. */
export const NEXT_ROUND_MS = 25_000;

/** Fixed keys for steps that wait on something other than one player's turn. */
export const NEXT_ROUND = "*next";
export const EVERYONE = "*everyone";

export interface TurnClock {
  /** Epoch ms when the server steps in (0 = nothing to wait for). */
  deadline: number;
  /** Player id being waited on, NEXT_ROUND, EVERYONE, or null. */
  key: string | null;
  /** Players whose last turn was played by the server. */
  afk: string[];
}

interface TurnRules<S> {
  /** Who the table is waiting on right now (null when another timer runs). */
  waitingOn(state: S): string | null;
  /** Make the move for whoever `waitingOn` names. */
  autoPlay(state: S, key: string, now: number): void;
  /** Time per turn, for games that need more thinking than TURN_MS. */
  turnMs?: number;
}

export type Clocked = { clock?: TurnClock };

export function withTurnClock<S extends Clocked>(
  engine: GameEngine<S>,
  rules: TurnRules<S>
): GameEngine<S> {
  const clockOf = (s: S): TurnClock => (s.clock ??= { deadline: 0, key: null, afk: [] });

  const arm = (s: S, now: number, restart: boolean) => {
    const clock = clockOf(s);
    const key = engine.isOver(s) ? null : rules.waitingOn(s);
    if (key === clock.key && !restart) return;
    clock.key = key;
    const ms =
      key === NEXT_ROUND ? NEXT_ROUND_MS : key && clock.afk.includes(key) ? AFK_TURN_MS : rules.turnMs ?? TURN_MS;
    clock.deadline = key ? now + ms : 0;
  };

  const withDeadline = (s: S, view: GameView): GameView =>
    ({ ...view, turnDeadline: clockOf(s).deadline, afkIds: [...clockOf(s).afk] }) as GameView;

  return {
    ...engine,
    init(players, now, opts) {
      const s = engine.init(players, now, opts);
      arm(s, now, true);
      return s;
    },
    action(s, pid, action, ctx) {
      const changed = engine.action(s, pid, action, ctx);
      if (changed) {
        const clock = clockOf(s);
        const wasWaitedOn = clock.key === pid;
        clock.afk = clock.afk.filter((id) => id !== pid);
        arm(s, ctx.now, wasWaitedOn);
      }
      return changed;
    },
    tick(s, now) {
      let changed = engine.tick(s, now);
      if (changed) arm(s, now, false);
      const clock = clockOf(s);
      if (clock.key && clock.deadline > 0 && now >= clock.deadline) {
        const key = clock.key;
        if (!key.startsWith("*") && !clock.afk.includes(key)) clock.afk.push(key);
        rules.autoPlay(s, key, now);
        arm(s, now, true);
        changed = true;
      }
      return changed;
    },
    onLeave(s, pid, now) {
      const changed = engine.onLeave(s, pid, now);
      const clock = clockOf(s);
      clock.afk = clock.afk.filter((id) => id !== pid);
      if (changed) arm(s, now, false);
      return changed;
    },
    view: (s) => withDeadline(s, engine.view(s)),
    playerView: engine.playerView
      ? (s, pid) => withDeadline(s, engine.playerView!(s, pid))
      : undefined,
  };
}
