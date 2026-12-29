// Exploding Kittens. The board always says how dangerous the deck is, the dock
// says what the lifted card does, and an explosion takes over the whole board.

import { useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Avatar, Button, IconButton, Segmented, cx } from "@/components/primitives";
import { Sheet } from "@/components/Sheet";
import { Hand, PlayerStrip, Results, StatusBar, useLastSeconds, useSize, type SeatInfo } from "@/games/kit";
import { playSound, type SoundName } from "@/lib/sound";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/useT";
import type { ExplodingCard, ExplodingEvent, ExplodingView, Player, RoomState } from "@shared";

type T = ReturnType<typeof useT>;

/* ── The printed card ───────────────────────────────────────────────────── */
const CAT = "#fff0d2";
const PRINT: Record<ExplodingCard, { emoji: string; fill: string }> = {
  ek: { emoji: "🙀", fill: "#cf2436" },
  defuse: { emoji: "✂️", fill: "#8fdc8a" },
  attack: { emoji: "💢", fill: "#ff8a80" },
  skip: { emoji: "⏭️", fill: "#8ccbff" },
  favor: { emoji: "🤲", fill: "#ffdf5d" },
  shuffle: { emoji: "🔀", fill: "#cdb2ff" },
  future: { emoji: "🔮", fill: "#ffb8dd" },
  nope: { emoji: "🚫", fill: "#ffffff" },
  tacocat: { emoji: "🌮", fill: CAT },
  cattermelon: { emoji: "🍉", fill: CAT },
  potatocat: { emoji: "🥔", fill: CAT },
  beardcat: { emoji: "🧔", fill: CAT },
  rainbowcat: { emoji: "🌈", fill: CAT },
};
const CATS: ExplodingCard[] = ["tacocat", "cattermelon", "potatocat", "beardcat", "rainbowcat"];
const SOLO: ExplodingCard[] = ["attack", "skip", "favor", "shuffle", "future"];
/** Hand order: what saves you, what you can play, then cats side by side. */
const SORT: ExplodingCard[] = ["defuse", "nope", ...SOLO, ...CATS, "ek"];
const isCat = (c: ExplodingCard) => CATS.includes(c);
const cardName = (t: T, c: ExplodingCard) => t(`ek.card.${c}`);
/** Emoji + name, for sentences. */
const cardTag = (t: T, c: ExplodingCard) => `${PRINT[c].emoji}\u00a0${cardName(t, c)}`;

const RATIO = 1.4;

function Face({ card, w, t }: { card: ExplodingCard; w: number; t: T }) {
  const { emoji, fill } = PRINT[card];
  const small = w < 72;
  return (
    <span
      className="piece relative flex flex-col overflow-hidden text-center"
      style={{ width: w, height: w * RATIO, borderRadius: w * 0.11, background: fill }}
    >
      {!small && <span className="absolute leading-none" style={{ left: w * 0.06, top: w * 0.07, fontSize: w * 0.2 }} aria-hidden>{emoji}</span>}
      {isCat(card) && !small && <span className="absolute leading-none" style={{ right: w * 0.06, top: w * 0.07, fontSize: w * 0.2 }} aria-hidden>🐱</span>}
      <span className={cx("grid flex-1 place-items-center leading-none", !small && "pt-3")} style={{ fontSize: w * 0.46 }} aria-hidden>{emoji}</span>
      {!small && (
        <span
          className="grid place-items-center text-balance bg-paper px-0.5 font-bold leading-[1.05] text-ink"
          style={{ height: w * 0.37, fontSize: Math.max(12, w * 0.125) }}
        >
          {cardName(t, card)}
        </span>
      )}
    </span>
  );
}

function Back({ w }: { w: number }) {
  return (
    <span className="grid place-items-center bg-ink" style={{ width: w, height: w * RATIO, borderRadius: w * 0.11, boxShadow: "inset 0 0 0 3px #fff, 0 3px 0 0 rgb(20 32 58 / .35)" }}>
      <span className="pebble-b grid -rotate-12 place-items-center bg-table leading-none" style={{ width: w * 0.62, height: w * 0.56, fontSize: w * 0.32 }}>🐾</span>
    </span>
  );
}

