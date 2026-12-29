// Deterministic unit tests for Petit Bac: pacing, departures, private answers.
// (The base scoring rules are covered in engine-test.ts.)
import { petitBac } from "../server/src/games/petitbac.js";
import { fold, startsWithLetter } from "../server/src/games/text.js";
import { PB_CATEGORIES, PB_SUGGESTED_CATEGORIES, sanitizePetitBac } from "../shared/src/settings.js";

let pass = 0;
const ok = (c: unknown, m: string) => {
  if (!c) { console.error("❌", m); process.exit(1); }
  pass++; console.log("✅", m);
};

const players = (...ids: string[]) =>
  ids.map((id) => ({ id, name: id, avatar: "✏️", color: "#fff", isHost: false, connected: true, joinedAt: 0 }));
const P = (now: number) => ({ now, isHost: false });
const HOST = (now: number) => ({ now, isHost: true });

const fresh = (ids = ["a", "b"], settings: any = {}): any =>
  petitBac.init(players(...ids), 0, { language: "fr", settings: { minWriteSec: 0, ...settings } });

/** Everyone submits; answers[id] is a sparse map category → answer. */
const submitAll = (s: any, answers: Record<string, Record<number, string>>, now = 1) => {
  for (const id of [...s.players]) {
    const list = s.categories.map((_: string, i: number) => answers[id]?.[i] ?? "");
    petitBac.action(s, id, { type: "submit", answers: list }, P(now));
  }
};

// A. Text matching.
ok(fold("Œuf") === "oeuf" && fold("Éléphant") === "elephant", "pb: ligatures and accents fold");
ok(startsWithLetter("Le Mans", "M") && startsWithLetter("l'Espagne", "E") && !startsWithLetter("Paris", "M"),
  "pb: a leading article doesn't hide the letter");

// B. Categories nobody filled are skipped; an empty round goes straight to scores.
{
  const s = fresh();
  submitAll(s, { a: { 2: "x" }, b: { 4: "y" } });
  ok(s.stage === "review" && s.reviewIndex === 2, "pb: review opens on the first filled category");
  petitBac.tick(s, s.deadline);
  ok(s.reviewIndex === 4, "pb: the timer jumps over empty categories");
  petitBac.tick(s, s.deadline);
  ok(s.stage === "reveal", "pb: no more answers → scores");

  const empty = fresh();
  petitBac.tick(empty, empty.deadline);
  ok(empty.stage === "reveal", "pb: a round without a single answer skips the review");
}

// C. Everyone ready → no waiting; one ready isn't enough.
{
  const s = fresh();
  submitAll(s, { a: { 0: "x", 1: "x" }, b: {} });
  petitBac.action(s, "a", { type: "ready" }, P(2));
  ok(s.reviewIndex === 0 && (petitBac.view(s) as any).readyIds.join() === "a", "pb: one ready player waits");
  petitBac.action(s, "b", { type: "ready" }, P(3));
  ok(s.reviewIndex === 1 && s.ready.size === 0, "pb: all ready → next category, slate cleared");
}

// D. The reveal moves on by itself (absent host).
{
  const s = fresh(["a", "b"], { rounds: 2 });
  petitBac.tick(s, s.deadline);
  ok(s.stage === "reveal" && petitBac.tick(s, s.deadline - 1) === false, "pb: reveal holds until its deadline");
  const first = s.letter;
  petitBac.tick(s, s.deadline);
  ok(s.stage === "writing" && s.round === 2 && s.letter !== first, "pb: then the next round starts, new letter");
  petitBac.tick(s, s.deadline);
  petitBac.tick(s, s.deadline);
  ok(s.over && s.stage === "done", "pb: the last reveal ends the game (rounds setting honored)");
}

// E. Letters never repeat within a game.
{
  const s = fresh(["a", "b"], { rounds: 10 });
  const seen = new Set<string>([s.letter]);
  while (!s.over) {
    petitBac.tick(s, s.deadline);
    seen.add(s.letter);
  }
  ok(seen.size === 10, "pb: ten rounds, ten letters");
}

// F. Answers stay private while writing, but come back to their author.
{
  const s = fresh();
  petitBac.action(s, "a", { type: "draft", answers: ["Alaska"] }, P(5));
  ok((petitBac.playerView!(s, "a") as any).yourAnswers[0] === "Alaska", "pb: your saved answers come back");
  ok(!JSON.stringify(petitBac.playerView!(s, "b")).includes("Alaska") &&
     !JSON.stringify(petitBac.view(s)).includes("Alaska"), "pb: nobody else can read them");
}

// G. Same answer with or without an article counts as shared.
{
  const s = fresh();
  s.letter = "M";
  submitAll(s, { a: { 1: "Le Mans" }, b: { 1: "mans" } });
  petitBac.action(s, "a", { type: "next" }, HOST(2));
  ok(s.roundScores.a === 1 && s.roundScores.b === 1, "pb: 'Le Mans' and 'mans' are the same answer");
}

