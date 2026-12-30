import { useEffect, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Avatar, Button, IconButton, cx } from "@/components/primitives";
import { PlayerStrip, Results, StatusBar, useLastSeconds, useMedia } from "./kit";
import { playSound } from "@/lib/sound";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/useT";
import type { ComplotsActKind, ComplotsEvent, ComplotsRole as Role, ComplotsView, Player, RoomState } from "@shared";

type T = ReturnType<typeof useT>;

/** Four painted roles: the whole card takes the colour. */
const FACE: Record<Role, { emoji: string; tint: string }> = {
  duke: { emoji: "👑", tint: "var(--hue-yellow)" },
  assassin: { emoji: "🗡️", tint: "var(--hue-red)" },
  captain: { emoji: "⚓", tint: "var(--hue-blue)" },
  contessa: { emoji: "🛡️", tint: "var(--hue-green)" },
};
const ROLES = Object.keys(FACE) as Role[];

const ACTS: { act: ComplotsActKind; emoji: string; delta: string; cost?: number; role?: Role; target?: boolean }[] = [
  { act: "income", emoji: "🪙", delta: "+1" },
  { act: "foreign", emoji: "🤝", delta: "+2" },
  { act: "tax", emoji: "👑", delta: "+3", role: "duke" },
  { act: "steal", emoji: "⚓", delta: "+2", role: "captain", target: true },
  { act: "assassin", emoji: "🗡️", delta: "-3", cost: 3, role: "assassin", target: true },
  { act: "coup", emoji: "💥", delta: "-7", cost: 7, target: true },
];
const BLOCKER: Partial<Record<ComplotsActKind, Role>> = { foreign: "duke", steal: "captain", assassin: "contessa" };
const MUST_COUP_AT = 10;

interface Ctx {
  room: RoomState;
  game: ComplotsView;
  youId: string | null;
  who: (id?: string | null) => Player | undefined;
  nameOf: (id?: string | null) => string;
}

export function Complots({ room }: { room: RoomState }) {
  const t = useT();
  const game = room.game as ComplotsView;
  const youId = useStore((s) => s.youId);
  const who: Ctx["who"] = (id) => room.players.find((p) => p.id === id);
  const ctx: Ctx = { room, game, youId, who, nameOf: (id) => who(id)?.name ?? t("cp.someone") };
  const history = game.history;
  useEventSound(game, youId);

  if (game.over) return <GameOver {...ctx} />;
  return <Table {...ctx} history={history} />;
}

