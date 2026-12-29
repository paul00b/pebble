import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  CHATEAU_FACEDOWN,
  chateauCardById,
  type ChateauCard,
  type ChateauDeck,
  type ChateauPlayerPublic,
  type ChateauView,
  type RoomState,
} from "@shared";
import { Avatar, Button, IconButton, cx } from "@/components/primitives";
import { Sheet } from "@/components/Sheet";
import { playSound } from "@/lib/sound";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/useT";
import { PlayerStrip, Results, StatusBar, useLastSeconds } from "./kit";
import { Board, BoardReader, type Spot } from "./chateau/Board";
import { CardText, MarketCard } from "./chateau/Cards";
import { Coin, DECK_PAPER, Shield, deckEmoji } from "./chateau/Pictos";
import { deckName, fxText, fxVaries, gainText, pts, scoreText, signed, type Option, type T } from "./chateau/text";

const DECKS: ChateauDeck[] = ["castle", "village"];
const other = (d: ChateauDeck): ChateauDeck => (d === "castle" ? "village" : "castle");

/** Your price for a card. */
const priceOf = (card: ChateauCard, p?: ChateauPlayerPublic) =>
  Math.max(0, card.cost - (!p ? 0 : card.deck === "castle" ? p.discountCastle : p.discountVillage));

/* ── Layout ──────────────────────────────────────────────────────────────── */
/** phone: one market row at a time. flat (landscape phone): same, beside the
 *  board. tablet: both rows side by side above. wide: both rows on the left. */
type Mode = "phone" | "flat" | "tablet" | "wide";
const readMode = (): Mode => {
  const { innerWidth: w, innerHeight: h } = window;
  if (h <= 480 && w >= 560) return "flat";
  return w >= 1024 ? "wide" : w >= 640 ? "tablet" : "phone";
};
const useMode = () =>
  useSyncExternalStore((cb) => {
    window.addEventListener("resize", cb);
    return () => window.removeEventListener("resize", cb);
  }, readMode);

/* ── Main ────────────────────────────────────────────────────────────────── */
export function Chateau({ room }: { room: RoomState }) {
  const game = room.game as ChateauView;
  return game.over ? <Final room={room} game={game} /> : <Table room={room} game={game} />;
}

/** The card I'm about to place. Dropped by itself if the market moves on. */
interface Pick {
  deck: ChateauDeck;
  index: number;
  cardId: string;
  faceDown: boolean;
}

