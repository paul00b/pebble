// Card text, written from the card data so it always says what the engine does.
import type { ChateauCard, ChateauDeck, ChateauFx, ChateauScore, ChateauShield, ChateauView } from "@shared";

export type T = (k: string, p?: Record<string, string | number>) => string;
/** One way to take a card, and what it brings on every slot (server-computed). */
export type Option = NonNullable<ChateauView["options"]>[number];

export const SHIELD_EMOJI: Record<ChateauShield, string> = {
  noble: "👑",
  religious: "🙏",
  scholar: "🪶",
  military: "⚔️",
  artisan: "🔨",
  peasant: "🌾",
};

export const deckName = (t: T, d: ChateauDeck) => t(`ch.deck.${d}`);
export const pts = (t: T, n: number) => t(Math.abs(n) === 1 ? "ch.pt" : "ch.pts", { n });
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");
/** "+3 🪙 +1 🗝️", or "" when nothing came in. */
export const gainText = (gold: number, keys: number) =>
  [gold > 0 && `+${gold}\u00a0🪙`, keys > 0 && `+${keys}\u00a0🗝️`].filter(Boolean).join(" ");

const family = (t: T, s: ChateauShield) => `${t(`ch.fam.${s}`)} ${SHIELD_EMOJI[s]}`;

function fxLine(fx: ChateauFx, t: T): string {
  switch (fx.t) {
    case "goldPerShield":
    case "keysPerShield":
      return t(`ch.fx.${fx.t}`, { n: fx.n, s: family(t, fx.s) });
    case "goldPerDeckCard":
    case "keysPerDeckCard":
      return t(`ch.fx.${fx.t}`, { n: fx.n, deck: deckName(t, fx.deck) });
    case "goldPerCost":
      return t("ch.fx.goldPerCost", { n: fx.n, c: fx.c });
    case "perCardShield":
      return t(fx.res === "gold" ? "ch.fx.perCardShieldGold" : "ch.fx.perCardShieldKeys", { n: fx.n, b: t(`ch.b.${fx.count}`) });
    case "discount":
      return t(fx.scope === "both" ? "ch.fx.discountBoth" : fx.scope === "castle" ? "ch.fx.discountCastle" : "ch.fx.discountVillage");
    case "purseAllOrKeys":
      return t("ch.fx.purseAllOrKeys", { n: fx.n, k: fx.k });
    case "neighborGoldOrKeys":
      return t("ch.fx.neighborGoldOrKeys", { s: family(t, fx.s), k: fx.k });
    case "neighborKeysPerShield":
      return t("ch.fx.neighborKeysPerShield", { s: family(t, fx.s) });
    case "neighborKeysPerDeckCard":
      return t("ch.fx.neighborKeysPerDeckCard", { deck: deckName(t, fx.deck) });
    case "neighborGoldOrKeysShield":
      return t("ch.fx.neighborGoldOrKeysShield", { g: family(t, fx.gs), k: family(t, fx.ks) });
    case "marketTake":
      return t(fx.res === "gold" ? "ch.fx.marketTakeGold" : "ch.fx.marketTakeKeys", { deck: deckName(t, fx.deck) });
    default:
      return t(`ch.fx.${fx.t}`, { n: fx.n });
  }
}

/** The immediate effect, as one or two sentences. */
export const fxText = (card: ChateauCard, t: T) => card.fx.map((f) => fxLine(f, t)).join(". ") + ".";

/** Does the gold or key gain depend on the table (so worth spelling out)? */
const FIXED = new Set<ChateauFx["t"]>(["gold", "keys", "discount", "purseAll", "fillPurses", "oppGold", "oppKeys", "allKeys"]);
export const fxVaries = (card: ChateauCard) => card.fx.some((f) => !FIXED.has(f.t));

const DIR = { h: "H", v: "V", o: "O" } as const;

/** The end-of-game points, as one sentence. */
export function scoreText(sc: ChateauScore, t: T): string {
  const p = pts(t, sc.t === "purse" ? sc.per : sc.n);
  switch (sc.t) {
    case "perShield":
    case "absent":
      return t(`ch.sc.${sc.t}`, { p, s: family(t, sc.s) });
    case "perSet":
      return t("ch.sc.perSet", { p, s: sc.set.map((s) => SHIELD_EMOJI[s]).join(" + ") });
    case "adj":
      return t(`ch.sc.adj${DIR[sc.dir]}`, { p, s: family(t, sc.s) });
    case "distinctAdj":
      return t(`ch.sc.distinctAdj${DIR[sc.dir]}`, { p });
    case "distinctRowShield":
      return t("ch.sc.distinctRow", { p });
    case "distinctColShield":
      return t("ch.sc.distinctCol", { p });
    case "perDistinctShield":
      return t("ch.sc.perDistinct", { p });
    case "perAbsentShield":
      return t("ch.sc.perAbsent", { p });
    case "purse":
      return t("ch.sc.purse", { p, m: sc.max });
    case "perCost":
      return t(sc.min ? "ch.sc.perCostMin" : "ch.sc.perCost", { p, c: sc.c });
    case "perDeckCard":
      return t("ch.sc.perDeckCard", { p, deck: deckName(t, sc.deck) });
    case "perDeckSet":
      return t("ch.sc.perDeckSet", { p, k: sc.size, deck: deckName(t, sc.deck) });
    case "position":
      return t(`ch.sc.pos.${sc.where}`, { p });
    default:
      return t(`ch.sc.${sc.t}`, { p });
  }
}
