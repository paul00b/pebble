// Pebble game server - authoritative Socket.IO server with in-memory rooms.
// Clients send intents; the server validates, mutates room state, and
// broadcasts the full snapshot back to everyone in the room.

import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Server, type Socket } from "socket.io";
import { RoomManager } from "./rooms.js";
import { createStaticHandler } from "./static.js";
import {
  RateLimiter,
  cleanCode,
  cleanConfetti,
  cleanDrawOp,
  cleanIdentity,
  cleanPatch,
  cleanSandboxOp,
  isGameId,
  isLanguage,
} from "./validate.js";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  SocketData,
} from "../../shared/src/index.js";

const PORT = Number(process.env.PORT ?? 3001);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN ?? "*";

// In production we serve the built client from the same origin (one container,
// one hostname - friendly to reverse proxies / Cloudflare tunnels). Defaults to
// the workspace's client/dist; only enabled if that folder actually exists, so
// local `npm run dev` (Vite serves the client) is unaffected.
const PUBLIC_DIR =
  process.env.PUBLIC_DIR ?? fileURLToPath(new URL("../../client/dist", import.meta.url));
const SERVE_STATIC = existsSync(PUBLIC_DIR);
const serveStatic = SERVE_STATIC ? createStaticHandler(PUBLIC_DIR) : null;