function Table({ room, game }: { room: RoomState; game: ChateauView }) {
  const t = useT();
  const mode = useMode();
  const youId = useStore((s) => s.youId);
  const gameAction = useStore((s) => s.gameAction);
  const [pick, setPick] = useState<Pick | null>(null);
  const [hover, setHover] = useState<Spot | null>(null);
  const [shown, setShown] = useState<ChateauDeck>(game.messenger);
  const [reading, setReading] = useState<string | null>(null);
  const [visiting, setVisiting] = useState<{ id: string; card: number | null } | null>(null);
  const timer = useLastSeconds(game.turnDeadline, 30_000);

  const me = game.players.find((p) => p.id === youId);
  const mine = !!me && game.currentId === youId;
  const open = game.messenger;
  const single = mode === "phone" || mode === "flat";
  const name = (id: string) => room.players.find((p) => p.id === id)?.name ?? "…";

  // Follow the Messenger, and start every turn on the row you can buy from.
  useEffect(() => setShown(open), [open, game.currentId]);

  const picked = mine && pick && pick.deck === open && game.market[open][pick.index] === pick.cardId ? pick : null;
  const option = picked && game.options?.find((o) => o.index === (picked.faceDown ? -1 : picked.index));

  // On the tiniest screens the stage scrolls a little: bring up what's next.
  const marketRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const placing = !!picked;
  useEffect(() => {
    (placing ? boardRef : marketRef).current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [placing, mine]);

  const eventAt = game.lastEvent?.at ?? 0;
  const keyAt = game.lastKey?.at ?? 0;
  useNews(eventAt, () => playSound("place"));
  useNews(keyAt, () => playSound("flip"));
  useNews(mine ? game.players.reduce((n, p) => n + p.placed, 1) : 0, () => playSound("alert"));

  const choose = (deck: ChateauDeck, index: number, cardId: string) => {
    if (!mine || deck !== open) return setReading(cardId);
    if (picked?.index === index) return setPick(null);
    const canBuy = game.options?.some((o) => o.index === index);
    setHover(null);
    setPick({ deck, index, cardId, faceDown: !canBuy });
  };
  const place = (s: Spot) => {
    if (!picked) return;
    gameAction({ type: "buy", index: picked.index, x: s.x, y: s.y, faceDown: picked.faceDown });
    setPick(null);
    setHover(null);
  };
  const openRow = () => {
    // Coming from a card of the closed row: keep it in hand once the row opens.
    if (reading) {
      const deck = other(open);
      const index = game.market[deck].indexOf(reading);
      const card = chateauCardById(reading);
      if (index >= 0) setPick({ deck, index, cardId: reading, faceDown: !!me && priceOf(card, me) > me.gold });
    }
    setReading(null);
    gameAction({ type: "messenger" });
  };

  const board = me ?? game.players.find((p) => p.id === game.currentId) ?? game.players[0];
  const last = game.lastEvent;
  const fresh =
    last && last.playerId === board.id ? board.cells.findIndex((c) => c.x === last.x && c.y === last.y) : undefined;

  const line = picked
    ? hover
      ? t("ch.slotDetail", { card: pts(t, hover.card), rest: signed(hover.total - hover.card) })
      : t("ch.slotHint")
    : single && shown !== open
      ? t(mine ? "ch.closedHint" : "ch.closedWait")
      : newsText(game, t, name, youId);

  const panel = picked && me && (
    <PickPanel
      card={chateauCardById(picked.cardId)}
      me={me}
      faceDown={picked.faceDown}
      option={option ?? undefined}
      onFaceDown={(faceDown) => setPick({ ...picked, faceDown })}
      onBack={() => setPick(null)}
    />
  );
  const row = (deck: ChateauDeck) => (
    <div className="grid min-h-0 flex-1 grid-cols-3 gap-1.5">
      {game.market[deck].map((id, i) => {
        if (!id) return <span key={i} className="grid place-items-center rounded-card border-2 border-dashed border-ink/30 px-1 text-center text-sm">{t("ch.rowEmpty")}</span>;
        const card = chateauCardById(id);
        return (
          <MarketCard
            key={id}
            card={card}
            cost={priceOf(card, me)}
            gold={me?.gold ?? 99}
            closed={deck !== open}
            selected={picked?.cardId === id}
            onClick={() => choose(deck, i, id)}
          />
        );
      })}
    </div>
  );

  const market = single ? (
    panel || (
      <div className="flex min-h-0 flex-1 flex-col gap-1.5">
        <div className="flex shrink-0 gap-1.5">
          {DECKS.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={shown === d}
              onClick={() => setShown(d)}
              className={cx("flex min-h-10 flex-auto items-center justify-center gap-1 rounded-control px-1.5 font-semibold", shown === d ? "bg-paper" : "bg-paper/40")}
            >
              <RowName deck={d} open={open === d} />
            </button>
          ))}
        </div>
        {row(shown)}
      </div>
    )
  ) : (
    DECKS.map((d) =>
      // Choosing a slot: the closed row is no use, its place goes to the card.
      panel && d !== open ? (
        <div key={d} className="flex min-h-0 min-w-0 flex-1">{panel}</div>
      ) : (
        <section key={d} className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
          <h2 className="flex min-h-8 shrink-0 items-center gap-1.5 font-semibold">
            <RowName deck={d} open={open === d} />
            <span className="ml-auto text-sm font-normal text-soft">{t("ch.left", { n: game.deckCounts[d] })}</span>
          </h2>
          {row(d)}
        </section>
      )
    )
  );

  const purse = me && (
    <MyPurse
      me={me}
      total={game.live?.[me.id]?.total ?? 0}
      row={mode === "wide"}
      actions={mine && !picked}
      open={open}
      canOpen={game.market[other(open)].some(Boolean)}
      onOpen={openRow}
      onRefresh={() => gameAction({ type: "refresh" })}
    />
  );

  return (
    <div className="flex flex-1 flex-col">
      <div className={cx("shrink-0", mode === "flat" && "flex items-start gap-2")}>
        <div className="min-w-0 flex-1">
          <StatusBar mine={mine} timer={timer} aside={mine && !timer && !single ? t("ch.step", { n: picked ? 2 : 1 }) : undefined}>
            {!mine
              ? t("ch.waiting", { name: name(game.currentId) })
              : !picked
                ? t(`ch.pickCard.${open}`)
                : picked.faceDown
                  ? t("ch.pickSlotDown")
                  : t("ch.pickSlot", { card: chateauCardById(picked.cardId).name })}
          </StatusBar>
        </div>
        <PlayerStrip
          className={mode === "flat" ? "!mx-0 max-w-[56%] !px-0 !pt-0" : undefined}
          seats={game.players.flatMap((p) => {
            const player = room.players.find((r) => r.id === p.id);
            if (!player) return [];
            return [{
              player,
              active: p.id === game.currentId,
              value: pts(t, game.live?.[p.id]?.total ?? 0),
              note: game.afkIds?.includes(p.id) ? t("ch.away") : `${p.placed}/9`,
              onClick: () => setVisiting({ id: p.id, card: null }),
            }];
          })}
        />
      </div>

      <p className={cx("flex shrink-0 items-center text-sm leading-tight", mode === "flat" ? "h-6" : "h-9")} aria-live="polite">
        <span className="line-clamp-2">{line}</span>
      </p>

      <div className={cx("flex flex-1 gap-3 pb-1", mode === "phone" || mode === "tablet" ? "flex-col" : "flex-row", mode === "wide" && "gap-6")}>
        <div
          ref={marketRef}
          className={cx(
            "flex min-w-0 shrink-0",
            mode === "phone" && (panel ? "min-h-[clamp(11.25rem,29dvh,15rem)]" : "h-[clamp(11.25rem,29dvh,15rem)] max-[350px]:!h-[12.5rem]"),
            mode === "tablet" && "h-[clamp(13rem,24dvh,17rem)] gap-4",
            mode === "flat" && "h-[13.5rem] w-[46%]",
            mode === "wide" && "min-h-[24rem] w-[47%] flex-col gap-3"
          )}
        >
          {market}
        </div>
        <div className={cx("flex min-w-0 flex-1 gap-2", mode === "wide" && "flex-col gap-3")}>
          {mode === "wide" && purse}
          <div ref={boardRef} className={cx("relative min-w-0 flex-1", mode === "phone" ? "min-h-56" : "min-h-52")}>
            <div className="absolute inset-0">
              <Board
                player={board}
                score={game.live?.[board.id]}
                spots={option?.spots}
                onPlace={place}
                onHover={setHover}
                onCard={(i) => setVisiting({ id: board.id, card: i })}
                fresh={fresh}
                firstHint={me && t("ch.firstSlot")}
              />
            </div>
          </div>
          {mode !== "wide" && purse}
        </div>
      </div>

      <CardSheet
        cardId={reading}
        me={me}
        onClose={() => setReading(null)}
        onOpenRow={mine && reading && game.market[other(open)].includes(reading) ? openRow : undefined}
        target={other(open)}
      />
      <VisitSheet room={room} game={game} visiting={visiting} onClose={() => setVisiting(null)} />
    </div>
  );
}

