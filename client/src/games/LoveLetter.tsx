import { useEffect, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Avatar, Button, IconButton, cx } from "@/components/primitives";
import { Sheet } from "@/components/Sheet";
import { HostAction, PlayerStrip, Results, StatusBar, useLastSeconds, useMedia } from "./kit";
import { playSound } from "@/lib/sound";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/useT";
import {
  LL_CARD_ORDER,
  LL_COUNTS,
  LL_VALUES,
  type LoveLetterCard as Card,
  type LoveLetterView,
  type RoomState,
} from "@shared";

type T = ReturnType<typeof useT>;

/** Every card has its own printed colour, all light enough for ink. */
const FACE: Record<Card, { emoji: string; tint: string }> = {
  spy: { emoji: "🕵️", tint: "var(--c4)" },
  guard: { emoji: "💂", tint: "var(--hue-orange)" },
  priest: { emoji: "🙏", tint: "var(--hue-violet)" },
  baron: { emoji: "⚖️", tint: "var(--hue-yellow)" },
  handmaid: { emoji: "🛡️", tint: "var(--hue-blue)" },
  prince: { emoji: "🤴", tint: "var(--hue-green)" },
  chancellor: { emoji: "📜", tint: "var(--hue-sand)" },
  king: { emoji: "👑", tint: "var(--hue-yellow)" },
  countess: { emoji: "👸", tint: "var(--hue-pink)" },
  princess: { emoji: "💖", tint: "var(--hue-red)" },
};

const NEEDS_RIVAL: Card[] = ["guard", "priest", "baron", "king"];

export function LoveLetter({ room }: { room: RoomState }) {
  const t = useT();
  const game = room.game as LoveLetterView;
  const youId = useStore((s) => s.youId);
  const nameOf = (id?: string | null) => room.players.find((p) => p.id === id)?.name ?? t("ll.someone");
  const story = tell(game, youId, nameOf, t);
  useEventSound(game, youId);

  if (game.over) return <MatchOver room={room} game={game} youId={youId} nameOf={nameOf} story={story} />;
  return <Round room={room} game={game} youId={youId} nameOf={nameOf} story={story} />;
}

/* ── The round ──────────────────────────────────────────────────────────── */

interface Ctx {
  room: RoomState;
  game: LoveLetterView;
  youId: string | null;
  nameOf: (id?: string | null) => string;
  story: string;
}

