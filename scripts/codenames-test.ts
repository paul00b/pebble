// Deterministic unit tests for Codenames, with a controlled key and teams.
import { codenames } from "../server/src/games/codenames.js";
import { codenamesBank } from "../server/src/games/codenamesWords.js";
import { fold } from "../server/src/games/text.js";
import { sanitizeCodenames } from "../shared/src/settings.js";

let pass = 0;
const ok = (c: unknown, m: string) => {
  if (!c) { console.error("❌", m); process.exit(1); }
  pass++; console.log("✅", m);
};

const players = (...ids: string[]) =>
  ids.map((id) => ({ id, name: id, avatar: "🕵️", color: "#fff", isHost: false, connected: true, joinedAt: 0 }));

const HOST = { now: 0, isHost: true };
const P = { now: 0, isHost: false };

const fixedMembers = {
  a: { team: "red", role: "spymaster" },
  b: { team: "red", role: "operative" },
  c: { team: "blue", role: "spymaster" },
  d: { team: "blue", role: "operative" },
};

const key = (overrides: Record<number, string>): string[] => {
  const k = Array(25).fill("neutral");
  for (const [i, c] of Object.entries(overrides)) k[Number(i)] = c;
  return k;
};

function base(): any {
  const s: any = codenames.init(players("a", "b", "c", "d"), 0, { language: "en" });
  s.members = JSON.parse(JSON.stringify(fixedMembers));
  s.order = ["a", "b", "c", "d"];
  return s;
}

function started(keyArr: string[], remaining: { red: number; blue: number }, turn = "red"): any {
  const s = base();
  s.key = keyArr;
  s.revealed = Array(25).fill(null);
  s.remaining = remaining;
  s.turnTeam = turn;
  s.phase = "guess";
  s.clue = { word: "x", count: 5 };
  s.guessesLeft = 5;
  return s;
}

/** Propose a word, then flip it (the only way to flip). */
const flip = (s: any, pid: string, index: number, now = 0) => {
  if (s.votes[pid] !== index) codenames.action(s, pid, { type: "vote", index }, { now, isHost: false });
  return codenames.action(s, pid, { type: "guess", index }, { now, isHost: false });
};

// A. Setup → begin validation.
{
  const s = base(); // phase "setup"
  ok(codenames.action(s, "b", { type: "begin" }, P) === false, "cn: non-host can't begin");
  ok(codenames.action(s, "a", { type: "begin" }, HOST) === true && s.phase === "clue",
    "cn: host begins when both teams are staffed");

  const bad = base();
  bad.members.c.role = "operative"; // blue has no spymaster
  ok(codenames.action(bad, "a", { type: "begin" }, HOST) === false && bad.phase === "setup",
    "cn: can't begin without a spymaster on each team");
}

// B. Clue then a correct guess continues the turn.
{
  const s = base();
  codenames.action(s, "a", { type: "begin" }, HOST);
  s.key = key({ 0: "red", 1: "red", 5: "blue", 6: "blue", 24: "assassin" });
  s.remaining = { red: 2, blue: 2 };
  s.turnTeam = "red";
  ok(codenames.action(s, "c", { type: "clue", word: "tree", count: 2 }, P) === false,
    "cn: only the active spymaster may give a clue");
  codenames.action(s, "a", { type: "clue", word: "tree", count: 2 }, P);
  ok(s.phase === "guess" && s.guessesLeft === 3, "cn: clue grants count+1 guesses");
  flip(s, "b", 0);
  ok(s.revealed[0] === "red" && s.remaining.red === 1 && s.turnTeam === "red",
    "cn: correct guess reveals red and keeps the turn");
}

// C. Sweeping the last card wins.
{
  const s = started(key({ 0: "red" }), { red: 1, blue: 5 });
  flip(s, "b", 0);
  ok(s.phase === "over" && s.winner === "red" && s.endReason === "swept",
    "cn: revealing your last agent wins the game");
}

// D. Neutral ends the turn.
{
  const s = started(key({ 7: "neutral" }), { red: 3, blue: 3 });
  flip(s, "b", 7);
  ok(s.turnTeam === "blue" && s.phase === "clue", "cn: a neutral guess ends the turn");
}

// E. Guessing the other team's card helps them and ends the turn.
{
  const s = started(key({ 8: "blue" }), { red: 3, blue: 3 });
  flip(s, "b", 8);
  ok(s.remaining.blue === 2 && s.turnTeam === "blue", "cn: wrong-color guess gives the other team a card");
}

// F. Assassin = instant loss.
{
  const s = started(key({ 9: "assassin" }), { red: 3, blue: 3 });
  flip(s, "b", 9);
  ok(s.phase === "over" && s.winner === "blue" && s.endReason === "assassin",
    "cn: hitting the assassin loses immediately");
}

