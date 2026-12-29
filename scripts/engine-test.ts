// Deterministic unit tests for the game engines, driving time by hand.
import { bombParty, FUSE_GRACE_MS } from "../server/src/games/bombparty.js";
import { petitBac } from "../server/src/games/petitbac.js";
import { exampleWords, judgeWord, normalize, randomPrompt } from "../server/src/games/dictionary.js";
import { BOMB_BONUS_ALPHABET, BOMB_DIFFICULTIES } from "../shared/src/settings.js";

let pass = 0;
function ok(cond: unknown, msg: string) {
  if (!cond) {
    console.error("❌", msg);
    process.exit(1);
  }
  pass++;
  console.log("✅", msg);
}

const players = (...ids: string[]) =>
  ids.map((id) => ({ id, name: id, avatar: "🦊", color: "#fff", isHost: false, connected: true, joinedAt: 0 }));

// ── Bomb Party: dictionary ─────────────────────────────────────────────────
{
  const refusedFrom = (lang: "fr" | "en", list: string) =>
    list.split(",").map((w) => w.trim()).filter((w) => !judgeWord(lang, w, "").ok).join(", ");
  const acceptedFrom = (lang: "fr" | "en", list: string) =>
    list.split(",").map((w) => w.trim()).filter((w) => judgeWord(lang, w, "").ok).join(", ");
  const allPass = (lang: "fr" | "en", label: string, list: string) => {
    const refused = refusedFrom(lang, list);
    ok(refused === "", `dico ${lang}: ${label}${refused && ` - refused: ${refused}`}`);
  };

  ok(normalize("Cœur") === "coeur" && normalize("ex æquo") === "exaequo", "dico: ligatures are unfolded");
  allPass("fr", "ligatures either way", "cœur, coeur, sœur, soeur, œuf, œufs, bœuf, œil, nœud, œuvre, vœux, ex æquo");
  allPass("fr", "everyday words", "chat, chien, maison, école, garçon, fenêtre, été, noël, hiver, voiture, travail, bonjour, merci");
  allPass("fr", "conjugations, plurals, feminines", "mangeront, finissais, aille, soyez, chevaux, travaux, heureuse, belles, chanteuses, prises, voudriez");
  allPass("fr", "compounds, however they're typed", "porte-monnaie, porte monnaie, PORTE-MONNAIE, arc-en-ciel, arc en ciel, aujourd'hui, aujourd’hui, rendez-vous, grand-mère, week-end, pomme de terre, peut-être");
  allPass("fr", "elisions and clitics", "l'arbre, l’école, d'accord, qu'elle, j'aime, excusez-moi, donne-le-moi, allez-y, est-ce, ex-femme");
  allPass("fr", "recent words and slang", "smartphone, selfie, covid, podcast, télétravail, streamer, tiktok, wesh, meuf, relou, chelou, kiffer, bolosse, poto, crush, tuto");
  allPass("fr", "places and first names", "France, Paris, Marseille, Lyon, Espagne, États-Unis, Côte d'Ivoire, Moscou, New York, Le Havre, Julie, Thomas, Camille");
  allPass("en", "everyday words", "cat, house, running, children, mice, better, thought, colour, color, organise, organize, people, wouldn't, don't, dog's");
  allPass("en", "compounds and recent words", "ice cream, t-shirt, old-fashioned, mother-in-law, selfie, podcast, emoji, vegan, covid, livestream, goin'");
  allPass("en", "places and first names", "France, London, New York, Texas, Japan, Emily, Michael");

  const wrong = "blorptique, azertyuiop, chatte-chien-loup, manjer, mésonge, xxxxx, chat chien, la maison rouge";
  ok(acceptedFrom("fr", wrong) === "", `dico fr: made-up words are refused ${acceptedFrom("fr", wrong)}`);
  const wrongEn = "blorptic, qwertyuiop, runned, zzzzz, catdog, houze";
  ok(acceptedFrom("en", wrongEn) === "", `dico en: made-up words are refused ${acceptedFrom("en", wrongEn)}`);

  const why = (w: string, p: string, lang: "fr" | "en" = "fr") => {
    const v = judgeWord(lang, w, p);
    return v.ok ? "ok" : v.reason;
  };
  ok(why("os", "OS") === "short", "dico: under three letters → short");
  ok(why("chien", "CHA") === "syllable", "dico: real word without the syllable → syllable");
  ok(why("blorptique", "TIQ") === "unknown", "dico: not a word → unknown");
  ok(why("birthday", "DAY") === "otherLanguage", "dico: English word in a French room → otherLanguage");
  ok(why("boulangerie", "RIE", "en") === "otherLanguage", "dico: French word in an English room → otherLanguage");
  ok(why("l'arbre", "LAR") === "syllable", "dico: the syllable must be in the word, not the elision");
  ok(why("porte-monnaie", "TEM") === "ok", "dico: a syllable may straddle a hyphen");

  for (const lang of ["fr", "en"] as const) {
    for (const { key, minWords } of BOMB_DIFFICULTIES) {
      const drawn = Array.from({ length: 300 }, () => randomPrompt(lang, minWords));
      const examples = drawn.map((p) => exampleWords(lang, p, new Set(), 3));
      ok(examples.every((e) => e.length === 3), `dico ${lang}: every ${key} syllable has 3 everyday examples`);
      ok(drawn.every((p, i) => examples[i].every((w) => judgeWord(lang, w, p).ok)),
        `dico ${lang}: ${key} examples would all have been accepted`);
    }
  }
}

