// Room lifecycle & robustness over real sockets: seats, reconnection, hosts,
// kicks, latecomers, hostile input, static files. Starts its OWN server on a
// free port with short timers, so nothing else needs to be running.
//
//   node scripts/lifecycle-socket.mjs
import { io } from "socket.io-client";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { createConnection } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { register as registerCjs } from "tsx/cjs/api";
import { register as registerEsm } from "tsx/esm/api";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0;
let server, publicDir;
const finish = (code) => {
  server?.kill("SIGKILL");
  if (publicDir) rmSync(publicDir, { recursive: true, force: true });
  process.exit(code);
};
const ok = (c, m) => {
  if (!c) { console.error("❌", m); finish(1); }
  pass++; console.log("✅", m);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Poll until `fn` is truthy (or give up, returning its last value). */
const until = async (fn, ms = 3000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (fn()) return true; await wait(25); }
  return !!fn();
};
process.on("uncaughtException", (e) => { console.error("❌", e); finish(1); });
process.on("unhandledRejection", (e) => { console.error("❌", e); finish(1); });
setTimeout(() => { console.error("❌ timed out"); finish(1); }, 90_000).unref();

/* ── our own server ───────────────────────────────────────────────────────── */
const PORT = await new Promise((res) => {
  const s = createServer().listen(0, () => { const { port } = s.address(); s.close(() => res(port)); });
});
const T = { lobby: 1500, game: 4000, stall: 1500, hostGame: 600, hostLobby: 700, empty: 5000, ban: 2500 };
publicDir = mkdtempSync(join(tmpdir(), "pebble-"));
mkdirSync(join(publicDir, "assets"));
writeFileSync(join(publicDir, "index.html"), "<!doctype html><title>Pebble</title>" + " ".repeat(2000));
writeFileSync(join(publicDir, "assets", "app-abc123.js"), "console.log('hi');".repeat(500));
writeFileSync(join(publicDir, "favicon.svg"), "<svg/>");
let serverLog = "";
server = spawn(process.execPath, ["--import", "tsx", "server/src/index.ts"], {
  cwd: ROOT,
  env: {
    ...process.env, PORT: String(PORT), PUBLIC_DIR: publicDir,
    LOBBY_GRACE_MS: T.lobby, GAME_GRACE_MS: T.game, STALL_MS: T.stall,
    HOST_AWAY_GAME_MS: T.hostGame, HOST_AWAY_LOBBY_MS: T.hostLobby,
    EMPTY_ROOM_MS: T.empty, KICK_BAN_MS: T.ban,
  },
});
server.stdout.on("data", (d) => (serverLog += d));
server.stderr.on("data", (d) => (serverLog += d));
if (!(await until(() => serverLog.includes("listening"), 30_000))) { console.error(serverLog); finish(1); }
const URL = `http://127.0.0.1:${PORT}`;

/* ── a client that behaves like the browser store ─────────────────────────── */
let seq = 0;
const identity = (name) => ({ sessionId: `secret-${name}-${++seq}-${Math.random().toString(36).slice(2)}`, name, avatar: "🦊", color: "#6ee7d6" });
const all = [];
async function client(id) {
  const sock = io(URL, { transports: ["websocket"], forceNew: true, reconnection: false });
  const c = { sock, id, state: null, notices: [], closed: null, updates: [], raw: "" };
  sock.onAny((ev, ...args) => (c.raw += JSON.stringify(args)));
  sock.on("room:state", (s) => { c.updates.push(s); c.state = { ...c.state, ...s }; });
  sock.on("room:notice", (n) => c.notices.push(n.key));
  sock.on("room:closed", (r) => (c.closed = r));
  c.ask = (ev, ...args) => new Promise((r) => sock.emit(ev, ...args, r));
  c.enter = async (ev, payload) => {
    const res = await c.ask(ev, payload);
    c.raw += JSON.stringify(res);
    if (res.ok) { c.state = res.room; c.you = res.you; }
    return res;
  };
  c.join = (code, resume) => c.enter("room:join", { code, identity: id, resume });
  c.act = (action) => sock.emit("game:action", action);
  await new Promise((r) => sock.once("connect", r));
  all.push(c);
  return c;
}
/** A room with `names.length` players; the first one hosts. */
async function room(game, ...names) {
  const cs = [];
  for (const n of names) cs.push(await client(identity(n)));
  const res = await cs[0].enter("room:create", { identity: cs[0].id, game });
  for (const c of cs.slice(1)) await c.join(res.room.code);
  await wait(80);
  return [res.room.code, ...cs];
}
const present = (c, name) => c.state.players.find((p) => p.name === name);
const cleanup = async () => { while (all.length) all.pop().sock.close(); await wait(30); };
const section = (t) => console.log(`\n── ${t}`);

