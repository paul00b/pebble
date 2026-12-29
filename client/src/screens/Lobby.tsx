import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Avatar, Badge, Button, IconButton, Panel, Segmented, cx } from "@/components/primitives";
import { Chat } from "@/components/Chat";
import { ConfettiBurst } from "@/components/Celebration";
import { ConnectionBadge } from "@/components/ConnectionBadge";
import { LanguageToggle } from "@/components/LanguageToggle";
import { PlayerList } from "@/components/PlayerList";
import { RoomCodePill, useInvite } from "@/components/RoomCodePill";
import { RulesContent, RulesSheet } from "@/components/Rules";
import { Sheet } from "@/components/Sheet";
import { SoundToggle } from "@/components/SoundToggle";
import { PebbleGlyph, Wordmark } from "@/components/Wordmark";
import { GamePlay } from "@/games/GamePlay";
import { GameSettings, hasSettings } from "./GameSettings";
import { useStore } from "@/lib/store";
import { TABLE, useTable } from "@/lib/theme";
import { useT } from "@/lib/useT";
import { GAMES, gameById, type GameMeta, type Player, type RoomState } from "@shared";

export function Lobby({
  room,
  onSandbox,
  sandboxOpen,
}: {
  room: RoomState;
  onSandbox: () => void;
  sandboxOpen: boolean;
}) {
  const leaveRoom = useStore((s) => s.leaveRoom);
  if (room.phase === "playing") return <GamePlay room={room} onLeave={leaveRoom} />;
  return <Waiting room={room} onLeave={leaveRoom} onSandbox={onSandbox} sandboxOpen={sandboxOpen} />;
}

type Panel = null | "rules" | "settings" | "chat" | "menu";

