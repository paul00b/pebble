// The little drawings that make a card readable at 100px wide. Everything is
// sized in em, so a picto line scales with its font size.
import type { ReactNode } from "react";
import type { ChateauCard, ChateauDeck, ChateauFx, ChateauPos, ChateauScore, ChateauShield } from "@shared";
import { cx } from "@/components/primitives";
import { useT } from "@/lib/useT";
import { SHIELD_EMOJI } from "./text";

const SHIELD_FILL: Record<ChateauShield, string> = {
  noble: "var(--hue-blue)",
  religious: "var(--hue-violet)",
  scholar: "var(--hue-green)",
  military: "var(--hue-red)",
  artisan: "var(--hue-orange)",
  peasant: "var(--hue-yellow)",
};
const INK = "var(--color-ink)";
const SHIELD_PATH = "M1.5 1.5h17v9.2c0 5-4 8.2-8.5 10-4.5-1.8-8.5-5-8.5-10z";

/** A blason: family colour and its emoji. `any` = one of each, `none` = missing. */
export function Shield({ of, em = 1.45, crossed }: { of: ChateauShield | "any" | "none"; em?: number; crossed?: boolean }) {
  return (
    <svg viewBox="0 0 20 22" style={{ width: `${em}em`, height: `${em * 1.1}em` }} className="shrink-0" aria-hidden>
      {of === "any" ? (
        <>
          <path d="M1.5 1.5h8.5v9.5h-8.5z" fill={SHIELD_FILL.noble} />
          <path d="M10 1.5h8.5v9.5h-8.5z" fill={SHIELD_FILL.peasant} />
          <path d="M1.5 11h8.5v9.7c-4.5-1.8-8.5-5-8.5-9.7z" fill={SHIELD_FILL.scholar} />
          <path d="M10 11h8.5c0 4.7-4 7.9-8.5 9.7z" fill={SHIELD_FILL.military} />
          <path d={SHIELD_PATH} fill="none" stroke={INK} strokeWidth="1.5" />
        </>
      ) : (
        <path
          d={SHIELD_PATH}
          fill={of === "none" ? "none" : SHIELD_FILL[of]}
          stroke={INK}
          strokeWidth="1.5"
          strokeDasharray={of === "none" ? "3 2" : undefined}
        />
      )}
      {of !== "any" && of !== "none" && (
        <text x="10" y="14.2" fontSize="10.5" textAnchor="middle">{SHIELD_EMOJI[of]}</text>
      )}
      {crossed && <path d="M2 20.5L18.5 1.5" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />}
    </svg>
  );
}

/** A price: gold coin with the number on it. */
export function Coin({ n, em = 1.45, plus, tooDear }: { n: number; em?: number; plus?: boolean; tooDear?: boolean }) {
  return (
    <span
      className={cx("print pebble grid shrink-0 place-items-center border-[0.09em] border-ink font-bold leading-none tabular-nums", tooDear ? "bg-bad text-night" : "text-ink")}
      style={{ minWidth: `${em}em`, height: `${em}em`, background: tooDear ? undefined : "var(--hue-yellow)" }}
    >
      <span style={{ fontSize: `${em * (plus ? 0.52 : 0.62)}em` }}>{n}{plus && "+"}</span>
    </span>
  );
}

/** A 3×3 map: `on` are the slots that count, `self` is the card itself. */
function MiniMap({ on, self }: { on: number[]; self?: number }) {
  return (
    <svg viewBox="0 0 20 20" className="shrink-0" style={{ width: "1.5em", height: "1.5em" }} aria-hidden>
      {Array.from({ length: 9 }, (_, i) => (
        <rect
          key={i}
          x={0.8 + (i % 3) * 6.4}
          y={0.8 + Math.floor(i / 3) * 6.4}
          width="5.6"
          height="5.6"
          fill={i === self ? "var(--c5)" : on.includes(i) ? INK : "none"}
          stroke={INK}
          strokeWidth={i === self ? 1.4 : 0.7}
        />
      ))}
    </svg>
  );
}

const DECK_EMOJI: Record<ChateauDeck, string> = { castle: "🏰", village: "🏘️" };
export const deckEmoji = (d: ChateauDeck) => DECK_EMOJI[d];
/** Printed colour of each deck: slate blue stone, warm village straw. */
export const DECK_PAPER: Record<ChateauDeck, string> = { castle: "var(--hue-blue)", village: "var(--hue-sand)" };
const DECK_TRIM: Record<ChateauDeck, string> = { castle: "var(--hue-violet)", village: "var(--hue-orange)" };