/* ── tests ────────────────────────────────────────────────────────────────── */
section("identity");
{
  const [code, a, b] = await room("uno", "Ana", "Bo");
  await a.ask("room:start");
  a.sock.emit("chat:send", "salut");
  await wait(150);
  ok(!b.raw.includes(a.id.sessionId) && !b.raw.includes(b.id.sessionId), "no session id ever reaches a client");
  const thief = await client({ ...identity("Thief"), sessionId: a.you });
  const res = await thief.join(code, true);
  ok(!res.ok && res.reason === "error.noSeat", "another player's public id does not open their seat");
  await cleanup();
}

section("refresh, resume and dead rooms");
{
  const [code, a, b] = await room("uno", "Ana", "Bo");
  await a.ask("room:start");
  await wait(100);
  const hand = JSON.stringify(b.state.game.hand);
  b.sock.close();
  await until(() => present(a, "Bo")?.connected === false);
  const b2 = await client(b.id);
  const back = await b2.join(code, true);
  ok(back.ok && back.you === b.you && JSON.stringify(back.room.game.hand) === hand, "a refresh gives the same seat and the same hand");
  await wait(100);
  ok(!a.notices.includes("notice.playerJoined") || a.notices.filter((n) => n === "notice.playerJoined").length === 1, "coming back is not announced as a new arrival");
  const x = await client(identity("Xan"));
  ok((await x.join(code, true)).reason === "error.noSeat", "a stranger with the link is asked who they are");
  ok((await x.join("ZZZZ")).reason === "error.roomNotFound", "unknown room: an i18n key, not English prose");
  ok((await x.join(` ${code.slice(0, 2).toLowerCase()}-${code.slice(2).toLowerCase()} `)).ok, "codes forgive case, spaces and dashes");
  const synced = await x.ask("room:sync");
  ok(synced?.code === code && Array.isArray(synced.chat) && synced.settings, "room:sync returns a full snapshot");
  ok((await (await client(identity("Nobody"))).ask("room:sync")) === null, "room:sync says so when we hold no seat");
  await cleanup();
}

section("same person, two tabs");
{
  const [code, a, b] = await room("uno", "Ana", "Bo");
  const tab2 = await client(b.id);
  await tab2.join(code, true);
  b.sock.close();
  await wait(T.lobby + 500);
  ok(present(a, "Bo")?.connected === true, "closing one tab does not disconnect the other");
  const tab3 = await client(b.id);
  await tab3.join(code, true);
  tab2.sock.emit("room:leave");
  ok(await until(() => tab3.closed === "notice.leftElsewhere"), "leaving from one tab closes the room in the other");
  await cleanup();
}

section("one socket, one room");
{
  const [code, a, b] = await room("uno", "Ana", "Bo");
  await b.enter("room:create", { identity: b.id });
  ok(await until(() => present(a, "Bo")?.connected === false), "opening another room frees the first one (no ghost)");
  const before = a.updates.length;
  const bUpdates = b.updates.length;
  a.sock.emit("chat:send", "still there?");
  await until(() => a.updates.length > before);
  await wait(50);
  ok(b.updates.length === bUpdates, "…and the old room stops talking to it");
  await cleanup();
}