/** Run `cb` when `at` moves to a new non-zero value, not on first render. */
function useNews(at: number, cb: () => void) {
  const seen = useRef(at);
  useEffect(() => {
    if (at && at !== seen.current) cb();
    seen.current = at;
  }, [at]);
}

function newsText(game: ChateauView, t: T, name: (id: string) => string, youId: string | null): string {
  const k = game.lastKey;
  if (k) return t(`ch.ev.${k.kind}${k.playerId === youId ? "You" : ""}`, { name: name(k.playerId), deck: deckName(t, k.deck) });
  const e = game.lastEvent;
  if (!e) return t(`ch.ev.start.${game.messenger}`);
  const card = e.cardId ? chateauCardById(e.cardId) : null;
  const got = gainText(e.gold, e.keys);
  const text = t(`ch.ev.${card ? "place" : "down"}${e.playerId === youId ? "You" : ""}`, {
    name: name(e.playerId),
    card: card?.name ?? "",
    gain: got ? t("ch.ev.gain", { x: got }) : "",
  });
  return `${text}.${card?.switchMessenger ? ` ${t(`ch.ev.start.${game.messenger}`)}` : ""}`;
}

/** Row title. The Messenger stands on the open one and slides when it moves. */
function RowName({ deck, open }: { deck: ChateauDeck; open: boolean }) {
  const t = useT();
  return (
    <>
      <span aria-hidden className="max-[350px]:hidden">{deckEmoji(deck)}</span>
      {deckName(t, deck)}
      {open ? (
        <motion.span layoutId="messenger" className="whitespace-nowrap rounded-full bg-ink px-2 py-0.5 text-xs font-semibold text-paper">
          📜 {t("ch.isOpen")}
        </motion.span>
      ) : (
        <span className="text-sm font-normal text-soft">{t("ch.isClosed")}</span>
      )}
    </>
  );
}

