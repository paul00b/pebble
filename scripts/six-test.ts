// Deterministic unit tests for 6 Qui Prend, using controlled board states.
import { sixQuiPrend } from "../server/src/games/sixquiprend.js";
import { bullHeads } from "../shared/src/games.js";

let pass = 0;
const ok = (c: unknown, m: string) => {
  if (!c) { console.error("❌", m); process.exit(1); }
  pass++; console.log("✅", m);
};

const players = (...ids: string[]) =>
  ids.map((id) => ({ id, name: id, avatar: "🐂", color: "#fff", isHost: false, connected: true, joinedAt: 0 }));

const ctx = { now: 0, isHost: true };

function controlled(rows: number[][], hands: Record<string, number[]>): any {
  const s: any = sixQuiPrend.init(players(...Object.keys(hands)), 0, { language: "en" });
  s.rows = rows.map((r) => [...r]);
  s.hands = Object.fromEntries(Object.entries(hands).map(([k, v]) => [k, [...v]]));
  s.chosen = Object.fromEntries(Object.keys(hands).map((k) => [k, null]));
  s.bulls = Object.fromEntries(Object.keys(hands).map((k) => [k, 0]));
  s.order = Object.keys(hands);
  s.queue = [];
  s.pending = null;
  s.turn = 1;
  return s;
}

// bull-head scoring sanity
ok(bullHeads(55) === 7 && bullHeads(11) === 5 && bullHeads(10) === 3 && bullHeads(5) === 2 && bullHeads(3) === 1,
  "six: bull-head values (55→7, 11→5, 10→3, 5→2, 3→1)");

// 1. Simple placement, ascending order, into nearest-lower row.
{
  const s = controlled([[10], [20], [30], [40]], { a: [11], b: [25] });
  sixQuiPrend.action(s, "a", { type: "choose", card: 11 }, ctx);
  sixQuiPrend.action(s, "b", { type: "choose", card: 25 }, ctx);
  ok(s.rows[0].join() === "10,11", "six: 11 placed after 10");
  ok(s.rows[1].join() === "20,25", "six: 25 placed after 20");
  ok(s.bulls.a === 0 && s.bulls.b === 0, "six: no penalties on clean placement");
  ok(s.over === true, "six: game ends when hands are empty");
}

// 2. Sixth card scoops the row.
{
  const s = controlled([[1, 2, 3, 4, 5], [10], [20], [30]], { a: [6], b: [100] });
  sixQuiPrend.action(s, "a", { type: "choose", card: 6 }, ctx);
  sixQuiPrend.action(s, "b", { type: "choose", card: 100 }, ctx);
  ok(s.bulls.a === 6, "six: 6th card scoops the row (1+1+1+1+2 = 6 bulls)");
  ok(s.rows[0].join() === "6", "six: scooped row restarts with the played card");
  ok(s.rows[3].join() === "30,100", "six: high card placed on highest row");
}

// 3. A card below all rows forces a row choice.
{
  const s = controlled([[10], [20], [30], [40]], { a: [5], b: [50] });
  sixQuiPrend.action(s, "a", { type: "choose", card: 5 }, ctx);
  sixQuiPrend.action(s, "b", { type: "choose", card: 50 }, ctx);
  ok(s.phase === "takeRow" && s.pending?.playerId === "a", "six: low card pauses for a row choice");
  sixQuiPrend.action(s, "a", { type: "takeRow", rowIndex: 0 }, ctx);
  ok(s.bulls.a === bullHeads(10), "six: taking a row adds its bulls");
  ok(s.rows[0].join() === "5", "six: taken row restarts with the played card");
  ok(s.rows[3].join() === "40,50" && s.over, "six: resolution resumes after the choice, then ends");
  ok(s.winnerId === "b", "six: fewest bulls wins (b=0 beats a)");
}

// 4. A bystander leaving must not swallow someone else's pending row choice.
{
  const s = controlled([[10], [20], [30], [40]], { a: [5, 90], b: [50, 91], c: [60, 92] });
  for (const [id, card] of [["a", 5], ["b", 50], ["c", 60]] as const)
    sixQuiPrend.action(s, id, { type: "choose", card }, ctx);
  const v: any = sixQuiPrend.playerView!(s, "b");
  ok(v.pendingCard === 5 && v.turnCards.map((t: any) => t.card).join() === "5,50,60",
    "six: every revealed card is visible while someone picks a row");
  sixQuiPrend.onLeave(s, "c", 0);
  ok(s.phase === "takeRow" && s.pending?.playerId === "a", "six: a still owes a row after c leaves");
  sixQuiPrend.action(s, "a", { type: "takeRow", rowIndex: 1 }, ctx);
  ok(s.rows[1].join() === "5" && s.rows[3].join() === "40,50" && s.phase === "choosing",
    "six: then the turn resolves normally, without the leaver's card");
}

// 5. The pending player leaving takes the cheapest row and play resumes.
{
  const s = controlled([[10], [55], [30], [41]], { a: [5, 90], b: [50, 91], c: [60, 92] });
  for (const [id, card] of [["a", 5], ["b", 50], ["c", 60]] as const)
    sixQuiPrend.action(s, id, { type: "choose", card }, ctx);
  sixQuiPrend.onLeave(s, "a", 0);
  // Cheapest row is 41 (1 bull): a's 5 replaces it, so 50 lands after 30 and 60 after 55.
  ok(s.phase === "choosing" && s.rows.map(String).join("|") === "10|55,60|30,50|5",
    "six: the pending player leaving takes the cheapest row and play goes on");
}