section("absent players");
{
  const [, a, b] = await room("uno", "Ana", "Bo", "Cy");
  await a.ask("room:start");
  await wait(100);
  b.sock.close();
  await wait(T.stall - 500);
  ok(!!present(a, "Bo"), "mid-game, the seat is held");
  ok(await until(() => !present(a, "Bo"), 2500), "…but a stuck table moves on without the absentee");
  ok(a.notices.includes("notice.playerLeft"), "the others are told");
  await cleanup();
}
{
  const [, a, b] = await room("codenames", "Ana", "Bo", "Cy", "Di");
  await a.ask("room:start");
  b.sock.close();
  const end = Date.now() + T.stall + 900;
  let team = "red";
  while (Date.now() < end) { a.act({ type: "setTeam", team: (team = team === "red" ? "blue" : "red") }); await wait(200); }
  ok(!!present(a, "Bo"), "while the game keeps moving, the seat survives longer than a stall");
  await cleanup();
}
{
  const [code, a] = await room("uno", "Ana");
  a.sock.close();
  await wait(T.lobby + 800);
  const a2 = await client(a.id);
  const res = await a2.join(code, true);
  ok(res.ok && res.room.hostId === res.you, "a lone host can go share the link and come back to their room");
  a2.sock.close();
  await wait(T.empty + 600);
  ok((await (await client(a.id)).join(code)).reason === "error.roomNotFound", "an abandoned room is eventually cleaned up");
  await cleanup();
}

section("host");
{
  const [code, a, b, c] = await room("uno", "Ana", "Bo", "Cy");
  await a.ask("room:start");
  a.sock.close();
  ok(await until(() => b.state.hostId === b.you), "an absent host hands over the controls quickly");
  ok(b.state.players.filter((p) => p.isHost).length === 1, "exactly one host flag");
  const a2 = await client(a.id);
  await a2.join(code, true);
  ok(await until(() => b.state.hostId === a.you), "…and gets them back on return");
  a2.sock.emit("room:leave");
  ok(await until(() => b.state.hostId === b.you && !present(b, "Ana")), "a host who leaves for good is replaced for good");
  b.sock.emit("room:leave");
  c.sock.emit("room:leave");
  await wait(100);
  ok((await (await client(c.id)).join(code)).reason === "error.roomNotFound", "the last one out closes the room");
  await cleanup();
}

section("kick");
{
  const [code, a, b] = await room("uno", "Ana", "Bo", "Cy");
  a.sock.emit("room:kick", b.you);
  ok(await until(() => b.closed === "notice.kicked"), "the kicked player is told");
  const seen = b.updates.length;
  a.sock.emit("chat:send", "ouf");
  await wait(150);
  ok(b.updates.length === seen, "…and hears nothing more from the room");
  ok((await b.join(code)).reason === "error.kicked", "…and can't walk straight back in");
  await wait(T.ban);
  ok((await b.join(code)).ok, "…but isn't banned for life");
  await cleanup();
}

section("latecomers");
{
  const [code, a, b] = await room("sixquiprend", "Ana", "Bo");
  await a.ask("room:start");
  const late = await client(identity("Late"));
  const res = await late.join(code);
  ok(res.ok && !res.room.participants.includes(res.you) && res.room.game.hand.length === 0, "a latecomer watches, without anyone's cards");
  const before = JSON.stringify(b.state.game);
  late.act({ type: "choose", card: 1 });
  late.act({ type: "takeRow", rowIndex: 0 });
  await wait(150);
  ok(JSON.stringify(b.state.game) === before, "…and can't play");
  a.sock.emit("room:toLobby");
  await wait(100);
  await a.ask("room:start");
  await wait(150);
  ok(late.state.participants.includes(late.you) && late.state.game.hand.length === 10, "…until the next game");
  await cleanup();
}

section("starting");
{
  const [, a, b] = await room("exploding", "Ana");
  ok(b === undefined, "alone in the room");
  const few = await a.ask("room:start");
  ok(few.reason === "error.needPlayers" && few.params.min === 2, "too few players: key + params");
  a.sock.emit("room:selectGame", "bombparty");
  await wait(80);
  for (let i = 0; i < 5; i++) await (await client(identity("Sam"))).join(a.state.code);
  await wait(100);
  ok(new Set(a.state.players.map((p) => p.name)).size === 6, "namesakes are told apart");
  a.sock.emit("room:selectGame", "exploding");
  const many = await a.ask("room:start");
  ok(many.reason === "error.tooManyPlayers" && many.params.max === 5, "too many players for the game is refused");
  await cleanup();
  const [, h] = await room("uno", "Ana", "Bo");
  await h.ask("room:start");
  await wait(80);
  const hand = JSON.stringify(h.state.game.hand);
  ok((await h.ask("room:start")).ok && (await wait(120), JSON.stringify(h.state.game.hand) === hand), "a double tap on start deals only once");
  await cleanup();
}

