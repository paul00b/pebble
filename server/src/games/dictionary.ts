// Word dictionaries + syllable pools for Bomb Party.
//
// Two tiers per language, both prebuilt by server/data/build.mjs:
//  - every accepted word (hundreds of thousands): "is this a word?" is generous;
//  - the everyday words (~20k): syllables and example words only come from
//    those, so a prompt is never solvable only with Scrabble rarities.
//
// The big list stays a sorted buffer searched by bisection rather than a Set:
// about ten times less memory, and it loads in a few dozen milliseconds.
// Everything is compared folded to plain a-z, so nobody has to type accents.

import { readFileSync } from "node:fs";
import { brotliDecompressSync } from "node:zlib";
import type { Language } from "../../../shared/src/games.js";
import { BOMB_MIN_WORD_LENGTH } from "../../../shared/src/settings.js";
import { extraWords } from "./extra-words.js";

/** Lowercase, unfold ligatures (cœur → coeur), strip accents, keep only a-z. */
export function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/ß/g, "ss")
    .replace(/ø/g, "o")
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[^a-z]/g, "");
}

interface CommonWord {
  /** Real spelling, for display. */
  text: string;
  key: string;
}

interface Lang {
  /** Accepted words, a-z, sorted, newline-separated. */
  words: Buffer;
  extras: Set<string>;
  /** Everyday words, most frequent first. */
  common: CommonWord[];
  /** Per 2-3 letter syllable: how many everyday words contain it. */
  counts: Map<string, number>;
  /** Eligible-syllable pools, lazily built + cached per rarity threshold. */
  pools: Map<number, string[]>;
}

const cache = new Map<Language, Lang>();
const DATA = new URL("../../data/", import.meta.url);
const NEWLINE = 10;

/** Hard floor on the syllable pool - never let a custom threshold starve it. */
const MIN_POOL = 60;

const unpack = (name: string): Buffer => brotliDecompressSync(readFileSync(new URL(name, DATA)));

function build(language: Language): Lang {
  const common = unpack(`${language}-common.txt.br`)
    .toString("utf8")
    .trimEnd()
    .split("\n")
    .map((text) => ({ text, key: normalize(text) }));

  const counts = new Map<string, number>();
  for (const { key } of common) {
    const seen = new Set<string>();
    for (let len = 2; len <= 3; len++) {
      for (let i = 0; i + len <= key.length; i++) seen.add(key.slice(i, i + len));
    }
    for (const s of seen) counts.set(s, (counts.get(s) ?? 0) + 1);
  }

  return {
    words: unpack(`${language}.txt.br`),
    extras: new Set(extraWords(language).map(normalize)),
    common,
    counts,
    pools: new Map(),
  };
}

function get(language: Language): Lang {
  let lang = cache.get(language);
  if (!lang) {
    const t0 = Date.now();
    lang = build(language);
    cache.set(language, lang);
    console.log(
      `  📖 dictionary[${language}] ready: ${(lang.words.length / 1e6).toFixed(1)} MB of words, ` +
        `${lang.common.length} everyday (${Date.now() - t0}ms)`
    );
  }
  return lang;
}

/** Load a language's dictionary ahead of its first lookup. */
export function preload(language: Language): void {
  get(language);
}

/** Bisect the sorted buffer for an exact line. */
function inBuffer(words: Buffer, key: string): boolean {
  let lo = 0;
  let hi = words.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const start = mid === 0 ? 0 : words.lastIndexOf(NEWLINE, mid - 1) + 1;
    const end = words.indexOf(NEWLINE, start);
    let i = 0;
    while (i < key.length && start + i < end && words[start + i] === key.charCodeAt(i)) i++;
    if (i === key.length && start + i === end) return true;
    // At the first difference a missing letter sorts first ("cha" < "chat").
    const wordChar = start + i < end ? words[start + i] : 0;
    const keyChar = i < key.length ? key.charCodeAt(i) : 0;
    if (wordChar < keyChar) lo = end + 1;
    else hi = start;
  }
  return false;
}

/** Is `word` in the dictionary, whatever its accents, case or hyphens? */
export function isKnownWord(language: Language, word: string): boolean {
  const key = normalize(word);
  const lang = get(language);
  return key.length >= BOMB_MIN_WORD_LENGTH && (lang.extras.has(key) || inBuffer(lang.words, key));
}

/* ── Syllables ───────────────────────────────────────────────────────────── */

/** The syllable pool at a given rarity threshold (built once, then cached). A
 *  threshold yielding too few syllables is relaxed so a round always has fuel. */
function pool(language: Language, minWords: number): string[] {
  const lang = get(language);
  const cached = lang.pools.get(minWords);
  if (cached) return cached;

  let threshold = minWords;
  let prompts: string[] = [];
  while (threshold > 1) {
    prompts = [];
    for (const [s, c] of lang.counts) if (c >= threshold) prompts.push(s);
    if (prompts.length >= MIN_POOL) break;
    threshold = Math.floor(threshold / 2); // too rare - loosen and retry
  }
  lang.pools.set(minWords, prompts);
  return prompts;
}

/** Random syllable found in at least `minWords` everyday words (lower = harder),
 *  steering clear of the ones in `avoid` (uppercase, as returned here). */