function Round({ room, game, youId, nameOf, story }: Ctx) {
  const t = useT();
  const gameAction = useStore((s) => s.gameAction);
  const timer = useLastSeconds(game.turnDeadline);
  const [memo, setMemo] = useState(false);
  const fate = useFate(game, youId, story);

  const roundEnd = game.phase === "roundEnd";
  const mine = !roundEnd && game.currentId === youId;
  const isHost = room.hostId === youId;
  const left = unseen(game);

  const status = roundEnd
    ? t(isHost ? "ll.status.roundEndHost" : "ll.status.roundEnd")
    : mine
      ? t(timer ? "ll.status.hurry" : game.phase === "chancellor" ? "ll.status.keep" : "ll.status.play")
      : t(game.phase === "chancellor" ? "ll.status.waitingKeep" : "ll.status.waiting", { name: nameOf(game.currentId) });

  return (
    <>
      <StatusBar
        mine={mine || (roundEnd && isHost)}
        timer={timer}
        aside={
          <>
            <span className="max-sm:hidden">{t("ll.round", { n: game.round })}, </span>
            {t("ll.deck", { n: game.deckCount })}
          </>
        }
      >
        {status}
      </StatusBar>

      <PlayerStrip
        seats={game.players.flatMap((p) => {
          const player = room.players.find((x) => x.id === p.id);
          if (!player) return [];
          return {
            player,
            active: !roundEnd && p.id === game.currentId,
            out: !p.alive,
            value: `❤️ ${p.tokens}/${game.tokensToWin}`,
            note: game.afkIds?.includes(p.id) ? t("ll.away") : !p.alive ? t("ll.out") : p.shielded ? <span aria-label={t("ll.safe")}>🛡️</span> : undefined,
          };
        })}
      />

      <div className="flex flex-1 gap-5">
        <div className="flex min-w-0 flex-1 flex-col gap-2 short:grid short:grid-cols-2 short:gap-4">
          <div className="flex min-w-0 flex-1 flex-col justify-center gap-2 pt-1">
            {roundEnd ? (
              <RoundResult game={game} youId={youId} nameOf={nameOf} story={story} />
            ) : (
              <div className="flex shrink-0 items-center gap-2">
                <Story key={game.lastEvent?.at ?? 0} card={game.lastEvent?.card}>{story || t("ll.start")}</Story>
                <Button variant="secondary" size="sm" icon="eye" aria-label={t("ll.memo")} onClick={() => setMemo(true)} className="shrink-0 lg:hidden">
                  {t("ll.cards")}
                </Button>
              </div>
            )}
            <Discards room={room} game={game} youId={youId} />
          </div>

          <div className="sticky bottom-0 shrink-0 bg-table pt-1 short:self-end">
            {roundEnd ? (
              <HostAction room={room} label={t("ll.nextRound")} onClick={() => gameAction({ type: "next" })} />
            ) : (
              <Zone
                key={`${game.round}-${game.phase}-${game.currentId}-${game.lastEvent?.at}`}
                room={room}
                game={game}
                youId={youId}
                left={left}
                fate={fate}
                onMemo={() => setMemo(true)}
              />
            )}
          </div>
        </div>

        <aside className="hidden w-88 shrink-0 self-center lg:block" aria-label={t("ll.memo")}>
          <h2 className="mb-1.5 font-semibold">{t("ll.memo")}</h2>
          <MemoList left={left} />
        </aside>
      </div>

      <Sheet open={memo} onClose={() => setMemo(false)} title={t("ll.memo")}>
        <p className="mb-3 text-sm text-soft">{t("ll.memoHint")}</p>
        <MemoList left={left} />
      </Sheet>
    </>
  );
}

/* ── What just happened ─────────────────────────────────────────────────── */
function Story({ card, children }: { card?: Card; children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="mx-auto flex min-h-12 min-w-0 max-w-2xl flex-1 items-center gap-2.5 rounded-control bg-paper px-2 py-1.5"
    >
      {card && <MiniValue card={card} />}
      <p aria-live="polite" className="min-w-0 flex-1 text-sm font-medium leading-snug md:text-base">{children}</p>
    </motion.div>
  );
}

function MiniValue({ card }: { card: Card }) {
  return (
    <span className="print flex h-9 shrink-0 items-center gap-1 rounded-md px-1.5 text-lg font-bold leading-none" style={{ background: FACE[card].tint }} aria-hidden>
      {LL_VALUES[card]}
      <span className="text-base">{FACE[card].emoji}</span>
    </span>
  );
}

function RoundResult({ game, youId, nameOf, story }: Omit<Ctx, "room">) {
  const t = useT();
  const r = game.roundResult;
  if (!r) return null;
  const { title, why } = roundWords(game, youId, nameOf, t);
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: "spring", stiffness: 300, damping: 24 }}
      className="mx-auto w-full max-w-2xl rounded-panel bg-paper px-4 py-3 text-center"
    >
      <h2 className="font-display text-2xl leading-tight md:text-4xl">{title}</h2>
      <p className="mt-0.5 leading-snug">{why}</p>
      {story && <p className="mt-1.5 text-sm leading-snug text-soft">{t("ll.lastMove", { text: story })}</p>}
      {r.spyBonusId && (
        <p className="mt-1.5 text-sm font-semibold">
          {t(r.spyBonusId === youId ? "ll.spyBonus.you" : "ll.spyBonus", { name: nameOf(r.spyBonusId) })}
        </p>
      )}
    </motion.div>
  );
}