function Waiting({
  room,
  onLeave,
  onSandbox,
  sandboxOpen,
}: {
  room: RoomState;
  onLeave: () => void;
  onSandbox: () => void;
  sandboxOpen: boolean;
}) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const randomGame = useStore((s) => s.randomGame);
  const { invite } = useInvite(room.code);
  const [sheet, setSheet] = useState<Panel>(null);
  const [tab, setTab] = useState<"rules" | "settings">("rules");
  const isHost = room.hostId === youId;
  const game = gameById(room.selectedGame);
  const tunable = hasSettings(game.id);

  useTable(game.id); // the whole room takes the colour of the picked game
  useTapConfetti(!sandboxOpen && !sheet);
  const unread = useUnread(room.chat.length, sheet === "chat");

  return (
    <div data-app-frame className="mx-auto flex h-[var(--app-h,100dvh)] max-w-[90rem] flex-col overflow-hidden px-3 pt-[env(safe-area-inset-top)] sm:px-5">
      <LobbyConfetti />
      <ConnectionBadge />

      <header className="flex h-15 shrink-0 items-center justify-between gap-2 short:h-13">
        <span className="hidden sm:block"><Wordmark /></span>
        <span className="sm:hidden"><PebbleGlyph size={34} /></span>
        <RoomCodePill code={room.code} />
        <div className="flex items-center">
          <span className="relative lg:hidden">
            <IconButton icon="chat" label={t("lobby.chat")} onClick={() => setSheet("chat")} />
            {unread > 0 && (
              <span className="pebble pointer-events-none absolute right-0.5 top-0.5 grid h-5 min-w-5 place-items-center bg-ink px-1 text-xs font-bold text-paper">
                {unread}
              </span>
            )}
          </span>
          <IconButton icon="more" label={t("common.menu")} onClick={() => setSheet("menu")} />
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] gap-2 lg:grid-cols-[17rem_minmax(0,1fr)_23rem] lg:grid-rows-1 lg:gap-5 lg:pb-5">
        {/* ── People ─────────────────────────────────────────────────────── */}
        <section className="flex min-h-0 flex-col lg:gap-4" aria-label={t("lobby.players")}>
          <div className="min-h-0 lg:max-h-[55%] lg:shrink-0 lg:overflow-y-auto">
            <PlayerList players={room.players} hostId={room.hostId} isHost={isHost} onInvite={invite} />
          </div>
          <Panel className="sandbox-solid hidden min-h-0 flex-1 flex-col p-4 lg:flex">
            <h2 className="font-semibold">{t("lobby.chat")}</h2>
            <Chat room={room} />
          </Panel>
        </section>

        {/* ── The shelf ──────────────────────────────────────────────────── */}
        <section className="flex min-h-0 flex-col" aria-label={t("lobby.chooseGame")}>
          <div className="flex min-h-11 shrink-0 items-center justify-between gap-2">
            <h2 className="font-semibold">{isHost ? t("lobby.chooseGame") : t("lobby.voteHint")}</h2>
            {isHost && (
              <Button variant="quiet" size="sm" icon="dice" onClick={randomGame} className="-mr-2">
                {t("lobby.random")}
              </Button>
            )}
          </div>
          <ul className="-mx-1 grid min-h-0 flex-1 auto-rows-min grid-cols-3 gap-2 overflow-y-auto overscroll-contain px-1 pb-3 pt-1.5 min-[30rem]:grid-cols-4 md:grid-cols-5 lg:grid-cols-3 xl:grid-cols-4 short:grid-cols-6">
            {GAMES.map((g) => (
              <li key={g.id}>
                <GameTile game={g} room={room} isHost={isHost} />
              </li>
            ))}
          </ul>
        </section>

        {/* ── The picked game, desktop: rules in full view while you wait ── */}
        <Panel className="sandbox-solid hidden min-h-0 flex-col overflow-hidden lg:flex">
          <div className="shrink-0 px-5 pt-5">
            <h2 className="font-display text-3xl leading-none">{t(`game.${game.id}.name`)}</h2>
            <p className="mt-1.5 text-soft">
              {t("game.players", { min: game.minPlayers, max: game.maxPlayers })}, {t(`game.${game.id}.duration`)}
            </p>
            {tunable && (
              <Segmented
                className="mt-4"
                value={tab}
                onChange={setTab}
                options={[
                  { value: "rules", label: t("rules.open") },
                  { value: "settings", label: t("lobby.settings") },
                ]}
              />
            )}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            {tunable && tab === "settings" ? (
              <GameSettings key={game.id} room={room} isHost={isHost} />
            ) : (
              <RulesContent game={game.id} />
            )}
          </div>
          <div className="shrink-0 border-t border-line p-4">
            <StartButton room={room} isHost={isHost} />
          </div>
        </Panel>
      </div>

      {/* ── The picked game, phone: always at thumb reach ──────────────────── */}
      <div className="-mx-3 shrink-0 bg-paper px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 sm:-mx-5 sm:px-5 lg:hidden short:flex short:items-center short:gap-3 short:pb-2 short:pt-2">
        <div className="mb-2 flex items-center gap-2 short:mb-0 short:flex-1">
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-xl leading-tight">{t(`game.${game.id}.name`)}</h2>
            <p className="truncate text-sm leading-tight text-soft">
              {t("game.players", { min: game.minPlayers, max: game.maxPlayers })}, {t(`game.${game.id}.duration`)}
            </p>
          </div>
          {tunable && <IconButton icon="settings" label={t("lobby.settings")} onClick={() => setSheet("settings")} />}
          <Button variant="secondary" size="sm" icon="help" onClick={() => setSheet("rules")}>{t("rules.open")}</Button>
        </div>
        <div className="short:w-64"><StartButton room={room} isHost={isHost} /></div>
      </div>

      <RulesSheet game={game.id} open={sheet === "rules"} onClose={() => setSheet(null)} />
      <Sheet
        open={sheet === "settings"}
        onClose={() => setSheet(null)}
        title={t("lobby.settings")}
        footer={<Button full onClick={() => setSheet(null)}>{t("common.done")}</Button>}
      >
        <GameSettings key={game.id} room={room} isHost={isHost} />
      </Sheet>
      <Sheet open={sheet === "chat"} onClose={() => setSheet(null)} title={t("lobby.chat")}>
        <div className="flex h-[55dvh] flex-col"><Chat room={room} /></div>
      </Sheet>
      <Sheet open={sheet === "menu"} onClose={() => setSheet(null)} title={t("common.menu")}>
        <div className="mb-3 flex items-center justify-between">
          <span>{t("common.soundAndLanguage")}</span>
          <span className="flex"><SoundToggle /><LanguageToggle /></span>
        </div>
        <div className="flex flex-col gap-2">
          <Button
            variant="secondary"
            full
            onClick={() => {
              setSheet(null);
              onSandbox();
            }}
          >
            🧩 {t("landing.sandbox")}
          </Button>
          <Button variant="secondary" full icon="leave" onClick={onLeave}>{t("common.leaveRoom")}</Button>
        </div>
      </Sheet>
    </div>
  );
}