/** Top edge of a card: battlements for the Château, a market awning for the Village. */
export function DeckEdge({ deck, className }: { deck: ChateauDeck; className?: string }) {
  return (
    <svg viewBox="0 0 96 6" preserveAspectRatio="none" className={cx("block w-full shrink-0", className)} aria-hidden>
      {deck === "castle" ? (
        <path fill={DECK_TRIM.castle} d={`M0 0h96v6${Array.from({ length: 8 }, () => "h-6v-3h-6v3").join("")}z`} />
      ) : (
        <path fill={DECK_TRIM.village} d={`M0 0h96v2${Array.from({ length: 8 }, () => "h-1v2h-2v2h-6v-2h-2v-2h-1").join("")}z`} />
      )}
    </svg>
  );
}

/** A tiny card, to say "per card of this kind". */
function MiniCard({ children, dashed, fill = "var(--c5)" }: { children?: ReactNode; dashed?: boolean; fill?: string }) {
  return (
    <span
      className={cx("inline-flex shrink-0 items-center justify-center border-[0.09em] border-ink", dashed && "border-dashed")}
      style={{ height: "1.5em", minWidth: "1.15em", paddingInline: "0.1em", background: dashed ? "transparent" : fill }}
    >
      {children}
    </span>
  );
}
const DeckCard = ({ deck }: { deck: ChateauDeck }) => (
  <MiniCard fill={DECK_PAPER[deck]}>
    <span style={{ fontSize: "0.85em" }}>{DECK_EMOJI[deck]}</span>
  </MiniCard>
);

/* ── Effect → pictos ─────────────────────────────────────────────────────── */
const X = () => <span className="extra font-normal">×</span>;
const Slash = () => <span className="font-normal">/</span>;

function fxPictos(fx: ChateauFx): ReactNode {
  switch (fx.t) {
    case "gold": return <>+{fx.n}🪙</>;
    case "keys": return <>+{fx.n}🗝️</>;
    case "goldPerShield": return <>+{fx.n}🪙<X /><Shield of={fx.s} /></>;
    case "keysPerShield": return <>+{fx.n}🗝️<X /><Shield of={fx.s} /></>;
    case "goldPerDistinct": return <>+{fx.n}🪙<X /><Shield of="any" /></>;
    case "keysPerDistinct": return <>+{fx.n}🗝️<X /><Shield of="any" /></>;
    case "keysPerAbsent": return <>+{fx.n}🗝️<X /><Shield of="none" /></>;
    case "goldPerEmpty": return <>+{fx.n}🪙<X /><MiniCard dashed /></>;
    case "goldPerOccupied": return <>+{fx.n}🪙<X /><MiniCard fill="var(--color-ink)" /></>;
    case "goldPerCost": return <>+{fx.n}🪙<X /><MiniCard><Coin n={fx.c} em={1.1} /></MiniCard></>;
    case "goldPerDeckCard": return <>+{fx.n}🪙<X /><DeckCard deck={fx.deck} /></>;
    case "keysPerDeckCard": return <>+{fx.n}🗝️<X /><DeckCard deck={fx.deck} /></>;
    case "perCardShield":
      return <>+{fx.n}{fx.res === "gold" ? "🪙" : "🗝️"}<X /><MiniCard>{Array.from({ length: fx.count }, (_, i) => <Shield key={i} of="any" em={0.9} />)}</MiniCard></>;
    case "keysPerPurseCard": return <>+{fx.n}🗝️<X />👛</>;
    case "discount":
      return <>🏷️−1{fx.scope !== "village" && <DeckCard deck="castle" />}{fx.scope !== "castle" && <DeckCard deck="village" />}</>;
    case "purseAll": return <>+{fx.n}🪙<span className="font-normal">→</span>👛</>;
    case "fillPurses": return <>{fx.n}👛<span className="font-normal">→</span>max</>;
    case "purseAllOrKeys": return <>+{fx.n}🪙→👛<Slash />+{fx.k}🗝️</>;
    case "oppGold": return <>👥+{fx.n}🪙</>;
    case "oppKeys": return <>👥+{fx.n}🗝️</>;
    case "allKeys": return <>+{fx.n}🗝️ 👥+{fx.n}🗝️</>;
    case "neighborGoldOrKeys": return <>+1🪙<X />👥<Shield of={fx.s} /><Slash />+{fx.k}🗝️</>;
    case "neighborKeysPerShield": return <>+1🗝️<X />👥<Shield of={fx.s} /></>;
    case "neighborKeysPerDeckCard": return <>+1🗝️<X />👥<DeckCard deck={fx.deck} /></>;
    case "neighborGoldOrKeysShield": return <>+1🪙<X />👥<Shield of={fx.gs} /><Slash />+1🗝️<X /><Shield of={fx.ks} /></>;
    case "marketTake": return <>+{fx.res === "gold" ? "🪙" : "🗝️"}<span className="font-normal">=</span><DeckCard deck={fx.deck} />max</>;
  }
}