/* ── The table ──────────────────────────────────────────────────────────── */
function Table({ history, ...ctx }: Ctx & { history: ComplotsEvent[] }) {
  const t = useT();
  const { game, youId, who } = ctx;
  const wide = useMedia("(min-width: 48rem) and (min-height: 600px)");
  const tall = useMedia("(min-height: 760px)");
  const [picking, setPicking] = useState(false);
  const hurry = useLastSeconds(game.phase === "action" ? game.turnDeadline : 0);

  const inWindow = game.phase === "react" || game.phase === "blockReact";
  const myTurn = game.phase === "action" && game.currentId === youId;
  const mine = myTurn || game.youMustLose || (inWindow && game.youCanPass);
  const timer = game.phase === "action" || game.phase === "resolve" ? hurry : { start: game.deadline - game.duration, deadline: game.deadline };
  const past = inWindow ? history : history.slice(1); // the latest is already centre stage
  const activeId = game.losingId ?? game.currentId;

  return (
    <>
      <StatusBar mine={mine} timer={timer}>{statusText(ctx, !!hurry, t)}</StatusBar>

      <PlayerStrip
        seats={game.players.flatMap((p) => {
          const player = who(p.id);
          if (!player) return [];
          return {
            player,
            active: p.id === activeId,
            out: !p.alive,
            value: `🪙 ${p.coins}`,
            note: (
              <span className="flex items-center gap-1 text-ink">
                <Influence hidden={p.influence} revealed={p.revealed} />
                {game.afkIds?.includes(p.id) ? t("cp.away") : inWindow && game.passed.includes(p.id) ? t("cp.believes") : null}
              </span>
            ),
          };
        })}
      />

      <div className="flex flex-1 gap-5">
        <div className="flex min-w-0 flex-1 flex-col gap-2 short:grid short:grid-cols-[2fr_3fr] short:gap-4">
          <div className="flex min-w-0 flex-1 flex-col justify-center gap-3 py-1">
            {inWindow && game.pending ? (
              <Claims {...ctx} />
            ) : game.phase !== "action" && game.lastEvent ? (
              <Verdict key={game.lastEvent.at} {...ctx} event={game.lastEvent} />
            ) : (
              <>
                <LastMoves {...ctx} history={history} short={myTurn} />
                {wide ? <Seats {...ctx} /> : tall && !(myTurn && picking) && <SeatRows {...ctx} />}
                {!wide && !myTurn && !(tall && game.players.length > 4) && <div className="short:hidden"><RolesMemo game={game} compact /></div>}
              </>
            )}
          </div>
          <div className="sticky bottom-0 shrink-0 bg-table pt-1 short:self-end">
            <Zone key={`${game.phase}-${game.currentId}-${game.lastEvent?.at}`} {...ctx} wide={wide} picking={myTurn && picking} onPicking={setPicking} />
          </div>
        </div>

        <aside className="hidden w-76 shrink-0 flex-col justify-center gap-5 lg:flex">
          <section>
            <h2 className="mb-1.5 font-semibold">{t("cp.roles")}</h2>
            <RolesMemo game={game} />
          </section>
          {past.length > 0 && (
            <section>
              <h2 className="mb-1.5 font-semibold">{t("cp.history")}</h2>
              <ol className="grid gap-1.5">
                {past.slice(0, 3).map((e) => <HistoryLine key={e.at} {...ctx} event={e} />)}
              </ol>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}

function statusText({ game, youId, nameOf }: Ctx, hurry: boolean, t: T): string {
  const p = game.pending;
  switch (game.phase) {
    case "action":
      if (game.currentId !== youId) return t("cp.status.waiting", { name: nameOf(game.currentId) });
      return t(hurry ? "cp.status.hurry" : game.mustCoup ? "cp.status.mustCoup" : "cp.status.act");
    case "react":
      if (!game.youCanPass) return p?.proven && p.targetId !== youId ? t("cp.status.windowOne", { name: nameOf(p.targetId) }) : t("cp.status.window");
      return t(p?.proven ? "cp.status.block" : p?.claim ? "cp.status.react" : "cp.status.aid", { name: nameOf(p?.actorId) });
    case "blockReact":
      return game.youCanPass ? t("cp.status.react", { name: nameOf(p?.blockerId) }) : t("cp.status.window");
    case "lose":
      return game.youMustLose ? t("cp.status.lose") : t("cp.status.losing", { name: nameOf(game.losingId) });
    default:
      return t("cp.status.resolve");
  }
}

/** Cards of one player, tiny: ink backs still hidden, painted ones lost. */
function Influence({ hidden, revealed }: { hidden: number; revealed: Role[] }) {
  const t = useT();
  return (
    <span className="flex items-center gap-0.5">
      {Array.from({ length: hidden }, (_, i) => (
        <span key={i} className="h-4.5 w-3 bg-[var(--c3)]" aria-hidden />
      ))}
      <span className="sr-only">{t("cp.cards", { n: hidden })}</span>
      {revealed.map((r, i) => (
        <span key={`r${i}`} role="img" aria-label={`${t("cp.lost")} ${t(`cp.role.${r}`)}`} className="print grid h-5 w-5 place-items-center text-xs leading-none" style={{ background: FACE[r].tint }}>
          {FACE[r].emoji}
        </span>
      ))}
    </span>
  );
}

/* ── Centre: claims waiting for an answer ───────────────────────────────── */
function Claims({ game, youId, who, nameOf }: Ctx) {
  const t = useT();
  const p = game.pending!;
  const onMe = p.targetId === youId ? ".me" : "";
  const live = p.blockRole ?? p.claim;
  const total = copies(game);
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-3">
      <Speech player={who(p.actorId)} you={p.actorId === youId} role={p.claim} proven={p.proven} faded={!!p.blockerId}>
        {t(`cp.say.${p.act}${onMe}`, { b: nameOf(p.targetId) })}
      </Speech>
      {p.blockerId && p.blockRole && (
        <Speech player={who(p.blockerId)} you={p.blockerId === youId} role={p.blockRole} right>
          {t(`cp.say.block.${p.blockRole}`)}
        </Speech>
      )}
      {p.proven ? (
        <p className="text-center text-lg font-semibold leading-snug">
          ✅ {t(`cp.proven${onMe}`, { name: nameOf(p.targetId) })}
        </p>
      ) : (
        live && (
          <p className="text-center text-sm font-medium">
            {t("cp.seen", { role: t(`cp.role.${live}`), n: seen(game, live), total })}
          </p>
        )
      )}
    </div>
  );
}

function Speech({
  player,
  you,
  role,
  proven,
  faded,
  right,
  children,
}: {
  player?: Player;
  you: boolean;
  role: Role | null;
  proven?: boolean;
  faded?: boolean;
  right?: boolean;
  children: ReactNode;
}) {
  const t = useT();
  return (
    <motion.div
      initial={{ opacity: 0, x: right ? 30 : -30 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ type: "spring", stiffness: 320, damping: 26 }}
      className={cx("flex items-center gap-3", right && "flex-row-reverse")}
    >
      <span className="flex w-16 shrink-0 flex-col items-center gap-1.5 md:w-24 short:w-16!">
        <Avatar spirit={player?.avatar ?? "craie"} color={player?.color ?? "#ccc"} size={52} />
        <span className="w-full truncate text-center text-sm font-semibold">{you ? t("common.youCap") : player?.name}</span>
      </span>
      <div className={cx("flex min-w-0 flex-1 items-center gap-3 rounded-panel p-3 md:p-4 short:p-2.5!", faded ? "bg-paper/50" : "bg-paper")}>
        {role && <RoleTile role={role} unproven={!proven} />}
        <p className={cx("min-w-0 flex-1 font-semibold leading-snug md:text-2xl short:text-base!", faded ? "text-base" : "text-lg")}>{children}</p>
      </div>
    </motion.div>
  );
}

/** A small painted card. Dashed edge and "?" while it's only words. */
function RoleTile({ role, unproven, lost, small }: { role: Role; unproven?: boolean; lost?: boolean; small?: boolean }) {
  const t = useT();
  return (
    <span
      className={cx(
        "relative flex h-20 w-[4.4rem] shrink-0 flex-col items-center justify-center gap-1 rounded-card",
        !small && "md:h-26 md:w-20",
        unproven ? "border-3 border-dashed border-ink" : "piece",
        lost && "-rotate-6"
      )}
      style={{ background: FACE[role].tint }}
    >
      <span className="text-3xl leading-none md:text-4xl" aria-hidden>{FACE[role].emoji}</span>
      <span className="text-xs font-bold leading-none">{t(`cp.role.${role}`)}</span>
      {unproven && (
        <span className="pebble absolute -right-2.5 -top-2.5 grid h-7 w-7 place-items-center bg-hot leading-none text-night" aria-hidden>?</span>
      )}
    </span>
  );
}

/* ── Centre: what just happened ─────────────────────────────────────────── */
function Verdict({ event: e, ...ctx }: Ctx & { event: ComplotsEvent }) {
  const t = useT();
  const { title, line, then } = verdictWords(e, ctx, t);
  const { youId, who } = ctx;
  // Someone is picking a card: leave the room to the choice.
  const choosing = ctx.game.phase === "lose";
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: "spring", stiffness: 300, damping: 22 }}
      className="mx-auto flex w-full max-w-2xl flex-col items-center gap-3 rounded-panel bg-paper px-4 py-4 text-center md:gap-4 md:py-7 short:gap-2! short:py-3!"
      role="status"
    >
      <h2 className="font-display text-[1.75rem] leading-tight md:text-5xl short:text-2xl!">{title}</h2>
      <p className="text-base leading-snug md:text-lg">{line}</p>
      {e.losses?.length || (e.type === "challenge" && e.truthful && !choosing) ? (
        <ul className="flex flex-wrap items-start justify-center gap-x-6 gap-y-2">
          {e.type === "challenge" && e.truthful && e.claimed && !choosing && (
            <LossCard role={e.claimed} text={t(`cp.ev.swap${e.challengedId === youId ? ".me" : ""}`, { x: ctx.nameOf(e.challengedId) })} player={who(e.challengedId)} />
          )}
          {e.losses?.map((l, i) => (
            <LossCard key={i} role={l.card} lost player={who(l.id)} text={lossText(l, ctx, t)} />
          ))}
        </ul>
      ) : null}
      {then && <p className="font-semibold leading-snug md:text-lg">{then}</p>}
    </motion.div>
  );
}