// 6. AFK players: a countdown starts at half the table, then the server plays.
{
  const s = controlled([[10], [20], [30], [40]], { a: [11, 90], b: [25, 91], c: [35, 92] });
  sixQuiPrend.action(s, "a", { type: "choose", card: 11 }, ctx);
  ok(s.deadline === null, "six: no clock while most are still thinking");
  sixQuiPrend.action(s, "b", { type: "choose", card: 25 }, ctx);
  ok(s.deadline > 0, "six: the clock starts once half the table has picked");
  sixQuiPrend.action(s, "b", { type: "unchoose" }, ctx);
  ok(s.deadline === null, "six: and stops if a card is taken back");
  sixQuiPrend.action(s, "b", { type: "choose", card: 25 }, ctx);
  ok(sixQuiPrend.tick(s, s.deadline - 1) === false, "six: nothing happens before the end of the countdown");
  sixQuiPrend.tick(s, s.deadline);
  ok(s.turn === 2 && s.hands.c.length === 1 && s.deadline === null, "six: the straggler's card is played for them");
}
{
  const s = controlled([[10], [22], [30], [41]], { a: [5], b: [50] });
  sixQuiPrend.action(s, "a", { type: "choose", card: 5 }, ctx);
  sixQuiPrend.action(s, "b", { type: "choose", card: 50 }, ctx);
  ok(sixQuiPrend.action(s, "a", { type: "takeRow", rowIndex: NaN }, ctx) === false, "six: a bogus row is refused");
  sixQuiPrend.tick(s, s.deadline);
  ok(s.over && s.bulls.a === 1 && s.rows[3].join() === "5", "six: a frozen row choice takes the cheapest row");
}

// 7. Ties share the win; a lone survivor ends the game.
{
  const s = controlled([[10], [20], [30], [40]], { a: [11], b: [25] });
  sixQuiPrend.action(s, "a", { type: "choose", card: 11 }, ctx);
  sixQuiPrend.action(s, "b", { type: "choose", card: 25 }, ctx);
  ok(s.winnerIds.join() === "a,b", "six: equal bulls → shared win");
  const t = controlled([[10], [20], [30], [40]], { a: [11, 12], b: [25, 26] });
  sixQuiPrend.onLeave(t, "a", 0);
  ok(t.over && t.winnerId === "b", "six: the last player seated wins");
}

// 8. Several rounds: play goes on until someone's total reaches the target.
{
  const s: any = sixQuiPrend.init(players("a", "b"), 0, { language: "en", settings: { scoreTarget: 33 } });
  const lastTurn = (aBulls: number, bBulls: number, now = 0) => {
    s.rows = [[10], [20], [30], [40]];
    s.hands = { a: [11], b: [25] };
    s.bulls = { a: aBulls, b: bBulls };
    sixQuiPrend.action(s, "a", { type: "choose", card: 11 }, { ...ctx, now });
    sixQuiPrend.action(s, "b", { type: "choose", card: 25 }, { ...ctx, now });
  };
  const view = () => sixQuiPrend.view(s) as any;
  lastTurn(30, 12);
  ok(s.phase === "done" && !sixQuiPrend.isOver(s) && view().match.totals.a === 30, "six: under the target, the round ends but not the game");
  ok(!sixQuiPrend.action(s, "a", { type: "choose", card: 1 }, ctx), "six: no card can be played between rounds");
  ok(!sixQuiPrend.action(s, "b", { type: "next" }, { now: 0, isHost: false }), "six: only the host starts the next round");
  ok(sixQuiPrend.action(s, "a", { type: "next" }, ctx) && s.match.round === 2 && s.hands.a.length === 10 && s.bulls.a === 0 && !view().lastTurn,
    "six: the next round deals new hands and starts from zero");
  ok(!sixQuiPrend.action(s, "a", { type: "next" }, ctx), "six: a round in progress can't be skipped");
  lastTurn(2, 5, 1000);
  ok(s.deadline >= 26_000 && !sixQuiPrend.tick(s, s.deadline - 1) && sixQuiPrend.tick(s, s.deadline) && s.match.round === 3,
    "six: without the host, the next round starts by itself");
  lastTurn(1, 20);
  ok(sixQuiPrend.isOver(s) && s.match.totals.a === 33 && s.match.totals.b === 37 && s.winnerIds.join() === "a",
    "six: reaching the target ends the game, lowest total wins (not lowest round)");
  ok(!sixQuiPrend.action(s, "a", { type: "next" }, ctx), "six: no next round after the end");
}
{
  const s: any = sixQuiPrend.init(players("a", "b", "c"), 0, { language: "en", settings: { scoreTarget: 40 } });
  ok(s.match.scoreTarget === 0, "six: an unknown target falls back to a single round");
  s.match.scoreTarget = 66;
  s.phase = "done"; s.match.totals = { a: 9, b: 3, c: 5 };
  sixQuiPrend.onLeave(s, "b", 0);
  ok(s.phase === "done" && !s.over && s.rows.length === 4, "six: someone leaving between rounds changes nothing");
  sixQuiPrend.onLeave(s, "c", 0);
  ok(s.over && s.winnerId === "a" && s.match.totals.a === 9, "six: alone between rounds ends the game");
}

console.log(`\n🎉 All ${pass} six-qui-prend checks passed.`);