/* ── Cards played: the base of every deduction ──────────────────────────── */
function Discards({ room, game, youId }: { room: RoomState; game: LoveLetterView; youId: string | null }) {
  const t = useT();
  const n = game.players.length;
  const wide = useMedia("(min-width: 48rem) and (min-height: 600px)");
  const tall = useMedia("(min-height: 780px)");
  const big = wide || (tall && n <= 4 && game.phase !== "roundEnd" && game.players.every((p) => p.discards.length <= 3));
  const last = game.lastEvent;
  const quiet = game.players.every((p) => p.discards.length === 0) && game.faceUp.length === 0;

  // Nothing to deduce yet: just the deck, waiting on the table.
  if (quiet && !wide) return <Deck count={game.deckCount} />;

  return (
    <ul className={cx("grid min-w-0 gap-1.5", wide && "grid-cols-2 gap-3", wide && n > 4 && "xl:grid-cols-3")}>
      {game.players.map((p) => {
        const player = room.players.find((x) => x.id === p.id);
        if (!player) return null;
        const final = game.roundResult?.revealed[p.id];
        const seen = p.id !== youId ? game.youKnow[p.id] : undefined;
        const name = p.id === youId ? t("common.youCap") : player.name;
        // Phones: a player with nothing to show doesn't cost a line.
        if (!wide && !p.discards.length && !final && !seen && !(p.alive && p.shielded)) return null;
        return (
          <li
            key={p.id}
            className={cx(
              "flex min-w-0 rounded-control bg-paper/50",
              wide ? "min-h-32 flex-col gap-2 p-2.5" : "min-h-9 items-center gap-2 px-2 py-1"
            )}
          >
            <span className={cx("flex shrink-0 items-center gap-1.5", wide ? "min-h-8 min-w-0" : "w-20")}>
              <Avatar spirit={player.avatar} color={player.color} size={wide ? 28 : 22} dim={!p.alive} />
              <span className={cx("min-w-0 truncate text-sm font-semibold", !p.alive && "line-through")}>{name}</span>
              {wide && <Known card={final ?? seen} label={final ? "ll.final" : "ll.seen"} safe={p.alive && p.shielded} />}
            </span>
            <span className={cx("flex min-w-0 flex-1 flex-wrap items-center gap-1", wide && "content-start")} aria-label={t("ll.playedBy", { name })}>
              {!wide && <Known card={final ?? seen} label={final ? "ll.final" : "ll.seen"} safe={p.alive && p.shielded} />}
              {p.discards.length === 0 && !(final ?? seen) && !(p.alive && p.shielded) && (
                <span className="text-sm text-soft">{t("ll.nothingPlayed")}</span>
              )}
              {p.discards.map((c, i) => (
                <Played key={i} card={c} big={big} fresh={i === p.discards.length - 1 && last?.actor === p.id} />
              ))}
            </span>
          </li>
        );
      })}
      {game.faceUp.length > 0 && (
        <li className={cx("flex min-h-9 items-center gap-2 rounded-control border-2 border-dashed border-line px-2 py-1", wide && "col-span-full")}>
          <span className={cx("shrink-0 text-sm font-semibold", !wide && "w-20")}>{t("ll.faceUp")}</span>
          <span className="flex flex-wrap gap-1">
            {game.faceUp.map((c, i) => <Played key={i} card={c} big={wide} />)}
          </span>
        </li>
      )}
    </ul>
  );
}

/** Sealed letters: an ink back with one pale pebble. */
function Deck({ count }: { count: number }) {
  return (
    <div className="grid flex-1 place-items-center py-2 short:hidden" aria-hidden>
      <div className="relative h-[clamp(5rem,16dvh,10rem)]" style={{ aspectRatio: "5 / 7" }}>
        {[8, 4, 0].map((d) => (
          <span key={d} className="absolute inset-0 bg-[var(--c3)] ring-2 ring-ink" style={{ transform: `translate(${d}px, ${d}px)` }} />
        ))}
        <span className="pebble absolute inset-[22%] grid place-items-center bg-table font-display text-2xl leading-none">{count}</span>
      </div>
    </div>
  );
}

function Known({ card, label, safe }: { card?: Card; label: string; safe: boolean }) {
  const t = useT();
  return (
    <>
      {card && (
        <span className="inline-flex min-h-7 shrink-0 items-center whitespace-nowrap rounded-md bg-ink px-2 text-xs text-paper">
          {t(label, { card: `${LL_VALUES[card]} ${t(`ll.card.${card}`)}` })}
        </span>
      )}
      {safe && (
        <span className="inline-flex min-h-7 items-center gap-1 rounded-md border-2 border-ink px-1.5 text-xs font-semibold">
          <span aria-hidden>🛡️</span>{t("ll.safe")}
        </span>
      )}
    </>
  );
}