/** Starts the game, or says exactly what's missing. */
function StartButton({ room, isHost }: { room: RoomState; isHost: boolean }) {
  const t = useT();
  const start = useStore((s) => s.start);
  const pushNotice = useStore((s) => s.pushNotice);
  const [busy, setBusy] = useState(false);
  const { minPlayers, maxPlayers } = gameById(room.selectedGame);
  const here = room.players.filter((p) => p.connected).length;
  const missing = minPlayers - here;
  const extra = room.players.length - maxPlayers;
  const name = t(`game.${room.selectedGame}.name`);

  if (!isHost) {
    const host = room.players.find((p) => p.id === room.hostId);
    return (
      <p className="grid min-h-12 place-items-center text-balance text-center font-medium leading-tight">
        {missing > 0 ? t(missing === 1 ? "lobby.missingOne" : "lobby.missing", { n: missing }) : t("lobby.waitingStart", { name: host?.name ?? "…" })}
      </p>
    );
  }
  return (
    <Button
      full
      disabled={busy || missing > 0 || extra > 0}
      onClick={async () => {
        setBusy(true);
        const res = await start();
        setBusy(false);
        if (!res.ok) pushNotice("warn", res.reason ?? t("lobby.cantStart"));
      }}
    >
      {missing > 0
        ? t(missing === 1 ? "lobby.missingOne" : "lobby.missing", { n: missing })
        : extra > 0
          ? t("lobby.tooMany", { n: maxPlayers })
          : t("lobby.start", { game: name })}
    </Button>
  );
}

/** One game on the shelf. The host picks, guests vote, and the voters' pebbles
 *  sit on the tile so you see who wants what. */
function GameTile({ game: g, room, isHost }: { game: GameMeta; room: RoomState; isHost: boolean }) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const vote = useStore((s) => s.vote);
  const selectGame = useStore((s) => s.selectGame);
  const picked = g.id === room.selectedGame;
  const voters = Object.entries(room.votes ?? {})
    .filter(([, id]) => id === g.id)
    .map(([pid]) => room.players.find((p) => p.id === pid))
    .filter((p): p is Player => !!p);
  const mine = voters.some((p) => p.id === youId);
  const n = room.players.length;
  const fits = n <= g.maxPlayers && n >= g.minPlayers;

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.96 }}
      aria-pressed={isHost ? picked : mine}
      onClick={() => {
        vote(g.id);
        if (isHost) selectGame(g.id);
      }}
      className={cx(
        "piece sandbox-solid relative flex h-full w-full flex-col items-center gap-1.5 rounded-panel px-1.5 pb-2.5 pt-3 text-center",
        picked && "outline-3 outline-ink",
        !picked && mine && "outline-2 outline-dashed outline-ink"
      )}
    >
      <span className="pebble-b grid h-12 w-14 place-items-center text-3xl leading-none" style={{ background: TABLE[g.id] }} aria-hidden>
        {g.emoji}
      </span>
      <span className="text-balance text-sm font-semibold leading-tight sm:text-base">{t(`game.${g.id}.name`)}</span>
      <span className="text-xs leading-tight text-soft">
        {fits ? t(`game.${g.id}.duration`) : n < g.minPlayers ? t("lobby.from", { n: g.minPlayers }) : t("lobby.upTo", { n: g.maxPlayers })}
      </span>
      <span className="absolute -right-1 -top-1.5 flex -space-x-2">
        <AnimatePresence>
          {voters.slice(0, 4).map((p) => (
            <motion.span key={p.id} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} title={p.name}>
              <Avatar emoji={p.avatar} color={p.color} size={24} />
            </motion.span>
          ))}
        </AnimatePresence>
        {voters.length > 4 && <Badge tone="ink">+{voters.length - 4}</Badge>}
      </span>
    </motion.button>
  );
}

/** Messages that arrived since the chat was last open. */
function useUnread(count: number, open: boolean) {
  const [seen, setSeen] = useState(count);
  useEffect(() => {
    if (open) setSeen(count);
  }, [open, count]);
  return Math.max(0, count - seen);
}

/* ── Synchronized confetti ───────────────────────────────────────────────── */
/** Tapping the bare table flings confetti that everyone in the room sees, at the
 *  same relative spot on each screen. */
function useTapConfetti(enabled: boolean) {
  const pushConfetti = useStore((s) => s.pushConfetti);
  const sendConfetti = useStore((s) => s.sendConfetti);
  const last = useRef(0);
  useEffect(() => {
    if (!enabled) return;
    const onDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement | null)?.closest("button, a, input, textarea, label, [role='dialog'], [role='button']")) return;
      if (e.timeStamp - last.current < 120) return;
      last.current = e.timeStamp;
      const x = e.clientX / window.innerWidth;
      const y = e.clientY / window.innerHeight;
      const color = useStore.getState().identity.color;
      pushConfetti(x, y, color);
      sendConfetti({ x, y, color });
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [enabled, pushConfetti, sendConfetti]);
}

function LobbyConfetti() {
  const confetti = useStore((s) => s.confetti);
  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden>
      {confetti.map((c) => (
        <ConfettiBurst key={c.id} x={c.x * window.innerWidth} y={c.y * window.innerHeight} color={c.color} />
      ))}
    </div>
  );
}
