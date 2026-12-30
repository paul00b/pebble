// The game kit: the few pieces every game shares, so that "whose turn is it",
// "how long is left", "who's winning" and "what now" always look and sit the same.

import { Children, isValidElement, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import type { Player, RoomState } from "@shared";
import { Avatar, Button, cx } from "@/components/primitives";
import { Camp } from "@/components/Camp";
import { Celebration } from "@/components/Celebration";
import { useStore } from "@/lib/store";
import { useClock, remaining, serverNow } from "@/lib/useClock";
import { useT } from "@/lib/useT";

/* ── Status ─────────────────────────────────────────────────────────────── */
/** The one line that says what's happening. Top of every game, always there.
 *  Warm = you must act. Cold = you watch. Keep the text under ~40 characters. */
export function StatusBar({
  mine,
  children,
  timer,
  aside,
}: {
  mine: boolean;
  children: ReactNode;
  timer?: { start: number; deadline: number };
  /** Small right-hand fact: round number, cards left… */
  aside?: ReactNode;
}) {
  return (
    <div
      data-light={mine ? "" : undefined}
      className={cx(
        "rim relative mb-2 flex min-h-12 shrink-0 items-center gap-3 overflow-hidden px-3.5 py-1.5 text-lg",
        mine ? "sheen bg-hot text-night" : "bg-paper text-ink"
      )}
    >
      <p role="status" className="min-w-0 flex-1 leading-none">{children}</p>
      {aside && <span className="shrink-0 text-base max-[350px]:hidden">{aside}</span>}
      {timer && <Countdown {...timer} />}
      {timer && <TimerLine {...timer} mine={mine} />}
    </div>
  );
}

function Countdown({ start, deadline }: { start: number; deadline: number }) {
  const { seconds } = remaining(useClock(250), start, deadline);
  const s = Math.ceil(seconds);
  return (
    <span className="shrink-0 text-2xl leading-none" aria-hidden>
      {s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : s}
    </span>
  );
}

function TimerLine({ start, deadline, mine }: { start: number; deadline: number; mine: boolean }) {
  const { fraction } = remaining(useClock(100), start, deadline);
  return (
    <span
      aria-hidden
      className={cx("absolute inset-x-0 bottom-0 h-1.5 origin-left", mine ? "bg-night" : fraction < 0.25 ? "bg-bad" : "bg-ink")}
      style={{ transform: `scaleX(${fraction})` }}
    />
  );
}

/* ── Players ────────────────────────────────────────────────────────────── */
export interface SeatInfo {
  player: Player;
  /** Whose turn it is. Gets the warm frame and is kept in view. */
  active?: boolean;
  /** Eliminated / sitting out. */
  out?: boolean;
  /** The number that matters (score, cards, coins, hearts). Short. */
  value?: ReactNode;
  /** Tiny state right of the value: "a joué", 🛡️… */
  note?: ReactNode;
  onClick?: () => void;
  /** Can be picked as a target right now. */
  targetable?: boolean;
}

/** One row of players that scrolls sideways when it doesn't fit, so it always
 *  costs the same height whether you're 2 or 16. */
export function PlayerStrip({ seats, className }: { seats: SeatInfo[]; className?: string }) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const ref = useRef<HTMLUListElement>(null);
  const activeId = seats.find((s) => s.active)?.player.id;

  useEffect(() => {
    const ul = ref.current;
    const li = ul?.querySelector<HTMLElement>("[data-active]");
    if (!ul || !li) return;
    ul.scrollTo({ left: li.offsetLeft - (ul.clientWidth - li.clientWidth) / 2, behavior: "smooth" });
  }, [activeId]);

  return (
    <ul ref={ref} className={cx("no-scrollbar relative -mx-3 flex shrink-0 gap-1.5 overflow-x-auto px-3 py-1.5 sm:-mx-4 sm:px-4", className)}>
      {seats.map(({ player: p, active, out, value, note, onClick, targetable }, i) => {
        const Tag = onClick ? "button" : "div";
        return (
          <li key={p.id} data-active={active || undefined} data-light={active ? "soft" : undefined} className={cx("shrink-0", i === 0 && "ml-auto", i === seats.length - 1 && "mr-auto")}>
            <Tag
              {...(onClick ? { type: "button" as const, onClick } : {})}
              className={cx(
                "flex min-h-12 items-center gap-2.5 py-1.5 pl-2 pr-3 text-left",
                active ? "rim bg-paper" : "bg-paper/50",
                targetable && "outline-3 -outline-offset-3 outline-hot",
                out && "opacity-60"
              )}
            >
              <Avatar spirit={p.avatar} color={p.color} size={34} ring={active} dim={!p.connected || out} />
              <span className="min-w-0">
                <span className={cx("block max-w-[7.5rem] truncate leading-none", active && "text-hot", out && "line-through")}>
                  {p.id === youId ? t("common.youCap") : p.name}
                </span>
                {(value != null || note != null) && (
                  <span className="flex items-center mt-0.5 gap-1.5 leading-none">
                    {value}
                    {note != null && <span className="text-soft">{note}</span>}
                  </span>
                )}
              </span>
            </Tag>
          </li>
        );
      })}
    </ul>
  );
}

/* ── Hand ───────────────────────────────────────────────────────────────── */
/** Cards in one row that overlap just enough to fit. Never wraps, never
 *  scrolls. Each child is one card, `cardWidth` px wide. */
