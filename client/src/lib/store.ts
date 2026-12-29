import { create } from "zustand";
import { socket } from "./socket";
import { syncClock } from "./useClock";
import { loadIdentity, saveIdentity } from "./session";
import { detectLocale, translate, type Locale } from "./i18n";
import type { GameAction, GameId, PlayerIdentity } from "@shared";
import type { ActionResult, JoinResult as WireJoinResult, RoomSnapshot } from "@shared/protocol";

/** A refusal, ready to display: `reason` is already in the player's language,
 *  `code` is the server's key (e.g. "error.roomNotFound") to branch on. */
export type Refusal = { ok: false; reason: string; code: string };
export type JoinResult = { ok: true; room: RoomSnapshot; you: string } | Refusal;
export type StartResult = { ok: boolean; reason?: string; code?: string };

export type ConnStatus = "connecting" | "online" | "offline";

export interface Notice {
  id: number;
  kind: "info" | "warn" | "error";
  text: string;
}

/** A live confetti burst. `x`/`y` are normalized (0–1) viewport coordinates. */
export interface ConfettiBurst {
  id: number;
  x: number;
  y: number;
  color?: string;
}

const LOCALE_KEY = "pebble.locale";
function loadLocale(): Locale {
  try {
    const v = localStorage.getItem(LOCALE_KEY);
    if (v === "en" || v === "fr") return v;
  } catch {
    /* ignore */
  }
  return detectLocale();
}

interface PebbleState {
  identity: PlayerIdentity;
  room: RoomSnapshot | null;
  youId: string | null;
  status: ConnStatus;
  notices: Notice[];
  confetti: ConfettiBurst[];
  locale: Locale;

  setLocale: (locale: Locale) => void;
  setIdentity: (patch: Partial<PlayerIdentity>) => void;
  createRoom: (game?: GameId) => Promise<JoinResult>;
  setGameLanguage: (language: Locale) => void;
  joinRoom: (code: string) => Promise<JoinResult>;
  /** Go straight back to a seat we already hold (refresh, reopened link). Fails
   *  with code "error.noSeat" if the room exists but we're not in it: show the
   *  join form. Any other failure: the room can't be entered, say why. */
  resumeRoom: (code: string) => Promise<JoinResult>;
  leaveRoom: () => void;
  selectGame: (game: GameId) => void;
  vote: (game: GameId) => void;
  randomGame: () => void;
  sendConfetti: (burst: { x: number; y: number; color?: string }) => void;
  pushConfetti: (x: number, y: number, color?: string) => void;
  updateSettings: (game: GameId, patch: Record<string, unknown>) => void;
  newBoardWord: () => void;
  start: () => Promise<StartResult>;
  retry: () => void;
  toLobby: () => void;
  gameAction: (action: GameAction) => void;
  kick: (playerId: string) => void;
  sendChat: (text: string) => void;
  pushNotice: (kind: Notice["kind"], text: string) => void;
  dismissNotice: (id: number) => void;
}

let noticeSeq = 0;
let confettiSeq = 0;
/** Remembered so an automatic socket reconnect can reclaim the same seat. */
let activeCode: string | null = null;

/** Give up on an unanswered request after this long (dead network). */
const ACK_TIMEOUT_MS = 8000;

/** True when you're in the room but not in its current game: you arrived late,
 *  you watch, and you'll be dealt in next time. `useStore(selectSpectating)`. */
export const selectSpectating = (s: PebbleState): boolean =>
  !!s.room &&
  !!s.youId &&
  s.room.phase === "playing" &&
  !s.room.participants.includes(s.youId);

const refusal = (code = "error.badRequest", params?: Record<string, string | number>): Refusal => ({
  ok: false,
  code,
  reason: translate(useStore.getState().locale, code, params),
});

const pathCode = () => window.location.pathname.match(/^\/r\/([a-z0-9]+)/i)?.[1].toUpperCase();

/** We hold a seat: remember it, and make the address bar the invite link. */
function enterRoom(room: RoomSnapshot, you: string) {
  syncClock(room.now);
  activeCode = room.code;
  // A new history entry, so the phone's back gesture lands on us, not outside.
  if (pathCode() !== room.code) window.history.pushState({}, "", `/r/${room.code}`);
  useStore.setState({ room, youId: you });
}

