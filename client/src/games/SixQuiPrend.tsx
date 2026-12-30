import { useEffect, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { bullHeads, type Player, type RoomState, type SixQuiPrendView, type SixTurnEntry } from "@shared";
import { Avatar, Button, cx } from "@/components/primitives";
import { playSound } from "@/lib/sound";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/useT";
import { Hand, PlayerStrip, Results, StatusBar, useSize } from "./kit";
import { RoundScores } from "./RoundScores";

type View = SixQuiPrendView;

const SLOTS = 6;
const RATIO = 1.42;
const CHIP = 1.12;
const sum = (cards: number[]) => cards.reduce((s, c) => s + bullHeads(c), 0);

/** Where the server would put this card right now (-1: lower than every row). */
function targetRow(rows: number[][], card: number): number {
  let best = -1;
  rows.forEach((r, i) => {
    const tail = r[r.length - 1];
    if (tail < card && (best < 0 || tail > rows[best][rows[best].length - 1])) best = i;
  });
  return best;
}

/* ── The cards ───────────────────────────────────────────────────────────── */

/** The more heads, the hotter the card. The heads are always drawn too. */
const FACE: Record<number, string> = {
  1: "print bg-paper text-ink",
  2: "print bg-[var(--hue-blue)] text-ink",
  3: "print bg-[var(--hue-yellow)] text-ink",
  5: "print bg-[var(--hue-orange)] text-ink",
  7: "print bg-[var(--hue-red)] text-ink",
};

function BullHead({ size, className }: { size: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 20" width={size} height={(size * 20) / 24} fill="currentColor" aria-hidden className={cx("shrink-0", className)}>
      <path d="M8 6.2C4.6 6.2 2.4 4 2.2.6 0 5 1.6 9.4 6 9.8l1.6 6.4C8.3 18.6 10 20 12 20s3.7-1.4 4.4-3.8L18 9.8c4.4-.4 6-4.8 3.8-9.2C21.6 4 19.4 6.2 16 6.2c-1.3-.6-2.6-.9-4-.9s-2.7.3-4 .9z" />
    </svg>
  );
}

/** `visible`: px of the card that show when the next one overlaps it.
 *  `chip`: just the number, for the small cards waiting to be placed. */
function Card({ value, width, visible, chip }: { value: number; width: number; visible?: number; chip?: boolean }) {
  const covered = visible != null && visible < width;
  const room = covered ? visible : width;
  const digits = String(value).length;
  const size = Math.min(width * (digits > 2 ? 0.44 : 0.56), (room - 5) / (digits * 0.6));
  const heads = bullHeads(value);
  const icon = Math.min(room / 3.7, width * 0.23);
  return (
    <span
      className={cx(
        "flex flex-col overflow-hidden rounded-card shadow-[0_0_0_1px_rgb(20_32_58/.2),0_3px_0_0_var(--c0)]",
        FACE[heads],
        covered ? "items-start" : "items-center",
        chip ? "justify-center" : "justify-between"
      )}
      style={{ width, height: width * (chip ? CHIP : RATIO), padding: chip ? 0 : `${width * 0.09}px ${covered ? 3 : 0}px ${width * 0.1}px` }}
    >
      <span
        className={cx("leading-none tabular-nums", size >= 20 ? "font-display" : "font-extrabold tracking-tighter")}
        style={{ fontSize: Math.max(13, size) }}
      >
        {value}
      </span>
      {!chip && (
        <span className={cx("flex flex-wrap gap-px", !covered && "justify-center")} style={{ width: icon * 3 + 3 }}>
          {Array.from({ length: heads }, (_, i) => <BullHead key={i} size={icon} />)}
        </span>
      )}
    </span>
  );
}

/* ── Replay ──────────────────────────────────────────────────────────────────
   The server resolves a whole turn at once. We show it card by card, starting
   from `lastStartRows` (a taken row is gone from the final `rows`).           */

const FIRST_MS = 900; // read the revealed cards before the first one moves
const STEP_MS = 620;
const TAKE_MS = 1350; // the 6th card lands, then the row leaves
const HOLD_MS = 1000; // look at the final table

function useReplay(game: View) {
  const key = JSON.stringify(game.lastStartRows ?? null);
  const entries = game.lastTurn ?? [];
  const sig = `${key}|${entries.length}`;
  // What's there on arrival (refresh, reconnect) has already been seen.
  const [pos, setPos] = useState({ key, done: entries.length, taking: false });
  const [seen, setSeen] = useState(sig);
  const { done, taking } = pos.key === key ? pos : { done: 0, taking: false };
  const next: SixTurnEntry | undefined = entries[done];

  useEffect(() => {
    if (!next) {
      const id = window.setTimeout(() => setSeen(sig), HOLD_MS);
      return () => clearTimeout(id);
    }
    const id = window.setTimeout(
      () => {
        if (next.tookRow && !taking) {
          playSound("scoop");
          setPos({ key, done, taking: true });
        } else {
          playSound("place");
          setPos({ key, done: done + 1, taking: false });
        }
      },
      taking ? TAKE_MS : done === 0 ? FIRST_MS : STEP_MS
    );
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, done, taking]);

  const rows = (game.lastStartRows ?? game.rows).map((r) => [...r]);
  for (const e of entries.slice(0, done)) rows[e.rowIndex] = e.tookRow ? [e.card] : [...rows[e.rowIndex], e.card];
  const placed = new Set(entries.slice(0, done).map((e) => e.card));
  // A 6th card is seen landing on the last slot before its row is taken.
  if (taking && next && rows[next.rowIndex].length === SLOTS - 1) {
    rows[next.rowIndex].push(next.card);
    placed.add(next.card);
  }

  return {
    rows,
    placed,
    taking: taking ? next : undefined,
    last: entries[done - 1] as SixTurnEntry | undefined,
    /** Still showing the last turn: nobody picks yet. */
    busy: entries.length > 0 && seen !== sig,
    /** Heads this player will get from cards that haven't moved yet. */
    pending: (id: string) => entries.slice(done).reduce((s, e) => s + (e.playerId === id ? e.gained : 0), 0),
  };
}

/* ── The table ───────────────────────────────────────────────────────────── */

const FLY = { type: "spring", stiffness: 260, damping: 28 } as const;

function Table({
  rows,
  preview,
  taking,
  taker,
  onTake,
}: {
  rows: number[][];
  /** The card you're holding over the table. */
  preview: number | null;
  taking?: SixTurnEntry;
  taker?: Player;
  /** Set when you must take a row. */
  onTake?: (row: number) => void;
}) {
  const t = useT();
  const { ref, width, height } = useSize<HTMLDivElement>();
  const gap = width > 600 ? 8 : 4;
  const pad = 5;
  const total = width > 600 ? 84 : 46;
  const w = Math.floor(
    Math.max(28, Math.min((width - 2 * pad - total - SLOTS * gap) / SLOTS, ((height - 3 * gap - 6) / 4 - 2 * pad) / RATIO, 118))
  );
  // Tall phones: width is the limit, so let the rows breathe instead.
  const rowGap = Math.max(gap, Math.min(16, (height - 4 * (w * RATIO + 2 * pad) - 6) / 3));
  const target = preview == null ? -1 : targetRow(rows, preview);

  return (
    <div ref={ref} className="relative min-h-52 flex-1">
      {width > 0 && (
        <div className="absolute inset-0 flex flex-col items-center justify-center" style={{ gap: rowGap }}>
          {rows.map((row, i) => {
            const heads = sum(row);
            const taken = taking?.rowIndex === i;
            const ghost = target === i ? row.length : -1;
            const label = t(heads === 1 ? "sixqp.head" : "sixqp.heads", { n: heads });
            const Tag = onTake ? "button" : "div";
            return (
              <Tag
                key={i}
                {...(onTake
                  ? { type: "button" as const, onClick: () => onTake(i), "aria-label": t("sixqp.takeRow", { heads: label }) }
                  : { role: "group", "aria-label": t("sixqp.row", { n: i + 1, heads: label }) })}
                className={cx(
                  "flex items-center rounded-control transition-colors",
                  onTake
                    ? "bg-paper outline-3 -outline-offset-3 outline-hot hover:bg-paper/80"
                    : taken
                      ? "bg-bad"
                      : ghost >= 0
                        ? "bg-paper/80"
                        : "bg-paper/50"
                )}
                style={{ gap, padding: pad }}
              >
                {Array.from({ length: SLOTS }, (_, k) => {
                  const card = row[k];
                  const danger = k === SLOTS - 1;
                  return (
                    <span key={k} className="relative block" style={{ width: w, height: w * RATIO }}>
                      {card == null && k !== ghost && (
                        <span
                          className={cx(
                            "grid h-full place-items-center rounded-card border-2 border-dashed text-sm font-bold",
                            danger ? "border-bad bg-bad/10" : "border-ink/20"
                          )}
                        >
                          {danger && t("sixqp.sixth")}
                        </span>
                      )}
                      {k === ghost && preview != null && (
                        <span className={cx("block h-full rounded-card outline-3", danger ? "outline-bad" : "outline-hot")}>
                          <span className="block opacity-60"><Card value={preview} width={w} /></span>
                        </span>
                      )}
                      {card != null && (
                        <motion.span layoutId={`six-${card}`} transition={FLY} className="relative z-10 block">
                          <motion.span
                            className="block"
                            initial={false}
                            animate={taken && card !== taking.card ? { y: -w * 1.2, opacity: 0, scale: 0.6 } : { y: 0, opacity: 1, scale: 1 }}
                            transition={{ delay: taken ? 0.5 + k * 0.08 : 0, duration: taken ? 0.3 : 0 }}
                          >
                            <Card value={card} width={w} />
                          </motion.span>
                        </motion.span>
                      )}
                    </span>
                  );
                })}
                {/* What the row costs, or who is paying for it right now. */}
                <span
                  className={cx(
                    "flex flex-col items-center justify-center gap-0.5 self-stretch rounded-card font-bold leading-none tabular-nums",
                    onTake && "bg-ink text-paper",
                    taken && "text-night"
                  )}
                  style={{ width: total }}
                >
                  {taken && taker ? (
                    <>
                      <Avatar spirit={taker.avatar} color={taker.color} size={24} />
                      <span className="mt-1 text-lg">+{taking.gained}</span>
                    </>
                  ) : (
                    <>
                      <span className="text-xl">{ghost === SLOTS - 1 || onTake ? `+${heads}` : heads}</span>
                      <BullHead size={18} />
                    </>
                  )}
                </span>
              </Tag>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Everything revealed this turn, lowest first. Cards leave from here. */
function Tray({
  cards,
  players,
  placed,
  current,
}: {
  cards: { playerId: string; card: number }[];
  players: Record<string, Player>;
  placed: Set<number>;
  current?: number | null;
}) {
  const t = useT();
  const { ref, width } = useSize<HTMLUListElement>();
  const w = Math.min(width > 600 ? 52 : 34, Math.floor(width / Math.max(1, cards.length)) - 4);
  return (
    <ul ref={ref} aria-label={t("sixqp.revealed")} className="flex w-full items-start justify-center gap-1">
      {width > 0 &&
        cards.map(({ playerId, card }) => {
          const p = players[playerId];
          return (
            <li key={card} className="relative" style={{ width: w, height: w * CHIP + 18 }}>
              {placed.has(card) ? (
                <span className="block rounded-card border-2 border-dashed border-ink/25" style={{ height: w * CHIP }} />
              ) : (
                <motion.span
                  layoutId={`six-${card}`}
                  transition={FLY}
                  className={cx("relative z-10 block rounded-card", card === current && "outline-3 outline-hot")}
                >
                  <Card value={card} width={w} chip />
                </motion.span>
              )}
              {p && (
                <span className="absolute bottom-0 left-1/2 z-20 -translate-x-1/2 leading-none">
                  <Avatar spirit={p.avatar} color={p.color} size={20} />
                </span>
              )}
            </li>
          );
        })}
    </ul>
  );
}

function MyHand({ cards, held, onPick }: { cards: number[]; held: number | null; onPick?: (card: number) => void }) {
  const t = useT();
  const { ref, width } = useSize<HTMLDivElement>();
  const w = Math.round(Math.max(window.innerHeight > 760 ? 56 : 48, Math.min(width / 8.5, 88)));
  const visible = cards.length > 1 ? Math.min(w, (width - w) / (cards.length - 1)) : w;
  return (
    // Same height from the first card to the last, so the table never jumps.
    <div ref={ref} className="shrink-0" style={{ height: w * RATIO + 16 }}>
      {width > 0 && (
        <Hand cardWidth={w} minVisible={24}>
          {cards.map((c, i) => {
            const heads = bullHeads(c);
            return (
              <motion.button
                key={c}
                type="button"
                layoutId={`six-${c}`}
                aria-pressed={c === held}
                aria-label={t("sixqp.card", { card: c, heads: t(heads === 1 ? "sixqp.head" : "sixqp.heads", { n: heads }) })}
                disabled={!onPick}
                onClick={() => onPick?.(c)}
                transition={FLY}
                // A lifted card never hides the number of the next one.
                style={{ zIndex: i }}
                className="relative block"
              >
                <span
                  className={cx(
                    "block rounded-card transition-transform duration-150",
                    c === held && "-translate-y-2.5 outline-3 outline-hot"
                  )}
                >
                  <Card value={c} width={w} visible={i === cards.length - 1 ? undefined : visible} />
                </span>
              </motion.button>
            );
          })}
        </Hand>
      )}
    </div>
  );
}

/* ── The screen ──────────────────────────────────────────────────────────── */

export function SixQuiPrend({ room }: { room: RoomState }) {
  const t = useT();
  const game = room.game as View;
  const youId = useStore((s) => s.youId);
  const gameAction = useStore((s) => s.gameAction);
  const players = Object.fromEntries(room.players.map((p) => [p.id, p])) as Record<string, Player>;
  const replay = useReplay(game);

  // The card you're considering. Nothing is sent until you confirm.
  const [picked, setPicked] = useState<number | null>(null);
  const turnKey = `${game.match.round}-${game.turn}-${game.phase}`;
  useEffect(() => setPicked(null), [turnKey]);

  const heads = (n: number) => t(n === 1 ? "sixqp.head" : "sixqp.heads", { n });
  const name = (id?: string | null) => players[id ?? ""]?.name ?? "…";
  const say = (key: string, id: string, params: Record<string, string | number>) =>
    t(id === youId ? `${key}You` : key, { name: name(id), ...params });

  const timer =
    !replay.busy && game.deadline ? { start: game.deadline - (game.duration ?? 0), deadline: game.deadline } : undefined;

  if (game.phase === "done" && !replay.busy) {
    if (game.over) return <Final room={room} game={game} players={players} />;
    return (
      <RoundScores
        room={room}
        title={t("sixqp.roundOver", { n: game.match.round })}
        target={t("sixqp.target", { n: game.match.scoreTarget })}
        timer={timer}
        rows={game.players
          .filter((p) => players[p.id])
          .map((p) => ({ player: players[p.id], round: p.bulls, total: game.match.totals[p.id] ?? 0 }))}
      />
    );
  }

  const seated = game.players.some((p) => p.id === youId);
  const choosing = game.phase === "choosing" && !replay.busy;
  const locked = game.youChoseCard ?? null;
  const held = choosing ? (picked ?? locked) : null;
  const considering = held != null && held !== locked;
  const mustTake = game.phase === "takeRow" && !replay.busy && game.pendingPlayerId === youId;
  const mine = mustTake || (choosing && seated && (locked == null || considering));
  const missing = game.players.filter((p) => !p.hasChosen && p.id !== youId);

  /* One sentence for what's going on, one more for what's good to know. */
  let main: string;
  let more: string | null = null;
  if (replay.busy) {
    const { taking, last } = replay;
    const taken = taking ?? (last?.tookRow ? last : undefined);
    main = taken
      ? say("sixqp.scoops", taken.playerId, { heads: heads(taken.gained) })
      : last
        ? say("sixqp.placed", last.playerId, { card: last.card })
        : t("sixqp.reveal");
  } else if (game.phase === "takeRow") {
    main = t(mustTake ? "sixqp.chooseRow" : "sixqp.waitRow", { name: name(game.pendingPlayerId), card: game.pendingCard ?? "" });
    if (mustTake) more = t("sixqp.chooseRowAuto");
  } else if (considering) {
    const row = game.rows[targetRow(game.rows, held)];
    main = !row
      ? t("sixqp.previewLow", { card: held })
      : row.length === SLOTS - 1
        ? t("sixqp.previewSixth", { card: held, heads: heads(sum(row)) })
        : t("sixqp.previewAfter", { card: held, tail: row[row.length - 1] });
  } else if (locked != null && missing.length > 0) {
    const key = missing.length === 1 ? "sixqp.waitOne" : missing.length === 2 ? "sixqp.waitTwo" : "sixqp.waitMany";
    main = t(key, { name: name(missing[0].id), n: missing.length - 1 });
  } else {
    main = t(seated ? "sixqp.pick" : "sixqp.watch");
    const paid = (game.lastTurn ?? []).filter((e) => e.gained > 0);
    if (timer && seated) more = t("sixqp.auto");
    else if (paid.length)
      more = t("sixqp.lastTurn", {
        list: paid.map((e) => `${e.playerId === youId ? t("common.youCap") : name(e.playerId)} +${e.gained}`).join(", "),
      });
  }

  const showTray = !!game.turnCards && (replay.busy || game.phase === "takeRow");
  const activeId = replay.busy
    ? (replay.taking ?? replay.last)?.playerId
    : game.phase === "takeRow"
      ? game.pendingPlayerId
      : null;

  let action: ReactNode = null;
  if (showTray)
    action = (
      <Tray
        cards={game.turnCards!}
        players={players}
        placed={replay.placed}
        current={replay.busy ? replay.taking?.card : game.pendingCard}
      />
    );
  else if (choosing && seated)
    action = considering ? (
      <Button full className="max-w-md" onClick={() => gameAction({ type: "choose", card: held })}>
        {t(locked != null ? "sixqp.playInstead" : "sixqp.play", { card: held })}
      </Button>
    ) : locked != null ? (
      <div className="flex items-center gap-3">
        <span className="font-semibold">{t("sixqp.locked", { card: locked })}</span>
        <Button variant="secondary" onClick={() => gameAction({ type: "unchoose" })}>{t("sixqp.takeBack")}</Button>
      </div>
    ) : (
      <p className="text-center">{t("sixqp.hint")}</p>
    );

  return (
    <div className="flex flex-1 flex-col short:grid short:grid-cols-[21.5rem_minmax(0,1fr)] short:grid-rows-[auto_auto_minmax(0,1fr)_auto] short:gap-x-3">
      <div className="shrink-0 short:col-span-2">
        <StatusBar mine={mine} timer={timer} aside={mustTake ? undefined : t("sixqp.turn", { n: game.turn, total: game.totalTurns })}>
          <span className="flex min-h-10 flex-col justify-center">
            <span>{main}</span>
            {more && <span className="text-sm font-normal">{more}</span>}
          </span>
        </StatusBar>
      </div>
      <PlayerStrip
        className="short:col-start-2 short:!mx-0 short:!px-0"
        seats={game.players
          .filter((p) => players[p.id])
          .map((p) => ({
            player: players[p.id],
            active: p.id === activeId,
            value: (
              <span className="inline-flex items-center gap-1 font-bold">
                {/* `totals` already holds this round once it's done. */}
                {(game.match.totals[p.id] ?? 0) + (game.phase === "done" ? 0 : p.bulls) - replay.pending(p.id)}
                <BullHead size={14} />
              </span>
            ),
            note: choosing && p.hasChosen ? t("sixqp.hasPlayed") : null,
          }))}
      />
      <div className="flex min-h-0 flex-1 flex-col short:col-start-1 short:row-span-3 short:row-start-2">
        <Table
          rows={replay.busy ? replay.rows : game.rows}
          preview={held}
          taking={replay.taking}
          taker={players[replay.taking?.playerId ?? ""]}
          onTake={mustTake ? (rowIndex) => gameAction({ type: "takeRow", rowIndex }) : undefined}
        />
      </div>
      <div className="mt-1.5 grid h-15 shrink-0 place-items-center sm:h-22 short:h-auto">{action}</div>
      {seated && (
        <MyHand cards={game.hand} held={held} onPick={choosing ? setPicked : undefined} />
      )}
    </div>
  );
}

function Final({ room, game, players }: { room: RoomState; game: View; players: Record<string, Player> }) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const { totals, round } = game.match;
  const winners = game.winnerIds ?? [];
  const names = winners.map((id) => (id === youId ? t("common.youCap") : players[id]?.name ?? "…"));
  return (
    <Results
      room={room}
      title={
        winners.length > 1
          ? t("round.tie")
          : winners[0] === youId
            ? t("round.winYou")
            : t("round.win", { name: names[0] ?? "…" })
      }
      subtitle={winners.length > 1 ? t("round.tieWith", { list: names.join(", ") }) : t("sixqp.fewest")}
      ranks={game.players
        .filter((p) => players[p.id])
        .sort((a, b) => totals[a.id] - totals[b.id])
        .map((p) => ({
          player: players[p.id],
          rank: 1 + game.players.filter((o) => totals[o.id] < totals[p.id]).length,
          score: (
            <span className="inline-flex items-center gap-1.5 text-lg">
              {totals[p.id]}
              <BullHead size={18} />
            </span>
          ),
          detail: round > 1 ? t("sixqp.lastRound", { n: `+${p.bulls}` }) : undefined,
        }))}
    />
  );
}