// H. Departures.
{
  const s = fresh(["a", "b", "c", "d"]);
  s.letter = "M";
  submitAll(s, { a: { 0: "Mali" }, b: { 0: "Malte" }, c: { 0: "Maroc" }, d: { 0: "Mexique" } });
  petitBac.action(s, "d", { type: "toggle", category: 0, playerId: "a" }, P(2));
  petitBac.action(s, "b", { type: "ready" }, P(2));
  petitBac.action(s, "a", { type: "ready" }, P(2));
  petitBac.action(s, "c", { type: "ready" }, P(2));
  petitBac.onLeave(s, "d", 3);
  ok(s.stage === "reveal" && s.reveal[0][0].points === 2, "pb: the last hold-out leaving moves on, their votes go too");
  ok(!("d" in (petitBac.view(s) as any).scores), "pb: a leaver drops out of the scoreboard");
  petitBac.onLeave(s, "c", 4);
  petitBac.onLeave(s, "b", 5);
  ok(s.over && s.stage === "done", "pb: a lone player isn't left writing against nobody");
}

// I. Long lists get more time; junk payloads don't crash.
{
  const long = fresh(["a", "b"], { categories: Array.from({ length: 12 }, (_, i) => `Cat ${i}`) });
  ok(long.deadline > fresh().deadline, "pb: long category lists get extra writing time");
  const s = fresh();
  petitBac.action(s, "a", { type: "submit" } as any, P(1));
  petitBac.action(s, "ghost", { type: "stop" }, P(1));
  ok(s.stage === "writing", "pb: malformed or foreign actions are harmless");
  ok(sanitizePetitBac({ rounds: 99 }).rounds === 10 && sanitizePetitBac({}).rounds === 4, "pb: rounds are clamped");
}

// K. Wrong first letter: refused at once, a majority can save it.
{
  const s = fresh(["a", "b", "c"]);
  s.letter = "M";
  submitAll(s, { a: { 0: "Paris" }, b: { 0: "Metz" }, c: { 0: "Metz" } });
  const cell = (id: string) => (petitBac.view(s) as any).review.cells.find((c: any) => c.playerId === id);
  const vote = (who: string, target: string) => petitBac.action(s, who, { type: "toggle", category: 0, playerId: target }, P(2));
  ok(!cell("a").letterOk && !cell("a").valid && cell("a").points === 0, "pb: wrong first letter is refused by default");
  ok(vote("a", "a") === false, "pb: you can't save your own wrong-letter answer");
  vote("b", "a");
  ok(!cell("a").valid && cell("a").voterIds.join() === "b", "pb: one vote of two isn't enough, and it shows who voted");
  vote("c", "a");
  ok(cell("a").valid && cell("a").points === 2, "pb: a majority saves it");
  vote("c", "a");
  ok(!cell("a").valid, "pb: a vote can be taken back");
  petitBac.action(s, "a", { type: "next" }, HOST(3));
  ok(s.roundScores.a === 0 && s.roundScores.b === 1, "pb: the refusal reaches the score");
}

// L. The same answer from two players is judged once.
{
  const s = fresh(["a", "b", "c"]);
  s.letter = "M";
  submitAll(s, { a: { 0: "Le Machin" }, b: { 0: "machin" }, c: { 0: "Mali" } });
  petitBac.action(s, "c", { type: "toggle", category: 0, playerId: "a" }, P(2));
  petitBac.action(s, "b", { type: "toggle", category: 0, playerId: "b" }, P(2));
  const cells = (petitBac.view(s) as any).review.cells;
  ok(!cells[0].valid && !cells[1].valid && cells[0].voterIds.length === 2, "pb: votes on a shared answer add up, authors can concede");
  petitBac.action(s, "c", { type: "toggle", category: 0, playerId: "a" }, P(2));
  ok((petitBac.view(s) as any).review.cells[0].points === 1, "pb: back to a shared point");
}

// M. Everyone sees how many boxes each player filled, never what's in them.
{
  const s = fresh();
  ok(petitBac.action(s, "a", { type: "draft", answers: ["Mali", " "] }, P(1)) === true, "pb: a newly filled box is announced");
  ok(petitBac.action(s, "a", { type: "draft", answers: ["Malte", ""] }, P(2)) === false, "pb: retyping isn't");
  ok((petitBac.playerView!(s, "b") as any).filled.a === 1, "pb: the count is public");
}

// J. Suggestions fit the picker.
for (const lang of ["fr", "en"] as const) {
  const list = PB_SUGGESTED_CATEGORIES[lang];
  ok(new Set(list).size === list.length && list.every((c) => c.length <= PB_CATEGORIES.maxLen),
    `pb: ${lang} suggestions are distinct and short enough`);
}

console.log(`\n🎉 All ${pass} petit bac checks passed.`);
