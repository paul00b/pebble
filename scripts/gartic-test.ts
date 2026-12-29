// Deterministic unit tests for Gartic, with a controlled secret word.
import { gartic as engine } from "../server/src/games/gartic.js";
import { garticBank } from "../server/src/games/garticWords.js";

const gartic: any = engine;

let pass = 0;
const ok = (c: unknown, m: string) => {
  if (!c) { console.error("❌", m); process.exit(1); }
  pass++; console.log("✅", m);
};

const players = (...ids: string[]) =>
  ids.map((id) => ({ id, name: id, avatar: "🎨", color: "#fff", isHost: false, connected: true, joinedAt: 0 }));

// Advance past the choosing phase into drawing, then pin the secret word so
// guessing is deterministic.
function fresh(ids: string[]): any {
  const s = gartic.init(players(...ids), 0, { language: "en", settings: { laps: 1 } });
  gartic.action(s, s.order[0], { type: "choose", index: 0 }, { now: 0, isHost: false });
  s.word = "apple";
  s.hintOrder = []; // no letter hints unless a test asks for them
  return s;
}

// 1. Setup: the first player picks a word from two options (one always easy).
{
  const s = gartic.init(players("a", "b", "c"), 0, { language: "en", settings: { laps: 1 } });
  ok(s.phase === "choosing" && s.drawerIndex === 0, "gartic: starts in the choosing phase for the first drawer");
  ok(s.choices.length === 2, "gartic: the drawer is offered two words");
  ok(s.choices.some((c: any) => c.difficulty === "easy"), "gartic: at least one option is easy");
  ok(s.totalRounds === 3, "gartic: one lap = one round per player");
  ok(s.scores.a === 0 && s.scores.b === 0, "gartic: everyone starts at zero");

  ok(gartic.action(s, "b", { type: "choose", index: 0 }, { now: 0, isHost: false }) === false,
    "gartic: non-drawers cannot choose the word");
  const chosen = s.choices[1].word;
  gartic.action(s, "a", { type: "choose", index: 1 }, { now: 0, isHost: false });
  ok(s.phase === "drawing" && s.word === chosen, "gartic: choosing a word starts the drawing phase");
}

// 1b. Failing to pick within the 15s window passes the turn to the next drawer.
{
  const s = gartic.init(players("a", "b"), 0, { language: "en", settings: { laps: 1 } });
  ok(s.phase === "choosing", "gartic: a new turn opens in the choosing phase");
  ok(gartic.tick(s, s.deadline - 1) === false, "gartic: no skip before the choose deadline");
  gartic.tick(s, s.deadline);
  ok(s.phase === "choosing" && s.drawerIndex === 1 && s.round === 2,
    "gartic: missing the pick window passes to the next drawer");
}

// 2. The drawer cannot guess; a correct guess scores guesser + drawer bonus.
{
  const s = fresh(["a", "b", "c"]);
  ok(gartic.action(s, "a", { type: "guess", text: "apple" }, { now: 0, isHost: false }) === false,
    "gartic: the drawer cannot guess");
  gartic.action(s, "b", { type: "guess", text: "Apple" }, { now: 0, isHost: false });
  ok(s.guessed.has("b"), "gartic: a correct guess (case-insensitive) marks the guesser");
  ok(s.scores.b > 0 && s.scores.a === 20, "gartic: guesser scores and the drawer earns the bonus");
  gartic.action(s, "c", { type: "guess", text: "apple" }, { now: 40_000, isHost: false });
  const seat = (gartic.view(s) as any).players[2];
  ok(seat.foundMs === 40_000 && seat.gained === 50, "gartic: the reveal knows how fast each player was, and their points");
}

// 3. A wrong guess records a message but no points, and doesn't mark the player.
{
  const s = fresh(["a", "b", "c"]);
  gartic.action(s, "b", { type: "guess", text: "banana" }, { now: 0, isHost: false });
  ok(!s.guessed.has("b") && s.scores.b === 0, "gartic: a wrong guess scores nothing");
  ok(s.messages.length === 1 && s.messages[0].correct === false, "gartic: the wrong guess shows in the feed");
}