/** Back to the home screen. */
function exitRoom() {
  activeCode = null;
  if (pathCode()) window.history.replaceState({}, "", "/");
  useStore.setState({ room: null, youId: null });
}

/** Settle a create/join request, including when nobody answers. */
function settleJoin(resolve: (r: JoinResult) => void) {
  return (err: Error | null, res: WireJoinResult) => {
    if (err) return resolve(refusal("error.timeout"));
    if (!res.ok) return resolve(refusal(res.reason, res.params));
    enterRoom(res.room, res.you);
    resolve(res);
  };
}

export const useStore = create<PebbleState>((set, get) => ({
  identity: loadIdentity(),
  room: null,
  youId: null,
  status: "connecting",
  notices: [],
  confetti: [],
  locale: loadLocale(),

  setLocale: (locale) => {
    try {
      localStorage.setItem(LOCALE_KEY, locale);
    } catch {
      /* ignore */
    }
    set({ locale });
  },

  setIdentity: (patch) => {
    const next = { ...get().identity, ...patch };
    saveIdentity(next);
    set({ identity: next });
  },

  createRoom: (game) =>
    new Promise<JoinResult>((resolve) => {
      socket
        .timeout(ACK_TIMEOUT_MS)
        .emit(
          "room:create",
          { identity: get().identity, game, language: get().locale },
          settleJoin(resolve)
        );
    }),

  joinRoom: (code) =>
    new Promise<JoinResult>((resolve) => {
      socket
        .timeout(ACK_TIMEOUT_MS)
        .emit("room:join", { code, identity: get().identity }, settleJoin(resolve));
    }),

  resumeRoom: (code) =>
    new Promise<JoinResult>((resolve) => {
      socket
        .timeout(ACK_TIMEOUT_MS)
        .emit("room:join", { code, identity: get().identity, resume: true }, settleJoin(resolve));
    }),

  leaveRoom: () => {
    socket.emit("room:leave");
    exitRoom();
  },

  selectGame: (game) => socket.emit("room:selectGame", game),

  vote: (game) => socket.emit("room:vote", game),

  randomGame: () => socket.emit("room:randomGame"),

  sendConfetti: (burst) => socket.emit("room:confetti", burst),

  pushConfetti: (x, y, color) => {
    const id = ++confettiSeq;
    set((s) => ({ confetti: [...s.confetti, { id, x, y, color }] }));
    // Bursts are short-lived; drop them once their animation has finished.
    setTimeout(
      () => set((s) => ({ confetti: s.confetti.filter((c) => c.id !== id) })),
      2400
    );
  },

  updateSettings: (game, patch) =>
    socket.emit("room:updateSettings", { game, patch }),

  newBoardWord: () => socket.emit("board:newWord"),

  setGameLanguage: (language) => socket.emit("room:setLanguage", language),

  start: () =>
    new Promise<StartResult>((resolve) =>
      socket.timeout(ACK_TIMEOUT_MS).emit("room:start", (err: Error | null, res: ActionResult) => {
        if (err) resolve(refusal("error.timeout"));
        else resolve(res.ok ? { ok: true } : refusal(res.reason, res.params));
      })
    ),

  // Replay the same game without detouring through the lobby. Server `start`
  // deals a new game once the current one is over, so we just fire it again.
  retry: async () => {
    const res = await get().start();
    if (!res.ok && res.reason) get().pushNotice("warn", res.reason);
  },

  toLobby: () => socket.emit("room:toLobby"),

  gameAction: (action) => socket.emit("game:action", action),

  kick: (playerId) => socket.emit("room:kick", playerId),

  sendChat: (text) => socket.emit("chat:send", text),

  pushNotice: (kind, text) => {
    const id = ++noticeSeq;
    set((s) => ({ notices: [...s.notices, { id, kind, text }] }));
    setTimeout(() => get().dismissNotice(id), 4200);
  },

  dismissNotice: (id) =>
    set((s) => ({ notices: s.notices.filter((n) => n.id !== id) })),
}));

const notify = (kind: Notice["kind"], key: string, params?: Record<string, string | number>) => {
  const { locale, pushNotice } = useStore.getState();
  pushNotice(kind, translate(locale, key, params));
};

/** Drop the connection and open a new one now, skipping any backoff wait. */
function reconnectNow() {
  socket.disconnect();
  socket.connect();
}