section("hostile input");
{
  const [code, a, b] = await room("petitbac", "Ana", "Bo");
  const junk = [undefined, null, 0, NaN, "x", [], {}, { type: 5 }, { type: "submit" }, { type: "submit", answers: "abc" },
    { type: "submit", answers: { length: 1e9 } }, { type: "toggle", category: "__proto__", playerId: "__proto__" },
    { type: "toggle", category: 0, playerId: "constructor" }, { type: "type", value: { a: 1 } }, { type: "x".repeat(999) }];
  const events = ["room:create", "room:join", "room:sync", "room:selectGame", "room:vote", "room:confetti", "room:setLanguage",
    "room:updateSettings", "room:kick", "chat:send", "game:action", "draw:op", "board:op", "sandbox:op"];
  const evil = await client(identity("Evil"));
  await evil.join(code);
  for (const ev of events) for (const j of junk) evil.sock.emit(ev, j);
  for (const game of ["bombparty", "petitbac", "sixquiprend", "codenames", "skyjo", "gartic", "devine9", "complots", "chateau", "loveletter", "uno", "exploding"]) {
    a.sock.emit("room:selectGame", game);
    await wait(30);
  }
  await wait(200);
  ok(a.sock.connected && a.state.selectedGame === "exploding", "the server shrugs off malformed payloads");
  a.sock.emit("room:selectGame", "nope");
  a.sock.emit("room:setLanguage", "xx");
  await wait(100);
  ok(a.state.selectedGame === "exploding" && a.state.gameLanguage === "fr", "unknown games and languages are ignored");

  let boards = [];
  a.sock.on("board:op", (op) => boards.push(op));
  b.sock.emit("board:op", { t: "line", x0: 0, y0: 0, x1: 1e9, y1: 1, c: "red;}", w: 1 });
  b.sock.emit("board:op", { t: "line", x0: 0, y0: 0, x1: 1e9, y1: 1, c: "#ff0000", w: 99, extra: "x".repeat(5000) });
  await until(() => boards.length > 0);
  ok(boards.length === 1 && boards[0].x1 <= 2 && boards[0].w <= 0.5 && !boards[0].extra, "drawing ops are checked and rebuilt");

  for (let i = 0; i < 60; i++) b.sock.emit("chat:send", `spam ${i}`);
  await wait(300);
  ok(a.state.chat.filter((m) => m.text.startsWith("spam")).length <= 8, "chat spam is throttled");
  let pops = 0;
  a.sock.on("room:confetti", () => pops++);
  for (let i = 0; i < 300; i++) b.sock.emit("room:confetti", { x: 0.5, y: 0.5 });
  await wait(200);
  ok(pops > 0 && pops < 40, "confetti floods are throttled");

  const odd = await client({ sessionId: "secret-odd-1", name: "  A\u202e\n\tB  " + "x".repeat(500), avatar: "<img src=x>", color: "url(evil)" });
  const res = await odd.join(code);
  const me = res.room.players.find((p) => p.id === res.you);
  ok(me.name.startsWith("A B") && me.name.length <= 24 && /^[a-z]+$/.test(me.avatar) && /^#/.test(me.color), "profiles are cleaned up");
  await cleanup();
}

section("snapshots stay light");
{
  const [, a, b] = await room("bombparty", "Ana", "Bo");
  for (let i = 0; i < 5; i++) b.sock.emit("chat:send", `un petit message ${i}`);
  await wait(150);
  ok(b.state.chat.length === 5, "chat reaches everyone");
  await a.ask("room:start");
  await wait(150);
  const typist = a.state.game.current === a.you ? a : b;
  const other = typist === a ? b : a;
  other.updates.length = 0;
  for (const v of ["b", "bo", "bon", "bonj", "bonjo", "bonjour"]) typist.act({ type: "type", value: v });
  await wait(250);
  ok(other.state.game.typed === "bonjour", "the last keystroke always lands");
  ok(other.updates.length <= 3, `a burst of 6 keystrokes is merged (${other.updates.length} broadcasts)`);
  ok(other.updates.every((u) => !("chat" in u) && !("settings" in u)) && other.state.chat.length === 5,
    `chat and settings don't ride along (${JSON.stringify(other.updates[0]).length} bytes)`);
  await cleanup();
}

section("a crashing engine is contained");
{
  registerCjs();
  registerEsm();
  const { RoomManager } = await import("../server/src/rooms.ts");
  const m = new RoomManager();
  const notices = [];
  m.setListeners({ onChange() {}, onRemoved() {}, onNotice: (code, key) => notices.push([code, key]) });
  const open = (n) => {
    const host = m.createRoom({ ...identity("H" + n) }, "uno");
    const guest = m.joinRoom(host.room.code, identity("G" + n));
    m.attach(host.room.code, host.you, "s1" + n);
    m.attach(host.room.code, guest.you, "s2" + n);
    m.start(host.room.code, host.you);
    return host.room.code;
  };
  const bad = open(1), good = open(2);
  const rooms = m["rooms"];
  let ticks = 0;
  const boom = () => { throw new Error("boom (expected in this test)"); };
  rooms.get(bad).engine = { ...rooms.get(bad).engine, tick: boom, action: boom };
  rooms.get(good).engine = { ...rooms.get(good).engine, tick: () => (ticks++, false) };
  const err = console.error;
  console.error = () => {};
  m.gameAction(bad, m.snapshot(bad).hostId, { type: "draw" });
  for (let i = 0; i < 10; i++) m.tickAll();
  console.error = err;
  ok(ticks === 10, "other rooms keep ticking");
  ok(m.snapshot(bad).phase === "lobby" && notices.some(([c, k]) => c === bad && k === "notice.gameCrashed"), "the broken game goes back to the lobby, with a word");
}

section("http");
{
  const get = (path, headers = {}) => new Promise((res, rej) => {
    const r = request({ host: "127.0.0.1", port: PORT, path, headers, timeout: 3000 }, (m) => {
      const chunks = [];
      m.on("data", (d) => chunks.push(d));
      m.on("end", () => res({ status: m.statusCode, headers: m.headers, body: Buffer.concat(chunks) }));
    });
    r.on("timeout", () => r.destroy(new Error("timeout " + path)));
    r.on("error", rej);
    r.end();
  });
  ok((await get("/%E0%A4%A")).status === 400, "a malformed URL gets a 400 instead of hanging");
  ok((await get("/r/ABCD")).headers["content-type"].startsWith("text/html"), "/r/CODE serves the app");
  ok((await get("/assets/old-chunk.js")).status === 404, "a chunk from a previous build is a 404, not HTML");
  const js = await get("/assets/app-abc123.js", { "accept-encoding": "gzip, br" });
  ok(js.headers["content-encoding"] === "br" && js.headers["cache-control"].includes("immutable") && js.body.length < 1000, "assets are compressed and cached forever");
  const page = await get("/");
  ok(page.headers["cache-control"] === "no-cache" && (await get("/", { "if-none-match": page.headers.etag })).status === 304, "the page is revalidated cheaply");
  ok(!(await get("/favicon.svg")).headers["cache-control"].includes("immutable"), "unfingerprinted files aren't cached forever");
  const leak = await new Promise((res) => {
    const s = createConnection(PORT, "127.0.0.1", () => s.write("GET /../../../../etc/passwd HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n"));
    let out = "";
    s.on("data", (d) => (out += d)).on("close", () => res(out));
  });
  ok(!leak.includes("root:"), "no escaping the public folder");
  const health = JSON.parse((await get("/health")).body);
  ok(health.ok && typeof health.rooms === "number" && typeof health.playing === "number", "/health reports rooms and live games");
}

section("shutdown");
{
  const [, a] = await room("uno", "Ana");
  const exited = new Promise((r) => server.once("exit", (code) => r(code)));
  server.kill("SIGTERM");
  ok((await exited) === 0, "SIGTERM stops the server cleanly");
  ok(a.notices.includes("notice.serverRestart"), "…after telling players");
  ok(!/uncaughtException|unhandledRejection|\] .* failed/.test(serverLog), "nothing blew up in the server log during all this");
}

console.log(`\n🎉 All ${pass} lifecycle checks passed.`);
finish(0);
