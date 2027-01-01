import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Player, RoomState, SkyjoCell, SkyjoPlayerPublic, SkyjoView } from "@shared";
import { Avatar, cx } from "@/components/primitives";
import { Sheet } from "@/components/Sheet";
import { playSound } from "@/lib/sound";
import { useStore } from "@/lib/store";
import { serverNow } from "@/lib/useClock";
import { useT } from "@/lib/useT";
import { Results, StatusBar, useMedia, useSize } from "./kit";
import { RoundScores } from "./RoundScores";

type View = SkyjoView;

const COLS = 4;
const RATIO = 1.38;
const SOON_MS = 25_000;
const REVEAL_MS = 2600;
const FLY = { type: "spring", stiffness: 300, damping: 30 } as const;

/* ── The cards ───────────────────────────────────────────────────────────── */

/** Printed like the real ones: one colour per band of values. */
function face(v: number): string {
  if (v < 0) return "print bg-[var(--hue-violet)] text-ink";
  if (v === 0) return "print bg-[var(--hue-blue)] text-ink";
  if (v <= 4) return "print bg-[var(--hue-green)] text-ink";
  if (v <= 8) return "print bg-[var(--hue-yellow)] text-ink";
  return "print bg-[var(--hue-red)] text-ink";
}

const CUTS = ["pebble-a", "pebble-b", "pebble-c"];

/** One card. `value` null = face down: a pale pebble on ink. */
function Card({ value, width, seed = 0 }: { value: number | null; width: number; seed?: number }) {
  const big = width >= 32;
  const box = { width, height: width * RATIO };
  const side = "absolute inset-0 grid place-items-center overflow-hidden [backface-visibility:hidden]";
  const edge = big ? { border: `${Math.max(2, width * 0.045)}px solid var(--c5)` } : {};
  return (
    <span className="relative block [perspective:600px]" style={{ width: box.width, height: box.height }}>
      <motion.span
        className="absolute inset-0 block [transform-style:preserve-3d]"
        initial={false}
        animate={{ rotateY: value == null ? 180 : 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 26 }}
      >
        <span
          className={cx(side, value != null && face(value), big && "shadow-[0_3px_0_0_var(--c0)]")}
          style={{ ...edge }}
        >
          <span
            className={cx("leading-none tabular-nums", width >= 38 ? "font-display" : "font-extrabold")}
            style={{ fontSize: width < 24 ? 14 : width < 32 ? 18.667 : width * (width >= 38 ? 0.54 : 0.66) }}
          >
            {value}
          </span>
          {width >= 72 && (
            <>
              <span className="absolute left-1.5 top-1 text-sm font-bold leading-none">{value}</span>
              <span className="absolute bottom-1 right-1.5 rotate-180 text-sm font-bold leading-none">{value}</span>
            </>
          )}
        </span>
        <span
          className={cx(side, "bg-[var(--c3)] [transform:rotateY(180deg)]", big && "shadow-[0_3px_0_0_var(--c0)]")}
          style={{ ...edge }}
        >
          <span
            className={cx("block bg-[var(--c4)]", CUTS[seed % 3])}
            style={{ width: "46%", height: "36%", transform: `rotate(${(seed * 47) % 90}deg)` }}
          />
        </span>
      </motion.span>
    </span>
  );
}

const Slot = ({ width }: { width: number }) => (
  <span
    className="block border-2 border-dashed border-ink/30"
    style={{ width, height: width * RATIO }}
  />
);

/** The value that would clear a column showing two identical cards, or null. */
function needed(cells: SkyjoCell[]): number | null {
  const up = cells.filter((c) => c?.up).map((c) => c!.value!);
  for (const v of up) if (up.filter((x) => x === v).length === 2) return v;
  return null;
}

