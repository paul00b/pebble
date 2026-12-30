import { motion } from "framer-motion";
import { chateauCardById, type ChateauCard, type ChateauCell } from "@shared";
import { Badge, cx } from "@/components/primitives";
import { useT } from "@/lib/useT";
import { Coin, DECK_PAPER, DeckEdge, FxPictos, ScorePictos, Shield, deckEmoji } from "./Pictos";
import { deckName, fxText, pts, scoreText } from "./text";

/** A card for sale. Pictos when it's small, the full sentences once it's wide. */
export function MarketCard({
  card,
  cost,
  gold,
  selected,
  closed,
  onClick,
}: {
  card: ChateauCard;
  /** What it costs you, discounts included. */
  cost: number;
  gold: number;
  selected?: boolean;
  closed?: boolean;
  onClick: () => void;
}) {
  const t = useT();
  const tooDear = !closed && cost > gold;
  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      aria-label={[
        card.name,
        `${t("ch.cost", { n: cost })}${tooDear ? `, ${t("ch.tooDear")}` : ""}`,
        card.shields.map((s) => t(`ch.fam.${s}`)).join(", "),
        `${fxText(card, t)} ${scoreText(card.score, t)}`,
      ].join(". ")}
      initial={{ rotateY: 80, opacity: 0 }}
      animate={{ rotateY: 0, opacity: 1, y: selected ? -8 : 0 }}
      whileTap={{ scale: 0.97 }}
      transition={{ duration: 0.22 }}
      className={cx(
        "@container flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden rounded-card text-left",
        closed ? "print" : "piece",
        selected && "outline-3 outline-hot"
      )}
      style={{ background: DECK_PAPER[card.deck] }}
    >
      <DeckEdge deck={card.deck} className="h-1.5 @[10rem]:h-2.5" />
      <span className="flex min-h-0 w-full flex-1 flex-col gap-1 px-1.5 pt-1 @[10rem]:gap-1.5 @[10rem]:px-2.5">
        <span className="flex w-full items-start justify-between">
          <span className="flex items-center gap-1 text-[1.15rem] @[10rem]:text-[1.4rem]">
            <Coin n={cost} tooDear={tooDear} />
            {cost !== card.cost && <s className="text-sm font-semibold @max-[6.25rem]:hidden">{card.cost}</s>}
          </span>
          <span className="flex text-[1.1rem] @max-[6.25rem]:text-[0.9rem] @[10rem]:text-[1.4rem]">
            {card.shields.map((s, i) => <Shield key={i} of={s} />)}
          </span>
        </span>
        <span className="line-clamp-2 text-[0.8125rem] font-semibold leading-[1.1] @[10rem]:text-base">{card.name}{card.switchMessenger && " 📜"}</span>
        <span data-fx className="flex min-h-0 flex-1 flex-col justify-center gap-1">
          <FxPictos card={card} className="text-[0.875rem] @[7rem]:text-base" />
          <span className="hidden text-[0.8125rem] leading-tight @[10rem]:line-clamp-6">{fxText(card, t)}</span>
        </span>
      </span>
      <span className="flex w-full shrink-0 flex-col gap-1 bg-paper/70 px-1.5 py-1 @[10rem]:px-2.5 @[10rem]:py-1.5">
        <ScorePictos score={card.score} className="text-[0.875rem] @[7rem]:text-base" />
        <span className="hidden text-[0.8125rem] leading-tight @[10rem]:line-clamp-4">{scoreText(card.score, t)}</span>
      </span>
    </motion.button>
  );
}

/** A placed card: what it's worth, its blasons, how it scores. */
export function TileFace({ cell, points }: { cell: ChateauCell; points?: number }) {
  const t = useT();
  if (!cell.cardId) {
    return (
      <span className="grid h-full w-full place-items-center bg-[var(--c3)] outline-3 -outline-offset-3 outline-ink">
        <span className="pebble-b h-[38%] w-[34%] bg-table" />
      </span>
    );
  }
  const card = chateauCardById(cell.cardId);
  return (
    <span className="print @container flex h-full w-full flex-col overflow-hidden rounded-card" style={{ background: DECK_PAPER[card.deck] }}>
      <DeckEdge deck={card.deck} className="h-1.5 @[8rem]:h-2.5" />
      <span className="flex min-h-0 flex-1 flex-col justify-between p-1 @[8rem]:p-2">
        <span className="flex items-start justify-between">
          <span className="flex text-[0.85rem] @[4.75rem]:text-[0.95rem] @[6.5rem]:text-[1.15rem] @[8rem]:text-[1.4rem]">
            {card.shields.map((s, i) => <Shield key={i} of={s} />)}
          </span>
          {points != null && (
            <span className="text-[1.05rem] font-extrabold leading-none tabular-nums @[8rem]:text-2xl" aria-hidden>{points}</span>
          )}
        </span>
        <span className="hidden truncate text-left text-xs font-semibold leading-[1.15] @[4.5rem]:block @[8rem]:whitespace-normal @[8rem]:text-[0.9375rem]">{card.name}</span>
        <span className="flex w-full items-end justify-between gap-1">
          <ScorePictos terse score={card.score} className="text-xs @[6.5rem]:text-[0.875rem] @[8rem]:text-base" />
          {card.purseMax != null && (
            <span className="hidden shrink-0 text-xs font-bold tabular-nums @[8.5rem]:block">👛{cell.purse}</span>
          )}
        </span>
      </span>
      {points != null && <span className="sr-only">{pts(t, points)}</span>}
    </span>
  );
}

/** Everything a card says, in plain sentences. */
export function CardText({ card, extra }: { card: ChateauCard; extra?: string }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-1.5 leading-snug">
      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <Badge>{deckEmoji(card.deck)} {deckName(t, card.deck)}</Badge>
        {card.shields.map((s, i) => (
          <span key={i} className="flex items-center gap-1 text-sm">
            <Shield of={s} />{t(`ch.fam.${s}`)}
          </span>
        ))}
      </p>
      <p className="flex gap-2">
        <span aria-hidden>⚡</span>
        <span>
          {fxText(card, t)}
          {card.switchMessenger && ` ${t("ch.moves")}`}
        </span>
      </p>
      <p className="flex gap-2">
        <span aria-hidden>🎯</span>
        <span>{scoreText(card.score, t)}.{extra && <b className="font-semibold"> {extra}</b>}</span>
      </p>
    </div>
  );
}