// 4. When every non-drawer has it, the round ends early.
{
  const s = fresh(["a", "b", "c"]);
  gartic.action(s, "b", { type: "guess", text: "apple" }, { now: 0, isHost: false });
  ok(s.phase === "drawing", "gartic: still drawing while someone hasn't guessed");
  gartic.action(s, "c", { type: "guess", text: "apple" }, { now: 0, isHost: false });
  ok(s.phase === "reveal", "gartic: round reveals once all non-drawers have guessed");
}

// 5. The timer expiring flips drawing → reveal.
{
  const s = fresh(["a", "b"]);
  ok(gartic.tick(s, s.deadline - 1) === false, "gartic: no tick change before the deadline");
  gartic.tick(s, s.deadline);
  ok(s.phase === "reveal", "gartic: the deadline ends the drawing phase");
}

// 6. Host-only "next" rotates the drawer; the final round finishes the game.
{
  const s = fresh(["a", "b"]);
  s.phase = "reveal";
  ok(gartic.action(s, "a", { type: "next" }, { now: 0, isHost: false }) === false,
    "gartic: only the host can advance");
  gartic.action(s, "a", { type: "next" }, { now: 0, isHost: true });
  ok(s.round === 2 && s.drawerIndex === 1 && s.phase === "choosing", "gartic: next rotates the drawer into a new choice");
  s.phase = "reveal";
  s.scores.a = 100; s.scores.b = 30;
  gartic.action(s, "a", { type: "next" }, { now: 0, isHost: true });
  ok(s.over && s.phase === "done", "gartic: the last round ends the game");
  ok(s.winnerId === "a", "gartic: the top score wins");
}

// 7. Drawing ops: only the drawer, only while drawing; clear wipes the buffer.
{
  const s = fresh(["a", "b"]);
  const line: any = { t: "line", x0: 0, y0: 0, x1: 1, y1: 1, c: "#000", w: 0.01 };
  ok(gartic.applyDrawOp!(s, "b", line) === false, "gartic: non-drawers cannot draw");
  gartic.applyDrawOp!(s, "a", line);
  ok(gartic.drawOps!(s).length === 1, "gartic: the drawer's op is stored");
  gartic.applyDrawOp!(s, "a", { t: "clear" } as any);
  ok(gartic.drawOps!(s).at(-1).t === "clear", "gartic: clear is recorded");
  ok(gartic.undoDraw!(s, "b") === false, "gartic: only the drawer can undo");
  gartic.undoDraw!(s, "a");
  ok(gartic.drawOps!(s).length === 1, "gartic: undoing a clear brings the drawing back");
  for (const g of [1, 2, 2, 2]) gartic.applyDrawOp!(s, "a", { ...line, s: g });
  gartic.undoDraw!(s, "a");
  ok(gartic.drawOps!(s).length === 2 && gartic.drawOps!(s)[1].s === 1, "gartic: undo removes one whole stroke");
  for (let i = 0; i < 4000; i++) gartic.applyDrawOp!(s, "a", line);
  gartic.applyDrawOp!(s, "a", { t: "clear" } as any);
  ok(gartic.drawOps!(s).length === 1, "gartic: clearing a huge drawing frees the memory");
}

// 8. Departures keep the lap fair: nobody is skipped, nobody draws twice.
{
  const s = gartic.init(players("a", "b", "c", "d"), 0, { language: "fr", settings: { laps: 1 } });
  const drew: string[] = [];
  const play = () => {
    const d = (gartic.view(s) as any).drawerId;
    drew.push(d);
    gartic.action(s, d, { type: "choose", index: 0 }, { now: 0, isHost: false });
  };
  play();
  gartic.onLeave(s, "a", 0); // the drawer quits mid-drawing
  ok(s.phase === "reveal" && (gartic.view(s) as any).drawerId === "a", "gartic: a drawer leaving reveals the word");
  gartic.tick(s, s.deadline);
  play();
  ok(drew[1] === "b", "gartic: the player right after the leaver isn't skipped");
  gartic.tick(s, s.deadline);
  gartic.onLeave(s, "c", 0); // someone who hasn't drawn yet
  gartic.tick(s, s.deadline);
  play();
  gartic.tick(s, s.deadline);
  gartic.tick(s, s.deadline);
  ok(s.over && drew.join() === "a,b,d", "gartic: everyone left draws exactly once, then it ends");
}
{
  const s = fresh(["a", "b", "c"]);
  gartic.action(s, "b", { type: "guess", text: "apple" }, { now: 0, isHost: false });
  gartic.onLeave(s, "c", 0);
  ok(s.phase === "reveal", "gartic: the only player still searching leaves → reveal");
  gartic.onLeave(s, "a", 0);
  ok(s.over && s.winnerId === "b", "gartic: a lone player ends the game");
}