/** A 3x4 grid, drawn by column so a cleared one leaves and the others close in. */
function Grid({
  cells,
  width,
  gap,
  onCell,
  canTap,
  move,
  captions,
  incoming,
}: {
  cells: SkyjoCell[];
  width: number;
  gap: number;
  onCell?: (i: number) => void;
  canTap?: (i: number) => boolean;
  /** The last move, if it happened on this grid. */
  move?: Move | null;
  /** Say which card a column is waiting for (your own grid). */
  captions?: boolean;
  /** The card you're about to place. */
  incoming?: number | null;
}) {
  const t = useT();
  const columns = Array.from({ length: COLS }, (_, col) => [col, col + COLS, col + 2 * COLS]).filter((ids) =>
    ids.some((i) => cells[i] !== null)
  );
  return (
    <div className="flex justify-center" style={{ gap }}>
      <AnimatePresence initial={false} mode="popLayout">
        {columns.map((ids) => {
          const need = needed(ids.map((i) => cells[i]));
          const clears = need != null && incoming === need;
          return (
            <motion.div
              key={ids[0]}
              layout="position"
              exit={{ opacity: 0, scale: 0.4 }}
              transition={{ duration: 0.3 }}
              className="flex flex-col"
              style={{ gap, width }}
            >
              {ids.map((i) => {
                const c = cells[i];
                if (!c) return <span key={i} style={{ height: width * RATIO }} />;
                const tap = canTap?.(i) ?? false;
                const landed = move?.index === i;
                const Tag = onCell ? "button" : "span";
                return (
                  <Tag
                    key={i}
                    {...(onCell
                      ? {
                          type: "button" as const,
                          disabled: !tap,
                          onClick: () => onCell(i),
                          "aria-label": c.up ? t("sk.cardN", { card: c.value! }) : t("sk.hidden"),
                        }
                      : {})}
                    className={cx(
                      "relative block transition-transform",
                      tap && "outline-2 outline-offset-1 outline-hot active:scale-95",
                      landed && !tap && "z-10 outline-2 outline-hot"
                    )}
                  >
                    <motion.span
                      key={landed && move?.fly ? `fly-${move.seq}` : "still"}
                      layoutId={landed && move?.fly ? `sk-fly-${move.seq}` : undefined}
                      transition={FLY}
                      className="relative block"
                    >
                      <Card value={c.up ? c.value : null} width={width} seed={i} />
                    </motion.span>
                  </Tag>
                );
              })}
              {captions ? (
                <span className="flex h-5 items-center justify-center whitespace-nowrap text-xs font-semibold" style={{ marginTop: 4 - gap / 2 }}>
                  {need != null && (
                    <span className={cx(" px-1.5 py-0.5 leading-none", clears ? "bg-ink text-paper" : "bg-paper/60")}>
                      {clears ? t("sk.clears") : t(width < 64 ? "sk.needShort" : "sk.need", { card: need })}
                    </span>
                  )}
                </span>
              ) : (
                <span className={cx("h-[3px] ", need != null && "bg-ink")} />
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

/* ── What just happened, read from two snapshots ─────────────────────────── */

interface Move {
  seq: number;
  playerId: string;
  kind: "swap" | "take" | "flip" | "throw" | "clear";
  in: number;
  out: number | null;
  /** The cell that changed. */
  index: number;
  /** The card in hand flew there (or to the discard for flip/throw). */
  fly: boolean;
}

function readMove(p: View, g: View, seq: number): Move | null {
  const passed = g.currentId !== p.currentId || g.stage !== p.stage || g.phase !== p.phase;
  if (p.phase !== "turn" || g.phase === "flip2" || g.stage === "resolveDraw" || !passed) return null;
  const before = p.players.find((x) => x.id === p.currentId)?.grid;
  const after = g.players.find((x) => x.id === p.currentId)?.grid;
  if (!before || !after) return null;

  const changed = after.flatMap((c, i) => {
    const o = before[i];
    return o && (!c || c.up !== o.up || c.value !== o.value) ? [i] : [];
  });
  const took = p.stage === "await" && g.deckCount === p.deckCount;
  const card = took ? p.discardTop : (p.held ?? g.discardTop);
  if (card == null) return null;
  const base = { seq, playerId: p.currentId, in: card, out: g.discardTop };
  const landed = changed.find((i) => after[i]?.value === card) ?? -1;

  if (changed.some((i) => after[i] === null)) return { ...base, kind: "clear", index: -1, fly: false };
  if (took) return { ...base, kind: "take", index: landed, fly: false };
  if (p.held != null && g.discardTop !== p.held) return { ...base, kind: "swap", index: landed, fly: true };
  // The drawn card went to the discard. On the last lap the whole grid opens up.
  if (changed.length === 1) return { ...base, kind: "flip", out: after[changed[0]]!.value, index: changed[0], fly: false };
  return { ...base, kind: "throw", index: -1, fly: false };
}

/** The last move, updated in the same render as the snapshot so that the card
 *  in hand can fly to its new place. */
function useLastMove(game: View): { move: Move | null; seq: number } {
  const [track, setTrack] = useState<{ game: View; move: Move | null; seq: number }>({ game, move: null, seq: 0 });
  if (track.game === game) return track;
  const move = readMove(track.game, game, track.seq + 1);
  const next = {
    game,
    move: game.phase === "flip2" ? null : (move ?? track.move),
    seq: move ? track.seq + 1 : track.seq,
  };
  setTrack(next);
  return next;
}

function useSounds(game: View) {
  const prev = useRef<View | null>(null);
  useEffect(() => {
    const p = prev.current;
    prev.current = game;
    if (!p || p.match.round !== game.match.round) return;
    const count = (g: View, test: (c: SkyjoCell) => boolean) => g.players.reduce((s, x) => s + x.grid.filter(test).length, 0);
    const gone = count(game, (c) => c === null) > count(p, (c) => c === null) && game.players.length === p.players.length;
    const flipped = count(game, (c) => !!c?.up) > count(p, (c) => !!c?.up);
    if (p.discardTop !== game.discardTop || p.deckCount !== game.deckCount) playSound("place");
    if (gone) playSound("clear");
    else if (flipped) playSound("flip");
    if (!p.closerId && game.closerId && game.phase === "turn") playSound("alert");
  }, [game]);
}

/** True during the last seconds before the server plays for whoever is away. */
function useSoon(deadline: number): boolean {
  const [soon, setSoon] = useState(false);
  useEffect(() => {
    setSoon(false);
    if (!deadline) return;
    const id = window.setTimeout(() => setSoon(true), Math.max(0, deadline - SOON_MS - serverNow()));
    return () => clearTimeout(id);
  }, [deadline]);
  return soon;
}

/* ── The other players ───────────────────────────────────────────────────── */

/** Padding of a tile, and the 1px gaps between its cards. */
const TILE = { pad: 4, gap: 1, head: 26, side: 58, between: 5, foot: 5 };

interface Fit {
  cell: number;
  /** Name and score beside the grid instead of above it. */
  side: boolean;
  /** They can't all fit: one row that scrolls. */
  scroll: boolean;
}

/** The biggest cards that show everybody's whole grid in this space. */
function fitOpponents(n: number, width: number, height: number, cap: number): Fit {
  const frame = 2 * TILE.pad;
  const tall = (rows: number, head: number) =>
    Math.floor(((height - (rows - 1) * TILE.between) / rows - frame - head - TILE.foot - 2 * TILE.gap) / 3 / RATIO);
  let best: Fit = { cell: 0, side: false, scroll: false };
  for (let rows = 1; rows <= 3; rows++) {
    const cols = Math.ceil(n / rows);
    const room = (width - (cols - 1) * TILE.between) / cols - frame - (COLS - 1) * TILE.gap;
    for (const side of [false, true]) {
      const cell = Math.min(Math.floor((room - (side ? TILE.side : 0)) / COLS), tall(rows, side ? 0 : TILE.head), cap);
      if (cell > best.cell + 1) best = { cell, side, scroll: false };
    }
  }
  return best.cell >= 18 ? best : { cell: Math.max(18, Math.min(tall(1, TILE.head), 26)), side: false, scroll: true };
}

function Opponents({
  list,
  players,
  activeId,
  move,
  note,
  state,
  onZoom,
  height,
  cap,
}: {
  list: SkyjoPlayerPublic[];
  players: Record<string, Player>;
  activeId: string | null;
  move: Move | null;
  note: (p: SkyjoPlayerPublic) => string | null;
  /** Is that note about being away or done (and not just a total)? */
  state: (id: string) => boolean;
  onZoom: (id: string) => void;
  /** What the rest of the screen can spare. */
  height: number;
  /** Never bigger than your own cards. */
  cap: number;
}) {
  const t = useT();
  const { ref, width } = useSize<HTMLDivElement>();
  const strip = useRef<HTMLUListElement>(null);
  const { cell, side, scroll } = fitOpponents(list.length, width, height, cap);
  const gridWidth = COLS * cell + (COLS - 1) * TILE.gap;

  useEffect(() => {
    const ul = strip.current;
    const li = ul?.querySelector<HTMLElement>("[data-active]");
    if (ul && li) ul.scrollTo({ left: li.offsetLeft - (ul.clientWidth - li.clientWidth) / 2, behavior: "smooth" });
  }, [activeId]);

  return (
    <div ref={ref} className="shrink-0 pb-2">
      {width > 0 && (
        <ul
          ref={strip}
          className={cx("relative flex", scroll ? "no-scrollbar -mx-3 overflow-x-auto px-3 sm:-mx-4 sm:px-4 short:mx-0 short:px-0" : "flex-wrap justify-center")}
          style={{ gap: TILE.between }}
        >
          {list.map((p) => {
            const info = players[p.id];
            const active = p.id === activeId;
            const extra = note(p);
            // No room for both on a small grid: being away or done beats the name.
            const swap = !side && gridWidth <= 150 && extra && state(p.id);
            const name = <span className={cx("block min-w-0 truncate leading-none", active && "text-hot")}>{swap ? extra : info?.name}</span>;
            return (
              <li key={p.id} data-active={active || undefined} data-light={active ? "soft" : undefined} className="shrink-0">
                <button
                  type="button"
                  aria-label={t("sk.zoom", { name: info?.name ?? "" })}
                  onClick={() => onZoom(p.id)}
                  className={cx("flex text-left text-sm", side ? "items-center" : "flex-col", active ? "rim bg-paper" : "bg-paper/60")}
                  style={{ padding: TILE.pad }}
                >
                  {side ? (
                    <span className="flex flex-col gap-1.5 pr-2" style={{ width: TILE.side }}>
                      {info && <Avatar spirit={info.avatar} color={info.color} size={34} ring={active} dim={!info.connected} />}
                      {name}
                      <b className="text-xl leading-none">{p.score}</b>
                      {extra && <span className="leading-tight text-soft">{extra}</span>}
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5" style={{ width: gridWidth, height: TILE.head, paddingBottom: 4 }}>
                      {info && <Avatar spirit={info.avatar} color={info.color} size={20} dim={!info.connected} />}
                      {name}
                      {extra && gridWidth > 150 && <span className="shrink-0 whitespace-nowrap leading-none text-soft">{extra}</span>}
                      <b className="ml-auto shrink-0 text-base leading-none">{p.score}</b>
                    </span>
                  )}
                  <Grid cells={p.grid} width={cell} gap={TILE.gap} move={move?.playerId === p.id ? move : null} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ── Deck, card in hand, discard ─────────────────────────────────────────── */

/** What's under a card: a real button when you can act, a plain word otherwise. */
const LABEL_H = 54;
type Tone = "main" | "choice" | "quiet";

function Pile({ label, onClick, tone = "quiet", children, ariaLabel }: {
  label: string;
  onClick?: () => void;
  /** "main" = the one thing to see, "choice" = one of several, "quiet" = going back. */
  tone?: Tone;
  children: ReactNode;
  ariaLabel?: string;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      {...(onClick ? { type: "button" as const, onClick, "aria-label": ariaLabel } : {})}
      className={cx("flex flex-col items-center justify-end", onClick && "transition-transform active:scale-95")}
    >
      {children}
      <span className="flex items-end justify-center" style={{ height: LABEL_H }}>
        {onClick ? (
          <span
            className={cx(
              "slab grid min-h-10 min-w-27 place-items-center whitespace-nowrap px-3 text-lg leading-none",
              tone === "quiet" ? "text-ink [--bg:var(--c3)] [--shine:12%]" : "text-night [--bg:var(--c8)]",
              tone === "main" && "glow"
            )}
          >
            {label}
          </span>
        ) : (
          <span className="mb-auto mt-2 whitespace-nowrap text-sm leading-none text-soft">{label}</span>
        )}
      </span>
    </Tag>
  );
}

function Piles({
  deckCount,
  discard,
  inHand,
  seq,
  move,
  handLabel,
  between,
  onDeck,
  onDiscard,
  discardLabel,
  deckTone,
  discardTone,
  height: fixed,
}: {
  deckCount: number;
  discard: number | null;
  inHand: number | null;
  seq: number;
  move: Move | null;
  handLabel: string;
  between?: string;
  onDeck?: () => void;
  onDiscard?: () => void;
  discardLabel: string;
  deckTone: Tone;
  discardTone: Tone;
  /** Undefined = take what the layout gives (side by side with your grid). */
  height?: number;
}) {
  const t = useT();
  const { ref, width, height } = useSize<HTMLDivElement>();
  const caption = 26;
  const big = Math.max(44, Math.min((height - caption) / RATIO, width * 0.26, 190));
  const small = Math.max(40, Math.min((height - LABEL_H - 4) / RATIO, big * 0.8));
  const thrown = move && (move.kind === "flip" || move.kind === "throw") ? move : null;
  return (
    <div ref={ref} className="relative min-h-0 shrink-0" style={{ height: fixed }}>
      {width > 0 && (
        <div className="absolute inset-0 flex items-center justify-center" style={{ gap: Math.min(28, width * 0.035) }}>
          <Pile label={onDeck ? t("sk.draw") : `${t("sk.deck")} ${deckCount}`} onClick={onDeck} tone={deckTone}>
            <span className={cx("relative rounded-card", onDeck && deckTone !== "quiet" && "outline-3 outline-offset-2 outline-hot")}>
              <Card value={null} width={small} seed={1} />
            </span>
          </Pile>
          <div className="flex flex-col items-center justify-end gap-1.5" style={{ width: big, minHeight: big * RATIO + caption - 6 }}>
            {inHand != null ? (
              <>
                <motion.span
                  key={`hand-${seq}`}
                  layoutId={`sk-fly-${seq + 1}`}
                  initial={{ opacity: 0, scale: 0.7 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={FLY}
                  className="relative z-20 block"
                >
                  <Card value={inHand} width={big} />
                </motion.span>
                <span className="max-w-[9rem] truncate py-1 text-sm font-semibold leading-none">{handLabel}</span>
              </>
            ) : (
              between && <span className="my-auto text-lg font-semibold">{between}</span>
            )}
          </div>
          <Pile label={discardLabel} onClick={onDiscard} tone={discardTone} ariaLabel={discard != null ? `${discardLabel}, ${t("sk.cardN", { card: discard })}` : discardLabel}>
            {discard == null ? (
              <Slot width={small} />
            ) : (
              <motion.span
                key={`d-${seq}-${discard}`}
                layoutId={thrown ? `sk-fly-${thrown.seq}` : undefined}
                initial={thrown ? undefined : { opacity: 0, y: -14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={FLY}
                className={cx("relative z-10 block rounded-card", onDiscard && discardTone !== "quiet" && "outline-3 outline-offset-2 outline-hot")}
              >
                <Card value={discard} width={small} />
              </motion.span>
            )}
          </Pile>
        </div>
      )}
    </div>
  );
}

/** How the height is shared. The screen never scrolls: your grid keeps its part,
 *  the piles theirs, and the other players get everything that's left. */
function useSpace(banner: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [total, setTotal] = useState(0);
  const wide = useMedia("(min-width: 64rem)");
  useLayoutEffect(() => {
    const main = ref.current?.closest("main");
    if (!main) return;
    const read = () => setTotal(main.clientHeight - 12);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(main);
    return () => ro.disconnect();
  }, []);
  const clamp = (lo: number, v: number, hi: number) => Math.max(lo, Math.min(v, hi));
  const rest = total - (window.innerWidth < 350 ? 104 : 80) - (banner ? 44 : 0); // the status bar
  if (total <= 420) return { ref, piles: undefined, others: rest - 120, cap: 34 }; // landscape phone: your grid is beside
  if (wide) return { ref, piles: undefined, others: rest - Math.max(300, total * 0.5), cap: 56 };
  const piles = clamp(122, total * 0.19, 200);
  return { ref, piles, others: rest - piles - Math.max(188, total * 0.36), cap: clamp(34, total * 0.062, 60) };
}

/** Your grid, as big as the space allows. */
function MyGrid(props: Omit<Parameters<typeof Grid>[0], "width" | "gap" | "captions">) {
  const { ref, width, height } = useSize<HTMLDivElement>();
  const gap = 10;
  const w = Math.floor(
    Math.max(34, Math.min((width - 8 - (COLS - 1) * gap) / COLS, (height - 8 - 2 * gap - 24) / 3 / RATIO, 150))
  );
  return (
    <div ref={ref} className="relative min-h-46 flex-1">
      {width > 0 && (
        <div className="absolute inset-0 flex items-center justify-center pt-1">
          <Grid {...props} width={w} gap={gap} captions />
        </div>
      )}
    </div>
  );
}

/* ── The screen ──────────────────────────────────────────────────────────── */

export function Skyjo({ room }: { room: RoomState }) {
  const t = useT();
  const game = room.game as View;
  const youId = useStore((s) => s.youId);
  const gameAction = useStore((s) => s.gameAction);
  const players = Object.fromEntries(room.players.map((p) => [p.id, p])) as Record<string, Player>;
  const { move, seq } = useLastMove(game);
  const [zoom, setZoom] = useState<string | null>(null);
  useSounds(game);
  const space = useSpace(!!game.closerId && game.phase === "turn");

  // Choices the server only hears about once you've tapped one of your cards.
  const [mode, setMode] = useState<"idle" | "take" | "flip">("idle");
  useEffect(() => setMode("idle"), [game.stage, game.currentId, game.phase]);

  const deadline = game.turnDeadline ?? 0;
  const soon = useSoon(deadline);

  // Everyone sees the grids open up before the scores.
  const [revealed, setRevealed] = useState(game.phase === "done");
  useEffect(() => {
    if (game.phase !== "done") return setRevealed(false);
    const id = window.setTimeout(() => setRevealed(true), REVEAL_MS);
    return () => clearTimeout(id);
  }, [game.phase]);

  if (game.phase === "done" && revealed) {
    if (game.over) return <Final room={room} game={game} players={players} />;
    return (
      <RoundScores
        room={room}
        title={t("sk.roundOver", { n: game.match.round })}
        target={t("sk.target", { n: game.match.scoreTarget })}
        timer={deadline ? { start: deadline - SOON_MS, deadline } : undefined}
        rows={game.players
          .filter((p) => players[p.id])
          .map((p) => ({
            player: players[p.id],
            round: game.finalScores?.[p.id] ?? 0,
            total: game.match.totals[p.id] ?? 0,
            detail: closerNote(game, p, t),
          }))}
      />
    );
  }

  const seat = game.players.findIndex((p) => p.id === youId);
  const me = game.players[seat] as SkyjoPlayerPublic | undefined;
  // Someone watching follows whoever is playing.
  const shown = me ?? game.players.find((p) => p.id === game.currentId) ?? game.players[0];
  const start = Math.max(0, game.players.indexOf(shown));
  const others = [...game.players.slice(start + 1), ...game.players.slice(0, start)];

  const name = (id?: string | null) => players[id ?? ""]?.name ?? "…";
  const upCount = (p: SkyjoPlayerPublic) => p.grid.filter((c) => c?.up).length;
  const flipping = game.phase === "flip2" && !!me && upCount(me) < 2;
  const myTurn = game.phase === "turn" && game.currentId === youId;
  const drawn = myTurn && game.stage === "resolveDraw" ? game.held : null;
  const choosing = myTurn && game.stage === "await";
  const afk = game.afkIds ?? [];

  /** The card on its way to your grid, if any. */
  const incoming = mode === "take" ? game.discardTop : mode === "flip" ? null : drawn;
  const inHand = mode === "take" ? game.discardTop : mode === "flip" ? null : game.held;
  const discard = mode === "take" ? null : mode === "flip" ? game.held : game.discardTop;

  const canTap = (i: number): boolean => {
    const c = me?.grid[i];
    if (!c) return false;
    if (flipping || mode === "flip") return !c.up;
    return incoming != null;
  };
  const tapCell = (index: number) => {
    if (flipping) gameAction({ type: "flip", index });
    else if (mode === "take") gameAction({ type: "takeDiscard", index });
    else if (mode === "flip") gameAction({ type: "discardFlip", index });
    else if (drawn != null) gameAction({ type: "keepReplace", index });
  };

  let onDiscard: (() => void) | undefined;
  let discardLabel = t("sk.discard");
  if (choosing && mode === "take") {
    onDiscard = () => setMode("idle");
    discardLabel = t("sk.putBack");
  } else if (choosing && game.discardTop != null) {
    onDiscard = () => setMode("take");
    discardLabel = t("sk.take");
  } else if (drawn != null && mode === "flip") {
    onDiscard = () => setMode("idle");
    discardLabel = t("sk.putBackInHand");
  } else if (drawn != null) {
    // With every card already visible there is nothing to flip.
    onDiscard = () => (me!.grid.some((c) => c && !c.up) ? setMode("flip") : gameAction({ type: "discardFlip", index: 0 }));
    discardLabel = t("sk.throw");
  }

  /* One sentence for what to do, one more for what's good to know. */
  let main: string;
  let more: string | null = move
    ? t(`sk.did.${move.kind}${move.playerId === youId ? "You" : ""}`, { name: name(move.playerId), in: move.in, out: move.out ?? "" })
    : null;
  if (game.phase === "done") {
    main = t("sk.revealing");
  } else if (game.phase === "flip2") {
    const late = game.players.find((p) => upCount(p) < 2 && p.id !== youId);
    main = flipping ? t("sk.flipTwo", { n: upCount(me!) }) : t("sk.waitFlip", { name: name(late?.id) });
    more = flipping ? t("sk.flipWhy") : null;
  } else if (choosing) {
    main =
      mode === "take"
        ? t("sk.placeDiscard", { card: game.discardTop ?? "" })
        : game.discardTop == null
          ? t("sk.startNoDiscard")
          : t("sk.start", { card: game.discardTop });
    if (mode === "take") more = null;
  } else if (drawn != null) {
    main = mode === "flip" ? t("sk.flipOne") : t("sk.resolve", { card: drawn });
    more = null;
  } else {
    main = game.held != null ? t("sk.theirDraw", { name: name(game.currentId), card: game.held }) : t("sk.theirTurn", { name: name(game.currentId) });
  }
  const mine = flipping || myTurn;
  if (mine && soon) more = t("sk.hurry");
  else if (choosing && youId && afk.includes(youId)) more = t("sk.away");

  const note = (p: SkyjoPlayerPublic): string | null => {
    if (afk.includes(p.id)) return t("sk.absent");
    if (game.closerId && p.complete) return t("sk.finished");
    if (game.match.round > 1) return t("sk.total", { n: game.match.totals[p.id] ?? 0 });
    return null;
  };

  const zoomed = game.players.find((p) => p.id === zoom);

  return (
    <div ref={space.ref} className="flex flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:grid-rows-[auto_auto_auto_minmax(0,1fr)] lg:gap-x-6 short:grid short:grid-cols-[minmax(0,1fr)_19rem] short:grid-rows-[auto_auto_auto_minmax(0,1fr)] short:gap-x-4">
      <div className="shrink-0 lg:col-span-2 short:col-span-1">
        <StatusBar
          mine={mine}
          timer={soon && game.phase !== "done" ? { start: deadline - SOON_MS, deadline } : undefined}
          aside={
            shown && (
              <span className="flex flex-col text-right leading-tight">
                {me && game.match.round > 1 ? (
                  <>
                    <span>{t("sk.visible", { n: me.score })}</span>
                    <span>{t("sk.total", { n: game.match.totals[me.id] ?? 0 })}</span>
                  </>
                ) : (
                  <>
                    <span className="max-w-24 truncate">{me ? t("sk.yourGrid") : name(shown.id)}</span>
                    <b className="text-base leading-tight">{shown.score}</b>
                  </>
                )}
              </span>
            )
          }
        >
          <span className="flex min-h-10 flex-col justify-center">
            <span>{main}</span>
            {more && <span className="text-sm font-normal">{more}</span>}
          </span>
        </StatusBar>
      </div>

      <div className="shrink-0 lg:col-span-2 lg:row-start-2 short:col-span-1 short:row-start-2">
        {game.closerId && game.phase === "turn" && (
          <motion.p
            role="alert"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={FLY}
            className="mb-2 rounded-control bg-bad px-4 py-1.5 text-center font-semibold leading-tight text-night"
          >
            {game.closerId === youId ? t("sk.lastTurnYou") : t("sk.lastTurnBy", { name: name(game.closerId) })}
          </motion.p>
        )}
      </div>

      <div className="min-w-0 shrink-0 lg:col-span-2 lg:row-start-3 short:col-span-1 short:row-start-3">
        <Opponents
          list={others}
          players={players}
          activeId={game.phase === "turn" ? game.currentId : null}
          move={move}
          note={note}
          state={(id) => afk.includes(id) || (!!game.closerId && !!game.players.find((p) => p.id === id)?.complete)}
          onZoom={setZoom}
          height={space.others}
          cap={space.cap}
        />
      </div>

      <Piles
        deckCount={game.deckCount}
        discard={discard}
        inHand={inHand}
        seq={seq}
        move={move}
        handLabel={myTurn ? t("sk.inHand") : name(game.currentId)}
        between={choosing && game.discardTop != null ? t("sk.or") : undefined}
        onDeck={choosing ? () => gameAction({ type: "drawDeck" }) : undefined}
        deckTone={mode === "idle" ? "choice" : "quiet"}
        discardTone={mode !== "idle" ? "quiet" : drawn != null ? "main" : "choice"}
        height={space.piles}
        onDiscard={onDiscard}
        discardLabel={discardLabel}
      />

      <div className="mt-1 flex min-h-0 flex-1 flex-col short:col-start-2 short:row-span-4 short:row-start-1 short:mt-0">
        <MyGrid
          cells={shown.grid}
          onCell={me ? tapCell : undefined}
          canTap={canTap}
          move={move?.playerId === shown.id ? move : null}
          incoming={incoming}
        />
      </div>

      <Sheet open={!!zoomed} onClose={() => setZoom(null)} title={name(zoom)}>
        {zoomed && (
          <div className="flex flex-col items-center gap-3 pt-2">
            <Grid cells={zoomed.grid} width={62} gap={8} captions />
            <p>
              {t("sk.visibleTheirs", { n: zoomed.score })}
              {game.match.round > 1 && `. ${t("sk.total", { n: game.match.totals[zoomed.id] ?? 0 })}`}
            </p>
          </div>
        )}
      </Sheet>
    </div>
  );
}

type T = ReturnType<typeof useT>;

/** Why the player who closed the round got that score. */
function closerNote(game: View, p: SkyjoPlayerPublic, t: T): string | undefined {
  if (p.id !== game.closerId) return undefined;
  const total = game.finalScores?.[p.id] ?? p.score;
  return total !== p.score ? t("sk.doubled", { n: p.score, total }) : t("sk.closed");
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
      subtitle={winners.length > 1 ? t("round.tieWith", { list: names.join(", ") }) : t("sk.lowest")}
      ranks={game.players
        .filter((p) => players[p.id])
        .sort((a, b) => totals[a.id] - totals[b.id])
        .map((p) => {
          const last = round > 1 ? t("sk.lastRound", { n: game.finalScores?.[p.id] ?? 0 }) : undefined;
          return {
            player: players[p.id],
            rank: 1 + game.players.filter((o) => totals[o.id] < totals[p.id]).length,
            score: <span className="text-lg">{totals[p.id]}</span>,
            detail: closerNote(game, p, t) ?? last,
          };
        })}
    />
  );
}
