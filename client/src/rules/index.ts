import type { GameId } from "@shared";
import type { GameRules, LocalizedRules } from "./types";

// Every file in this folder named after a game id is picked up automatically.
const modules = import.meta.glob<{ default: LocalizedRules }>("./*.ts", { eager: true });

export function rulesFor(id: GameId, locale: "fr" | "en"): GameRules | null {
  return modules[`./${id}.ts`]?.default?.[locale] ?? null;
}

export type { GameRules, LocalizedRules, RuleRef, RuleStep } from "./types";