/* ── What I own, and what a key can do ───────────────────────────────────── */
function MyPurse({
  me,
  total,
  row,
  actions,
  open,
  canOpen,
  onOpen,
  onRefresh,
}: {
  me: ChateauPlayerPublic;
  total: number;
  /** Laid out as a bar (wide screens) instead of a column. */
  row: boolean;
  actions: boolean;
  open: ChateauDeck;
  canOpen: boolean;
  onOpen: () => void;
  onRefresh: () => void;
}) {
  const t = useT();
  const noKey = me.keys < 1;
  const sales = DECKS.map((d) => ({ d, n: d === "castle" ? me.discountCastle : me.discountVillage })).filter((x) => x.n > 0);
  return (
    <div className={cx("flex shrink-0", row ? "min-h-14 items-center gap-5" : "w-24 flex-col justify-center gap-1.5 md:w-36")}>
      <dl className={cx("flex", row ? "items-center gap-5" : "flex-col gap-1")}>
        <Stock icon="🪙" label={t("ch.gold")} n={me.gold} />
        <Stock icon="🗝️" label={t("ch.keys")} n={me.keys} />
        <Stock icon="🎯" label={t("ch.points")} n={total} />
        {sales.length > 0 && (
          <div className="flex flex-wrap gap-1 text-sm font-semibold">
            {sales.map(({ d, n }) => (
              <span key={d} className="rounded-md px-1" style={{ background: DECK_PAPER[d] }} title={t("ch.discount", { n, deck: deckName(t, d) })}>
                <span aria-hidden>−{n}{deckEmoji(d)}</span>
                <span className="sr-only">{t("ch.discount", { n, deck: deckName(t, d) })}</span>
              </span>
            ))}
          </div>
        )}
      </dl>
      {actions && (
        <div className={cx("flex gap-1.5", row ? "ml-auto" : "flex-col")}>
          <KeyButton label={t(`ch.open.${other(open)}`)} note={!canOpen ? t("ch.rowEmpty") : noKey ? t("ch.noKey") : t("ch.oneKey")} disabled={noKey || !canOpen} onClick={onOpen} />
          <KeyButton label={t("ch.newCards")} note={noKey ? t("ch.noKey") : t("ch.oneKey")} disabled={noKey} onClick={onRefresh} />
        </div>
      )}
    </div>
  );
}

const Stock = ({ icon, label, n }: { icon: string; label: string; n: number }) => (
  <div className="flex items-center gap-1.5" title={label}>
    <dt><span aria-hidden>{icon}</span><span className="sr-only">{label}</span></dt>
    <dd className="text-2xl font-extrabold leading-none">{n}</dd>
  </div>
);

const KeyButton = ({ label, note, disabled, onClick }: { label: string; note: string; disabled: boolean; onClick: () => void }) => (
  <Button variant="secondary" disabled={disabled} onClick={onClick} className="!px-1.5 !text-[0.8125rem] lg:whitespace-nowrap lg:!px-3 lg:!text-sm">
    <span className="leading-[1.15]">
      {label}
      <span className="block font-semibold">{note}</span>
    </span>
  </Button>
);

