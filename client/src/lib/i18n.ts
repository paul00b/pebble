// Lightweight i18n. No library: flat key→string tables per locale, plus a
// `t(key, params)` with {param} interpolation. The active locale lives in the
// store (persisted, browser-detected). This is the player's *UI* language -
// distinct from a room's *game-content* language (dictionary / categories).
//
// Strings live in ./i18n/: `core.ts` for the shell and lobby, one file per game.
// How-to-play text is structured data and lives in client/src/rules/.

import type { Locale, Strings } from "./i18n/types";
import core from "./i18n/core";
import codenames from "./i18n/codenames";
import bombparty from "./i18n/bombparty";
import petitbac from "./i18n/petitbac";
import sixquiprend from "./i18n/sixquiprend";
import skyjo from "./i18n/skyjo";
import gartic from "./i18n/gartic";
import devine9 from "./i18n/devine9";
import spyfall from "./i18n/spyfall";
import complots from "./i18n/complots";
import chateau from "./i18n/chateau";
import loveletter from "./i18n/loveletter";
import uno from "./i18n/uno";
import exploding from "./i18n/exploding";
import errors from "./i18n.errors";

export type { Locale };

export const LOCALES: Locale[] = ["en", "fr"];

const PARTS = [core, codenames, bombparty, petitbac, sixquiprend, skyjo, gartic, devine9, spyfall, complots, chateau, loveletter, uno, exploding, errors];

const TABLES: Record<Locale, Strings> = {
  en: Object.assign({}, ...PARTS.map((p) => p.en)),
  fr: Object.assign({}, ...PARTS.map((p) => p.fr)),
};

export function detectLocale(): Locale {
  if (typeof navigator !== "undefined" && navigator.language?.toLowerCase().startsWith("fr"))
    return "fr";
  return "en";
}

export function translate(
  locale: Locale,
  key: string,
  params?: Record<string, string | number>
): string {
  let s = TABLES[locale][key] ?? TABLES.en[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) s = s.replaceAll(`{${k}}`, String(v));
  }
  return s;
}