// ── Bomb Party: engine ─────────────────────────────────────────────────────
{
  const at = (now: number) => ({ now, isHost: false });
  const submit = (s: any, id: string, word: string, now: number) =>
    bombParty.action(s, id, { type: "submit", word }, at(now));
  /** An everyday word that solves the current syllable and is still free. */
  const answer = (s: any): string => exampleWords(s.language, s.prompt, s.used, 1)[0];
  const blow = (s: any) => bombParty.tick(s, s.deadline + FUSE_GRACE_MS);
  const start = (ids: string[], settings = {}, now = 0): any =>
    bombParty.init(players(...ids), now, { language: "fr", settings });

  const s = start(["a", "b", "c"], {}, 1000);
  ok(s.current === "a" && s.order.length === 3, "bomb: starts with the first seat, 3 in order");
  ok(s.lives.a === 2 && s.lives.b === 2, "bomb: everyone starts with 2 lives");

  ok(submit(s, "b", answer(s), 1100) === false && s.current === "a", "bomb: non-current player's submit is ignored");
  ok(bombParty.action(s, "a", { type: "submit" } as any, at(1100)) === false &&
     bombParty.action(s, "a", { type: "type", value: 3 } as any, at(1100)) === false, "bomb: malformed actions are ignored");
  ok(submit(s, "a", "  !! ", 1100) === false, "bomb: a submit without any letter is ignored");

  // Each refusal says why, and never costs the turn.
  s.prompt = "CHA";
  const refusal = (word: string) => {
    submit(s, "a", word, 1100);
    return `${s.current}:${s.lastEvent.type}:${s.lastEvent.reason}`;
  };
  ok(refusal("ch") === "a:invalid:short", "bomb: too short is flagged");
  ok(refusal("maison") === "a:invalid:syllable", "bomb: missing syllable is flagged");
  ok(refusal("chablorp") === "a:invalid:unknown", "bomb: unknown word is flagged");
  ok(refusal("chairman") === "a:invalid:otherLanguage", "bomb: other language is flagged");
  ok(s.lastEvent.syllable === "CHA" && s.lastEvent.word === "chairman", "bomb: refusal carries word + syllable");

  // Valid word: passes the bomb, with the matched span in the typed spelling.
  submit(s, "a", " Château ", 1200);
  ok(s.current === "b" && s.lastEvent.type === "valid" && s.lastEvent.word === "Château", "bomb: valid word passes the bomb a→b");
  ok(s.lastEvent.match.join() === "0,3", "bomb: valid event locates the syllable");
  s.prompt = "CHA";
  submit(s, "b", "chateau", 1250);
  ok(s.current === "b" && s.lastEvent.type === "used" && s.lastEvent.reason === "used", "bomb: reused word rejected, accents or not");
  s.prompt = "COE";
  submit(s, "b", "l’écœurement", 1260);
  ok(s.lastEvent.type === "valid" && s.lastEvent.match.join() === "3,5", "bomb: match span survives ligatures and elisions");
  s.current = "b"; s.prompt = "TEM";
  submit(s, "b", "porte-monnaie", 1300);
  ok(s.lastEvent.type === "valid" && s.lastEvent.word.slice(...s.lastEvent.match) === "te-m", "bomb: match span covers a hyphen");

  // Explosion: only after the grace delay, and a last-instant word still counts.
  const g = start(["a", "b"]);
  ok(bombParty.tick(g, g.deadline) === false, "bomb: no explosion within the latency grace");
  submit(g, "a", answer(g), g.deadline + FUSE_GRACE_MS - 1);
  ok(g.current === "b" && g.lives.a === 2, "bomb: a word landing just after the deadline is saved");
  const stuck = g.prompt;
  blow(g);
  ok(g.lives.b === 1 && g.lastEvent.type === "explode" && g.lastEvent.syllable === stuck, "bomb: explosion costs a life");
  ok(g.current === "a" && g.prompt === stuck && (bombParty.view(g) as any).syllableAge === 1, "bomb: unsolved syllable stays for the next player");
  ok(!g.missed, "bomb: examples stay hidden while the syllable is in play");
  blow(g);
  ok(g.prompt !== stuck && g.promptAge === 0, "bomb: syllable retired after syllableMaxAge explosions");
  ok(g.missed.syllable === stuck && g.missed.playerId === "a" && g.missed.examples.length === 3, "bomb: retired syllable reveals examples");

  // Solving an inherited syllable reveals examples too (minus the one played).
  const r = start(["a", "b"], { startLives: 3 });
  const hard = r.prompt;
  blow(r);
  const solved = answer(r);
  submit(r, "b", solved, r.fuseStart + 10);
  ok(r.missed?.syllable === hard && r.missed.playerId === "a" && !r.missed.examples.includes(solved), "bomb: examples come once someone solves it");

  // Fuse: identical for everyone within a lap, tighter each lap, floor kept.
  const f = start(["a", "b", "c"], { minTurnSec: 6 });
  const fuses: number[] = [];
  for (let i = 0; i < 90; i++) {
    fuses.push(f.deadline - f.fuseStart);
    submit(f, f.current, answer(f), f.fuseStart + 1000);
  }
  ok(fuses.every((v, i) => v === fuses[i - (i % 3)]), "bomb: same fuse for everyone within a lap");
  ok(fuses[3] < fuses[0] && fuses[89] < fuses[3], "bomb: fuse tightens lap after lap");
  ok(Math.min(...fuses) >= 6_000, "bomb: fuse never goes under the guaranteed minimum");
  blow(f);
  ok(f.deadline - f.fuseStart === fuses[0], "bomb: fuse relaxes after an explosion");
  ok(new Set(f.recentPrompts).size === f.recentPrompts.length, "bomb: no syllable repeated in the recent past");

  // Win condition, elimination order and end-of-game stats.
  const e = start(["x", "y", "z"], { startLives: 1 });
  submit(e, "x", answer(e), 1500);
  ok((bombParty.view(e) as any).stats === undefined, "bomb: stats stay off the wire during play");
  blow(e); blow(e);
  const end: any = bombParty.view(e);
  ok(end.over && end.winnerId === "x" && end.eliminated.join() === "y,z", "bomb: last player standing wins, eliminations in order");
  ok(end.stats.x.words === 1 && end.stats.x.longest !== "" && end.stats.x.fastestMs === 1500, "bomb: stats count words, longest and fastest");
  ok(end.stats.y.explosions === 1 && end.missed.examples.length > 0, "bomb: final explosion still reveals examples");

  // Leaving with the bomb in hand passes it on fresh.
  const l = start(["a", "b", "c"]);
  bombParty.onLeave(l, "a", 500);
  ok(l.current === "b" && l.fuseStart === 500, "bomb: holder leaving hands the bomb over with a fresh fuse");
  bombParty.onLeave(l, "c", 600);
  ok(l.over && l.winnerId === "b", "bomb: last one left wins");

  // Host-configured rules, clamped and baked in at init.
  const s3 = start(["a", "b"], { startLives: 4, maxLives: 5, minTurnSec: 8 });
  ok(s3.lives.a === 4 && s3.maxLives === 5 && s3.deadline >= 8_000, "bomb: host settings applied");
  const s4 = start(["a", "b"], { startLives: 99, maxLives: 0, minTurnSec: 0 });
  ok(s4.lives.a === 6 && s4.maxLives >= 6 && s4.deadline >= 1_000, "bomb: out-of-range settings clamped");

  // Alphabet bonus: a life, or kept for later when already at the cap.
  const s7 = start(["a", "b"]);
  s7.letters.a = new Set(BOMB_BONUS_ALPHABET);
  submit(s7, "a", answer(s7), 10);
  ok(s7.lives.a === 3 && s7.lastEvent.bonus === true && s7.letters.a.size === 0, "bomb: alphabet bonus grants a life and resets");
  s7.letters.b = new Set(BOMB_BONUS_ALPHABET); s7.lives.b = s7.maxLives;
  submit(s7, "b", answer(s7), 20);
  ok(s7.lastEvent.bonus === false && s7.letters.b.size === BOMB_BONUS_ALPHABET.length, "bomb: bonus is kept, not wasted, at max lives");
}