// 9. The reveal moves on by itself (absent host).
{
  const s = fresh(["a", "b"]);
  gartic.tick(s, s.deadline);
  ok(gartic.tick(s, s.deadline - 1) === false, "gartic: the reveal stays up for a moment");
  gartic.tick(s, s.deadline);
  ok(s.phase === "choosing" && s.round === 2, "gartic: then the next drawer is up");
}

// 10. Forgiving matching, and a private "close" flag.
{
  const s = fresh(["a", "b", "c"]);
  const guess = (who: string, text: string) =>
    gartic.action(s, who, { type: "guess", text }, { now: 0, isHost: false });
  s.word = "œuf";
  guess("b", "un oeuf");
  ok(s.guessed.has("b"), "gartic: 'un oeuf' finds 'œuf'");
  s.word = "avoir le cafard";
  guess("c", "le cafard");
  const mine: any = gartic.playerView!(s, "c");
  const theirs: any = gartic.playerView!(s, "b");
  ok(!s.guessed.has("c") && mine.messages.at(-1).close === true, "gartic: a near miss is flagged to its author");
  ok(theirs.messages.at(-1).close === undefined, "gartic: …and only to its author");
  ok(mine.wordMasked && !mine.word.includes("a"), "gartic: the word stays masked for those still searching");
  ok(theirs.word === "avoir le cafard", "gartic: whoever found it can read it");
  guess("c", "avoir le caffard");
  ok(s.guessed.has("c"), "gartic: one typo is forgiven on a long answer");
}

// 11. Hints: letters appear at half-time and in the last quarter.
{
  const s = gartic.init(players("a", "b"), 0, { language: "fr" });
  s.choices[0] = { word: "cerf-volant", difficulty: "easy" };
  gartic.action(s, "a", { type: "choose", index: 0 }, { now: 0, isHost: false });
  const seen = () => (gartic.playerView!(s, "b") as any).word;
  ok(seen() === "____-______", "gartic: the mask keeps hyphens");
  gartic.tick(s, s.deadline * 0.5);
  const half = seen().replace(/[_-]/g, "").length;
  gartic.tick(s, s.deadline * 0.8);
  ok(half === 1 && seen().replace(/[_-]/g, "").length === 2, "gartic: one letter at half-time, another late");
}

// 12. Default: two drawings each.
ok(gartic.init(players("a", "b"), 0, { language: "fr" }).totalRounds === 4, "gartic: everyone draws twice by default");

// 13. Laps setting, tie, fresh words, clean banks.
{
  const s = gartic.init(players("a", "b", "c"), 0, { language: "fr", settings: { laps: 2 } });
  ok(s.totalRounds === 6, "gartic: two laps = two drawings each");
  const offered: string[] = [];
  while (!s.over) {
    if (s.phase === "choosing") offered.push(...s.choices.map((c: any) => c.word));
    gartic.tick(s, s.deadline);
  }
  ok(new Set(offered).size === offered.length && offered.length === 12, "gartic: no word is offered twice in a game");
  ok(s.winnerIds.length === 3, "gartic: equal scores share the win");
  for (const lang of ["fr", "en"] as const) {
    const b = garticBank(lang);
    const all = [...b.easy, ...b.medium, ...b.hard];
    ok(new Set(all.map((w) => w.toLowerCase())).size === all.length && all.length >= 350 && all.every((w) => w.length <= 45),
      `gartic: ${lang} bank is large, without duplicates`);
  }
}

console.log(`\n🎉 All ${pass} gartic checks passed.`);