function LossCard({ role, lost, player, text }: { role: Role; lost?: boolean; player?: Player; text: string }) {
  return (
    <motion.li
      initial={{ opacity: 0, rotateY: 90 }}
      animate={{ opacity: 1, rotateY: 0 }}
      transition={{ duration: 0.3, delay: lost ? 0.25 : 0.1 }}
      className="flex w-34 flex-col items-center gap-1.5 md:w-48 short:w-auto!"
    >
      <span className="relative short:hidden">
        <RoleTile role={role} lost={lost} />
        {player && <span className="absolute -bottom-2 -left-4"><Avatar spirit={player.avatar} color={player.color} size={30} /></span>}
      </span>
      <span className={cx("mt-1 text-sm leading-tight", lost && "font-semibold")}>{text}</span>
    </motion.li>
  );
}

function LastMoves({ history, short, ...ctx }: Ctx & { history: ComplotsEvent[]; short: boolean }) {
  const t = useT();
  const [last, ...older] = history;
  if (!last) return <p className="mx-auto max-w-md rounded-panel bg-paper px-5 py-4 text-center text-lg font-semibold leading-snug">{t("cp.start")}</p>;
  const actor = ctx.who(subject(last));
  return (
    <div className="mx-auto w-full max-w-2xl">
      <motion.div
        key={last.at}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="flex items-center gap-3 rounded-panel bg-paper px-3 py-2.5 md:px-4 md:py-3"
      >
        {actor && <Avatar spirit={actor.avatar} color={actor.color} size={36} />}
        <p aria-live="polite" className="min-w-0 flex-1 font-semibold leading-snug md:text-xl">{summary(last, ctx, t)}</p>
      </motion.div>
      {older.length > 0 && (
        <ol className={cx("mt-1.5 grid gap-1 lg:hidden", short && "[@media(max-height:700px)]:hidden")}>
          {older.slice(0, 2).map((e) => <HistoryLine key={e.at} {...ctx} event={e} />)}
        </ol>
      )}
    </div>
  );
}