function Played({ card, big, fresh }: { card: Card; big: boolean; fresh?: boolean }) {
  const t = useT();
  const { emoji, tint } = FACE[card];
  return (
    <motion.span
      initial={fresh ? { opacity: 0, y: 26, scale: 1.25 } : false}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 340, damping: 26 }}
      className={cx(
        "piece inline-flex shrink-0 items-center leading-none",
        big ? "h-20 w-[4.4rem] flex-col justify-between rounded-lg px-1 py-1.5" : "h-7 gap-1 rounded-md px-1.5",
        fresh && "outline-2 outline-hot"
      )}
      style={{ background: tint }}
    >
      {big ? (
        <>
          <span className="flex items-center gap-1 font-display text-2xl leading-none">
            {LL_VALUES[card]}
            <span className="text-xl" aria-hidden>{emoji}</span>
          </span>
          <span className="text-xs font-semibold">{t(`ll.card.${card}`)}</span>
        </>
      ) : (
        <>
          <b className="text-sm">{LL_VALUES[card]}</b>
          <span className="text-xs font-semibold">{t(`ll.card.${card}`)}</span>
        </>
      )}
    </motion.span>
  );
}

/* ── My cards, and everything I do with them ────────────────────────────── */
function Zone({
  room,
  game,
  youId,
  left,
  fate,
  onMemo,
}: {
  room: RoomState;
  game: LoveLetterView;
  youId: string | null;
  left: Record<Card, number>;
  fate: string | null;
  onMemo: () => void;
}) {
  const t = useT();
  const gameAction = useStore((s) => s.gameAction);
  const roomy = useMedia("(min-width: 48rem) and (min-height: 600px)");
  const [sel, setSel] = useState<number | null>(null);

  const me = game.players.find((p) => p.id === youId);
  const hand = game.yourHand;
  const mine = game.currentId === youId;
  const keeping = mine && game.phase === "chancellor";
  const locked = (c: Card) => mine && !keeping && (c === "king" || c === "prince") && hand.includes("countess");
  const card = sel != null ? hand[sel] : undefined;
  const toggle = (i: number) => setSel(sel === i ? null : i);

  if (!me) return null; // came in mid-game: just watching
  if (!me.alive) {
    return (
      <div className="mx-auto mb-1 w-full max-w-2xl rounded-panel bg-paper/50 px-4 py-3 text-center">
        {fate && <p className="font-semibold leading-snug">{fate}</p>}
        <p className="text-sm">{t("ll.youAreOut")}</p>
      </div>
    );
  }

  const cards = (size: "full" | "tile" | "slim") =>
    hand.map((c, i) => (
      <HandCard
        key={i}
        card={c}
        size={size}
        selected={sel === i}
        locked={locked(c)}
        onClick={mine && !locked(c) ? () => toggle(i) : undefined}
      />
    ));

  // Chancellor: three cards, tap one, confirm.
  if (keeping) {
    return (
      <div className="mx-auto w-full max-w-2xl">
        <div className="grid grid-cols-3 gap-2 pb-2 pt-3 md:gap-4">{cards(roomy ? "full" : "tile")}</div>
        <p className="min-h-10 text-center text-sm leading-snug md:hidden">{card && t(`ll.fx.${card}`)}</p>
        <Button full disabled={!card} onClick={() => card && gameAction({ type: "keep", card })}>
          {card ? t("ll.keep", { card: t(`ll.the.${card}`) }) : t("ll.pickKeep")}
        </Button>
      </div>
    );
  }

  const panel = card && (
    <PlayPanel
      key={sel}
      room={room}
      game={game}
      youId={youId}
      left={left}
      card={card}
      onBack={() => setSel(null)}
      onPlay={(target, guess) => gameAction({ type: "play", card, target, guess })}
    />
  );

  if (roomy) {
    return (
      <div className="flex items-end justify-center gap-4 pb-1 pt-3">
        <motion.div layout="position" className="flex shrink-0 gap-3">
          {hand.map((_, i) => <div key={i} className="w-44">{cards("full")[i]}</div>)}
        </motion.div>
        {panel && <div className="min-w-0 max-w-md flex-1">{panel}</div>}
      </div>
    );
  }

  if (panel) {
    return (
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2 short:hidden">{cards("slim")}</div>
        {panel}
      </div>
    );
  }
  return (
    <div className="mx-auto grid w-full max-w-md grid-cols-2 gap-2.5 pt-1">
      {cards("full")}
      {hand.length === 1 && <MemoGrid left={left} onClick={onMemo} />}
    </div>
  );
}