export function Hand({
  children,
  cardWidth,
  gap = 8,
  minVisible = 26,
  className,
}: {
  children: ReactNode;
  cardWidth: number;
  gap?: number;
  /** Narrowest sliver of a covered card. Below that the hand scrolls. */
  minVisible?: number;
  className?: string;
}) {
  const { ref, width } = useSize<HTMLDivElement>();
  const cards = Children.toArray(children);
  const n = cards.length;
  const fit = n > 1 ? (width - cardWidth) / (n - 1) : cardWidth + gap;
  const stride = Math.max(minVisible, Math.min(cardWidth + gap, fit));
  return (
    <div ref={ref} className={cx("w-full shrink-0", stride * (n - 1) + cardWidth > width + 1 && "no-scrollbar overflow-x-auto", className)}>
      {/* pt leaves room for a selected card to lift */}
      <div className="mx-auto flex pt-3" style={{ width: Math.max(0, stride * (n - 1) + cardWidth) }}>
        {cards.map((c, i) => (
          <div key={isValidElement(c) && c.key != null ? c.key : i} className="shrink-0" style={{ width: i === n - 1 ? cardWidth : stride }}>
            <div style={{ width: cardWidth }}>{c}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Live size of an element, for laying boards out to the space they get. */
export function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, ...size };
}

/** Live media query, when a layout needs more than CSS variants. */
export function useMedia(query: string) {
  const [on, setOn] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const read = () => setOn(m.matches);
    read();
    m.addEventListener("change", read);
    return () => m.removeEventListener("change", read);
  }, [query]);
  return on;
}

/** Turns without a game timer still have a long safety deadline. Show it only at
 *  the end: pass the result to StatusBar's `timer`. Undefined before that. */
export function useLastSeconds(deadline = 0, ms = 25_000) {
  const [, wake] = useState(0);
  const start = deadline - ms;
  useEffect(() => {
    if (!deadline || serverNow() >= start) return;
    const id = setTimeout(() => wake((n) => n + 1), start - serverNow() + 30);
    return () => clearTimeout(id);
  }, [deadline, start]);
  return deadline > 0 && serverNow() >= start ? { start, deadline } : undefined;
}

/* ── Between rounds / end of game ───────────────────────────────────────── */
/** The host's "next" button; everyone else reads who they're waiting for. */
export function HostAction({ room, label, onClick }: { room: RoomState; label: string; onClick: () => void }) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  if (room.hostId === youId) return <Button full onClick={onClick}>{label}</Button>;
  const host = room.players.find((p) => p.id === room.hostId);
  return <p className="py-3 text-center text-soft">{t("common.waitingFor", { name: host?.name ?? "…" })}</p>;
}

export interface Rank {
  player: Player;
  /** 1 for the winner(s). Ties share a number. */
  rank: number;
  score?: ReactNode;
  detail?: ReactNode;
}

/** Every game ends here: who won, the table, then play again or change game. */
export function Results({
  room,
  title,
  subtitle,
  ranks,
  children,
}: {
  room: RoomState;
  /** e.g. "Paul gagne !" / "Tu gagnes !" / "Les rouges gagnent !" */
  title: string;
  subtitle?: ReactNode;
  ranks: Rank[];
  /** Extra recap (scoring detail, words, answers…) under the table. */
  children?: ReactNode;
}) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const toLobby = useStore((s) => s.toLobby);
  const retry = useStore((s) => s.retry);
  const isHost = room.hostId === youId;
  const winners = ranks.filter((r) => r.rank === 1).slice(0, 4);
  const iWon = winners.some((r) => r.player.id === youId);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-4 py-4 short:max-w-2xl short:gap-2 short:py-1">
      <Celebration auto={iWon || ranks.length === 0} />
      {/* Everyone who played, back around the fire. The winners dance. */}
      {ranks.length > 0 && (
        <Camp players={ranks.map((r) => r.player)} winners={winners.map((r) => r.player.id)} className="h-[clamp(10rem,28dvh,17rem)] shrink-0 short:hidden" />
      )}
      <motion.div
        initial={{ scale: 1.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 420, damping: 20 }}
        className="flex flex-col items-center gap-2 text-center"
      >
        <h2 className="text-balance text-4xl leading-none text-hot sm:text-5xl short:text-2xl">{title}</h2>
        {subtitle && <p className="text-lg leading-tight">{subtitle}</p>}
      </motion.div>

      {ranks.length > 1 && (
        <ol data-light="soft" className="rim bg-paper px-4 py-1.5 short:columns-2 short:gap-8">
          {ranks.map((r) => (
            <li key={r.player.id} className="flex min-h-12 break-inside-avoid short:min-h-10 items-center gap-3 border-b border-line py-1.5 last:border-0">
              <span className="w-5 text-center text-xl leading-none">{r.rank}</span>
              <Avatar spirit={r.player.avatar} color={r.player.color} size={34} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-lg leading-none">{r.player.id === youId ? t("common.youCap") : r.player.name}</span>
                {r.detail && <span className="block text-sm leading-tight text-soft">{r.detail}</span>}
              </span>
              {r.score != null && <span className="text-xl leading-none">{r.score}</span>}
            </li>
          ))}
        </ol>
      )}
      {children}

      <div className="sticky bottom-0 bg-table pb-1 pt-2">
        {isHost ? (
          <div className="flex gap-2">
            <Button full onClick={retry}>{t("common.retry")}</Button>
            <Button full variant="secondary" onClick={toLobby}>{t("common.otherGame")}</Button>
          </div>
        ) : (
          <HostAction room={room} label="" onClick={() => {}} />
        )}
      </div>
    </div>
  );
}