const LINE = "flex flex-wrap items-center gap-x-[0.16em] gap-y-[0.1em] font-bold leading-none tabular-nums";

/** What the card gives when placed. */
export function FxPictos({ card, className }: { card: ChateauCard; className?: string }) {
  // "+1🪙 × 🙏 +1🪙 × 🔨" reads faster as "+1🪙 × 🙏🔨".
  const [a, b] = card.fx;
  const merged = a?.t === "goldPerShield" && b?.t === "goldPerShield" && a.n === b.n;
  return (
    <span className={cx(LINE, "gap-x-[0.5em]", className)} aria-hidden>
      {merged ? (
        <span className={LINE}>+{a.n}🪙<X /><Shield of={a.s} /><Shield of={b.s} /></span>
      ) : (
        card.fx.map((fx, i) => <span key={i} className={LINE}>{fxPictos(fx)}</span>)
      )}
    </span>
  );
}

/* ── Points → pictos ─────────────────────────────────────────────────────── */
const POS: Record<ChateauPos, number[]> = {
  rowTop: [0, 1, 2],
  rowCenter: [3, 4, 5],
  rowBottom: [6, 7, 8],
  colLeft: [0, 3, 6],
  colCenter: [1, 4, 7],
  colRight: [2, 5, 8],
  corners: [0, 2, 6, 8],
  plusCenters: [1, 3, 5, 7],
};
const AROUND = { h: [3, 5], v: [1, 7], o: [1, 3, 5, 7] };

function scorePictos(sc: ChateauScore): ReactNode {
  switch (sc.t) {
    case "perShield": return <><X /><Shield of={sc.s} /></>;
    case "absent": return <><Shield of={sc.s} crossed /></>;
    case "perKey": return <><X />🗝️</>;
    case "perSet": return <><X />{sc.set.map((s, i) => <Shield key={i} of={s} em={sc.set.length > 2 ? 1 : undefined} />)}</>;
    case "perTripletAny": return <><X />3<Shield of="noble" em={1.1} /><Shield of="noble" em={1.1} /></>;
    case "adj": return <><X /><Shield of={sc.s} /><MiniMap on={AROUND[sc.dir]} self={4} /></>;
    case "distinctAdj": return <><X /><Shield of="any" /><MiniMap on={AROUND[sc.dir]} self={4} /></>;
    case "distinctRowShield": return <><X /><Shield of="any" /><MiniMap on={POS.rowCenter} /></>;
    case "distinctColShield": return <><X /><Shield of="any" /><MiniMap on={POS.colCenter} /></>;
    case "perDistinctShield": return <><X /><Shield of="any" /></>;
    case "perAbsentShield": return <><X /><Shield of="none" /></>;
    case "perMultiShieldCard": return <><X /><MiniCard><Shield of="any" em={0.9} /><Shield of="any" em={0.9} /></MiniCard></>;
    case "purse": return <><X />👛<span className="extra font-normal">max</span><span className="instead hidden font-normal">≤</span>{sc.max}</>;
    case "totalPurse": return <><X />🪙👛</>;
    case "perCost": return <><X /><MiniCard><Coin n={sc.c} em={1.1} plus={sc.min} /></MiniCard></>;
    case "perDeckCard": return <><X /><DeckCard deck={sc.deck} /></>;
    case "perDeckPair": return <><X /><DeckCard deck="castle" /><DeckCard deck="village" /></>;
    case "perDeckSet": return <><X />{sc.size}<DeckCard deck={sc.deck} /></>;
    case "perReductionCard": return <><X />🏷️</>;
    case "faceDown": return <><MiniBack /></>;
    case "position": return <><MiniMap on={POS[sc.where]} /></>;
  }
}
const MiniBack = () => (
  <MiniCard fill="var(--color-ink)"><span className="pebble bg-paper" style={{ width: "0.6em", height: "0.7em" }} /></MiniCard>
);

/** What the card scores at the end: "4 × 👑" and where it looks. */
export function ScorePictos({ score, className, terse }: { score: ChateauScore; className?: string; /** On a tile: no words until there is room. */ terse?: boolean }) {
  const t = useT();
  const word = score.t === "absent" ? "ch.without" : score.t === "position" || score.t === "faceDown" ? "ch.if" : null;
  return (
    <span className={cx(LINE, terse && "flex-nowrap [&_.extra]:hidden [&_.instead]:inline @[4.75rem]:[&_.extra]:inline @[4.75rem]:[&_.instead]:hidden", className)} aria-hidden>
      <span style={{ fontSize: "1.2em" }}>{score.t === "purse" ? score.per : score.n}</span>
      {word && <span className={cx("font-medium", terse && "hidden @[8rem]:inline")}>{t(word)}</span>}
      {scorePictos(score)}
    </span>
  );
}