function HandCard({
  card,
  size,
  selected,
  locked,
  onClick,
}: {
  card: Card;
  /** full = effect printed on it, tile = three in a row on a phone, slim = tab above the play panel */
  size: "full" | "tile" | "slim";
  selected: boolean;
  locked: boolean;
  onClick?: () => void;
}) {
  const t = useT();
  const { emoji, tint } = FACE[card];
  const full = size === "full";
  const slim = size === "slim";
  const Tag = onClick ? motion.button : motion.div;
  return (
    <Tag
      {...(onClick ? { type: "button" as const, onClick, "aria-pressed": selected } : {})}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: selected && !slim ? -10 : 0 }}
      transition={{ type: "spring", stiffness: 420, damping: 30 }}
      className={cx(
        "piece relative flex w-full overflow-hidden rounded-card text-left",
        full ? "h-[clamp(10.75rem,27dvh,17.5rem)] flex-col" : slim ? "min-h-12 items-center" : "h-28 flex-col",
        selected && "outline-3 outline-hot"
      )}
    >
      <span
        className={cx("flex items-center", slim ? "h-full shrink-0 gap-1 px-2" : "min-h-0 w-full flex-1 justify-between px-3", locked && "opacity-40")}
        style={{ background: tint }}
      >
        <span className={cx("font-display leading-none", full ? "text-5xl md:text-6xl" : slim ? "text-2xl" : "text-4xl")}>{LL_VALUES[card]}</span>
        <span className={cx("leading-none", full ? "text-4xl md:text-6xl" : slim ? "text-xl" : "text-3xl")} aria-hidden>{emoji}</span>
      </span>
      <span className={cx("block min-w-0", full ? "px-2.5 pb-2 pt-1.5 md:px-3 md:pb-3" : slim ? "flex-1 px-1.5 text-center" : "px-1 py-2 text-center")}>
        <span className={cx("block", full ? "font-display text-xl leading-tight md:text-2xl" : "truncate text-sm font-semibold")}>
          {t(`ll.card.${card}`)}
        </span>
        {full && (
          <span className={cx("block min-h-[3.05rem] text-[0.8125rem] leading-[1.25] md:text-sm", locked && "font-semibold")}>
            {locked ? t("ll.countessLock") : t(`ll.fx.${card}`)}
          </span>
        )}
      </span>
    </Tag>
  );
}