// ── Petit Bac ──────────────────────────────────────────────────────────────
const HOST = (now: number) => ({ now, isHost: true });
const GUEST = (now: number) => ({ now, isHost: false });
// Walk the host through every category to wrap review into reveal.
const finishReview = (st: any) => {
  for (let k = 0; k < st.categories.length; k++) petitBac.action(st, "a", { type: "next" }, HOST(0));
};

// Default-valid flow: nobody strikes anything → classic unique/shared scoring.
{
  const s: any = petitBac.init(players("a", "b"), 0, { language: "fr", settings: { minWriteSec: 0 } });
  ok(s.stage === "writing" && s.round === 1, "petitbac: opens in writing, round 1");
  const L = s.letter;
  const n = s.categories.length;

  // a: all valid answers; b: same answers (duplicates) except one blank.
  const aAns = Array.from({ length: n }, (_, i) => `${L}alpha${i}`);
  const bAns = Array.from({ length: n }, (_, i) => (i === 0 ? "" : `${L}alpha${i}`));
  petitBac.action(s, "a", { type: "submit", answers: aAns }, HOST(1));
  ok(s.stage === "writing", "petitbac: still writing after one submission");
  petitBac.action(s, "b", { type: "submit", answers: bAns }, GUEST(2));
  ok(s.stage === "review" && s.reviewIndex === 0, "petitbac: review opens once everyone submits");

  // Non-host can't step review; host walks through every category.
  ok(petitBac.action(s, "b", { type: "next" }, GUEST(3)) === false, "petitbac: non-host can't advance review");
  finishReview(s);
  ok(s.stage === "reveal", "petitbac: review wraps into reveal after the last category");

  // Category 0: a valid+unique (2), b blank (0). Others: both same → shared (1 each).
  ok(s.reveal[0][0].points === 2 && s.reveal[0][1].points === 0, "petitbac: unique=2, blank=0");
  ok(s.reveal[1][0].points === 1 && s.reveal[1][1].points === 1, "petitbac: shared answers = 1 each");
  ok(s.roundScores.a === 2 + (n - 1) * 1, "petitbac: round score sums correctly");

  // Non-host cannot advance reveal; host can.
  ok(petitBac.action(s, "b", { type: "next" }, GUEST(4)) === false, "petitbac: non-host can't advance reveal");
  petitBac.action(s, "a", { type: "next" }, HOST(5));
  ok(s.stage === "writing" && s.round === 2, "petitbac: host advances to round 2");

  // Play out remaining rounds → game ends after totalRounds.
  for (let r = 2; r <= s.totalRounds; r++) {
    const La = s.letter;
    const ans = Array.from({ length: n }, (_, i) => `${La}alpha${i}`);
    // Use a fixed, large clock so each round is past its (zero) minimum write time.
    petitBac.action(s, "a", { type: "submit", answers: ans }, HOST(1_000_000));
    petitBac.action(s, "b", { type: "submit", answers: ans }, GUEST(1_000_000));
    finishReview(s);
    petitBac.action(s, "a", { type: "next" }, HOST(1_000_000));
  }
  ok(s.over && s.stage === "done", "petitbac: game ends after final round");
}