/* ── Step 2: the card in hand ────────────────────────────────────────────── */
function PickPanel({
  card,
  me,
  faceDown,
  option,
  onFaceDown,
  onBack,
}: {
  card: ChateauCard;
  me: ChateauPlayerPublic;
  faceDown: boolean;
  option?: Option;
  onFaceDown: (v: boolean) => void;
  onBack: () => void;
}) {
  const t = useT();
  const cost = priceOf(card, me);
  const short = cost - me.gold;
  const gain = option && !faceDown && fxVaries(card) ? gainText(option.gold, option.keys) : null;
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-panel bg-paper"
    >
      <div className="flex shrink-0 items-center gap-2 pl-3" style={{ background: DECK_PAPER[card.deck] }}>
        <h3 className="min-w-0 flex-1 truncate font-bold leading-tight">{card.name}</h3>
        <span className="flex text-base">{card.shields.map((s, i) => <Shield key={i} of={s} />)}</span>
        <IconButton icon="back" label={t("ch.back")} onClick={onBack} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-1 text-sm leading-tight">
        <div className="my-auto flex flex-col gap-1 xl:gap-3 xl:text-lg xl:leading-snug">
        {faceDown ? (
          <p>{t("ch.faceDownText", { gold: CHATEAU_FACEDOWN.gold, keys: CHATEAU_FACEDOWN.keys })}</p>
        ) : (
          <>
            <p className="flex gap-1.5">
              <span aria-hidden>⚡</span>
              <span>
                {fxText(card, t)}
                {gain != null && <b className="font-semibold"> {gain ? t("ch.nowGain", { x: gain }) : t("ch.nowNothing")}</b>}
                {card.switchMessenger && ` ${t("ch.moves")}`}
              </span>
            </p>
            <p className="flex gap-1.5"><span aria-hidden>🎯</span><span>{scoreText(card.score, t)}.</span></p>
          </>
        )}
        </div>
      </div>
      <div className="flex shrink-0 gap-1.5 p-1.5 pt-0.5">
        <Choice on={!faceDown} disabled={short > 0} onClick={() => onFaceDown(false)} label={t("ch.buy")}>
          {short > 0 ? t("ch.missing", { n: short }) : <>{cost !== card.cost && <s className="font-normal">{card.cost}</s>} {cost} 🪙</>}
        </Choice>
        <Choice on={faceDown} onClick={() => onFaceDown(true)} label={t("ch.faceDown")}>
          {gainText(CHATEAU_FACEDOWN.gold, CHATEAU_FACEDOWN.keys)}
        </Choice>
      </div>
    </motion.div>
  );
}

const Choice = ({ on, disabled, onClick, label, children }: { on: boolean; disabled?: boolean; onClick: () => void; label: string; children: ReactNode }) => (
  <button
    type="button"
    aria-pressed={on}
    disabled={disabled}
    onClick={onClick}
    className={cx(
      "min-h-11 flex-1 rounded-control px-2 text-sm leading-tight ring-inset",
      on ? "bg-ink text-paper" : "bg-paper ring-1 ring-line",
      disabled && "cursor-not-allowed bg-ink/8"
    )}
  >
    <span className="block">{label}</span>
    <span className="block font-bold tabular-nums">{children}</span>
  </button>
);

/* ── Reading without playing ─────────────────────────────────────────────── */
function CardSheet({
  cardId,
  me,
  onClose,
  onOpenRow,
  target,
}: {
  cardId: string | null;
  me?: ChateauPlayerPublic;
  onClose: () => void;
  /** Set when it's my turn and the card is in the closed row. */
  onOpenRow?: () => void;
  target: ChateauDeck;
}) {
  const t = useT();
  // Keep the last card on screen while the sheet slides away.
  const kept = useRef<string | null>(null);
  if (cardId) kept.current = cardId;
  const card = kept.current ? chateauCardById(kept.current) : null;
  if (!card) return null;
  const cost = priceOf(card, me);
  const noKey = !me || me.keys < 1;
  return (
    <Sheet
      open={!!cardId}
      onClose={onClose}
      title={card.name}
      footer={
        onOpenRow && (
          <Button full disabled={noKey} onClick={onOpenRow}>
            {t(`ch.open.${target}`)} ({t(noKey ? "ch.noKey" : "ch.oneKey")})
          </Button>
        )
      }
    >
      <p className="mb-2 flex items-center gap-2 text-lg font-semibold">
        <Coin n={cost} />
        {cost !== card.cost ? <><s className="font-normal">{card.cost} 🪙</s> {t("ch.priceNow", { n: cost })}</> : t("ch.cost", { n: cost })}
      </p>
      <CardText card={card} />
    </Sheet>
  );
}