/* ── Hooks ──────────────────────────────────────────────────────────────── */
function useCardWidth() {
  const read = () => Math.round(Math.max(84, Math.min(window.innerWidth * 0.2, window.innerHeight * 0.13, 124)));
  const [w, setW] = useState(read);
  useEffect(() => {
    const on = () => setW(read());
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return w;
}

const SOUND: Record<ExplodingEvent["type"], SoundName> = {
  play: "place", noped: "wrong", drew: "pop", defused: "clear", exploded: "explode", favorGiven: "scoop",
  stole: "scoop", shuffled: "flip", attacked: "alert", skipped: "used", future: "flip",
};

const BOOM_MS = 3200;
/** The explosion to show right now. Held for a few seconds, even if the game
 *  has already moved on (or ended). */
function useBoom(e: ExplodingEvent | null) {
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  const seen = useRef(e?.at);
  const boom = useRef<ExplodingEvent | null>(null);
  if (e && e.at !== seen.current) {
    seen.current = e.at;
    if (e.type === "exploded") boom.current = e;
  }
  const at = boom.current?.at;
  useEffect(() => {
    if (!at) return;
    const id = window.setTimeout(() => {
      boom.current = null;
      redraw();
    }, BOOM_MS);
    return () => clearTimeout(id);
  }, [at]);
  return boom.current;
}

/** Order in which players went out, as seen from here (for the final table). */
function useExits(game: ExplodingView) {
  const exits = useRef<Record<string, number>>({});
  const next = Object.keys(exits.current).length + 1;
  for (const p of game.players) if (!p.alive && !(p.id in exits.current)) exits.current[p.id] = next;
  return exits.current;
}

/** What only shows up by comparing two snapshots. */
function useMemory(game: ExplodingView) {
  const m = useRef<{ hand: ExplodingCard[]; at: number; drawn: ExplodingCard | null; cat: ExplodingCard; named: ExplodingCard | null }>({
    hand: game.youHand, at: game.lastEvent?.at ?? 0, drawn: null, cat: "tacocat", named: null,
  });
  const e = game.lastEvent;
  if (game.pending) m.current.named = game.pending.named;
  if (e?.type === "play" && e.card && isCat(e.card)) m.current.cat = e.card;
  if (e && e.at !== m.current.at) {
    const left = [...m.current.hand];
    m.current.drawn = game.youHand.find((c) => {
      const i = left.indexOf(c);
      if (i >= 0) left.splice(i, 1);
      return i < 0;
    }) ?? null;
    m.current.at = e.at;
  }
  m.current.hand = game.youHand;
  return m.current;
}

/* ── The view ───────────────────────────────────────────────────────────── */
interface Shared {
  room: RoomState;
  game: ExplodingView;
  players: Record<string, Player>;
  youId: string | null;
  t: T;
}

export function Exploding({ room }: { room: RoomState }) {
  const t = useT();
  const game = room.game as ExplodingView;
  const youId = useStore((s) => s.youId);
  const players = useMemo(() => Object.fromEntries(room.players.map((p) => [p.id, p])) as Record<string, Player>, [room.players]);
  const boom = useBoom(game.lastEvent);
  const exits = useExits(game);

  const e = game.lastEvent;
  const heard = useRef(e?.at);
  useEffect(() => {
    if (!e || e.at === heard.current) return;
    heard.current = e.at;
    const id = window.setTimeout(() => playSound(SOUND[e.type]), e.type === "exploded" ? 650 : 0);
    return () => clearTimeout(id);
  }, [e]);

  if (game.over && !boom) return <End {...{ room, game, players, youId, t, exits }} />;
  return <Table {...{ room, game, players, youId, t, boom }} />;
}

function Table({ game, players, youId, t, boom }: Shared & { boom: ExplodingEvent | null }) {
  const gameAction = useStore((s) => s.gameAction);
  const cardWidth = useCardWidth();
  const memory = useMemory(game);
  const [lifted, setLifted] = useState<{ card: ExplodingCard; k: number } | null>(null);
  const [combo, setCombo] = useState<2 | 3>(2);
  const [demandFrom, setDemandFrom] = useState<string | null>(null);
  const late = useLastSeconds(game.turnDeadline);

  useEffect(() => {
    setLifted(null);
    setDemandFrom(null);
  }, [game.phase, game.currentId, game.youHand.length]);

  const name = (id?: string | null) => (id && players[id]?.name) || "…";
  const whom = (id?: string | null) => (id === youId ? t("common.you") : name(id));
  const seat = game.players.find((p) => p.id === youId);
  const myTurn = game.phase === "play" && game.currentId === youId;
  const alive = game.players.filter((p) => p.alive);
  const pending = game.phase === "react" ? game.pending : null;
  const cancelled = !!pending && pending.nopes % 2 === 1;

  /* who still has to answer in the reaction window */
  const passed = game.passed ?? [];
  const undecided = pending ? alive.filter((p) => !passed.includes(p.id) && !(p.id === pending.actorId && !cancelled)) : [];

  /* ── status ── */
  const pendingCard = pending ? (pending.kind === "pair" || pending.kind === "triple" ? memory.cat : pending.kind) : null;
  const played = pending?.kind === "pair" ? "2 " : pending?.kind === "triple" ? "3 " : "";
  const playedName = pendingCard ? played + cardName(t, pendingCard) : "";
  const e = game.lastEvent;
  const mine = !boom && (myTurn || game.youMustGive || game.youMustInsert || !!game.youCanPass || game.youCanNope);
  const status = ((): string => {
    if (boom) return boom.actorId === youId ? t("ek.st.boomYou") : t("ek.st.boom", { name: name(boom.actorId) });
    if (pending) {
      if (game.youCanPass)
        return cancelled || e?.type === "noped"
          ? t("ek.st.noped", { name: name(e?.actorId) })
          : t("ek.st.react", { name: name(pending.actorId), card: playedName });
      if (!passed.some((id) => id !== e?.actorId)) {
        if (e?.type === "noped" && e.actorId === youId) return t("ek.st.nopedYou");
        if (pending.actorId === youId) return t("ek.st.reactMine", { card: playedName });
      }
      return undecided.length === 1 ? t("ek.st.waitOne", { name: name(undecided[0].id) }) : t("ek.st.waitMany", { n: undecided.length });
    }
    if (game.phase === "favor")
      return game.youMustGive
        ? t("ek.st.give", { name: name(game.pending?.actorId) })
        : t("ek.st.giving", { name: name(game.favorGiverId), whom: whom(game.pending?.actorId) });
    if (game.phase === "insert") return game.youMustInsert ? t("ek.st.insert") : t("ek.st.inserting", { name: name(game.inserterId) });
    const p = { name: name(game.currentId), n: game.turnsLeft };
    if (late) return t(myTurn ? "ek.st.late" : "ek.st.waitLate", p);
    return t(`ek.st.${myTurn ? "turn" : "wait"}${game.turnsLeft > 1 ? "N" : ""}`, p);
  })();
  const timer = boom
    ? undefined
    : game.deadline && game.phase !== "play"
      ? { start: game.deadline - game.duration, deadline: game.deadline }
      : late;

  /* ── players ── */
  const seats: SeatInfo[] = game.players.flatMap((p) => {
    if (!players[p.id]) return [];
    const active = p.alive && p.id === (game.favorGiverId ?? game.inserterId ?? game.currentId);
    return [{
      player: players[p.id],
      active,
      out: !p.alive,
      value: p.alive ? t(p.handCount === 1 ? "ek.card1" : "ek.cards", { n: p.handCount }) : t(p.exploded ? "ek.exploded" : "ek.left"),
      note: !p.alive
        ? null
        : pending && passed.includes(p.id) && p.id !== pending.actorId && p.id !== (e?.type === "noped" ? e.actorId : null)
          ? t("ek.passed")
          : p.id === game.currentId && game.turnsLeft > 1
            ? <b className="text-ink">{t("ek.turns", { n: game.turnsLeft })}</b>
            : game.afkIds?.includes(p.id) ? t("ek.away") : null,
    }];
  });

  /* ── your hand ── */
  const hand = useMemo(() => {
    const seen: Partial<Record<ExplodingCard, number>> = {};
    return [...game.youHand]
      .sort((a, b) => SORT.indexOf(a) - SORT.indexOf(b))
      .map((card) => ({ card, k: (seen[card] = (seen[card] ?? -1) + 1) }));
  }, [game.youHand]);
  const have = (c: ExplodingCard) => game.youHand.filter((x) => x === c).length;
  const arrived = e && (e.type === "drew" || e.type === "stole" || e.type === "favorGiven") ? memory.drawn : null;

  const card = lifted?.card ?? null;
  const cats = card && isCat(card) ? have(card) : 0;
  const size = cats >= 3 ? combo : 2;
  const isUp = (h: { card: ExplodingCard; k: number }) =>
    !!lifted && h.card === lifted.card && (myTurn && cats >= 2 ? h.k < size : h.k === lifted.k);
  const tap = (h: { card: ExplodingCard; k: number }) => {
    if (lifted && isUp(h)) return setLifted(null);
    setLifted(h);
    setCombo(2);
  };

  const others = alive.filter((p) => p.id !== youId && players[p.id]);
  const playSolo = (target?: string) => gameAction({ type: "play", card: card!, combo: "single", target });
  const pickTarget = (id: string) => {
    if (card === "favor") return playSolo(id);
    if (size === 3) return setDemandFrom(id);
    gameAction({ type: "play", card: card!, combo: "pair", target: id });
  };
  const demand = (named: ExplodingCard) => {
    gameAction({ type: "play", card: card!, combo: "triple", target: demandFrom!, named });
    setDemandFrom(null);
  };

  const does = (c: ExplodingCard): string => {
    if (isCat(c)) return t(have(c) < 2 ? "ek.does.cat" : myTurn && size === 3 ? "ek.does.cat3" : "ek.does.cat2");
    const owed = myTurn && game.turnsLeft > 1;
    if (c === "attack" && owed) return t("ek.does.attackN", { n: game.turnsLeft + 2 });
    if (c === "skip" && owed) return t("ek.does.skipN", { n: game.turnsLeft });
    return t(`ek.does.${c}`);
  };

  const canPlay = myTurn && !!card && (SOLO.includes(card) || cats >= 2);
  const needsTarget = canPlay && (card === "favor" || cats >= 2);

  /* ── dock ── */
  let hint: string | null = card ? does(card) : null;
  let action: ReactNode = null;
  if (seat && !seat.alive) {
    hint = t(seat.exploded ? "ek.out" : "ek.gone");
  } else if (pending) {
    if (!card && game.youCanPass && !game.youCanNope) hint = t("ek.noNope");
    action = (
      <>
        {game.youCanNope && (
          <Button variant="danger" className="flex-1 font-display text-2xl!" onClick={() => gameAction({ type: "nope" })}>{t("ek.nope")}</Button>
        )}
        {game.youCanPass && (
          <Button variant={game.youCanNope ? "secondary" : "primary"} className="flex-1" onClick={() => gameAction({ type: "pass" })}>{t("ek.pass")}</Button>
        )}
      </>
    );
  } else if (game.youMustGive) {
    hint = card ? null : t("ek.giveHint");
    action = card && (
      <Button className="flex-1" onClick={() => gameAction({ type: "give", index: game.youHand.indexOf(card) })}>
        {t("ek.give", { card: cardTag(t, card) })}
      </Button>
    );
  } else if (needsTarget) {
    hint = others.some((p) => p.handCount > 0) ? t(card === "favor" ? "ek.favorWho" : size === 3 ? "ek.tripleWho" : "ek.pairWho") : t("ek.nobody");
    action = (
      <div className="flex w-full flex-col gap-1.5">
        {cats >= 3 && (
          <Segmented value={combo} onChange={setCombo} options={[{ value: 2, label: t("ek.two") }, { value: 3, label: t("ek.three") }]} />
        )}
        <div className={cx("grid gap-1.5", others.length === 3 ? "grid-cols-3" : others.length > 1 && "grid-cols-2", others.length === 4 && "sm:grid-cols-4 short:grid-cols-2")}>
          {others.map((p) => (
            <Button
              key={p.id}
              variant="secondary"
              disabled={p.handCount === 0}
              onClick={() => pickTarget(p.id)}
              className="min-w-0 justify-start! gap-1.5! px-1.5! text-left! sm:px-3!"
            >
              <Avatar emoji={players[p.id].avatar} color={players[p.id].color} size={28} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{name(p.id)}</span>
                <span className="block whitespace-nowrap text-sm leading-tight">{t(p.handCount === 1 ? "ek.card1" : "ek.cards", { n: p.handCount })}</span>
              </span>
            </Button>
          ))}
        </div>
      </div>
    );
  } else if (canPlay) {
    action = (
      <>
        <Button className="flex-1" onClick={() => playSolo()}>{t("ek.play", { card: cardTag(t, card!) })}</Button>
        <IconButton icon="close" label={t("ek.unselect")} onClick={() => setLifted(null)} className="h-12 w-12 bg-paper" />
      </>
    );
  } else if (myTurn) {
    action = (
      <Button className="flex-1" onClick={() => gameAction({ type: "draw" })}>
        {game.turnsLeft > 1 ? t("ek.drawN", { n: game.turnsLeft }) : t("ek.draw")}
      </Button>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="short:flex short:items-center short:gap-2">
        <div className="short:min-w-0 short:flex-1"><StatusBar mine={mine} timer={timer}>{status}</StatusBar></div>
        <PlayerStrip seats={seats} className="short:mx-0! short:mb-2 short:max-w-[56%] short:px-1! short:py-0!" />
      </div>

      <div className="mt-1 flex flex-1 flex-col gap-1 short:mt-0 short:flex-row short:gap-3">
        <section className={cx("relative flex-1 overflow-hidden rounded-panel bg-paper/40", game.youMustInsert ? "min-h-64" : "min-h-44")}>
          {game.youMustInsert && !boom ? (
            <HideKitten game={game} players={players} youId={youId} onPick={(index) => gameAction({ type: "insert", index })} t={t} />
          ) : game.phase === "insert" && !boom ? (
            <Saved who={name(game.inserterId)} t={t} />
          ) : (
            <Board
              game={game}
              pendingCard={pendingCard}
              cancelled={cancelled}
              canDraw={myTurn && !lifted}
              onDraw={() => gameAction({ type: "draw" })}
              line={pending ? willText(t, game, youId, name, whom) : eventText(t, game, youId, name, whom, memory)}
              t={t}
            />
          )}
          <AnimatePresence>
            {boom && !pending && <Boom key={boom.at} who={players[boom.actorId]} you={boom.actorId === youId} t={t} />}
          </AnimatePresence>
        </section>

        {seat && !game.youMustInsert && (
          <div className="flex shrink-0 flex-col short:w-[54%] short:justify-end">
            {hint && <p className="text-balance py-1 text-center text-sm font-medium leading-tight" aria-live="polite">{hint}</p>}
            {seat.alive && <div className="mx-auto mt-1 flex min-h-12 w-full max-w-2xl items-stretch justify-center gap-2">{action}</div>}
            {seat.alive && hand.length > 0 && (
              <div role="group" aria-label={t("ek.hand")} className="mt-1 pb-2">
                <Hand cardWidth={cardWidth} minVisible={28}>
                  {hand.map((h) => {
                    const up = isUp(h);
                    const isNew = arrived === h.card && h.k === have(h.card) - 1;
                    return (
                      <motion.button
                        key={`${h.card}${h.k}`}
                        type="button"
                        aria-label={cardName(t, h.card)}
                        aria-pressed={up}
                        onClick={() => tap(h)}
                        initial={isNew ? { y: -110, opacity: 0 } : false}
                        animate={{ y: up ? -10 : 0, opacity: 1 }}
                        whileHover={{ y: up ? -10 : -5 }}
                        transition={{ type: "spring", stiffness: 420, damping: 30 }}
                        className={cx("relative block", up && "z-10 outline-3 outline-ink")}
                        style={{ borderRadius: cardWidth * 0.11 }}
                      >
                        <Face card={h.card} w={cardWidth} t={t} />
                      </motion.button>
                    );
                  })}
                </Hand>
              </div>
            )}
          </div>
        )}
      </div>

      <Sheet open={!!demandFrom} onClose={() => setDemandFrom(null)} title={t("ek.demand", { name: name(demandFrom) })}>
        <p className="mb-3 leading-snug">{t("ek.demandHint")}</p>
        <div className="grid grid-cols-3 gap-2 min-[30rem]:grid-cols-4">
          {(["defuse", "nope", ...SOLO, ...CATS] as ExplodingCard[]).map((c) => (
            <motion.button
              key={c}
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => demand(c)}
              className="piece flex min-h-20 flex-col items-center justify-center gap-1 rounded-card px-1 py-2 text-center"
              style={{ background: PRINT[c].fill }}
            >
              <span className="text-3xl leading-none" aria-hidden>{PRINT[c].emoji}</span>
              <span className="text-sm font-semibold leading-tight">{cardName(t, c)}</span>
            </motion.button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}

/* ── Words ──────────────────────────────────────────────────────────────── */
type Name = (id?: string | null) => string;

/** What the card on the table will do if nobody stops it. */
function willText(t: T, game: ExplodingView, youId: string | null, name: Name, whom: Name): string {
  const p = game.pending!;
  if (p.nopes % 2 === 1) return t("ek.will.cancelled");
  if (p.kind === "attack") {
    const order = game.players;
    let i = order.findIndex((x) => x.id === game.currentId);
    do i = (i + 1) % order.length;
    while (!order[i].alive);
    return t("ek.will.attack", { n: game.turnsLeft > 1 ? game.turnsLeft + 2 : 2, whom: whom(order[i].id) });
  }
  const side = p.targetId === null ? "" : p.actorId === youId ? "You" : p.targetId === youId ? "Me" : "";
  return t(`ek.will.${p.kind}${side}`, { who: name(p.actorId), whom: name(p.targetId), card: p.named ? cardTag(t, p.named) : "" });
}

/** What just happened, told from your seat. */
function eventText(
  t: T, game: ExplodingView, youId: string | null, name: Name, whom: Name,
  memory: { drawn: ExplodingCard | null; named: ExplodingCard | null }
): string {
  const e = game.lastEvent;
  if (!e) return t("ek.ev.start");
  const you = e.actorId === youId ? "You" : "";
  const side = you || (e.targetId === youId ? "Me" : "");
  // `hidden`: a card moved but which one is none of our business.
  const known = e.card && !e.hidden ? cardTag(t, e.card) : t("ek.ev.aCard");
  const p = { who: name(e.actorId), whom: name(e.targetId), card: known, n: e.n ?? 2 };
  switch (e.type) {
    case "noped": return t(`ek.ev.${game.phase === "react" ? "noped" : "cancelled"}${you}`, p);
    case "attacked": return t(`ek.ev.attacked${you}`, { ...p, whom: whom(game.currentId) });
    case "drew": return t(`ek.ev.drew${you}`, { ...p, card: memory.drawn ? cardTag(t, memory.drawn) : t("ek.ev.aCard") });
    case "favorGiven": return e.card ? t(`ek.ev.gave${side}`, p) : t(`ek.ev.gaveNone${side === "Me" ? "Me" : ""}`, p);
    case "stole":
      return e.card
        ? t(`ek.ev.stole${side}`, p)
        : t(`ek.ev.stoleNone${side === "Me" ? "Me" : ""}`, { ...p, card: memory.named ? cardTag(t, memory.named) : t("ek.ev.thatCard") });
    default: return t(`ek.ev.${e.type}${you}`, p);
  }
}

/* ── The board ──────────────────────────────────────────────────────────── */
function Board({
  game, pendingCard, cancelled, canDraw, onDraw, line, t,
}: {
  game: ExplodingView;
  pendingCard: ExplodingCard | null;
  cancelled: boolean;
  canDraw: boolean;
  onDraw: () => void;
  line: string;
  t: T;
}) {
  const zone = useSize<HTMLDivElement>();
  const board = useSize<HTMLDivElement>();
  const tight = board.height < 215; // keep the risk and the cards, drop the rest
  const n = game.deckCount;
  // Public arithmetic: one kitten per player bar one, minus those that went off.
  const kittens = Math.max(0, game.players.length - 1 - game.players.filter((p) => p.exploded).length);
  const sure = kittens >= n;
  const future = !pendingCard && game.future?.length ? game.future : null;
  const slots = future ? 1 + 0.72 * future.length + 0.55 : 2.5;
  const w = Math.max(48, Math.min((zone.height - 30) / RATIO, (zone.width - 12) / slots, 190));
  const label = "whitespace-nowrap text-sm font-medium leading-none";
  const layers = Math.min(4, Math.ceil(n / 8));
  const shown = pendingCard ?? game.discardTop;
  const copies = game.pending?.kind === "pair" ? 2 : game.pending?.kind === "triple" ? 3 : 1;

  return (
    <div ref={board.ref} className="absolute inset-0 flex flex-col px-3 pb-2.5 pt-2.5 sm:px-6 sm:py-4 short:py-2">
      <div className="shrink-0 text-center">
        <p className="whitespace-nowrap font-display text-xl leading-none xs:text-2xl sm:text-4xl short:text-xl">
          <span aria-hidden>🙀 </span>
          {t(kittens === 1 ? "ek.riskOne" : "ek.risk", { k: kittens, n })}
        </p>
        <p className={cx("mt-1 text-sm font-medium leading-tight sm:text-base", tight && "hidden")}>
          {sure ? t("ek.sure") : t("ek.odds", { n: Math.max(2, Math.round(n / kittens)) })}
        </p>
      </div>

      <div ref={zone.ref} className="min-h-0 flex-1">
        {zone.height > 0 && (
          <div className="flex h-full items-center justify-center" style={{ gap: w * (future ? 0.25 : 0.4) }}>
            {/* deck */}
            <div className="flex flex-col items-center gap-2">
              <motion.button
                type="button"
                disabled={!canDraw}
                onClick={onDraw}
                aria-label={t("ek.deckDraw")}
                whileHover={canDraw ? { y: -4 } : undefined}
                whileTap={canDraw ? { scale: 0.96 } : undefined}
                className="relative block"
                style={{ borderRadius: w * 0.11 }}
              >
                {Array.from({ length: layers }, (_, i) => (
                  <span key={i} className={i === layers - 1 ? "relative block" : "absolute"} style={{ left: (layers - 1 - i) * 3, top: (layers - 1 - i) * 3 }}>
                    <Back w={w} />
                  </span>
                ))}
                {game.lastEvent?.type === "drew" && (
                  <motion.span
                    key={game.lastEvent.at}
                    className="pointer-events-none absolute left-0 top-0"
                    initial={{ y: 0, opacity: 1 }}
                    animate={{ y: game.lastEvent.actorId === useStore.getState().youId ? 180 : -180, rotate: 10, opacity: 0 }}
                    transition={{ duration: 0.35 }}
                  >
                    <Back w={w} />
                  </motion.span>
                )}
              </motion.button>
              <span className={cx(label, zone.height < 100 && "hidden")}>{t("ek.deck")}</span>
            </div>

            {future ? (
              <div className="flex flex-col items-center gap-2">
                <div className="flex" style={{ gap: w * 0.08 }}>
                  {future.map((c, i) => (
                    <motion.div
                      key={`${c}${i}`}
                      initial={{ y: -30, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      transition={{ duration: 0.25, delay: i * 0.12 }}
                      className="flex flex-col items-center gap-1"
                    >
                      <b className="text-sm leading-none">{t(`ek.nth.${i + 1}`)}</b>
                      <Face card={c} w={w * 0.64} t={t} />
                      <span className="text-center text-xs font-semibold leading-tight" style={{ maxWidth: w * 0.72 }}>{w * 0.64 < 72 ? cardName(t, c) : ""}</span>
                    </motion.div>
                  ))}
                </div>
                <span className="max-w-60 text-balance text-center text-sm font-medium leading-tight">{t("ek.future")}</span>
              </div>
            ) : shown ? (
              <div className="flex flex-col items-center gap-2">
                <div className="relative" style={{ width: w, height: w * RATIO }}>
                  {Array.from({ length: copies }, (_, i) => (
                      <motion.div
                        key={`${game.pending ? "p" : "d"}${shown}${i}`}
                        className="absolute inset-0"
                        initial={game.lastEvent ? { y: -120, rotate: -18, opacity: 0 } : false}
                        animate={{ y: 0, x: (i - (copies - 1) / 2) * w * 0.2, rotate: (i - (copies - 1) / 2) * 9 + (copies === 1 ? 3 : 0), opacity: 1 }}
                        transition={{ duration: 0.28, delay: i * 0.06 }}
                      >
                        <Face card={shown} w={w} t={t} />
                      </motion.div>
                    ))}
                  <AnimatePresence>
                    {cancelled && (
                      <motion.span
                        key={game.pending?.nopes}
                        initial={{ scale: 2.4, opacity: 0, rotate: -14 }}
                        animate={{ scale: 1, opacity: 1, rotate: -14 }}
                        exit={{ opacity: 0 }}
                        transition={{ type: "spring", stiffness: 500, damping: 22 }}
                        className="absolute left-1/2 top-1/3 -ml-[4.2rem] grid w-[8.4rem] place-items-center rounded-control border-3 border-paper bg-bad py-2 font-display text-3xl leading-none text-white"
                      >
                        {t("ek.stamp")}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
                <span className={cx(label, zone.height < 100 && "hidden")}>{t(pendingCard ? "ek.played" : "ek.discard")}</span>
              </div>
            ) : null}
          </div>
        )}
      </div>

      <motion.p
        key={`${game.lastEvent?.at ?? 0}${game.phase}`}
        initial={{ y: 8, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.2 }}
        aria-live="polite"
        className={cx("shrink-0 text-balance text-center font-semibold leading-tight sm:text-lg short:text-sm", tight && !pendingCard && "hidden")}
      >
        {line}
      </motion.p>
    </div>
  );
}

/* ── The kitten is out: saved, or not ───────────────────────────────────── */
/** The kitten card, cut in two by the scissors. */
function CutKitten({ w }: { w: number }) {
  const half = (top: boolean) => (
    <motion.span
      className="absolute inset-0 overflow-hidden"
      style={{ clipPath: top ? "polygon(0 0,100% 0,100% 42%,0 58%)" : "polygon(0 58%,100% 42%,100% 100%,0 100%)" }}
      initial={{ x: 0, y: 0, rotate: 0 }}
      animate={{ x: top ? w * 0.04 : -w * 0.04, y: top ? -w * 0.06 : w * 0.06, rotate: top ? 4 : -4 }}
      transition={{ delay: 0.45, duration: 0.25 }}
    >
      <span className="grid h-full w-full place-items-center leading-none" style={{ background: PRINT.ek.fill, borderRadius: w * 0.11, fontSize: w * 0.6 }}>🙀</span>
    </motion.span>
  );
  return (
    <motion.span className="relative block shrink-0" style={{ width: w, height: w * RATIO }} initial={{ scale: 0.4, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 300, damping: 16 }} aria-hidden>
      {half(true)}
      {half(false)}
      <motion.span
        className="absolute left-0 top-1/2 leading-none"
        style={{ fontSize: w * 0.46, marginTop: -w * 0.23 }}
        initial={{ x: -w * 0.7, opacity: 0 }}
        animate={{ x: w * 0.62, opacity: 1 }}
        transition={{ delay: 0.2, duration: 0.35 }}
      >
        ✂️
      </motion.span>
    </motion.span>
  );
}

function Saved({ who, t }: { who: string; t: T }) {
  const zone = useSize<HTMLDivElement>();
  return (
    <div ref={zone.ref} className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#8fdc8a] p-3 text-center">
      <CutKitten w={Math.max(48, Math.min(170, (zone.height - 120) / RATIO))} />
      <div>
        <h2 className="text-balance font-display text-2xl leading-none sm:text-4xl">{t("ek.savedOther", { name: who })}</h2>
        <p className="mt-1.5 text-balance font-medium leading-tight">{t("ek.savedOtherHint")}</p>
      </div>
    </div>
  );
}

/** You drew it and survived: pick where it goes, and see who that's for. */
function HideKitten({
  game, players, youId, onPick, t,
}: {
  game: ExplodingView;
  players: Record<string, Player>;
  youId: string | null;
  onPick: (index: number) => void;
  t: T;
}) {
  const n = game.deckCount; // without the kitten
  // Who draws the 1st, 2nd… card if everyone simply draws.
  const draws: string[] = Array(Math.max(0, game.turnsLeft - 1)).fill(game.currentId);
  const order = game.players;
  let i = order.findIndex((p) => p.id === game.currentId);
  while (draws.length < 5) {
    i = (i + 1) % order.length;
    if (order[i].alive) draws.push(order[i].id);
  }
  const top = Array.from({ length: Math.min(5, Math.max(1, n)) }, (_, k) => k);
  const spot = "piece flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-control px-1 py-1.5 text-center leading-tight short:min-h-12";

  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-4 overflow-y-auto bg-[#8fdc8a] p-3 sm:gap-5 sm:p-6">
      <div className="flex shrink-0 items-center justify-center gap-4 text-center short:hidden">
        <CutKitten w={64} />
        <div className="text-left">
          <h2 className="font-display text-3xl leading-none sm:text-5xl">{t("ek.saved")}</h2>
          <p className="mt-1 text-sm font-medium leading-tight sm:text-base">{t("ek.insHint")}</p>
        </div>
      </div>
      <div className="mx-auto grid w-full max-w-3xl shrink-0 grid-cols-12 gap-2">
        {top.map((k) => (
          <motion.button
            key={k}
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={() => onPick(k)}
            className={cx(spot, k === 0 ? "col-span-6" : "col-span-3", k === 1 && top.length > 1 && "col-span-6!")}
          >
            <span className="font-bold">{k === 0 ? t("ek.insTop") : t(`ek.nth.${k + 1}`)}</span>
            <span className="flex max-w-full items-center gap-1 text-sm">
              <span aria-hidden>{players[draws[k]]?.avatar}</span>
              <span className="truncate">{draws[k] === youId ? t("common.youCap") : players[draws[k]]?.name}</span>
            </span>
          </motion.button>
        ))}
        {n >= 8 && <motion.button type="button" whileTap={{ scale: 0.95 }} onClick={() => onPick(Math.floor(n / 2))} className={cx(spot, "col-span-3 text-sm font-bold")}>{t("ek.insMiddle")}</motion.button>}
        {n > 0 && <motion.button type="button" whileTap={{ scale: 0.95 }} onClick={() => onPick(n)} className={cx(spot, "col-span-6 font-bold")}>{t("ek.insBottom")}</motion.button>}
        {n > 0 && (
          <motion.button type="button" whileTap={{ scale: 0.95 }} onClick={() => onPick(Math.floor(Math.random() * (n + 1)))} className={cx(spot, "col-span-6")}>
            <span className="font-bold">{t("ek.insRandom")}</span>
            <span className="text-sm">{t("ek.insRandomHint")}</span>
          </motion.button>
        )}
      </div>
    </div>
  );
}

const BURST = "M50 0l9 27 24-17-9 28 26 2-22 16 20 19-28-2 4 28-20-19-15 24-6-28-26 11 12-26L0 54l27-9L8 22l28 5z";
/** The moment of the game: kitten, shake, boom. */
function Boom({ who, you, t }: { who?: Player; you: boolean; t: T }) {
  return (
    <motion.div
      role="alert"
      className="pointer-events-none absolute inset-0 z-10 grid place-items-center overflow-hidden bg-ink text-paper"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.12 }}
    >
      {/* the kitten turns up and shakes */}
      <motion.span
        className="absolute text-[7rem] leading-none sm:text-[11rem] short:text-[5rem]"
        initial={{ scale: 0.2 }}
        animate={{ scale: [0.2, 1.1, 1, 1.25, 0], rotate: [0, -8, 9, -10, 0] }}
        transition={{ duration: 0.75, times: [0, 0.3, 0.55, 0.85, 1] }}
        aria-hidden
      >
        🙀
      </motion.span>
      {/* the blast */}
      {["#cf2436", "#ffffff", "#ffe066"].map((c, i) => (
        <motion.svg
          key={c}
          viewBox="0 0 100 100"
          className="absolute aspect-square w-[max(120%,120cqh)] max-w-none"
          initial={{ scale: 0, rotate: i * 25 }}
          animate={{ scale: [0, 1.7 - i * 0.5, 1.5 - i * 0.45], rotate: i * 25 + 12 }}
          transition={{ delay: 0.65 + i * 0.07, duration: 0.5, times: [0, 0.6, 1] }}
          aria-hidden
        >
          <path d={BURST} fill={c} />
        </motion.svg>
      ))}
      <motion.div
        className="relative flex flex-col items-center gap-2 px-3 text-center text-ink"
        initial={{ scale: 0.2, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.75, type: "spring", stiffness: 420, damping: 13 }}
      >
        <span className="font-display text-6xl leading-none sm:text-8xl short:text-5xl">{t("ek.boom")}</span>
        <span className="flex items-center gap-2 text-balance rounded-control bg-paper px-3 py-1.5 font-semibold leading-tight sm:text-xl">
          {who && <Avatar emoji={who.avatar} color={who.color} size={34} dim />}
          {you ? t("ek.boomYou") : t("ek.boomWho", { name: who?.name ?? "…" })}
        </span>
      </motion.div>
    </motion.div>
  );
}

/* ── The end ────────────────────────────────────────────────────────────── */
function End({ room, game, players, youId, t, exits }: Shared & { exits: Record<string, number> }) {
  const rows = game.players
    .filter((p) => players[p.id])
    .sort((a, b) => (exits[b.id] ?? 99) - (exits[a.id] ?? 99));
  return (
    <Results
      room={room}
      title={game.winnerId === youId ? t("ek.winsYou") : t("ek.wins", { name: players[game.winnerId ?? ""]?.name ?? "…" })}
      subtitle={t("ek.lastStanding")}
      ranks={rows.map((p) => ({
        player: players[p.id],
        rank: 1 + rows.filter((q) => (exits[q.id] ?? 99) > (exits[p.id] ?? 99)).length,
        score: t(p.alive ? "ek.survived" : p.exploded ? "ek.exploded" : "ek.left"),
      }))}
    />
  );
}