/** Card chosen: who, what, confirm. Same place, one step at a time, with a way back. */
function PlayPanel({
  room,
  game,
  youId,
  left,
  card,
  onBack,
  onPlay,
}: {
  room: RoomState;
  game: LoveLetterView;
  youId: string | null;
  left: Record<Card, number>;
  card: Card;
  onBack: () => void;
  onPlay: (target?: string, guess?: Card) => void;
}) {
  const t = useT();
  const rivals = game.players.filter((p) => p.alive && p.id !== youId);
  const legal = rivals.filter((p) => !p.shielded).map((p) => p.id);
  const fizzles = NEEDS_RIVAL.includes(card) && legal.length === 0;
  const aims = (NEEDS_RIVAL.includes(card) && !fizzles) || card === "prince";
  const choices = card === "prince" ? [...rivals, ...game.players.filter((p) => p.id === youId)] : rivals;
  const only = card !== "prince" && legal.length === 1 ? legal[0] : null;

  const [target, setTarget] = useState<string | null>(only);
  const [guess, setGuess] = useState<Card | null>(null);
  const guessing = card === "guard" && target != null;
  const player = (id: string | null) => room.players.find((p) => p.id === id);
  const targetName = player(target)?.name ?? "";
  const the = t(`ll.the.${card}`);

  const back = () => {
    if (guessing && !only) {
      setTarget(null);
      setGuess(null);
    } else onBack();
  };

  const question = guessing ? t("ll.guess", { name: targetName }) : aims ? t("ll.who") : t(`ll.card.${card}`);
  const ready = !aims || (target != null && (!guessing || guess != null));
  const label = !aims
    ? card === "princess" ? t("ll.playPrincess") : t("ll.play", { card: the })
    : !target
      ? t("ll.pickSomeone")
      : guessing
        ? guess ? t("ll.accuse", { card: t(`ll.the.${guess}`), name: targetName }) : t("ll.pickCard")
        : target === youId ? t("ll.playOnMe", { card: the }) : t("ll.playOn", { card: the, name: targetName });

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="rounded-panel bg-paper p-2.5"
    >
      <div className="mb-1.5 flex items-center gap-1">
        <IconButton icon="back" label={t("ll.back")} onClick={back} className="-ml-1 h-10 w-10" />
        <h3 className="min-w-0 text-lg font-semibold leading-tight">{question}</h3>
      </div>

      {!guessing && (
        <p className={cx("mb-2 px-1 text-sm leading-snug", aims && "max-md:hidden short:hidden")}>
          {t(fizzles ? "ll.allSafe" : card === "princess" ? "ll.princessWarn" : `ll.fx.${card}`)}
        </p>
      )}

      {aims && !guessing && (
        <div className="mb-2 grid grid-cols-2 gap-1.5 min-[26rem]:grid-cols-3 short:mt-0.5">
          {choices.map((p) => {
            const pl = player(p.id);
            const safe = p.id !== youId && p.shielded;
            const seen = game.youKnow[p.id];
            const note = safe ? t("ll.safe") : seen && p.id !== youId ? t("ll.seen", { card: t(`ll.card.${seen}`) }) : null;
            return (
              <button
                key={p.id}
                type="button"
                disabled={safe}
                aria-pressed={target === p.id}
                onClick={() => setTarget(p.id)}
                className={cx(
                  "flex min-h-12 min-w-0 items-center gap-2 rounded-control px-2 py-1 text-left ring-inset transition",
                  target === p.id ? "ring-3 ring-hot" : "ring-1 ring-line",
                  safe && "opacity-55"
                )}
              >
                <Avatar spirit={pl?.avatar ?? "craie"} color={pl?.color ?? "#ccc"} size={28} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{p.id === youId ? t("common.youCap") : pl?.name}</span>
                  {note && <span className="block truncate text-xs">{note}</span>}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {guessing && (
        <div className="mb-2 grid grid-cols-3 gap-1.5 short:grid-cols-5">
          {LL_CARD_ORDER.filter((c) => c !== "guard").map((c) => {
            const known = game.youKnow[target!] === c;
            return (
              <button
                key={c}
                type="button"
                aria-pressed={guess === c}
                onClick={() => setGuess(c)}
                className={cx(
                  "print flex min-h-12 min-w-0 flex-col justify-center rounded-lg px-1.5 text-left leading-tight xs:px-2 short:px-1!",
                  guess === c && "outline-3 -outline-offset-1 outline-hot",
                  left[c] === 0 && "opacity-50"
                )}
                style={{ background: FACE[c].tint }}
              >
                <span className="truncate text-[0.8125rem] font-semibold xs:text-sm short:text-xs!"><b>{LL_VALUES[c]}</b> {t(`ll.card.${c}`)}</span>
                <span className={cx("truncate text-xs", known && "font-bold")}>
                  {known ? t("ll.youSaw") : left[c] === 0 ? t("ll.gone") : t("ll.leftGuess", { n: left[c] })}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <Button
        full
        className="sticky bottom-1 z-10 disabled:bg-[color-mix(in_oklab,var(--color-ink)_50%,white)] disabled:opacity-100"
        variant={card === "princess" ? "danger" : "primary"}
        disabled={!ready}
        onClick={() => onPlay(target ?? undefined, guess ?? undefined)}
      >
        {label}
      </Button>
    </motion.div>
  );
}

/* ── Card memory ────────────────────────────────────────────────────────── */
function MemoList({ left }: { left: Record<Card, number> }) {
  const t = useT();
  return (
    <ul className="grid gap-1">
      {LL_CARD_ORDER.map((c) => (
        <li key={c} className={cx("flex items-center gap-2.5 rounded-lg bg-paper py-0.5 pl-1 pr-2.5", left[c] === 0 && "opacity-55")}>
          <span className="print flex h-10 w-15 shrink-0 items-center justify-center gap-1 rounded-md font-display text-xl leading-none" style={{ background: FACE[c].tint }}>
            {LL_VALUES[c]}
            <span className="text-lg" aria-hidden>{FACE[c].emoji}</span>
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block text-sm font-semibold">{t(`ll.card.${c}`)}</span>
            <span className="block text-xs leading-snug">{t(`ll.fx.${c}`)}</span>
          </span>
          <span className="w-14 shrink-0 text-right text-sm font-semibold tabular-nums">
            {left[c] === 0 ? t("ll.gone") : t("ll.left", { n: left[c], total: LL_COUNTS[c] })}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Ten tiny cards in the empty slot next to my single card. Tap for the detail. */
function MemoGrid({ left, onClick }: { left: Record<Card, number>; onClick: () => void }) {
  const t = useT();
  return (
    <button type="button" onClick={onClick} aria-label={t("ll.memo")} className="flex h-full flex-col rounded-card bg-paper/50 p-2 text-left">
      <span className="mb-1.5 flex items-center justify-between text-sm font-semibold leading-tight">
        {t("ll.memoShort")}
      </span>
      <span className="grid min-h-0 w-full flex-1 grid-cols-5 grid-rows-2 gap-1">
        {LL_CARD_ORDER.map((c) => (
          <span
            key={c}
            className={cx("print flex flex-col items-center justify-center rounded-md leading-none", left[c] === 0 && "opacity-35")}
            style={{ background: FACE[c].tint }}
          >
            <b className="text-lg leading-none">{LL_VALUES[c]}</b>
            <span className="mt-1 text-xs tabular-nums">×{left[c]}</span>
          </span>
        ))}
      </span>
    </button>
  );
}

/* ── Match over ─────────────────────────────────────────────────────────── */
function MatchOver({ room, game, youId, nameOf, story }: Ctx) {
  const t = useT();
  const won = (id: string) => id === game.winnerId;
  // The champion can tie on tokens (they won the last round): they still come first.
  const ahead = (a: string, b: string) => {
    const tok = (id: string) => game.players.find((p) => p.id === id)!.tokens;
    return won(a) || (!won(b) && tok(a) > tok(b));
  };
  const ranks = game.players
    .flatMap((p) => {
      const player = room.players.find((x) => x.id === p.id);
      return player
        ? { player, score: `❤️ ${p.tokens}`, rank: 1 + game.players.filter((o) => o.id !== p.id && ahead(o.id, p.id)).length }
        : [];
    })
    .sort((a, b) => a.rank - b.rank);
  const words = game.roundResult ? roundWords(game, youId, nameOf, t) : null;

  return (
    <Results
      room={room}
      title={t(won(youId ?? "") ? "ll.matchWin.you" : "ll.matchWin", { name: nameOf(game.winnerId) })}
      subtitle={
        words && (
          <>
            {words.why}
            {story && <><br />{t("ll.lastMove", { text: story })}</>}
          </>
        )
      }
      ranks={ranks}
    />
  );
}

/* ── Words ──────────────────────────────────────────────────────────────── */
function roundWords(game: LoveLetterView, youId: string | null, nameOf: Ctx["nameOf"], t: T) {
  const r = game.roundResult!;
  const you = r.winnerId === youId ? ".you" : "";
  const name = nameOf(r.winnerId);
  const card = r.winnerId ? r.revealed[r.winnerId] : undefined;
  const tie = card && Object.values(r.revealed).filter((c) => LL_VALUES[c] === LL_VALUES[card]).length > 1;
  const why = r.reason === "lastAlive" ? "lastAlive" : tie ? "tie" : "highest";
  return {
    title: t(`ll.roundWon${you}`, { name }),
    why: t(`ll.why.${why}${you}`, { name, card: card ? t(`ll.the.${card}`) : "" }),
  };
}

/** The last play as one plain sentence, from where you sit. */
function tell(game: LoveLetterView, me: string | null, nameOf: Ctx["nameOf"], t: T): string {
  const e = game.lastEvent;
  if (!e) return "";
  const [a, b] = [e.actor, e.targetId ?? null];
  const voice = a === me ? ".you" : b === me ? ".me" : "";
  const the = (c?: Card | null) => (c ? t(`ll.the.${c}`) : "");
  const your = (c?: Card | null) => (c ? t(`ll.your.${c}`) : "");
  const lastCard = (id: string | null) => game.players.find((p) => p.id === id)?.discards.at(-1);
  const names = { a: nameOf(a), b: nameOf(b), card: the(e.card) };

  if (e.noEffect) return t(`ll.ev.noEffect${a === me ? ".you" : ""}`, names);
  switch (e.card) {
    case "guard":
      return t(`ll.ev.${e.eliminatedId ? "hit" : "miss"}${voice}`, { ...names, guess: the(e.guess), mine: your(e.guess) });
    case "priest": {
      const seen = b ? game.youKnow[b] : undefined;
      if (a === me && !seen) return t("ll.ev.played.you", names);
      return t(`ll.ev.priest${voice}`, { ...names, seen: the(seen) });
    }
    case "baron": {
      if (e.tie) return t(`ll.ev.tie${voice}`, names);
      const l = e.eliminatedId ?? null;
      const w = l === a ? b : a;
      const lost = lastCard(l);
      const p = { w: nameOf(w), l: nameOf(l), lost: the(lost), mine: your(lost) };
      if (l === me) {
        const best = w ? game.youKnow[w] : undefined;
        return t(best ? "ll.ev.duelLostTo" : "ll.ev.duelLost", { ...p, best: the(best) });
      }
      return t(w === me ? "ll.ev.duelWon" : "ll.ev.duel", p);
    }
    case "prince": {
      const dropped = lastCard(b);
      const p = { ...names, dropped: the(dropped), mine: your(dropped) };
      const key = (e.eliminatedId ? "princeKill" : "prince") + (a === b ? "Self" : "");
      return t(`ll.ev.${key}${voice}`, p);
    }
    case "king":
      return t(`ll.ev.king${voice}`, { ...names, now: the(game.yourHand[0]) });
    case "chancellor":
      return t(`ll.ev.chancellor${game.phase === "chancellor" ? "Now" : ""}${voice}`, names);
    default:
      return t(`ll.ev.${e.card}${voice}`, names);
  }
}

/** Copies you haven't seen: not played, not set aside face-up, not in your hand. */
function unseen(game: LoveLetterView): Record<Card, number> {
  const left = { ...LL_COUNTS };
  for (const p of game.players) for (const c of p.discards) left[c]--;
  for (const c of [...game.faceUp, ...game.yourHand]) left[c]--;
  return left;
}

/* ── Hooks ──────────────────────────────────────────────────────────────── */
/** Why I'm out, kept on screen until the next round. */
function useFate(game: LoveLetterView, youId: string | null, story: string) {
  const [fate, setFate] = useState<{ round: number; text: string } | null>(null);
  const e = game.lastEvent;
  useEffect(() => {
    if (e?.eliminatedId && e.eliminatedId === youId) setFate({ round: game.round, text: story });
  }, [e?.at]);
  return fate?.round === game.round ? fate.text : null;
}

function useEventSound(game: LoveLetterView, youId: string | null) {
  const e = game.lastEvent;
  useEffect(() => {
    if (!e) return;
    if (e.eliminatedId === youId) playSound("wrong");
    else if (e.eliminatedId) playSound(e.actor === youId ? "right" : "scoop");
    else playSound("place");
  }, [e?.at]);
  const myTurn = game.phase === "turn" && game.currentId === youId;
  useEffect(() => {
    if (myTurn) playSound("flip");
  }, [myTurn]);
  useEffect(() => {
    if (game.over && game.winnerId === youId) playSound("win");
  }, [game.over]);
}