const httpServer = createServer((req, res) => {
  const url = (req.url ?? "/").split("?")[0];

  if (url === "/health") {
    res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
    res.end(JSON.stringify({ ok: true, ...manager.stats }));
    return;
  }
  if (!serveStatic) {
    res.writeHead(200, { "content-type": "text/plain" });
    res.end("Pebble server is running. Connect via the web client.");
    return;
  }
  serveStatic(req, res, url).catch((err) => {
    console.error("[http]", url, err);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
});

type PebbleServer = Server<ClientToServerEvents, ServerToClientEvents, {}, SocketData>;
type PebbleSocket = Socket<ClientToServerEvents, ServerToClientEvents, {}, SocketData>;

const io: PebbleServer = new Server(httpServer, {
  cors: { origin: CLIENT_ORIGIN, methods: ["GET", "POST"] },
  // Notice a dead phone in under half a minute instead of 45 s.
  pingInterval: 15_000,
  pingTimeout: 12_000,
  // The biggest legitimate message is a pasted Codenames word list (~15 KB).
  maxHttpBufferSize: 256 * 1024,
});

const manager = new RoomManager();

// Defense-in-depth: a single malformed client message must never take the
// whole server (and everyone's game) down. Log and keep serving.
process.on("uncaughtException", (err) => {
  console.error("[uncaughtException]", err);
  // Not being able to listen at all is the one thing worth dying for.
  if ((err as NodeJS.ErrnoException).syscall === "listen") process.exit(1);
});
process.on("unhandledRejection", (err) => console.error("[unhandledRejection]", err));

/** Call an acknowledgement callback only if the client actually sent one. */
function reply<T>(ack: unknown, value: T) {
  if (typeof ack === "function") ack(value);
}

/* ── Broadcasting ──────────────────────────────────────────────────────────── */

/** Each player's own channel: reaches all their tabs, and nobody else. */
const channelOf = (playerId: string) => `player:${playerId}`;

/** Bursts of changes (fast typing, chat) are merged into one broadcast. A lone
 *  change still goes out immediately. */
const MIN_BROADCAST_GAP_MS = 50;
const lastBroadcast = new Map<string, number>();
const pendingBroadcast = new Set<string>();

function broadcast(code: string) {
  pendingBroadcast.delete(code);
  if (!manager.has(code)) {
    lastBroadcast.delete(code);
    return;
  }
  lastBroadcast.set(code, Date.now());
  const { shared, personal } = manager.takeUpdate(code);
  if (shared) io.to(code).emit("room:state", shared);
  // Games with hidden info (e.g. card hands): one tailored update per player.
  for (const [playerId, update] of personal ?? []) {
    io.to(channelOf(playerId)).emit("room:state", update);
  }
}

manager.setListeners({
  onChange(code) {
    if (pendingBroadcast.has(code)) return;
    pendingBroadcast.add(code);
    const wait = (lastBroadcast.get(code) ?? 0) + MIN_BROADCAST_GAP_MS - Date.now();
    setTimeout(broadcast, Math.max(0, wait), code);
  },
  onRemoved(code, playerId, reason) {
    const channel = channelOf(playerId);
    io.to(channel).emit("room:closed", reason);
    io.in(channel).socketsLeave([code, channel]);
  },
  onNotice(code, key, params) {
    io.to(code).emit("room:notice", { kind: "info", key, params });
  },
});

/* ── Socket events ─────────────────────────────────────────────────────────── */

/** Per-socket budgets: [burst, per second]. Far above what a human produces;
 *  freehand drawing is the only truly chatty one (one op per pointer move). */
const LIMITS = {
  enter: [10, 1],
  chat: [6, 1],
  draw: [600, 300],
  sync: [6, 1],
  confetti: [15, 10],
  sandbox: [40, 20],
  play: [60, 30],
} as const;

io.on("connection", (socket: PebbleSocket) => {
  const limiter = new RateLimiter();
  const allow = (kind: keyof typeof LIMITS) => {
    const [burst, perSec] = LIMITS[kind];
    return limiter.allow(kind, burst, perSec);
  };

  /** Run a handler that may be fed anything, without ever throwing. */
  const safely = (event: string, fn: () => void) => {
    try {
      fn();
    } catch (err) {
      console.error(`[socket] ${event} failed`, err);
    }
  };

  /** Run `fn` as the player this socket speaks for, if they still have a seat
   *  and haven't blown the budget for this kind of event. */
  const asPlayer = (
    event: string,
    kind: keyof typeof LIMITS,
    fn: (code: string, playerId: string) => void
  ) =>
    safely(event, () => {
      const { roomCode, playerId } = socket.data;
      if (!roomCode || !playerId || !allow(kind) || !manager.isMember(roomCode, playerId)) return;
      fn(roomCode, playerId);
    });

  const unbind = () => {
    const { roomCode, playerId } = socket.data;
    socket.data = {};
    if (!roomCode || !playerId) return;
    socket.leave(roomCode);
    socket.leave(channelOf(playerId));
  };

  const bind = (code: string, playerId: string) => {
    const { roomCode, playerId: previousId } = socket.data;
    if (roomCode && previousId && previousId !== playerId) {
      // This tab moves to another room: it must not haunt the old one.
      unbind();
      manager.detach(roomCode, previousId, socket.id);
    }
    socket.data = { roomCode: code, playerId };
    socket.join([code, channelOf(playerId)]);
    manager.attach(code, playerId, socket.id);
  };

  socket.on("room:create", (payload, ack) =>
    safely("room:create", () => {
      if (!allow("enter")) return reply(ack, { ok: false, reason: "error.tooFast" });
      const identity = cleanIdentity(payload?.identity);
      if (!identity) return reply(ack, { ok: false, reason: "error.badRequest" });
      const result = manager.createRoom(
        identity,
        isGameId(payload.game) ? payload.game : undefined,
        isLanguage(payload.language) ? payload.language : undefined
      );
      if (result.ok) bind(result.room.code, result.you);
      reply(ack, result);
    })
  );

  socket.on("room:join", (payload, ack) =>
    safely("room:join", () => {
      if (!allow("enter")) return reply(ack, { ok: false, reason: "error.tooFast" });
      const identity = cleanIdentity(payload?.identity);
      if (!identity) return reply(ack, { ok: false, reason: "error.badRequest" });
      const code = cleanCode(payload.code);
      const result = manager.joinRoom(code, identity, payload.resume === true);
      if (!result.ok) return reply(ack, result);
      bind(code, result.you);
      reply(ack, { ok: true, room: result.room, you: result.you });
      if (!result.isNew) return; // a refresh or a reconnect is not news
      socket.to(code).emit("room:notice", {
        kind: "info",
        key: "notice.playerJoined",
        params: { name: result.room.players.find((p) => p.id === result.you)?.name ?? "" },
      });
    })
  );

  socket.on("room:sync", (ack) =>
    safely("room:sync", () => {
      const { roomCode, playerId } = socket.data;
      if (!allow("sync")) return;
      const seated = roomCode && playerId && manager.isMember(roomCode, playerId);
      reply(ack, seated ? manager.snapshot(roomCode, playerId) : null);
    })
  );

  socket.on("room:leave", () =>
    safely("room:leave", () => {
      const { roomCode, playerId } = socket.data;
      unbind();
      if (roomCode && playerId) manager.leave(roomCode, playerId);
    })
  );

  socket.on("room:selectGame", (game) =>
    asPlayer("room:selectGame", "play", (code, id) => {
      if (isGameId(game)) manager.selectGame(code, id, game);
    })
  );

  socket.on("room:vote", (game) =>
    asPlayer("room:vote", "play", (code, id) => {
      if (isGameId(game)) manager.vote(code, id, game);
    })
  );

  socket.on("room:randomGame", () =>
    asPlayer("room:randomGame", "play", (code, id) => manager.randomGame(code, id))
  );

  // Synchronized confetti: relay each burst to everyone else in the room.
  // Coords are normalized (0–1) so each client maps them to its own viewport.
  socket.on("room:confetti", (raw) =>
    asPlayer("room:confetti", "confetti", (code) => {
      const burst = cleanConfetti(raw);
      if (burst) socket.to(code).emit("room:confetti", burst);
    })
  );

  socket.on("room:setLanguage", (language) =>
    asPlayer("room:setLanguage", "play", (code, id) => {
      if (isLanguage(language)) manager.setLanguage(code, id, language);
    })
  );

  socket.on("room:updateSettings", (payload) =>
    asPlayer("room:updateSettings", "play", (code, id) => {
      const patch = cleanPatch(payload?.patch);
      if (patch && isGameId(payload.game)) manager.updateSettings(code, id, payload.game, patch);
    })
  );

  socket.on("room:start", (ack) =>
    safely("room:start", () => {
      const { roomCode, playerId } = socket.data;
      if (!roomCode || !playerId || !manager.isMember(roomCode, playerId))
        return reply(ack, { ok: false, reason: "error.notInRoom" });
      if (!allow("play")) return reply(ack, { ok: false, reason: "error.tooFast" });
      reply(ack, manager.start(roomCode, playerId));
    })
  );

  socket.on("room:toLobby", () =>
    asPlayer("room:toLobby", "play", (code, id) => manager.toLobby(code, id))
  );

  socket.on("game:action", (action) =>
    asPlayer("game:action", "play", (code, id) => manager.gameAction(code, id, action))
  );

  socket.on("draw:op", (raw) =>
    asPlayer("draw:op", "draw", (code, id) => {
      const op = cleanDrawOp(raw);
      if (op && manager.drawOp(code, id, op)) socket.to(code).emit("draw:op", op);
    })
  );

  socket.on("draw:undo", () =>
    asPlayer("draw:undo", "draw", (code, id) => {
      if (manager.undoDraw(code, id)) socket.to(code).emit("draw:undo");
    })
  );

  socket.on("draw:request", () =>
    asPlayer("draw:request", "sync", (code) => socket.emit("draw:sync", manager.drawOps(code)))
  );

  // ── Lobby whiteboard (collaborative; separate from the Gartic draw channel) ──
  socket.on("board:op", (raw) =>
    asPlayer("board:op", "draw", (code, id) => {
      const op = cleanDrawOp(raw);
      if (op && manager.boardOp(code, id, op)) socket.to(code).emit("board:op", op);
    })
  );

  socket.on("board:request", () =>
    asPlayer("board:request", "sync", (code) => socket.emit("board:sync", manager.boardOps(code)))
  );

  socket.on("board:newWord", () =>
    asPlayer("board:newWord", "play", (code, id) => manager.newBoardWord(code, id))
  );

  // ── Shared physics sandbox (pure relay, no server state) ────────────────────
  socket.on("sandbox:op", (raw) =>
    asPlayer("sandbox:op", "sandbox", (code) => {
      const op = cleanSandboxOp(raw);
      if (op) socket.to(code).emit("sandbox:op", op);
    })
  );

  socket.on("room:kick", (targetId) =>
    asPlayer("room:kick", "play", (code, id) => {
      if (typeof targetId === "string") manager.kick(code, id, targetId);
    })
  );

  socket.on("chat:send", (text) =>
    asPlayer("chat:send", "chat", (code, id) => manager.chat(code, id, text))
  );

  socket.on("disconnect", () =>
    safely("disconnect", () => {
      const { roomCode, playerId } = socket.data;
      if (roomCode && playerId) manager.detach(roomCode, playerId, socket.id);
    })
  );
});

// Authoritative game clock: drives every active game's timers (bomb fuse,
// round deadlines) and the absent-player sweep. One shared interval.
const TICK_MS = 200;
setInterval(() => {
  manager.tickAll();
  for (const code of lastBroadcast.keys()) if (!manager.has(code)) lastBroadcast.delete(code);
}, TICK_MS);

httpServer.listen(PORT, () => {
  console.log(`\n  🪨  Pebble server listening on http://localhost:${PORT}`);
  console.log(
    SERVE_STATIC
      ? `      serving client from ${PUBLIC_DIR}\n`
      : `      (client served separately - dev mode)\n`
  );
});

// `docker stop` / redeploy: tell people why their game vanished, then go.
let stopping = false;
function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  console.log(`[server] ${signal} received, closing ${manager.roomCount} room(s)`);
  io.emit("room:notice", { kind: "warn", key: "notice.serverRestart" });
  // Give the notice a moment to leave the building.
  setTimeout(() => {
    void io.close().finally(() => process.exit(0));
    setTimeout(() => process.exit(0), 2_000).unref();
  }, 200);
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
