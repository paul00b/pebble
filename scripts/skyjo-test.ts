// Deterministic unit tests for Skyjo, with controlled grids, deck and discard.
import { skyjo } from "../server/src/games/skyjo.js";

let pass = 0;
const ok = (c: unknown, m: string) => {
  if (!c) { console.error("❌", m); process.exit(1); }
  pass++; console.log("✅", m);
};

const players = (...ids: string[]) =>
  ids.map((id) => ({ id, name: id, avatar: "🃏", color: "#fff", isHost: false, connected: true, joinedAt: 0 }));
const cells = (vals: number[], up = false) => vals.map((value) => ({ value, up, gone: false }));
const A = { now: 0, isHost: false };
const top = (arr: number[]) => arr[arr.length - 1];

function fresh(ids: string[]): any {
  return skyjo.init(players(...ids), 0, { language: "en" });
}

// 1. Flip-two setup picks the highest pair to start.
{
  const s = fresh(["a", "b"]);
  s.grids.a = cells([5, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  s.grids.b = cells([1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  skyjo.action(s, "a", { type: "flip", index: 0 }, A);
  skyjo.action(s, "a", { type: "flip", index: 1 }, A);
  ok(s.phase === "flip2", "skyjo: still in setup until everyone flips two");
  skyjo.action(s, "b", { type: "flip", index: 0 }, A);
  skyjo.action(s, "b", { type: "flip", index: 1 }, A);
  ok(s.phase === "turn" && s.currentId === "a", "skyjo: highest flipped pair starts (a:10 > b:2)");
}

// 2. Draw from deck, keep & replace a card.
{
  const s = fresh(["a", "b"]);
  s.phase = "turn"; s.stage = "await"; s.currentId = "a";
  s.grids.a = cells([9, 1, 2, 3, 4, 5, 6, 7, 8, 0, 0, 0], true);
  s.deck = [7];
  s.discard = [0];
  skyjo.action(s, "a", { type: "drawDeck" }, A);
  ok(s.held === 7 && s.stage === "resolveDraw", "skyjo: drawing reveals the held card");
  skyjo.action(s, "a", { type: "keepReplace", index: 0 }, A);
  ok(s.grids.a[0].value === 7 && top(s.discard) === 9, "skyjo: keep-replace swaps the card and discards the old");
}

// 3. Draw, then discard it and flip a face-down card instead.
{
  const s = fresh(["a", "b"]);
  s.phase = "turn"; s.stage = "await"; s.currentId = "a";
  s.grids.a = cells([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], true);
  s.grids.a[5].up = false; // one face-down
  s.deck = [3];
  skyjo.action(s, "a", { type: "drawDeck" }, A);
  skyjo.action(s, "a", { type: "discardFlip", index: 5 }, A);
  ok(top(s.discard) === 3 && s.grids.a[5].up === true, "skyjo: discard-and-flip discards the draw and flips a card");
}

// 4. Take the top of the discard pile.
{
  const s = fresh(["a", "b"]);
  s.phase = "turn"; s.stage = "await"; s.currentId = "a";
  s.grids.a = cells([9, 1, 2, 3, 4, 5, 6, 7, 8, 0, 11, 12], true);
  s.discard = [4];
  skyjo.action(s, "a", { type: "takeDiscard", index: 0 }, A);
  ok(s.grids.a[0].value === 4 && top(s.discard) === 9, "skyjo: take-discard replaces a card with the discard top");
}

// 5. A column of three equal face-up cards clears.
{
  const s = fresh(["a", "b"]);
  s.phase = "turn"; s.stage = "await"; s.currentId = "a";
  // Column 0 = indices 0,4,8 all = 5; rest varied & one face-down so not complete.
  s.grids.a = cells([5, 1, 2, 3, 5, 6, 7, 8, 5, 9, 10, 11], true);
  s.grids.a[11].up = false;
  s.deck = [0];
  skyjo.action(s, "a", { type: "drawDeck" }, A);
  skyjo.action(s, "a", { type: "keepReplace", index: 1 }, A); // touch a different cell
  ok(s.grids.a[0].gone && s.grids.a[4].gone && s.grids.a[8].gone, "skyjo: a matching column clears");
}

// 6. Round end + closer penalty (doubled if not strictly lowest).
{
  const s = fresh(["a", "b"]);
  s.grids.a = cells([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], true); // sum 66, complete
  s.grids.b = cells([-2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9], true); // sum 42, complete
  s.phase = "turn"; s.stage = "await"; s.currentId = "b"; s.closerId = "a";
  s.deck = [5]; s.discard = [9];
  skyjo.action(s, "b", { type: "drawDeck" }, A);
  skyjo.action(s, "b", { type: "discardFlip", index: 0 }, A); // b has no face-down → just discards
  ok(s.phase === "done", "skyjo: round ends when play returns to the closer");
  ok(s.finalScores.a === 132 && s.finalScores.b === 42, "skyjo: closer doubled (66→132) for not being lowest");
  ok(s.winnerId === "b", "skyjo: lowest final score wins");
}

// 7. A rejected flip leaves the drawn card in hand (the turn used to freeze here).
{
  const s = fresh(["a", "b"]);
  s.phase = "turn"; s.stage = "await"; s.currentId = "a";
  s.grids.a = cells([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], true);
  s.grids.a[5].up = false;
  s.deck = [0, 3];
  skyjo.action(s, "a", { type: "drawDeck" }, A);
  ok(!skyjo.action(s, "a", { type: "discardFlip", index: 0 }, A) && s.held === 3,
    "skyjo: flipping a face-up card is refused and keeps the drawn card");
  ok(skyjo.action(s, "a", { type: "discardFlip", index: 5 }, A) && s.currentId === "b",
    "skyjo: the turn can still be finished afterwards");
  ok(!skyjo.action(s, "b", { type: "takeDiscard", index: "length" } as any, A), "skyjo: junk indexes are refused");
}

// 8. A negative grid is never doubled, and a shared win names everyone.
{
  const s = fresh(["a", "b"]);
  s.grids.a = cells([-2, -1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1], true); // -2
  s.grids.b = cells([-2, -1, -1, 0, 0, 0, 0, 0, 0, 0, 0, 2], true); // -2
  s.phase = "turn"; s.currentId = "b"; s.closerId = "a"; s.stage = "resolveDraw"; s.held = 5;
  skyjo.action(s, "b", { type: "discardFlip", index: 0 }, A);
  ok(s.finalScores.a === -2, "skyjo: the closer penalty never doubles a negative score");
  ok(s.winnerIds.join() === "a,b", "skyjo: a tie on the lowest score is a shared win");
}

// 9. Columns completed by the final reveal still clear.
{
  const s = fresh(["a", "b"]);
  s.grids.a = cells([1, 0, 0, 0, 1, 2, 3, 4, 2, 5, 6, 7], true);
  s.grids.b = cells([9, 0, 1, 2, 9, 3, 4, 5, 9, 6, 7, 8]);
  s.grids.b[1].up = false;
  s.phase = "turn"; s.currentId = "b"; s.closerId = "a"; s.stage = "resolveDraw"; s.held = 12;
  skyjo.action(s, "b", { type: "discardFlip", index: 1 }, A);
  ok(s.grids.b[0].gone && s.finalScores.b === 36, "skyjo: three 9s revealed at the end are removed");
}

// 10. Departures: next seat plays, the closing lap survives, a lone player wins.
{
  const s = fresh(["a", "b", "c", "d"]);
  s.phase = "turn"; s.currentId = "c";
  skyjo.onLeave(s, "c", 0);
  ok(s.currentId === "d", "skyjo: when the current player leaves, the next seat plays");
  s.closerId = "a"; s.grids.a.forEach((c: any) => (c.up = true));
  skyjo.onLeave(s, "a", 0);
  ok(s.phase === "turn" && s.currentId === "d", "skyjo: the closing lap goes on without the closer");
  skyjo.onLeave(s, "d", 0);
  ok(s.phase === "done" && s.winnerId === "b", "skyjo: the last player at the table wins");
}

// 11. An absent player no longer freezes the table.
{
  const s = fresh(["a", "b"]);
  const deadline = (skyjo.view(s) as any).turnDeadline;
  ok(deadline > 0 && !skyjo.tick(s, deadline - 1), "skyjo: nothing happens before the AFK deadline");
  skyjo.tick(s, deadline);
  ok(s.phase === "turn", "skyjo: the server flips the missing starting cards");
  const first = s.currentId;
  skyjo.tick(s, (skyjo.view(s) as any).turnDeadline);
  ok(s.currentId !== first && (skyjo.view(s) as any).afkIds.includes(first), "skyjo: the server plays an absent turn");
}

// 12. Several rounds: play goes on until someone's total reaches the target.
{
  const host = { now: 0, isHost: true };
  const s: any = skyjo.init(players("a", "b"), 0, { language: "en", settings: { scoreTarget: 50 } });
  const view = () => skyjo.view(s) as any;
  // a closed the round, b discards: every card is already visible.
  const lastTurn = (a: number, b: number) => {
    s.grids.a = cells([a, 0, 0, 0, 0, 1, -1, 0, 0, 0, 0, 0], true);
    s.grids.b = cells([b, 0, 0, 0, 0, 1, -1, 0, 0, 0, 0, 0], true);
    s.phase = "turn"; s.currentId = "b"; s.closerId = "a"; s.stage = "resolveDraw"; s.held = 5;
    skyjo.action(s, "b", { type: "discardFlip", index: 0 }, A);
  };
  lastTurn(12, 10);
  ok(s.phase === "done" && !skyjo.isOver(s) && !view().over, "skyjo: under the target, the round ends but not the game");
  ok(view().finalScores.a === 24 && view().match.totals.a === 24, "skyjo: the doubled score is what counts in the total");
  ok(!skyjo.action(s, "b", { type: "next" }, A) && !skyjo.action(s, "b", { type: "flip", index: 0 }, A), "skyjo: only the host starts the next round");
  ok(skyjo.action(s, "a", { type: "next" }, host) && s.phase === "flip2" && s.match.round === 2 && s.closerId === null && !view().finalScores,
    "skyjo: the next round deals fresh grids");
  // Whatever the cards say, a closed the last round, so a opens this one.
  s.grids.a = cells([0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], false);
  s.grids.b = cells([12, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], false);
  for (const id of ["b", "a"]) for (const index of [0, 1]) skyjo.action(s, id, { type: "flip", index }, A);
  ok(s.phase === "turn" && s.currentId === "a", "skyjo: whoever closed a round opens the next one");
  ok(!skyjo.action(s, "a", { type: "next" }, host), "skyjo: a round in progress can't be skipped");
  lastTurn(3, 11);
  const at = view().turnDeadline;
  ok(at === 25_000 && !skyjo.tick(s, at - 1) && skyjo.tick(s, at) && s.match.round === 3, "skyjo: without the host, the next round starts by itself");
  s.match.totals = { a: 40, b: 47 };
  lastTurn(6, 5);
  ok(skyjo.isOver(s) && s.match.totals.a === 52 && s.match.totals.b === 52 && s.winnerIds.join() === "a,b",
    "skyjo: reaching the target ends the game, equal totals share the win");
  ok(!skyjo.action(s, "a", { type: "next" }, host) && view().turnDeadline === 0, "skyjo: nothing runs after the end");
}
{
  const s: any = skyjo.init(players("a", "b"), 0, { language: "en", settings: { scoreTarget: 100 } });
  s.phase = "done"; s.finalScores = { a: 5, b: 6 }; s.match.totals = { a: 5, b: 6 };
  skyjo.onLeave(s, "a", 0);
  ok(s.over && s.winnerId === "b" && s.match.totals.b === 6, "skyjo: alone between rounds ends the game without counting it twice");
}

console.log(`\n🎉 All ${pass} skyjo checks passed.`);
