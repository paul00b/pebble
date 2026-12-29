// Running score for games that can be played over several rounds, where the
// lowest total wins (6 Qui Prend, Skyjo). With no target it's a single round.

import type { MatchInfo } from "../../../shared/src/settings.js";

export const newMatch = (ids: string[], scoreTarget: number): MatchInfo => ({
  round: 1,
  scoreTarget,
  totals: Object.fromEntries(ids.map((id) => [id, 0])),
});

/** Bank a round's scores. True when that ends the game: single round, or
 *  someone still seated has reached the target. */
export function bankRound(match: MatchInfo, ids: string[], scores: Record<string, number>): boolean {
  for (const id of ids) match.totals[id] = (match.totals[id] ?? 0) + scores[id];
  return match.scoreTarget === 0 || ids.some((id) => match.totals[id] >= match.scoreTarget);
}

/** Everyone tied on the lowest score. */
export function lowest(ids: string[], scores: Record<string, number>): string[] {
  const best = Math.min(...ids.map((id) => scores[id] ?? 0));
  return ids.filter((id) => (scores[id] ?? 0) === best);
}