export function randomPrompt(
  language: Language,
  minWords: number,
  avoid: readonly string[] = []
): string {
  const prompts = pool(language, minWords);
  let pick = "";
  // Pools hold at least MIN_POOL entries, so a handful of draws always gets out
  // of the short recent list; if not, a repeat is harmless.
  for (let i = 0; i < 20; i++) {
    pick = prompts[Math.floor(Math.random() * prompts.length)].toUpperCase();
    if (!avoid.includes(pick)) break;
  }
  return pick;
}

/** Up to `count` everyday words containing `prompt` that nobody played yet:
 *  what the player could have said. Favors the best-known ones. */
export function exampleWords(
  language: Language,
  prompt: string,
  used: ReadonlySet<string>,
  count: number
): string[] {
  const p = normalize(prompt);
  const candidates: string[] = [];
  const inflections: string[] = []; // fallback only: "enlever" is enough, skip "enlevez"
  const stems = new Set<string>();
  for (const { text, key } of get(language).common) {
    // A word that is barely more than the syllable makes a dull example.
    if (key.length < p.length + 2 || !key.includes(p) || used.has(key)) continue;
    const stem = key.slice(0, 4);
    (stems.has(stem) ? inflections : candidates).push(text);
    stems.add(stem);
    if (candidates.length === 12) break;
  }
  if (candidates.length < count) candidates.push(...inflections.slice(0, count));
  const picked: string[] = [];
  while (picked.length < count && candidates.length > 0) {
    picked.push(candidates.splice(Math.floor(Math.random() * candidates.length), 1)[0]);
  }
  return picked;
}

/* ── Judging an attempt ──────────────────────────────────────────────────── */

export type Verdict =
  | { ok: true; key: string }
  | { ok: false; reason: "short" | "syllable" | "unknown" | "otherLanguage" };

const APOSTROPHES = /[‘’ʼ´`′]/g;
const HYPHENS = /[‐‑–—]/g;

/** The readings of what was typed, most literal first. "l'arbre", "excusez-moi",
 *  "ex-femme" or "dog's" aren't dictionary entries, but the word inside is. */
function readings(language: Language, raw: string): string[] {
  const text = raw.trim().toLowerCase().replace(APOSTROPHES, "'").replace(HYPHENS, "-");
  const out = [text];
  if (language === "fr") {
    const bare = text.replace(/^(?:[cdjlmnst]|qu|jusqu|lorsqu|puisqu)'/, "");
    const clitics =
      /-(?:t-)?(?:moi|toi|lui|le|la|les|nous|vous|leur|y|en|ci|là|ce|je|tu|il|elle|on|ils|elles)$/;
    out.push(bare, bare.replace(clitics, ""), bare.replace(clitics, "").replace(clitics, ""));
  } else {
    out.push(text.replace(/'s?$/, ""), text.replace(/in'$/, "ing"));
  }
  out.push(...out.map((r) => r.replace(/^ex-/, "")));
  return [...new Set(out.map(normalize))];
}

/** Does `raw` count as a real word containing `prompt`? If not, why not. */
export function judgeWord(language: Language, raw: string, prompt: string): Verdict {
  const keys = readings(language, raw);
  const p = normalize(prompt);
  if (keys[0].length < BOMB_MIN_WORD_LENGTH) return { ok: false, reason: "short" };
  if (!keys[0].includes(p)) return { ok: false, reason: "syllable" };

  const known = keys.filter((k) => isKnownWord(language, k));
  const key = known.find((k) => k.includes(p));
  if (key) return { ok: true, key };
  // The syllable only sits in the "l'" or "-moi" part, not in the word itself.
  if (known.length > 0) return { ok: false, reason: "syllable" };
  const other: Language = language === "fr" ? "en" : "fr";
  if (isKnownWord(other, keys[0])) return { ok: false, reason: "otherLanguage" };
  return { ok: false, reason: "unknown" };
}

/* ── Refused words ───────────────────────────────────────────────────────── */
// Words turned down as "not in the dictionary" are tallied and printed to the
// server log now and then, so real ones can be added to extra-words.ts. Only
// the words and how often: no player, no room, nothing written to disk.

const REPORT_EVERY_MS = 30 * 60_000;
const MAX_TRACKED = 1_000;
const refused = new Map<string, number>();
let reportTimer: NodeJS.Timeout | null = null;

export function noteRefusedWord(language: Language, raw: string): void {
  const key = `${language}:${normalize(raw).slice(0, 30)}`;
  if (!refused.has(key) && refused.size >= MAX_TRACKED) return;
  refused.set(key, (refused.get(key) ?? 0) + 1);
  if (reportTimer) return;
  reportTimer = setTimeout(reportRefusedWords, REPORT_EVERY_MS);
  reportTimer.unref();
}

/** Print the tally, most refused first, and start over. */
export function reportRefusedWords(): void {
  if (reportTimer) clearTimeout(reportTimer);
  reportTimer = null;
  if (refused.size === 0) return;
  const top = [...refused].sort((a, b) => b[1] - a[1]).slice(0, 60);
  refused.clear();
  console.log(`  📕 Bomb Party, refused words: ${top.map(([w, n]) => `${w} x${n}`).join(", ")}`);
}
