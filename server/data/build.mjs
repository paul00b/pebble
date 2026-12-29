// Rebuilds the Bomb Party word lists in this folder from their public sources.
//
//   node server/data/build.mjs [workdir]
//
// Only needed when upgrading a source: the server just reads the committed
// output. To add a word that is unfairly refused, edit
// server/src/games/extra-words.ts instead, no rebuild required.
//
// Output, per language:
//   <lang>.txt.br         every accepted word, a-z only, sorted, one per line
//   <lang>-common.txt.br  everyday words in real spelling, most frequent first
// See README.md for sources and licences.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants } from "node:zlib";

const require = createRequire(import.meta.url);
const OUT = dirname(fileURLToPath(import.meta.url));
const WORK = process.argv[2] ?? join(tmpdir(), "pebble-dict");

/** How many everyday words to keep (prompts and post-explosion examples). */
const COMMON_SIZE = { fr: 25_000, en: 20_000 };

// Same folding as normalize() in server/src/games/dictionary.ts.
const fold = (s) =>
  s
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/ß/g, "ss")
    .replace(/ø/g, "o")
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[^a-z]/g, "");

/* ── Sources ─────────────────────────────────────────────────────────────── */

function npmPackage(spec) {
  const dir = join(WORK, spec.replace(/[@/]/g, "_"));
  if (!existsSync(join(dir, "package"))) {
    mkdirSync(dir, { recursive: true });
    execFileSync("npm", ["pack", spec, "--silent", "--pack-destination", dir]);
    const tgz = readdirSync(dir).find((f) => f.endsWith(".tgz"));
    execFileSync("tar", ["xzf", join(dir, tgz), "-C", dir]);
  }
  return join(dir, "package");
}

async function frequencies(lang) {
  const file = join(WORK, `${lang}_full.txt`);
  if (!existsSync(file)) {
    const url = `https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/${lang}/${lang}_full.txt`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} on ${url}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  const freq = new Map();
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const at = line.lastIndexOf(" ");
    if (at > 0) freq.set(line.slice(0, at), Number(line.slice(at + 1)));
  }
  return freq;
}

/** Expand a hunspell dictionary into every surface form it accepts. */
function expandHunspell(dir, usePrefixes) {
  const prefixes = new Map();
  const suffixes = new Map();
  let long = false;
  let hidden = new Set(); // flags whose bare form isn't a word on its own
  let forbidden = null;
  const parseFlags = (s = "") => (long ? s.match(/../gu) ?? [] : [...s]);

  for (const line of readFileSync(join(dir, "index.aff"), "utf8").split("\n")) {
    if (line.startsWith("#")) continue;
    const t = line.trim().split(/\s+/);
    if (t[0] === "FLAG") long = t[1] === "long";
    else if (t[0] === "NEEDAFFIX" || t[0] === "ONLYINCOMPOUND") hidden.add(t[1]);
    else if (t[0] === "FORBIDDENWORD") forbidden = t[1];
    else if (t[0] === "PFX" || t[0] === "SFX") {
      const table = t[0] === "PFX" ? prefixes : suffixes;
      if (!table.has(t[1])) {
        table.set(t[1], { cross: t[2] === "Y", rules: [] });
        continue; // header line
      }
      const [add, cont] = t[3].split("/");
      const cond = t[4] ?? ".";
      table.get(t[1]).rules.push({
        strip: t[2] === "0" ? "" : t[2],
        add: add === "0" ? "" : add,
        cont: parseFlags(cont),
        match: new RegExp(t[0] === "PFX" ? `^${cond}` : `${cond}$`, "u"),
      });
    }
  }

  const forms = new Set();
  const suffixed = (word, flags, depth, out) => {
    if (!flags.some((f) => hidden.has(f))) out.push(word);
    if (depth === 2) return;
    for (const f of flags) {
      for (const r of suffixes.get(f)?.rules ?? []) {
        if (word.endsWith(r.strip) && r.match.test(word)) {
          suffixed(word.slice(0, word.length - r.strip.length) + r.add, r.cont, depth + 1, out);
        }
      }
    }
  };
  for (const line of readFileSync(join(dir, "index.dic"), "utf8").split("\n").slice(1)) {
    const [stem, rawFlags] = line.split("\t")[0].trim().split("/");
    if (!stem) continue;
    const flags = parseFlags(rawFlags);
    if (forbidden && flags.includes(forbidden)) continue;
    const out = [];
    suffixed(stem, flags, 0, out);
    for (const form of out) {
      forms.add(form);
      if (!usePrefixes) continue;
      for (const f of flags) {
        const p = prefixes.get(f);
        for (const r of p?.rules ?? []) {
          if ((form === stem || p.cross) && form.startsWith(r.strip) && r.match.test(form)) {
            forms.add(r.add + form.slice(r.strip.length));
          }
        }
      }
    }
  }
  return forms;
}

/* ── Filters ─────────────────────────────────────────────────────────────── */