// F2. Voting: a tap registers a vote, re-tapping retracts it, votes surface in the view.
{
  const s = started(key({ 0: "red" }), { red: 3, blue: 3 });
  ok(codenames.action(s, "a", { type: "vote", index: 0 }, P) === false,
    "cn: a spymaster can't vote");
  ok(codenames.action(s, "d", { type: "vote", index: 0 }, P) === false,
    "cn: an off-turn operative can't vote");
  ok(codenames.action(s, "b", { type: "vote", index: 0 }, P) === true && s.votes.b === 0,
    "cn: the active operative votes for a card");
  const v = codenames.playerView!(s, "b") as any;
  ok(v.votes[0].includes("b") && v.youVote === 0, "cn: votes & youVote surface in the view");
  codenames.action(s, "b", { type: "vote", index: 0 }, P); // re-tap
  ok(s.votes.b === undefined, "cn: re-tapping the same card retracts the vote");
  // Validating (guess) clears the slate.
  codenames.action(s, "b", { type: "vote", index: 0 }, P);
  flip(s, "b", 0);
  ok(Object.keys(s.votes).length === 0, "cn: validating a card clears all votes");
}

// G. The key is hidden from operatives, visible to spymasters.
{
  const s = started(key({ 0: "red" }), { red: 3, blue: 3 });
  const opView = codenames.playerView!(s, "b") as any;
  const spyView = codenames.playerView!(s, "a") as any;
  ok(opView.key.every((c: unknown) => c === null), "cn: operatives never see the key");
  ok(spyView.key[0] === "red", "cn: spymasters see the full key");
}

// H. Host-supplied custom words.
{
  const custom = Array.from({ length: 30 }, (_, i) => `WORD${i}`);
  const s: any = codenames.init(players("a", "b", "c", "d"), 0, {
    language: "en",
    settings: { customWords: custom },
  });
  const set = new Set(custom);
  ok(
    s.words.length === 25 && s.words.every((w: string) => set.has(w)),
    "cn: a 25+ custom list fills the whole board"
  );

  // Too few custom words → fall back to the built-in bank.
  const few = ["ONLY", "A", "FEW"];
  const s2: any = codenames.init(players("a", "b", "c", "d"), 0, {
    language: "en",
    settings: { customWords: few },
  });
  ok(
    s2.words.length === 25 && s2.words.some((w: string) => !few.includes(w)),
    "cn: fewer than 25 custom words falls back to the bank"
  );

  // Sanitize: trims, upper-cases, dedupes, drops blanks.
  const clean = sanitizeCodenames({ customWords: [" cat ", "CAT", "dog", "", "  ", "cat"] });
  ok(
    JSON.stringify(clean.customWords) === JSON.stringify(["CAT", "DOG"]),
    "cn: custom words are trimmed, upper-cased and de-duplicated"
  );
}

// I. Waiting-room whiteboard: only the team that isn't playing may draw.
{
  const s = started(key({ 0: "red" }), { red: 3, blue: 3 }, "red"); // red's turn
  const line: any = { t: "line", x0: 0, y0: 0, x1: 1, y1: 1, c: "#000", w: 0.01 };

  ok(codenames.applyDrawOp!(s, "b", line) === false, "cn: the playing team can't draw");
  ok(codenames.applyDrawOp!(s, "c", line) === true, "cn: the waiting team can draw");
  ok(codenames.applyDrawOp!(s, "d", line) === true, "cn: any waiting-team member can draw");
  ok(codenames.drawOps!(s).length === 2, "cn: the waiting team's strokes are stored");

  // No team → no drawing.
  s.members.e = { team: null, role: "operative" };
  ok(codenames.applyDrawOp!(s, "e", line) === false, "cn: a teamless player can't draw");

  // Strokes persist across the turn flip, but now the other team draws.
  flip(s, "b", 0); // red reveals red → keeps turn
  s.turnTeam = "blue"; // simulate a handover to blue
  ok(codenames.drawOps!(s).length === 2, "cn: strokes survive the turn change");
  ok(codenames.applyDrawOp!(s, "c", line) === false, "cn: the new playing team can't draw");
  ok(codenames.applyDrawOp!(s, "a", line) === true, "cn: the new waiting team draws");

  // Clear wipes the board.
  codenames.applyDrawOp!(s, "a", { t: "clear" } as any);
  ok(codenames.drawOps!(s).length === 0, "cn: clear wipes the whiteboard");

  // During setup, anyone with a team may doodle.
  const setup = base(); // phase "setup", turnTeam set
  ok(codenames.applyDrawOp!(setup, "a", line) === true && codenames.applyDrawOp!(setup, "c", line) === true,
    "cn: both teams can doodle during setup");
}

// J. Setup is ready to go, with one spymaster per team.
{
  const s: any = codenames.init(players("a", "b", "c", "d", "e", "f"), 0, { language: "fr" });
  const spies = () => Object.keys(s.members).filter((id) => s.members[id].role === "spymaster");
  ok(spies().length === 2 && s.members[spies()[0]].team !== s.members[spies()[1]].team,
    "cn: each team starts with one spymaster");
  codenames.action(s, "a", { type: "setRole", role: "spymaster" }, P);
  codenames.action(s, "c", { type: "setRole", role: "spymaster" }, P); // a and c are both red
  ok(s.members.a.role === "operative" && s.members.c.role === "spymaster", "cn: taking the role replaces the previous one");
  codenames.action(s, "c", { type: "setTeam", team: "blue" }, P);
  ok(s.members.c.role === "operative" && spies().length === 1, "cn: a team never ends up with two spymasters");
}

