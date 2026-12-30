import { useState } from "react";
import { motion } from "framer-motion";
import { chateauCardById, type ChateauCell, type ChateauPlayerPublic, type ChateauPlayerScore } from "@shared";
import { cx } from "@/components/primitives";
import { useSize } from "../kit";
import { useT } from "@/lib/useT";
import { CardText, TileFace } from "./Cards";
import { pts, signed, type Option } from "./text";

export type Spot = Option["spots"][number];

const GAP = 6;
/** Slots outside a 2-wide square: narrow, but still a full touch target. */
const EDGE = 44;

/** Lay one axis out. A tableau 1 card wide can grow either way (3 equal
 *  tracks), 2 wide gets a thin track on both sides, 3 wide is final. */
function axis(values: number[], grow: boolean) {
  const min = values.length ? Math.min(...values) : 0;
  const max = values.length ? Math.max(...values) : 0;
  const n = max - min + 1;
  const edges = grow && n < 3;
  const thin = edges && n === 2;
  return {
    from: edges ? min - 1 : min,
    n: edges ? n + 2 : n,
    thin,
    fit: (space: number) => (thin ? (space - 2 * EDGE - 3 * GAP) / 2 : (space - 2 * GAP) / 3),
  };
}

const touches = (cells: ChateauCell[], x: number, y: number) =>
  cells.some((c) => Math.abs(c.x - x) + Math.abs(c.y - y) === 1);

/** A player's 3×3 square, as big as its container allows. */
export function Board({
  player,
  score,
  spots,
  onPlace,
  onHover,
  onCard,
  selected,
  fresh,
  firstHint,
}: {
  player: ChateauPlayerPublic;
  score?: ChateauPlayerScore;
  /** Legal slots for the picked card: they light up with their points. */
  spots?: Spot[];
  onPlace?: (s: Spot) => void;
  onHover?: (s: Spot | null) => void;
  onCard?: (index: number) => void;
  selected?: number | null;
  /** Index of the card that just landed. */
  fresh?: number;
  /** Written in the very first slot while the square is empty. */
  firstHint?: string;
}) {
  const t = useT();
  const { ref, width, height } = useSize<HTMLDivElement>();
  const { cells } = player;
  const grow = cells.length < 9;
  const ax = axis(cells.map((c) => c.x), grow);
  const ay = axis(cells.map((c) => c.y), grow);
  const tile = Math.max(0, Math.floor(Math.min(ax.fit(width), ay.fit(height), 210)));

  const track = (a: ReturnType<typeof axis>) => {
    const sizes = Array.from({ length: a.n }, (_, i) => (a.thin && (i === 0 || i === a.n - 1) ? EDGE : tile));
    const starts = sizes.map((_, i) => sizes.slice(0, i).reduce((sum, v) => sum + v + GAP, 0));
    return { sizes, starts, total: starts[a.n - 1] + sizes[a.n - 1] };
  };
  const X = track(ax);
  const Y = track(ay);

  const slots = [];
  for (let j = 0; j < ay.n; j++) {
    for (let i = 0; i < ax.n; i++) {
      const x = ax.from + i;
      const y = ay.from + j;
      const style = { left: X.starts[i], top: Y.starts[j], width: X.sizes[i], height: Y.sizes[j] };
      const index = cells.findIndex((c) => c.x === x && c.y === y);
      if (index >= 0) {
        const cell = cells[index];
        const name = cell.cardId ? chateauCardById(cell.cardId).name : t("ch.faceDownCard");
        slots.push(
          <motion.button
            key={`${x},${y}`}
            type="button"
            disabled={!onCard}
            onClick={() => onCard?.(index)}
            aria-label={score ? `${name}, ${pts(t, score.cells[index])}` : name}
            aria-pressed={selected === index}
            initial={index === fresh ? { scale: 1.35, opacity: 0 } : false}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.26 }}
            className={cx("piece absolute rounded-card", selected === index && "z-10 outline-3 outline-offset-2 outline-hot")}
            style={style}
          >
            <TileFace cell={cell} points={score?.cells[index]} />
          </motion.button>
        );
        continue;
      }
      const first = cells.length === 0 && x === 0 && y === 0;
      if (!(cells.length ? touches(cells, x, y) : first)) {
        // Before the first card, sketch the whole square to fill.
        if (cells.length === 0) slots.push(<span key={`${x},${y}`} className="absolute rounded-card bg-paper/25" style={style} />);
        continue;
      }
      const spot = spots?.find((s) => s.x === x && s.y === y);
      if (!spot) {
        slots.push(<span key={`${x},${y}`} className="absolute grid place-items-center rounded-card border-2 border-dashed border-ink/30 px-1 text-center text-[0.8125rem] leading-tight" style={style}>{first && firstHint}</span>);
        continue;
      }
      const label = signed(spot.total);
      slots.push(
        <motion.button
          key={`${x},${y}+`}
          type="button"
          onClick={() => onPlace?.(spot)}
          onPointerEnter={(e) => e.pointerType === "mouse" && onHover?.(spot)}
          onPointerLeave={() => onHover?.(null)}
          onFocus={() => onHover?.(spot)}
          onBlur={() => onHover?.(null)}
          aria-label={t("ch.slotLabel", { pts: pts(t, spot.total) })}
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.94 }}
          transition={{ duration: 0.18 }}
          className={cx(
            "absolute grid place-items-center rounded-card border-3 border-dashed border-ink bg-paper font-extrabold leading-none tabular-nums",
            spot.total < 0 && "text-bad"
          )}
          style={{ ...style, fontSize: Math.min(34, (Math.min(style.width, style.height) * (label.length > 2 ? 0.8 : 1)) / 2.1) }}
        >
          {label}
        </motion.button>
      );
    }
  }

  return (
    <div ref={ref} className="relative h-full min-h-0 w-full">
      {tile > 0 && (
        <div
          className="absolute left-1/2 top-1/2"
          style={{ width: X.total, height: Y.total, marginLeft: -X.total / 2, marginTop: -Y.total / 2 }}
        >
          {slots}
        </div>
      )}
    </div>
  );
}