// Manual validation: striking a word changes the score, and re-counts uniqueness.
{
  const m: any = petitBac.init(players("a", "b"), 0, { language: "fr", settings: { minWriteSec: 0 } });
  const n = m.categories.length;
  const L = m.letter;
  const aAns = Array.from({ length: n }, (_, i) => `${L}aaa${i}`); // a + b distinct everywhere
  const bAns = Array.from({ length: n }, (_, i) => `${L}bbb${i}`);
  petitBac.action(m, "a", { type: "submit", answers: aAns }, HOST(1));
  petitBac.action(m, "b", { type: "submit", answers: bAns }, GUEST(2));
  ok(m.stage === "review", "petitbac: distinct-answers game enters review");

  // Only the open category is toggleable, blanks aren't.
  ok(petitBac.action(m, "b", { type: "toggle", category: 1, playerId: "a" }, GUEST(3)) === false,
    "petitbac: can't toggle a category that isn't on screen");

  // Toggling is collaborative and reversible.
  petitBac.action(m, "b", { type: "toggle", category: 0, playerId: "a" }, GUEST(3));
  petitBac.action(m, "b", { type: "toggle", category: 0, playerId: "a" }, GUEST(3));
  petitBac.action(m, "b", { type: "toggle", category: 0, playerId: "a" }, GUEST(3)); // a struck out
  const rv: any = petitBac.view(m);
  ok(rv.review.cells.find((c: any) => c.playerId === "a").valid === false,
    "petitbac: a struck-out answer reads as invalid in the review view");

  finishReview(m);
  ok(m.reveal[0][0].points === 0, "petitbac: a struck-out word scores 0");
  ok(m.reveal[0][1].points === 2, "petitbac: the remaining distinct answer stays unique (2)");
  ok(m.reveal[1][0].points === 2 && m.reveal[1][1].points === 2, "petitbac: untouched distinct answers score 2 each");
}