// K. Clue rules.
{
  const s = base();
  codenames.action(s, "a", { type: "begin" }, HOST);
  s.turnTeam = "red";
  s.words[3] = "CŒUR";
  codenames.action(s, "a", { type: "clue", word: "coeur", count: 2 }, P);
  ok(s.phase === "clue" && (codenames.playerView!(s, "a") as any).clueError === "onBoard", "cn: a word on the table is refused as a clue");
  ok((codenames.playerView!(s, "b") as any).clueError === null, "cn: only the spymaster hears about it");
  codenames.action(s, "a", { type: "clue", word: "  ", count: 1 }, P);
  ok(s.phase === "clue" && s.clueError === "empty", "cn: an empty clue is refused");
  codenames.action(s, "a", { type: "clue", word: "tree", count: NaN }, P);
  ok(s.phase === "guess" && s.guessesLeft === s.remaining.red, "cn: a 0 clue means unlimited guesses");
  ok(s.clueLog.length === 1 && s.clueLog[0].word === "tree" && s.clueError === null, "cn: accepted clues are logged");
}

// L. Losing a spymaster or a whole team never freezes the game.
{
  const s: any = codenames.init(players("a", "b", "c", "d", "e"), 0, { language: "en" });
  s.members = { ...JSON.parse(JSON.stringify(fixedMembers)), e: { team: "red", role: "operative" } };
  codenames.action(s, "a", { type: "begin" }, HOST);
  codenames.onLeave(s, "a", 0);
  ok(s.phase === "clue" && s.members.b.role === "spymaster", "cn: an operative takes over for a missing spymaster");
  codenames.onLeave(s, "e", 0);
  ok(s.phase === "over" && s.winner === "blue" && s.endReason === "forfeit", "cn: a team down to one player forfeits");
  ok((codenames.playerView!(s, "d") as any).key.every((c: unknown) => c !== null), "cn: the key is shown to all at the end");
}

// L2. Flipping takes two steps, and two agents confirming at once flip one card.
{
  const s = started(key({ 0: "red", 1: "red", 2: "red" }), { red: 5, blue: 5 });
  s.members.e = { team: "red", role: "operative" };
  s.order.push("e");
  ok(codenames.action(s, "b", { type: "guess", index: 0 }, P) === false && s.revealed[0] === null,
    "cn: a word nobody proposed can't be flipped");
  codenames.action(s, "b", { type: "vote", index: 0 }, P);
  codenames.action(s, "e", { type: "vote", index: 1 }, P);
  ok(codenames.action(s, "e", { type: "guess", index: 0 }, P) === false, "cn: you confirm the word you propose");
  codenames.action(s, "b", { type: "guess", index: 0 }, P);
  ok(codenames.action(s, "e", { type: "guess", index: 1 }, P) === false && s.revealed[1] === null,
    "cn: a second confirm a moment later flips nothing");
  const last = (codenames.playerView!(s, "d") as any).last;
  ok(last.type === "reveal" && last.index === 0 && last.color === "red" && last.by === "b", "cn: the last flip is told to all");
}

// L3. A stalled turn can be skipped, by the other team or the host, after a delay.
{
  const s = base();
  codenames.action(s, "a", { type: "begin" }, { now: 1000, isHost: true });
  s.turnTeam = "red";
  const at = (codenames.playerView!(s, "c") as any).skipAt;
  ok(at === 1000 + 120_000, "cn: the skip delay is shown");
  ok(codenames.action(s, "c", { type: "skip" }, { now: at - 1, isHost: false }) === false, "cn: no skipping early");
  ok(codenames.action(s, "b", { type: "skip" }, { now: at, isHost: false }) === false, "cn: the stalled team can't skip itself");
  ok(codenames.action(s, "c", { type: "skip" }, { now: at, isHost: false }) === true && s.turnTeam === "blue" && s.phase === "clue" && s.last.type === "skip",
    "cn: the other team skips an absent spymaster");
  ok(codenames.action(s, "a", { type: "skip" }, { now: at + 1, isHost: true }) === false, "cn: the delay restarts for the next turn");
  codenames.action(s, "c", { type: "clue", word: "tree", count: 2 }, { now: at + 5000, isHost: false });
  ok(codenames.action(s, "a", { type: "skip" }, { now: at + 120_001, isHost: true }) === false, "cn: a clue restarts the delay");
  ok(codenames.action(s, "a", { type: "skip" }, { now: at + 125_000, isHost: true }) === true && s.turnTeam === "red" && s.clue === null,
    "cn: absent guessers can be skipped too");
}

// M. Word banks.
for (const lang of ["fr", "en"] as const) {
  const bank = codenamesBank(lang);
  ok(bank.length >= 400 && new Set(bank.map(fold)).size === bank.length && bank.every((w) => w.length <= 13),
    `cn: ${lang} bank has 400+ distinct, card-sized words`);
}

console.log(`\n🎉 All ${pass} codenames checks passed.`);