/** A board you can read card by card: touch one, its text shows underneath. */
export function BoardReader({
  player,
  score,
  initial = null,
  final,
}: {
  player: ChateauPlayerPublic;
  score?: ChateauPlayerScore;
  initial?: number | null;
  final?: boolean;
}) {
  const t = useT();
  const [picked, setPicked] = useState<number | null>(initial);
  if (player.cells.length === 0) {
    return <p className="rounded-control bg-table px-4 py-6 text-center">{t("ch.emptyBoard")}</p>;
  }
  const cell = picked != null ? player.cells[picked] : undefined;
  const card = cell?.cardId ? chateauCardById(cell.cardId) : null;
  return (
    <div className="flex flex-col gap-3 short:flex-row">
      <div className="mx-auto aspect-square w-full max-w-[max(17rem,min(27rem,46dvh))] rounded-panel bg-table p-3 short:mx-0 short:w-[17rem] short:shrink-0">
        <Board player={player} score={score} selected={picked} onCard={(i) => setPicked(i === picked ? null : i)} />
      </div>
      <div className="min-h-32 short:flex-1" aria-live="polite">
        {!cell && <p className="text-center text-soft">{t("ch.tapCard")}</p>}
        {cell && (
          <>
            <div className="mb-1.5 flex items-baseline justify-between gap-3">
              <h3 className="text-lg font-bold leading-tight">{card ? card.name : t("ch.faceDownCard")}</h3>
              {score && picked != null && (
                <span className="shrink-0 font-semibold">{t(final ? "ch.worthEnd" : "ch.worthNow", { pts: pts(t, score.cells[picked]) })}</span>
              )}
            </div>
            {card && <CardText card={card} extra={card.purseMax != null ? `👛 ${cell.purse}/${card.purseMax}` : undefined} />}
          </>
        )}
      </div>
    </div>
  );
}