// Custom categories: a valid host list (≥6) replaces the language defaults.
{
  const cats = ["Couleur", "Marque", "Sport", "Film", "Plat", "Instrument", "Capitale"];
  const c: any = petitBac.init(players("a", "b"), 0, {
    language: "fr",
    settings: { categories: cats, minWriteSec: 0 },
  });
  ok(c.categories.length === 7 && c.categories[0] === "Couleur", "petitbac: host's custom categories are used");
  const v: any = petitBac.view(c);
  ok(v.categories.length === 7, "petitbac: the view exposes the custom categories");
}

// A too-short custom list (below the minimum of 6) falls back to defaults.
{
  const c: any = petitBac.init(players("a", "b"), 0, {
    language: "en",
    settings: { categories: ["Color", "Brand"], minWriteSec: 0 },
  });
  ok(c.categories.length >= 6 && c.categories[0] === "Country",
    "petitbac: an under-minimum list falls back to the language defaults");
}

// Minimum write time: Stop / submit are refused until canStopAt, then accepted.
{
  const w: any = petitBac.init(players("a", "b"), 0, { language: "fr", settings: { minWriteSec: 30 } });
  ok(w.canStopAt === 30_000, "petitbac: canStopAt reflects the minimum write time");
  const n = w.categories.length;
  const ans = Array.from({ length: n }, (_, i) => `${w.letter}x${i}`);
  // Early Stop is rejected and doesn't end the round…
  ok(petitBac.action(w, "a", { type: "stop" }, GUEST(5_000)) === false,
    "petitbac: Stop is refused before the minimum write time");
  ok(w.stage === "writing", "petitbac: an early Stop leaves the round writing");
  // …an early submit saves partials but doesn't lock the player in.
  ok(petitBac.action(w, "a", { type: "submit", answers: ans }, GUEST(5_000)) === false,
    "petitbac: submit is refused before the minimum write time");
  ok(w.submitted.size === 0 && (w.answers.a?.length ?? 0) === n,
    "petitbac: an early submit saves partials but doesn't lock in");
  // Past the floor, a Stop ends the writing phase.
  petitBac.action(w, "a", { type: "submit", answers: ans }, GUEST(31_000));
  petitBac.action(w, "a", { type: "stop" }, GUEST(31_000));
  ok(w.stage === "review", "petitbac: Stop works once the minimum write time has elapsed");
}

console.log(`\n🎉 All ${pass} engine checks passed.`);