function VisitSheet({
  room,
  game,
  visiting,
  onClose,
}: {
  room: RoomState;
  game: ChateauView;
  visiting: { id: string; card: number | null } | null;
  onClose: () => void;
}) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const kept = useRef(visiting);
  if (visiting) kept.current = visiting;
  const p = game.players.find((x) => x.id === kept.current?.id);
  if (!p) return null;
  const score = game.live?.[p.id];
  const who = room.players.find((x) => x.id === p.id)?.name ?? "…";
  return (
    <Sheet wide={readMode() === "flat"} open={!!visiting} onClose={onClose} title={p.id === youId ? t("ch.yourBoard") : t("ch.boardOf", { name: who })}>
      <p className="mb-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span className="font-semibold tabular-nums">{p.gold} 🪙</span>
        <span className="font-semibold tabular-nums">{p.keys} 🗝️</span>
        {p.discountCastle > 0 && <span className="tabular-nums" title={t("ch.discount", { n: p.discountCastle, deck: deckName(t, "castle") })}>−{p.discountCastle} 🏰</span>}
        {p.discountVillage > 0 && <span className="tabular-nums" title={t("ch.discount", { n: p.discountVillage, deck: deckName(t, "village") })}>−{p.discountVillage} 🏘️</span>}
        {score && <span className="ml-auto text-sm text-soft">{t("ch.breakdown", { cards: score.cardPts, keys: score.keyPts })}</span>}
      </p>
      <BoardReader key={`${p.id}-${kept.current?.card}`} player={p} score={score} initial={kept.current?.card} />
    </Sheet>
  );
}

/* ── The end ─────────────────────────────────────────────────────────────── */
function Final({ room, game }: { room: RoomState; game: ChateauView }) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const [viewed, setViewed] = useState(() => (game.players.some((p) => p.id === youId) ? youId! : (game.winnerId ?? "")));

  const sorted = game.players
    .flatMap((p) => {
      const player = room.players.find((r) => r.id === p.id);
      const score = game.scores?.[p.id];
      return player && score ? [{ p, player, score }] : [];
    })
    .sort((a, b) => b.score.total - a.score.total || b.p.gold - a.p.gold);
  const ranks = sorted.map((s) => ({
    player: s.player,
    rank: 1 + sorted.filter((o) => o.score.total > s.score.total || (o.score.total === s.score.total && o.p.gold > s.p.gold)).length,
    score: pts(t, s.score.total),
    detail: t("ch.breakdownEnd", { cards: s.score.cardPts, keys: s.score.keyPts, gold: s.p.gold }),
  }));
  const winners = ranks.filter((r) => r.rank === 1);
  const byGold = winners.length === 1 && sorted[1]?.score.total === sorted[0]?.score.total;
  const shown = sorted.find((s) => s.p.id === viewed) ?? sorted[0];

  return (
    <Results
      room={room}
      title={winners.length > 1 ? t("ch.tie") : winners[0]?.player.id === youId ? t("ch.winYou") : t("ch.win", { name: winners[0]?.player.name ?? "…" })}
      subtitle={byGold ? t("ch.decided") : undefined}
      ranks={ranks}
    >
      {shown && (
        <section className="rounded-panel bg-paper p-4">
          <div className="no-scrollbar -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4">
            {sorted.map(({ p, player }) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={p.id === shown.p.id}
                onClick={() => setViewed(p.id)}
                className={cx("flex min-h-11 shrink-0 items-center gap-2 rounded-control px-2.5 text-sm font-semibold", p.id === shown.p.id ? "bg-ink text-paper" : "bg-ink/8")}
              >
                <Avatar emoji={player.avatar} color={player.color} size={26} />
                <span className="max-w-28 truncate">{p.id === youId ? t("common.youCap") : player.name}</span>
              </button>
            ))}
          </div>
          <BoardReader key={shown.p.id} player={shown.p} score={shown.score} final />
        </section>
      )}
    </Results>
  );
}
