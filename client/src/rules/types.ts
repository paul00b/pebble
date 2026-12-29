// Structured "how to play" content. One file per game (`<gameId>.ts`), each
// exporting `{ fr, en }`. The same data feeds the lobby and the in-game rules
// sheet, so the rules can never drift between the two.

export interface RuleStep {
  /** One emoji that pictures the step. */
  icon: string;
  /** 2-5 words, starts with a verb. */
  title: string;
  /** One or two short sentences. */
  text: string;
}

export interface RuleRef {
  icon: string;
  label: string;
  text: string;
}

export interface GameRules {
  /** The goal, in one sentence. Shown first and largest. */
  goal: string;
  /** What you actually do, in order. 3 to 5 steps. */
  steps: RuleStep[];
  /** Lookup tables players come back to mid-game: cards, roles, scoring. */
  refs?: { title: string; items: RuleRef[] }[];
  /** How the game ends and who wins. One or two sentences. */
  end: string;
  /** One piece of advice for a first game. */
  tip?: string;
}

export type LocalizedRules = Record<"fr" | "en", GameRules>;