function HistoryLine({ event, ...ctx }: Ctx & { event: ComplotsEvent }) {
  const t = useT();
  const actor = ctx.who(subject(event));
  return (
    <li className="flex items-center gap-2 rounded-control bg-paper/50 px-2.5 py-1.5 text-sm leading-snug">
      {actor && <Avatar spirit={actor.avatar} color={actor.color} size={22} />}
      <span className="min-w-0 flex-1">{summary(event, ctx, t)}</span>
    </li>
  );
}

/** Tablet and desktop: everyone's two cards laid out on the table. */
function Seats({ game, youId, who }: Ctx) {
  const t = useT();
  const small = game.players.length > 4;
  return (
    <ul className="mx-auto grid w-full max-w-3xl grid-cols-3 gap-3">
      {game.players.filter((p) => p.id !== youId).map((p) => {
        const player = who(p.id);
        if (!player) return null;
        return (
          <li key={p.id} className={cx("flex min-w-0 flex-col items-center gap-2 rounded-panel bg-paper/50 p-3", !p.alive && "opacity-60")}>
            <span className="flex gap-2">
              {p.revealed.map((r, i) => <RoleTile key={`r${i}`} role={r} lost small={small} />)}
              {Array.from({ length: p.influence }, (_, i) => <CardBack key={i} small={small} />)}
            </span>
            <span className="flex max-w-full items-center gap-2 text-sm">
              <b className={cx("truncate", !p.alive && "line-through")}>{player.name}</b>
              <span className="shrink-0 tabular-nums">🪙 {p.coins}</span>
            </span>
            <span className="sr-only">{t("cp.cards", { n: p.influence })}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Tall phones: the same table, one line per rival, lost roles by name. */
function SeatRows({ game, youId, who }: Ctx) {
  const t = useT();
  return (
    <ul className="mx-auto grid w-full max-w-2xl grid-cols-2 gap-1.5 short:hidden">
      {game.players.filter((p) => p.id !== youId).map((p) => {
        const player = who(p.id);
        if (!player) return null;
        return (
          <li key={p.id} className={cx("flex min-w-0 items-center gap-2 rounded-control bg-paper/50 px-2 py-1.5", !p.alive && "opacity-60")}>
            <Avatar spirit={player.avatar} color={player.color} size={26} dim={!p.alive} />
            <span className="min-w-0">
              <b className={cx("block truncate text-sm leading-tight", !p.alive && "line-through")}>{player.name}</b>
              <span className="mt-1 flex flex-wrap items-center gap-1">
                {Array.from({ length: p.influence }, (_, i) => <span key={i} className="h-6 w-4 bg-[var(--c3)] outline-2 -outline-offset-2 outline-ink" aria-hidden />)}
                <span className="sr-only">{t("cp.cards", { n: p.influence })}</span>
                {p.revealed.map((r, i) => (
                  <span key={`r${i}`} className="print inline-flex h-6 items-center px-1.5 text-xs font-semibold" style={{ background: FACE[r].tint }}>
                    {t(`cp.role.${r}`)}
                  </span>
                ))}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function CardBack({ small }: { small?: boolean }) {
  return (
    <span className={cx("grid h-20 w-[4.4rem] place-items-center bg-[var(--c3)] outline-3 -outline-offset-3 outline-ink", !small && "md:h-26 md:w-20")} aria-hidden>
      <span className="pebble h-8 w-8 bg-table" />
    </span>
  );
}

function RolesMemo({ game, compact }: { game: ComplotsView; compact?: boolean }) {
  const t = useT();
  const total = copies(game);
  return (
    <ul className={cx("grid gap-1.5", compact && "mx-auto w-full max-w-2xl grid-cols-2")}>
      {ROLES.map((r) => (
        <li key={r} className={cx("flex items-center overflow-hidden rounded-lg bg-paper", compact ? "gap-2 pr-1.5" : "gap-3 pr-3")}>
          <span className={cx("print grid h-full min-h-15 shrink-0 place-items-center leading-none", compact ? "w-9 text-xl" : "w-13 text-2xl")} style={{ background: FACE[r].tint }} aria-hidden>
            {FACE[r].emoji}
          </span>
          <span className="min-w-0 flex-1 py-1 leading-tight">
            <span className="flex flex-wrap items-baseline justify-between gap-x-1.5">
              <b className="text-sm">{t(`cp.role.${r}`)}</b>
              <span className="text-xs tabular-nums">{t("cp.seenShort", { n: seen(game, r), total })}</span>
            </span>
            <span className="block text-xs leading-snug">{t(`cp.power.${r}`)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/* ── Bottom: my two cards and my move ───────────────────────────────────── */
function Zone({ wide, picking, onPicking, ...ctx }: Ctx & { wide: boolean; picking: boolean; onPicking: (on: boolean) => void }) {
  const t = useT();
  const { game, youId } = ctx;
  const tall = useMedia("(min-height: 760px)");
  const me = game.players.find((p) => p.id === youId);
  if (!me) return null; // came in mid-game: just watching
  if (!me.alive) {
    return <p className="mx-auto mb-1 w-full max-w-2xl rounded-panel bg-paper/50 px-4 py-3 text-center font-medium">{t("cp.youAreOut")}</p>;
  }
  if (game.youMustLose) return <LoseCard game={game} />;

  const inWindow = game.phase === "react" || game.phase === "blockReact";
  const control = game.phase === "action" && game.currentId === youId
    ? <Actions {...ctx} wide={wide} onPicking={onPicking} />
    : inWindow ? <Reactions {...ctx} /> : null;

  if (wide) {
    return (
      <div className="flex items-stretch justify-center gap-5 pb-1 pt-2">
        <MyCards game={game} revealed={me.revealed} big />
        {control && <div className="flex min-w-0 max-w-xl flex-1 flex-col justify-end">{control}</div>}
      </div>
    );
  }
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-2">
      <div className={cx(picking && "[@media(max-height:600px)]:hidden")}>
        <MyCards game={game} revealed={me.revealed} big={!control && tall} />
      </div>
      {control}
    </div>
  );
}

function MyCards({ game, revealed, big }: { game: ComplotsView; revealed: Role[]; big: boolean }) {
  const t = useT();
  return (
    <div className={cx("grid shrink-0 grid-cols-2", big ? "gap-3 md:w-72 xl:w-80" : "gap-2")} aria-label={t("cp.myCards")}>
      {game.youCards.map((r, i) => <RoleCard key={i} role={r} big={big} />)}
      {revealed.map((r, i) => <RoleCard key={`r${i}`} role={r} big={big} lost />)}
    </div>
  );
}

function RoleCard({ role, big, lost, selected, onClick }: { role: Role; big: boolean; lost?: boolean; selected?: boolean; onClick?: () => void }) {
  const t = useT();
  const { emoji, tint } = FACE[role];
  const Tag = onClick ? motion.button : motion.div;
  const name = `${t(`cp.role.${role}`)}`;
  return (
    <Tag
      {...(onClick ? { type: "button" as const, onClick, "aria-pressed": selected } : {})}
      animate={{ y: selected ? -8 : 0 }}
      transition={{ type: "spring", stiffness: 420, damping: 30 }}
      className={cx(
        "piece relative flex w-full min-w-0 rounded-card",
        big ? "h-[clamp(9.5rem,25dvh,16rem)] flex-col p-1.5 text-center" : "min-h-12 items-center gap-2 px-2.5 text-left",
        lost && "opacity-70",
        selected && "outline-3 outline-hot"
      )}
      style={{ background: tint }}
    >
      {big ? (
        <span className="flex min-h-0 w-full flex-1 flex-col items-center justify-between rounded-md border-2 border-ink px-1.5 pb-2 pt-2">
          <span className="grid min-h-0 flex-1 place-items-center text-5xl leading-none md:text-6xl" aria-hidden>{emoji}</span>
          <span>
            <span className={cx("block font-display text-xl leading-tight xl:text-2xl", lost && "line-through")}>{name}</span>
            <span className="mt-0.5 block min-h-8 text-xs leading-snug md:text-sm">{lost ? t("cp.lost") : t(`cp.power.${role}`)}</span>
          </span>
        </span>
      ) : (
        <>
          <span className="text-2xl leading-none" aria-hidden>{emoji}</span>
          <span className="min-w-0 leading-tight">
            <b className={cx("block truncate", lost && "line-through")}>{name}</b>
            {lost && <span className="block text-xs">{t("cp.lost")}</span>}
          </span>
        </>
      )}
    </Tag>
  );
}

function LoseCard({ game }: { game: ComplotsView }) {
  const t = useT();
  const gameAction = useStore((s) => s.gameAction);
  const [sel, setSel] = useState<number | null>(null);
  const role = sel != null ? game.youCards[sel] : undefined;
  return (
    <div className="mx-auto w-full max-w-md">
      <div className="grid grid-cols-2 gap-3 pb-2.5 pt-3">
        {game.youCards.map((r, i) => <RoleCard key={i} role={r} big selected={sel === i} onClick={() => setSel(i)} />)}
      </div>
      <Button full variant={role ? "danger" : "secondary"} disabled={!role} onClick={() => sel != null && gameAction({ type: "lose", index: sel })}>
        {role ? t("cp.showCard", { role: t(`cp.your.${role}`) }) : t("cp.pickCard")}
      </Button>
    </div>
  );
}

/* ── My turn: pick, check the risk, confirm ─────────────────────────────── */
function Actions({ wide, onPicking, ...ctx }: Ctx & { wide: boolean; onPicking: (on: boolean) => void }) {
  const t = useT();
  const gameAction = useStore((s) => s.gameAction);
  const { game, youId, who } = ctx;
  const [act, setAct] = useState<ComplotsActKind | null>(null);
  useEffect(() => onPicking(act != null), [act]);
  const coins = game.players.find((p) => p.id === youId)?.coins ?? 0;
  const rivals = game.players.filter((p) => p.alive && p.id !== youId);

  /** Why this action is off right now, or null. */
  const blocked = (a: (typeof ACTS)[number]): string | null => {
    if (coins >= MUST_COUP_AT && a.act !== "coup") return t("cp.coupFirst");
    if (a.cost && coins < a.cost) return t("cp.need", { n: a.cost - coins });
    if (a.act === "steal" && rivals.every((p) => p.coins === 0)) return t("cp.noLoot");
    return null;
  };

  const picked = ACTS.find((a) => a.act === act);
  if (picked) {
    return (
      <ActPanel
        {...ctx}
        action={picked}
        rivals={rivals.map((p) => ({ ...p, player: who(p.id) }))}
        onBack={() => setAct(null)}
        onGo={(target) => gameAction({ type: "act", act: picked.act, target })}
      />
    );
  }

  return (
    <div className={cx("grid pb-1", wide ? "grid-cols-3 gap-2.5" : "grid-cols-2 gap-2 short:grid-cols-3")}>
      {ACTS.map((a) => {
        const why = blocked(a);
        const bluff = a.role && !game.youCards.includes(a.role);
        return (
          <button
            key={a.act}
            type="button"
            disabled={!!why}
            onClick={() => setAct(a.act)}
            className={cx(
              "flex min-w-0 flex-col rounded-card text-left leading-tight",
              wide ? "min-h-26 justify-between p-3" : "min-h-16 justify-center px-2.5 py-1.5 max-xs:px-2",
              why ? "bg-paper/45" : "piece transition enabled:hover:-translate-y-0.5"
            )}
          >
            <span className={cx("flex w-full items-center gap-1.5", why && "opacity-60")}>
              <span className={cx("leading-none", wide ? "text-2xl" : "text-lg max-[22rem]:hidden short:hidden")} aria-hidden>{a.emoji}</span>
              {!wide && <b className="min-w-0 flex-1 text-sm leading-tight xs:text-[0.9375rem]">{t(`cp.act.${a.act}`)}</b>}
              <span className={cx("shrink-0 whitespace-nowrap font-bold tabular-nums", wide ? "ml-auto text-lg" : "text-sm")}>{a.delta.replace("-", "−")} 🪙</span>
            </span>
            {wide && <b className={cx("text-lg", why && "opacity-60")}>{t(`cp.act.${a.act}`)}</b>}
            <span className={cx("text-[0.8125rem] leading-tight", !wide && "mt-1", (why || bluff) && "font-semibold")}>
              {why ?? (a.role ? (bluff ? `🎭 ${t("cp.bluffTag", { role: t(`cp.role.${a.role}`) })}` : `✅ ${t("cp.have", { role: t(`cp.the.${a.role}`) })}`) : t(`cp.tag.${a.act}`))}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function ActPanel({
  game,
  action,
  rivals,
  onBack,
  onGo,
}: Ctx & {
  action: (typeof ACTS)[number];
  rivals: (ComplotsView["players"][number] & { player?: Player })[];
  onBack: () => void;
  onGo: (target?: string) => void;
}) {
  const t = useT();
  const { act, role } = action;
  const can = (p: { coins: number }) => act !== "steal" || p.coins > 0;
  const options = rivals.filter(can);
  const [target, setTarget] = useState<string | null>(action.target && options.length === 1 ? options[0].id : null);
  const has = role && game.youCards.includes(role);
  const name = rivals.find((p) => p.id === target)?.player?.name ?? "";
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="rounded-panel bg-paper p-2.5"
    >
      <div className="mb-1 flex items-center gap-1">
        <IconButton icon="back" label={t("cp.back")} onClick={onBack} className="-ml-1 h-10 w-10" />
        <h3 className="min-w-0 flex-1 truncate text-lg font-semibold">
          {t(`cp.act.${act}`)}
        </h3>
        <span className="shrink-0 pr-1 font-bold tabular-nums">{action.delta.replace("-", "−")} 🪙</span>
      </div>
      <p className="px-1 text-sm leading-snug short:hidden">{t(`cp.about.${act}`)}</p>
      {role && (
        <p className={cx("mt-2 rounded-lg px-2.5 py-2 text-sm font-semibold leading-snug", has ? "bg-ink/8" : "border-2 border-dashed border-ink")}>
          {has ? "✅" : "🎭"} {t(has ? "cp.honest" : "cp.bluffWarn", { role: t(`cp.the.${role}`) })}
        </p>
      )}
      {action.target && (
        <div className="mt-2 grid grid-cols-2 gap-1.5 min-[26rem]:grid-cols-3" role="group" aria-label={t("cp.who")}>
          {rivals.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={!can(p)}
              aria-pressed={target === p.id}
              onClick={() => setTarget(p.id)}
              className={cx(
                "flex min-h-12 min-w-0 items-center gap-2 rounded-control px-2 py-1 text-left ring-inset transition",
                target === p.id ? "ring-3 ring-hot" : "ring-1 ring-line",
                !can(p) && "opacity-55"
              )}
            >
              <Avatar spirit={p.player?.avatar ?? "craie"} color={p.player?.color ?? "#ccc"} size={28} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{p.player?.name}</span>
                {can(p) ? (
                  <span className="flex items-center gap-1.5 text-xs tabular-nums">🪙 {p.coins} <Influence hidden={p.influence} revealed={p.revealed} /></span>
                ) : (
                  <span className="block truncate text-xs">{t("cp.broke")}</span>
                )}
              </span>
            </button>
          ))}
        </div>
      )}
      <Button full className="sticky bottom-1 z-10 mt-2.5 disabled:bg-[color-mix(in_oklab,var(--color-ink)_50%,white)] disabled:opacity-100" disabled={action.target && !target} onClick={() => onGo(target ?? undefined)}>
        {action.target && !target ? t("cp.pickSomeone") : t(`cp.do.${act}`, { name })}
      </Button>
    </motion.div>
  );
}

/* ── The reaction window: the heart of the game ─────────────────────────── */
function Reactions({ game, youId, nameOf }: Ctx) {
  const t = useT();
  const gameAction = useStore((s) => s.gameAction);
  const p = game.pending!;
  const role = BLOCKER[p.act];
  const has = role && game.youCards.includes(role);

  if (!game.youCanPass) {
    const speaker = game.phase === "blockReact" ? p.blockerId : p.actorId;
    const waiting = game.players
      .filter((x) => x.alive && x.id !== speaker && x.id !== youId && !game.passed.includes(x.id) && (!p.proven || game.phase === "blockReact" || x.id === p.targetId))
      .map((x) => nameOf(x.id));
    return (
      <div className="rounded-panel bg-paper/50 px-4 py-3 text-center">
        {game.passed.includes(youId ?? "") && <p className="font-semibold">{t("cp.youPassed")}</p>}
        {waiting.length > 0 && <p className="text-sm leading-snug">{t("cp.waitingOn", { names: joinNames(waiting, t("cp.and")) })}</p>}
      </div>
    );
  }

  const two = game.youCanBlock && game.youCanChallenge;
  return (
    <div className="flex flex-col gap-2 pb-1">
      <div className={cx("grid gap-2", two && "grid-cols-2")}>
        {game.youCanBlock && role && (
          <BigChoice onClick={() => gameAction({ type: "block" })} hint={`${has ? "✅" : "🎭"} ${t(has ? "cp.blockHave" : "cp.blockBluff")}`}>
            {t("cp.block", { role: t(`cp.the.${role}`) })}
          </BigChoice>
        )}
        {game.youCanChallenge && (
          <BigChoice danger onClick={() => gameAction({ type: "challenge" })} hint={t("cp.liarHint")}>
            <span className="whitespace-nowrap font-display text-xl leading-none xs:text-2xl">{t("cp.liar")}</span>
          </BigChoice>
        )}
      </div>
      <Button full variant="secondary" size="lg" onClick={() => gameAction({ type: "pass" })}>{t("cp.pass")}</Button>
    </div>
  );
}

function BigChoice({ children, hint, danger, onClick }: { children: ReactNode; hint: string; danger?: boolean; onClick: () => void }) {
  return (
    <Button full variant={danger ? "danger" : "primary"} className="min-h-20 flex-col gap-1 px-2.5 py-2" onClick={onClick}>
      <span>{children}</span>
      <span className="text-xs font-medium leading-tight">{hint}</span>
    </Button>
  );
}

/* ── Game over ──────────────────────────────────────────────────────────── */
function GameOver(ctx: Ctx) {
  const t = useT();
  const { room, game, youId, who, nameOf } = ctx;
  const ranks = game.players
    .flatMap((p) => {
      const player = who(p.id);
      if (!player) return [];
      const won = p.id === game.winnerId;
      return {
        player,
        // Last to fall, best placed.
        rank: won ? 1 : 1 + game.out.length - Math.max(0, game.out.indexOf(p.id)),
        detail: won
          ? t("cp.kept", { n: p.coins })
          : t("cp.fell", { roles: joinNames(p.revealed.map((r) => t(`cp.role.${r}`)), t("cp.and")) }),
      };
    })
    .sort((a, b) => a.rank - b.rank)
    .map((r, i) => ({ ...r, rank: i + 1 })); // no gap for someone who left
  const e = game.lastEvent;
  return (
    <Results
      room={room}
      title={game.winnerId === youId ? t("cp.youWin") : t("cp.wins", { name: nameOf(game.winnerId) })}
      subtitle={e?.eliminatedId ? summary(e, ctx, t) : undefined}
      ranks={ranks}
    />
  );
}

/* ── Words ──────────────────────────────────────────────────────────────── */
type Voice = Pick<Ctx, "game" | "youId" | "nameOf">;

function lossText(l: NonNullable<ComplotsEvent["losses"]>[number], { youId, nameOf }: Voice, t: T) {
  const me = l.id === youId ? ".me" : "";
  const x = nameOf(l.id);
  const loses = t(`cp.ev.loses${me}`, { x, role: t(me ? `cp.your.${l.card}` : `cp.the.${l.card}`) });
  return l.eliminated ? `${loses} ${t("cp.ev.out")}` : loses;
}

/** Whose face goes next to the sentence. */
const subject = (e: ComplotsEvent) => (e.type === "challenge" ? e.challengedId : e.type === "blocked" ? e.blockerId : e.actorId);

/** The plain fact, without its consequences. */
function fact(e: ComplotsEvent, { youId, nameOf }: Voice, t: T): string {
  if (e.type === "challenge") {
    const me = e.challengedId === youId ? ".me" : "";
    return t(`cp.ev.${e.truthful ? "truth" : "lie"}${me}`, { x: nameOf(e.challengedId), role: e.claimed ? t(`cp.the.${e.claimed}`) : "" });
  }
  const second = e.type === "blocked" ? e.blockerId : e.targetId;
  const voice = e.actorId === youId ? ".you" : second === youId ? ".me" : "";
  return t(`cp.ev.${e.type}${voice}`, {
    a: nameOf(e.actorId),
    b: nameOf(second),
    n: e.amount ?? 0,
    role: e.blockRole ? t(`cp.the.${e.blockRole}`) : "",
  });
}

const summary = (e: ComplotsEvent, v: Voice, t: T) =>
  [fact(e, v, t), ...(e.losses ?? []).map((l) => lossText(l, v, t))].join(" ");

function verdictWords(e: ComplotsEvent, v: Voice, t: T): { title: string; line: string; then?: string } {
  if (e.type !== "challenge") {
    return {
      title: e.type === "blocked" || e.type === "coup" || e.type === "assassinated" ? t(`cp.title.${e.type}`) : t(`cp.act.${e.act}`),
      line: fact(e, v, t),
      then: e.type === "blocked" ? t(e.act === "assassin" ? "cp.then.cancelledPaid" : "cp.then.cancelled") : undefined,
    };
  }
  const voice = e.challengerId === v.youId ? ".you" : e.challengedId === v.youId ? ".me" : "";
  const line = t(`cp.ev.called${e.truthful ? "Truth" : "Lie"}${voice}`, {
    c: v.nameOf(e.challengerId),
    x: v.nameOf(e.challengedId),
    role: e.claimed ? t(`cp.the.${e.claimed}`) : "",
  });
  const onBlock = !!e.blockerId && e.challengedId === e.blockerId;
  const targetIn = v.game.players.some((p) => p.id === e.targetId && p.alive);
  let then: string | undefined;
  if (onBlock) then = t(e.truthful ? "cp.then.blockHolds" : `cp.then.${e.act}`);
  else if (!e.truthful) then = t(e.act === "assassin" ? "cp.then.cancelledPaid" : "cp.then.cancelled");
  else if (e.act === "tax") then = t("cp.then.tax");
  else if (targetIn) then = t(`cp.then.canBlock${e.targetId === v.youId ? ".me" : ""}`, { b: v.nameOf(e.targetId) });
  return { title: fact(e, v, t), line, then };
}

const joinNames = (names: string[], and: string) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} ${and} ${names.at(-1)}`;

/** Copies of each role in the box (a fourth one with six players). */
const copies = (game: ComplotsView) => (game.players.length >= 6 ? 4 : 3);
/** Copies I can see: face-up anywhere, or in my own hand. */
const seen = (game: ComplotsView, role: Role) =>
  [...game.players.flatMap((p) => p.revealed), ...game.youCards].filter((r) => r === role).length;

/* ── Hooks ──────────────────────────────────────────────────────────────── */
function useEventSound(game: ComplotsView, youId: string | null) {
  const e = game.lastEvent;
  const lost = e?.losses?.at(-1);
  useEffect(() => {
    if (!e) return;
    if (lost) playSound(lost.id === youId ? "wrong" : "flip");
    else playSound(e.type === "challenge" ? "flip" : "place");
  }, [e?.at, e?.losses?.length]);
  const asked = (game.phase === "action" && game.currentId === youId) || game.youCanPass || game.youMustLose;
  useEffect(() => {
    if (asked) playSound("pop");
  }, [asked, game.phase]);
  useEffect(() => {
    if (game.over && game.winnerId === youId) playSound("win");
  }, [game.over]);
}