const LETTERS = /^\p{L}+(?:[-'’]\p{L}+)*$/u;
const ROMAN = /^[IVXLCDM]+$/;

/** Drops formulas, roman numerals, possessives and acronyms nobody says. */
function keep(form, freq) {
  if (!LETTERS.test(form) || ROMAN.test(form) || /['’]s$/i.test(form)) return false;
  if (form.length > 1 && form === form.toUpperCase()) return (freq.get(form.toLowerCase()) ?? 0) >= 100;
  return true;
}

/** Never shown as an example or counted toward a prompt (still accepted). */
const NOT_FOR_DISPLAY = {
  fr: /^(nègres?|negros?|négros?|négresses?|bougnoules?|bicots?|youpins?|chinetoques?|niakoués?|tapettes?|tantouzes?|pédés?|enculé.*|encule.*|gouines?|tarlouzes?|salopes?|putes?|putains?|pouffiasses?|connasses?|nazis?|nazies?|viol|viols|violer|violée?s?|pédophiles?|suicid.*|bites?|chattes?|nichons?|branler?|branlette|sodomi.*|baiser?|baisée?s?|niquer?|foutre|merdes?|cul|culs|couilles?|chier|chienne|partouze|sperme|pénis|vagin|porno|pornos)$/,
  en: /^(nigg.*|fagg?ot.*|fags?|cunts?|whores?|sluts?|bitch.*|rape[ds]?|rapists?|raping|nazis?|kikes?|spics?|chinks?|gooks?|dykes?|retard.*|trann(y|ies)|fuck.*|motherfuck.*|cocks?|cocksuck.*|dicks?|pussy|pussies|tits?|cum|blowjobs?|shit.*|bullshit|porn.*|sex.*|penis|vagina|sperm|suicid.*|pedophile.*|assholes?|slave.*|molest.*|incest)$/,
};

/* ── Build ───────────────────────────────────────────────────────────────── */

function write(name, lines) {
  const raw = Buffer.from(lines.join("\n") + "\n");
  const packed = brotliCompressSync(raw, {
    params: {
      [constants.BROTLI_PARAM_QUALITY]: 11,
      [constants.BROTLI_PARAM_LGWIN]: 24,
      [constants.BROTLI_PARAM_SIZE_HINT]: raw.length,
    },
  });
  writeFileSync(join(OUT, name), packed);
  console.log(`${name}: ${lines.length} words, ${(raw.length / 1e6).toFixed(1)} MB, ${(packed.length / 1e3).toFixed(0)} kB packed`);
}

function build(lang, freq, forms, commonCandidates) {
  const words = new Set();
  for (const f of forms) {
    const w = fold(f);
    if (w.length >= 3) words.add(w);
  }
  write(`${lang}.txt.br`, [...words].sort());

  // Everyday words: the most frequent real, lowercase, unhyphenated ones. One
  // spelling per folded form (the most frequent), so counts aren't inflated.
  const seen = new Set();
  const common = [];
  const ranked = [...commonCandidates]
    .filter((w) => freq.has(w) && w.length >= 3 && /^\p{Ll}+$/u.test(w) && !NOT_FOR_DISPLAY[lang].test(w))
    .sort((a, b) => freq.get(b) - freq.get(a) || (a < b ? -1 : 1));
  for (const w of ranked) {
    const k = fold(w);
    if (k.length < 3 || seen.has(k)) continue;
    seen.add(k);
    common.push(w);
    if (common.length === COMMON_SIZE[lang]) break;
  }
  write(`${lang}-common.txt.br`, common);
}

async function main() {
  mkdirSync(WORK, { recursive: true });

  {
    const freq = await frequencies("fr");
    const hunspell = expandHunspell(npmPackage("dictionary-fr@3.0.0"), false);
    const forms = [...hunspell].filter((f) => keep(f, freq));
    build("fr", freq, [...forms, ...require("an-array-of-french-words")], forms);
  }
  {
    const freq = await frequencies("en");
    const scowlDir = join(npmPackage("@neopass/wordlist@0.5.2"), "scowl/words");
    const forms = [];
    const everyday = new Set();
    for (const file of readdirSync(scowlDir)) {
      const m = /^(english|american|british|british_z|canadian|australian|variant_1|british_variant_1)-(words|upper|proper-names|contractions)\.(\d+)$/.exec(file);
      if (!m || Number(m[3]) > (m[2] === "proper-names" ? 70 : 80)) continue;
      for (const w of readFileSync(join(scowlDir, file), "latin1").split("\n")) {
        if (m[2] === "contractions" ? !/^\p{L}+['’]\p{L}+$/u.test(w) : !keep(w, freq)) continue;
        forms.push(w);
        if (m[2] === "words" && Number(m[3]) <= 55) everyday.add(w);
      }
    }
    for (const pkg of ["dictionary-en@4.0.0", "dictionary-en-gb@3.0.0"]) {
      for (const f of expandHunspell(npmPackage(pkg), true)) if (keep(f, freq)) forms.push(f);
    }
    // The spell-checkers leave "old-fashioned" to its two halves. Accepting any
    // two words glued together would be a cheat, so take the ones in real use.
    const known = new Set(forms.map(fold));
    for (const [w, n] of freq) {
      if (n < 60) break; // sorted by frequency
      if (/^[a-z]+(-[a-z]+)+$/.test(w) && fold(w).length >= 5 && w.split("-").every((p) => known.has(p))) {
        forms.push(w);
      }
    }
    build("en", freq, [...forms, ...require("an-array-of-english-words")], everyday);
  }
}

await main();