/** After a (re)connection the server doesn't know this socket yet: say who we
 *  are. If the seat expired meanwhile this takes a new one in the same room. */
function reclaimSeat() {
  if (!activeCode) return;
  const code = activeCode;
  socket
    .timeout(ACK_TIMEOUT_MS)
    .emit(
      "room:join",
      { code, identity: useStore.getState().identity },
      (err: Error | null, res: WireJoinResult) => {
        if (activeCode !== code) return; // left in the meantime
        if (err) return socket.connected ? reconnectNow() : undefined;
        if (res.ok) return enterRoom(res.room, res.you);
        // The room is gone (server restarted, everyone left…): don't sit in
        // front of a frozen game.
        exitRoom();
        notify("warn", res.reason === "error.roomNotFound" ? "notice.roomGone" : res.reason, res.params);
      }
    );
}

/** Phones freeze background tabs and kill their sockets, often without telling
 *  the page. When we wake up, check the line instead of trusting it. */
const PROBE_TIMEOUT_MS = 2500;
function checkConnection() {
  if (!socket.connected) return reconnectNow();
  socket
    .timeout(PROBE_TIMEOUT_MS)
    .emit("room:sync", (err: Error | null, room: RoomSnapshot | null) => {
      if (err) return reconnectNow();
      if (room && room.code === activeCode) useStore.setState({ room });
      else if (!room) reclaimSeat();
    });
}

function watchWakeUps() {
  let hiddenAt = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") hiddenAt = Date.now();
    else if (!socket.connected || Date.now() - hiddenAt > 3000) checkConnection();
  });
  window.addEventListener("online", checkConnection);
  // Restored from the back/forward cache: the socket did not survive.
  window.addEventListener("pageshow", (e) => e.persisted && checkConnection());
}

/** Back button inside a room: the first press only warns, a second one within
 *  three seconds really leaves. (One stray swipe shouldn't cost you the game.) */
const BACK_CONFIRM_MS = 3000;
function watchBackButton() {
  let lastBack = 0;
  window.addEventListener("popstate", () => {
    if (!activeCode) {
      // "Forward" to a room we already left.
      if (pathCode()) window.history.replaceState({}, "", "/");
      return;
    }
    if (pathCode() === activeCode) return; // our own forward() below
    if (Date.now() - lastBack < BACK_CONFIRM_MS) return useStore.getState().leaveRoom();
    lastBack = Date.now();
    window.history.forward();
    notify("info", "notice.backAgain");
  });
}

/** Games are loaded on demand. After a redeploy the old files are gone, so a tab
 *  left open can't fetch them: reload once to get the new version. */
function watchStaleBuild() {
  const KEY = "pebble.reloadedAt";
  window.addEventListener("vite:preloadError", (e) => {
    try {
      if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < 30_000) return;
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch {
      return; // can't remember that we tried: don't risk a reload loop
    }
    e.preventDefault();
    window.location.reload();
  });
}

/** Register socket listeners exactly once (called from main.tsx). */
let wired = false;
export function wireSocket() {
  if (wired) return;
  wired = true;

  socket.on("connect", () => {
    useStore.setState({ status: "online" });
    reclaimSeat();
  });

  socket.on("disconnect", () => useStore.setState({ status: "offline" }));
  socket.io.on("reconnect_attempt", () =>
    useStore.setState({ status: "connecting" })
  );

  socket.on("room:state", (update) => {
    // A last broadcast can cross our "leave" on the wire: ignore it, or the
    // room we just left would pop back up.
    if (update.code !== activeCode) return;
    syncClock(update.now);
    useStore.setState(({ room }) =>
      // Chat and settings are only sent when they change: keep what we have.
      room ? { room: { ...room, ...update } } : {}
    );
  });

  socket.on("room:notice", ({ kind, key, params }) => {
    // In the lobby you already see the newcomer's pebble land.
    if (key === "notice.playerJoined" && useStore.getState().room?.phase === "lobby") return;
    notify(kind, key, params);
  });

  // Someone else flung confetti - spawn it at the same relative spot here.
  socket.on("room:confetti", ({ x, y, color }) => {
    useStore.getState().pushConfetti(x, y, color);
  });

  socket.on("room:closed", (reason) => {
    if (!activeCode) return;
    exitRoom();
    notify("warn", reason);
  });

  watchWakeUps();
  watchBackButton();
  watchStaleBuild();
}
