// Uno. The whole mat takes the colour to follow, so the one thing you must know
// is the biggest thing on screen. Colours also have a name and a shape (▲●■◆).

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Avatar, Button, cx } from "@/components/primitives";
import { Sheet } from "@/components/Sheet";
import { Hand, HostAction, PlayerStrip, Results, StatusBar, useLastSeconds, useSize, type SeatInfo } from "@/games/kit";
import { playSound, type SoundName } from "@/lib/sound";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/useT";
import { UNO_COLORS, type Player, type RoomState, type UnoCard, type UnoCardKind, type UnoColor, type UnoView } from "@shared";

type T = ReturnType<typeof useT>;

/** Printed colours. `on` is the text that reads on top of it. */
const PAINT: Record<UnoColor, { fill: string; on: string }> = {
  red: { fill: "#d62f2f", on: "#ffffff" },
  yellow: { fill: "#ffc933", on: "#14203a" },
  green: { fill: "#14803f", on: "#ffffff" },
  blue: { fill: "#2459d6", on: "#ffffff" },
};
const INK = "#14203a";
const isWild = (c: UnoCard) => c.kind === "wild" || c.kind === "wild4";

/* ── The printed card ───────────────────────────────────────────────────── */
/** One shape per colour, so nobody has to tell red from green. */
function Suit({ color, size }: { color: UnoColor; size: number }) {
  const d = {
    red: "M12 3l10 18H2z",
    yellow: "M12 2a10 10 0 100 20 10 10 0 000-20z",
    green: "M3 3h18v18H3z",
    blue: "M12 1l10 11-10 11L2 12z",
  }[color];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden className="shrink-0">
      <path d={d} />
    </svg>
  );
}

/** Number, or a drawn symbol for the action cards. */
function Glyph({ card, size }: { card: UnoCard; size: number }) {
  if (card.kind === "skip" || card.kind === "reverse")
    return (
      <svg width={size * 0.9} height={size * 0.9} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={card.kind === "skip" ? "M12 3a9 9 0 100 18 9 9 0 000-18zM5.8 18.2L18.2 5.8" : "M7 20V6M3 10l4-5 4 5M17 4v14M13 14l4 5 4-5"} />
      </svg>
    );
  if (card.kind === "wild")
    return (
      <svg width={size * 0.95} height={size * 0.95} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        <path d="M12 1.8l3.1 6.6 7.1.9-5.2 5 1.3 7.1L12 17.9l-6.3 3.5L7 14.3l-5.2-5 7.1-.9z" />
      </svg>
    );
  return (
    <span className="font-display leading-none" style={{ fontSize: size }}>
      {card.kind === "num" ? card.value : card.kind === "draw2" ? "+2" : "+4"}
    </span>
  );
}

function Face({ card, w, veil }: { card: UnoCard; w: number; veil?: boolean }) {
  const paint = card.color ? PAINT[card.color] : { fill: INK, on: "#ffffff" };
  const wild = isWild(card);
  const corner = w < 56 ? w * 0.3 : Math.max(20, w * 0.27);
  const index = (
    <span className="flex flex-col items-center gap-[2px]">
      <Glyph card={card} size={corner} />
      {card.color && <Suit color={card.color} size={Math.max(9, w * 0.13)} />}
    </span>
  );
  return (
    <span className="piece relative block" style={{ width: w, height: w * 1.5, borderRadius: w * 0.14, padding: w * 0.055 }}>
      <span className="relative block h-full w-full overflow-hidden" style={{ background: paint.fill, color: paint.on, borderRadius: w * 0.1 }}>
        {/* the tilted oval */}
        <span
          className="absolute left-1/2 top-1/2 overflow-hidden"
          style={{ width: "62%", height: "74%", borderRadius: "50%", transform: "translate(-50%,-50%) rotate(28deg)", background: "#fff" }}
        >
          {wild &&
            UNO_COLORS.map((c, i) => (
              <span key={c} className="absolute h-1/2 w-1/2" style={{ background: PAINT[c].fill, left: i % 2 ? "50%" : 0, top: i > 1 ? "50%" : 0 }} />
            ))}
        </span>
        <span className="absolute inset-0 grid place-items-center" style={{ color: wild ? "#fff" : INK }}>
          {wild ? (
            <span className="pebble grid place-items-center" style={{ background: INK, width: w * 0.52, height: w * 0.48 }}>
              <Glyph card={card} size={w * 0.32} />
            </span>
          ) : (
            <Glyph card={card} size={w * (card.kind === "draw2" ? 0.4 : 0.58)} />
          )}
        </span>
        <span className="absolute" style={{ left: w * 0.045, top: w * 0.045 }}>{index}</span>
        {w >= 84 && <span className="absolute rotate-180" style={{ right: w * 0.045, bottom: w * 0.045 }}>{index}</span>}
        {/* set back: not playable now. Opaque, so overlapping cards stay clean. */}
        <span className={cx("absolute inset-0 bg-ink transition-opacity", veil ? "opacity-50" : "opacity-0")} />
      </span>
    </span>
  );
}

function Back({ w }: { w: number }) {
  return (
    <span className="relative grid place-items-center bg-ink" style={{ width: w, height: w * 1.5, borderRadius: w * 0.14, boxShadow: `inset 0 0 0 ${w * 0.055}px #fff, 0 3px 0 0 rgb(20 32 58 / .35)` }}>
      <span className="pebble grid -rotate-12 place-items-center bg-paper text-ink" style={{ width: w * 0.68, height: w * 0.56 }}>
        <span className="font-display leading-none" style={{ fontSize: w * 0.27 }}>UNO</span>
      </span>
    </span>
  );
}

/* ── Words ──────────────────────────────────────────────────────────────── */
const colorName = (t: T, c: UnoColor) => t(`uno.color.${c}`).toLowerCase();

/** "le 7 bleu", "l'Inversion", "le +4" */
function theCard(t: T, c: UnoCard) {
  // "Inversion" is feminine in French, hence its own colour words.
  const color = !c.color ? "" : c.kind === "reverse" ? t(`uno.colorF.${c.color}`) : colorName(t, c.color);
  return t(`uno.the.${c.kind}`, { n: c.value ?? "", color });
}

const symbolName = (t: T, kind: UnoCardKind, value: number | null) =>
  kind === "num" ? String(value) : kind === "draw2" ? "+2" : t(`uno.kind.${kind}`);

/** What just happened, and who pays for it, in one sentence. */
function eventText(t: T, game: UnoView, youId: string | null, name: (id: string) => string): string | null {
  const e = game.lastEvent;
  if (!e) return game.topCard ? t("uno.ev.start", { card: theCard(t, game.topCard) }) : null;
  const you = (id: string) => (id === youId ? "You" : "");
  const say = (key: string, id: string, p?: Record<string, string | number>) => t(`uno.ev.${key}${you(id)}`, { name: name(id), ...p });
  const who = e.playerId;
  if (e.type === "uno") return say("uno", who);
  if (e.type === "catch") return say("catch", who, { n: e.count ?? 0 });
  if (e.type === "draw") {
    if (!e.count) return say("keep", who);
    return say(game.currentId === who && game.phase !== "roundOver" ? "draw" : "eat", who, { n: e.count });
  }
  if (!e.card) return null;
  const played = say("play", who, { card: theCard(t, e.card) });
  if (game.phase === "roundOver") return played;
  const n = game.order.length;
  if (e.card.kind === "reverse" && n === 2) return `${played} ${t(who === youId ? "uno.ev.againYou" : "uno.ev.again")}`;
  const seat = game.order.indexOf(who);
  const then =
    game.pendingDraw > 0
      ? say("hit", game.currentId, { n: game.pendingDraw })
      : e.card.kind === "skip" && seat >= 0
        ? say("skip", game.order[(seat + game.dir + n) % n])
        : e.card.kind === "reverse"
          ? t("uno.ev.reverse")
          : e.card.kind === "wild" && e.card.color
            ? t("uno.ev.color", { color: colorName(t, e.card.color) })
            : null;
  return then ? `${played}, ${then}` : played;
}

/* ── Small hooks ────────────────────────────────────────────────────────── */
/** Card width for a hand that sits under the thumb on every screen. */
function useCardWidth() {
  const read = () => Math.round(Math.max(56, Math.min(window.innerWidth * 0.175, window.innerHeight * 0.115, 108)));
  const [w, setW] = useState(read);
  useEffect(() => {
    const on = () => setW(read());
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return w;
}

const SOUND: Record<string, SoundName> = {
  play: "place", stack: "place", draw: "pop", skip: "used", reverse: "flip", wild: "place", uno: "alert", catch: "scoop",
};
function useEventSound(at: number | undefined, type: string | undefined) {
  const prev = useRef(at);
  useEffect(() => {
    if (!at || at === prev.current) return;
    prev.current = at;
    playSound(SOUND[type ?? ""] ?? "place");
  }, [at, type]);
}

const ORDER: UnoCardKind[] = ["num", "skip", "reverse", "draw2", "wild", "wild4"];
const sortHand = (hand: UnoCard[]) =>
  [...hand].sort((a, b) => {
    const col = (c: UnoCard) => (isWild(c) ? 9 : UNO_COLORS.indexOf(c.color!));
    return col(a) - col(b) || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || (a.value ?? 0) - (b.value ?? 0);
  });

/* ── The view ───────────────────────────────────────────────────────────── */
export function Uno({ room }: { room: RoomState }) {
  const t = useT();
  const game = room.game as UnoView;
  const youId = useStore((s) => s.youId);
  const players = useMemo(() => Object.fromEntries(room.players.map((p) => [p.id, p])) as Record<string, Player>, [room.players]);
  const name = (id: string) => (id === youId ? t("common.youCap") : players[id]?.name ?? "…");
  useEventSound(game.lastEvent?.at, game.lastEvent?.type);

  if (game.phase === "over") return <End room={room} game={game} players={players} youId={youId} t={t} />;
  if (game.phase === "roundOver") return <RoundOver room={room} game={game} players={players} youId={youId} t={t} />;
  return <Table room={room} game={game} players={players} youId={youId} name={name} t={t} />;
}

interface Shared {
  room: RoomState;
  game: UnoView;
  players: Record<string, Player>;
  youId: string | null;
  t: T;
}

function Table({ room, game, players, youId, name, t }: Shared & { name: (id: string) => string }) {
  const gameAction = useStore((s) => s.gameAction);
  const rules = room.settings.uno;
  const cardWidth = useCardWidth();
  const dock = useSize<HTMLDivElement>();
  const [raised, setRaised] = useState<string | null>(null);
  const [wildId, setWildId] = useState<string | null>(null);
  const late = useLastSeconds(game.turnDeadline);

  const turnKey = `${game.currentId}:${game.phase}:${game.topCard?.id}`;
  useEffect(() => {
    setRaised(null);
    setWildId(null);
  }, [turnKey]);

  const me = game.players.find((p) => p.id === youId);
  const myTurn = game.currentId === youId;
  const deciding = game.phase === "decideDrawn";
  const playable = useMemo(() => new Set(game.playableIds), [game.playableIds]);
  const hand = useMemo(() => sortHand(game.hand), [game.hand]);
  const fresh = useFresh(hand);
  const n = game.order.length;
  const after = (id: string) => game.order[(game.order.indexOf(id) + game.dir + n) % n] ?? id;
  const lower = (id: string) => (id === youId ? t("common.youCap") : players[id]?.name ?? t("uno.someone"));

  /* status */
  const answerCard = game.topCard?.kind === "wild4" ? "+4" : "+2";
  const who = { name: players[game.currentId]?.name ?? "…", n: game.pendingDraw };
  const status = late
    ? t(myTurn ? "uno.turn.late" : "uno.wait.late", who)
    : myTurn
      ? deciding
        ? t(game.mustPlayDrawn ? "uno.turn.forced" : "uno.turn.decide")
        : game.pendingDraw > 0
          ? t(playable.size ? "uno.turn.stack" : "uno.turn.eat", { n: game.pendingDraw, card: answerCard })
          : t(playable.size ? "uno.turn.play" : "uno.turn.stuck")
      : deciding
        ? t("uno.wait.decide", who)
        : game.pendingDraw > 0
          ? t(rules.stacking ? "uno.wait.stack" : "uno.wait.eat", who)
          : t("uno.wait.play", who);

  /* players, in turn order so the arrow under them means something */
  const seats: SeatInfo[] = game.order.flatMap((id) => {
    const p = game.players.find((x) => x.id === id);
    if (!p || !players[id]) return [];
    const caught = game.catchable.includes(id);
    return [{
      player: players[id],
      active: id === game.currentId,
      value: <b className={cx("font-semibold", p.count === 1 && "font-bold")}>{t(p.count === 1 ? "uno.card" : "uno.cards", { n: p.count })}</b>,
      note: caught
        ? t("uno.catchSeat")
        : p.saidUno
          ? <b className="text-ink">{t("uno.shout")}</b>
          : game.afkIds?.includes(id)
            ? t("uno.away")
            : game.scoreTarget > 0 ? t("uno.points", { n: p.score }) : null,
      targetable: caught,
      onClick: caught ? () => gameAction({ type: "catch", targetId: id }) : undefined,
    }];
  });

  /* moves */
  const play = (c: UnoCard) => (isWild(c) ? setWildId(c.id) : gameAction({ type: "play", cardId: c.id }));
  const draw = () => gameAction({ type: "draw" });
  // With many cards on a phone each one shows a thin slice: the first tap lifts
  // the card, the second plays it. Otherwise one tap plays.
  const stride = hand.length > 1 ? (dock.width - cardWidth) / (hand.length - 1) : cardWidth;
  const tap = (c: UnoCard, touch: boolean) => {
    const ok = myTurn && playable.has(c.id);
    if (ok && (raised === c.id || !touch || stride >= 40)) return play(c);
    setRaised(raised === c.id ? null : c.id);
  };

  const drawn = deciding && myTurn ? hand.find((c) => c.id === game.drawnCardId) : undefined;
  const lifted = hand.find((c) => c.id === raised);
  const focus = drawn ?? lifted;
  const canShout = !!me && me.count > 0 && me.count <= 2 && !me.saidUno;
  const canDraw = myTurn && !deciding;

  const effect = (c: UnoCard) => {
    if (c.kind === "num") return "";
    const key = c.kind === "reverse" && n === 2 ? "reverse2" : c.kind;
    const next = myTurn || !youId ? after(game.currentId) : after(youId);
    return t(`uno.effect.${key}`, { name: next === youId ? t("uno.someone") : lower(next) });
  };
  const why = (c: UnoCard) => {
    if (deciding) return t("uno.onlyDrawn");
    if (game.pendingDraw > 0) return rules.stacking ? t("uno.needStack", { card: answerCard }) : t("uno.turn.eat", { n: game.pendingDraw });
    const top = game.topCard;
    const parts = [colorName(t, game.currentColor)];
    if (top && !isWild(top)) parts.push(symbolName(t, top.kind, top.value));
    return t("uno.need", { list: `${parts.join(", ")} ${t("uno.or")} ${t("uno.kind.wild")}` });
  };
  const hint = drawn
    ? `${t("uno.drewThe", { card: theCard(t, drawn) })} ${effect(drawn)}`
    : lifted
      ? myTurn
        ? playable.has(lifted.id) ? effect(lifted) || t("uno.tapAgain") : why(lifted)
        : effect(lifted)
      : canShout
        ? t(me!.count === 1 ? "uno.shoutNow" : "uno.shoutBefore")
        : "";

  const houseRules = [
    rules.stacking && t("uno.rule.stacking"),
    rules.drawToMatch && t("uno.rule.drawToMatch"),
    rules.forcePlay && t("uno.rule.forcePlay"),
    game.scoreTarget > 0 && t("uno.rule.target", { n: game.scoreTarget }),
  ].filter((x): x is string => !!x);

  const nextId = after(game.currentId);
  const nextText = nextId === youId ? t("uno.nextYou") : t("uno.next", { name: lower(nextId) });

  return (
    <div className="flex flex-1 flex-col">
      <div className="short:flex short:items-center short:gap-2">
        <div className="short:min-w-0 short:flex-1">
          <StatusBar
            mine={myTurn}
            aside={game.scoreTarget > 0 ? t("uno.round", { n: game.round }) : undefined}
            timer={late}
          >
            {status}
          </StatusBar>
        </div>
        <PlayerStrip seats={seats} className="short:mx-0! short:mb-2 short:max-w-[56%] short:px-1! short:py-0!" />
      </div>
      <Direction dir={game.dir} text={nextText} className="mb-1.5 text-ink short:hidden" />

      <div className="flex flex-1 flex-col gap-1 short:flex-row short:gap-3">
        <Mat
          game={game}
          mine={game.lastEvent?.playerId === youId}
          canDraw={canDraw}
          urge={canDraw && playable.size === 0}
          onDraw={draw}
          rules={houseRules}
          eventLine={eventText(t, game, youId, (id) => players[id]?.name ?? "…")}
          direction={<Direction dir={game.dir} text={nextText} className="hidden short:flex" />}
          t={t}
        />

        {me && (
          <div ref={dock.ref} className="flex shrink-0 flex-col short:w-[54%] short:justify-end">
            {game.catchable.map((id) => (
              <motion.div key={id} initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mx-auto mt-1 w-full max-w-md">
                <Button full variant="danger" onClick={() => gameAction({ type: "catch", targetId: id })}>
                  {t(rules.unoPenalty === 1 ? "uno.catchOne" : "uno.catch", { name: lower(id), n: rules.unoPenalty })}
                </Button>
              </motion.div>
            ))}
            <p className="grid place-items-center text-balance py-1 text-center text-sm font-medium leading-tight empty:hidden" aria-live="polite">{hint}</p>
            <div className="mt-1 flex min-h-13 items-stretch justify-center gap-2 *:max-w-md">
              {canShout && (
                <motion.button
                  type="button"
                  initial={{ scale: 0.7 }}
                  animate={{ scale: 1 }}
                  whileTap={{ scale: 0.94 }}
                  transition={{ type: "spring", stiffness: 500, damping: 16 }}
                  onClick={() => gameAction({ type: "callUno" })}
                  className={cx("rounded-control border-3 border-ink bg-[#ffc933] shrink-0 whitespace-nowrap px-4 font-display text-2xl leading-none text-ink", !drawn && "flex-1")}
                >
                  {t("uno.shout")}
                </motion.button>
              )}
              {drawn ? (
                <>
                  <Button className="min-w-0 flex-[2] px-3!" onClick={() => play(drawn)}>{t("uno.playThe", { card: theCard(t, drawn) })}</Button>
                  {!game.mustPlayDrawn && (
                    <Button variant="secondary" className="flex-1 px-3!" onClick={() => gameAction({ type: "pass" })}>{t("uno.keep")}</Button>
                  )}
                </>
              ) : canDraw && focus && playable.has(focus.id) ? (
                <Button className="min-w-0 flex-[2] px-3!" onClick={() => play(focus)}>{t("uno.playThe", { card: theCard(t, focus) })}</Button>
              ) : canDraw ? (
                <Button variant={playable.size ? "secondary" : "primary"} className="min-w-0 flex-[2] px-3!" onClick={draw}>
                  {game.pendingDraw > 0 ? t("uno.drawN", { n: game.pendingDraw }) : t(rules.drawToMatch ? "uno.drawUntil" : "uno.draw")}
                </Button>
              ) : null}
            </div>

            <div role="group" aria-label={t("uno.hand")} className="mt-1 pb-2">
              <Hand cardWidth={cardWidth} minVisible={30}>
                {hand.map((c) => {
                  const can = myTurn && playable.has(c.id);
                  const up = c.id === raised || c.id === drawn?.id;
                  return (
                    <motion.button
                      key={c.id}
                      type="button"
                      aria-label={theCard(t, c)}
                      aria-disabled={!can}
                      aria-pressed={up}
                      onClick={(e) => tap(c, (e.nativeEvent as PointerEvent).pointerType === "touch")}
                      initial={fresh.has(c.id) ? { y: -90, opacity: 0 } : false}
                      animate={{ y: up ? -10 : myTurn && !can ? 7 : 0, opacity: 1 }}
                      whileHover={{ y: can ? -10 : 0 }}
                      transition={{ type: "spring", stiffness: 420, damping: 30 }}
                      className={cx("relative block", up && "z-10 outline-3 outline-ink")}
                      style={{ borderRadius: cardWidth * 0.14 }}
                    >
                      <Face card={c} w={cardWidth} veil={myTurn && !can} />
                    </motion.button>
                  );
                })}
              </Hand>
            </div>
          </div>
        )}
      </div>

      <ColorSheet
        open={!!wildId}
        hand={game.hand}
        note={wildId ? effect(game.hand.find((c) => c.id === wildId) ?? game.hand[0]) : ""}
        onClose={() => setWildId(null)}
        onPick={(color) => {
          gameAction({ type: "play", cardId: wildId!, color });
          setWildId(null);
        }}
        t={t}
      />
    </div>
  );
}

/** Ids that just joined the hand (they get to fly in; the others stay put). */
function useFresh(hand: UnoCard[]) {
  const known = useRef<Set<string> | null>(null);
  const fresh = new Set(known.current ? hand.filter((c) => !known.current!.has(c.id)).map((c) => c.id) : []);
  useEffect(() => {
    known.current = new Set(hand.map((c) => c.id));
  }, [hand]);
  return fresh;
}

/** An arrow under the row of players, pointing the way the turn travels. */
function Direction({ dir, text, className }: { dir: 1 | -1; text: string; className?: string }) {
  return (
    <div className={cx("mx-auto flex w-full max-w-sm shrink-0 items-center gap-2 text-sm font-semibold leading-none", className)}>
      {[0, 1].map((side) => {
        const head = dir === 1 ? side === 1 : side === 0;
        const line = (
          <motion.svg
            key={`${side}${dir}`}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.3, delay: head ? 0.12 : 0 }}
            style={{ originX: dir === 1 ? 0 : 1 }}
            viewBox="0 0 100 14"
            preserveAspectRatio={side ? "xMaxYMid slice" : "xMinYMid slice"}
            className="h-3.5 min-w-0 flex-1"
            fill="none"
            stroke="currentColor"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d={head ? (side ? "M2 7h94M89 2l7 5-7 5" : "M98 7H4M11 2L4 7l7 5") : "M2 7h96"} />
          </motion.svg>
        );
        return side === 0 ? [line, <span key="text" className="max-w-[60%] truncate py-0.5">{text}</span>] : line;
      })}
    </div>
  );
}

/* ── The mat ────────────────────────────────────────────────────────────── */
function Mat({
  game, mine, canDraw, urge, onDraw, rules, eventLine, direction, t,
}: {
  game: UnoView;
  mine: boolean;
  canDraw: boolean;
  /** Nothing else to do than draw. */
  urge: boolean;
  onDraw: () => void;
  rules: string[];
  eventLine: string | null;
  direction: ReactNode;
  t: T;
}) {
  const zone = useSize<HTMLDivElement>();
  const w = Math.max(44, Math.min((zone.height - 34) / 1.5, (zone.width - 24) / 2.6, 210));
  const paint = PAINT[game.currentColor];
  const under = useUnder(game.topCard);
  const tilt = (id: string) => ((parseInt(id.slice(1), 10) || 0) % 9) - 4;
  const ev = game.lastEvent;
  const flying = ev && (ev.type === "draw" || ev.type === "catch") ? Math.min(ev.count ?? 0, 4) : 0;

  return (
    <section
      className="relative min-h-40 flex-1 overflow-hidden rounded-panel transition-colors duration-300"
      style={{ background: paint.fill, color: paint.on }}
    >
      <div className="absolute inset-0 flex flex-col px-3.5 pb-2.5 pt-2.5 sm:px-6 sm:py-4 short:px-4 short:py-2">
        <div className="flex shrink-0 items-start justify-between gap-3 lg:absolute lg:inset-x-6 lg:top-5">
          <motion.h2
            key={game.currentColor}
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 380, damping: 20 }}
            style={{ originX: 0 }}
            aria-label={t("uno.colorNow", { color: colorName(t, game.currentColor) })}
            className="flex items-center gap-2 font-display text-3xl leading-none sm:text-5xl lg:text-6xl short:text-2xl"
          >
            <span className="*:h-[0.72em] *:w-[0.72em]"><Suit color={game.currentColor} size={24} /></span>
            {t(`uno.color.${game.currentColor}`)}
          </motion.h2>
          {rules.length > 0 && (
            <p className="max-w-[58%] text-balance text-right first-letter:uppercase text-xs font-medium leading-snug sm:text-sm">{rules.join(", ")}</p>
          )}
        </div>
        {direction}

        <div ref={zone.ref} className="min-h-0 flex-1">
          {zone.height > 0 && (
            <div className="flex h-full items-center justify-center" style={{ gap: w * 0.35 }}>
              <div className="relative flex flex-col items-center gap-1.5">
                <motion.button
                  type="button"
                  disabled={!canDraw}
                  onClick={onDraw}
                  aria-label={t("uno.drawHere")}
                  whileHover={canDraw ? { y: -4 } : undefined}
                  whileTap={canDraw ? { scale: 0.96 } : undefined}
                  className={cx("relative block", urge && "outline-4 outline-offset-4 outline-current")}
                  style={{ borderRadius: w * 0.14 }}
                >
                  <span className="absolute left-[4px] top-[5px]"><Back w={w} /></span>
                  <span className="relative block"><Back w={w} /></span>
                </motion.button>
                {/* cards leaving the pile */}
                {Array.from({ length: flying }, (_, i) => (
                  <motion.span
                    key={`${ev!.at}-${i}`}
                    className="pointer-events-none absolute left-0 top-0"
                    initial={{ y: 0, opacity: 1 }}
                    animate={{ y: mine ? 190 : -190, x: 24 * (i - 1), rotate: 12 * (i - 1), opacity: 0 }}
                    transition={{ duration: 0.35, delay: i * 0.07 }}
                  >
                    <Back w={w} />
                  </motion.span>
                ))}
                <span className={cx("whitespace-nowrap text-sm font-medium leading-none tabular-nums", zone.height < 84 && "hidden")}>
                  {t(game.drawCount === 1 ? "uno.pileOne" : "uno.pile", { n: game.drawCount })}
                </span>
              </div>

              <div className="relative mb-5" style={{ width: w, height: w * 1.5 }}>
                {under && (
                  <span className="absolute inset-0" style={{ transform: `rotate(${tilt(under.id) * 2.2 - 7}deg)` }}>
                    <Face card={under} w={w} veil />
                  </span>
                )}
                {game.topCard && (
                  <motion.span
                    key={game.topCard.id}
                    className="absolute inset-0"
                    initial={ev ? { y: mine ? 200 : -200, rotate: 24, scale: 0.8 } : false}
                    animate={{ y: 0, rotate: tilt(game.topCard.id), scale: 1 }}
                    transition={{ duration: 0.28, ease: [0.2, 0.8, 0.3, 1] }}
                    aria-label={theCard(t, game.topCard)}
                    role="img"
                  >
                    <Face card={game.topCard} w={w} />
                  </motion.span>
                )}
                <AnimatePresence>
                  {game.pendingDraw > 0 && (
                    <motion.span
                      key={game.pendingDraw}
                      initial={{ scale: 0, rotate: -30 }}
                      animate={{ scale: 1, rotate: 0 }}
                      exit={{ scale: 0 }}
                      transition={{ type: "spring", stiffness: 420, damping: 16 }}
                      className="pebble-c absolute grid place-items-center bg-ink font-display leading-none text-paper"
                      style={{ width: Math.max(52, w * 0.62), height: Math.max(48, w * 0.58), right: -w * 0.26, bottom: -w * 0.1, fontSize: Math.max(24, w * 0.3), boxShadow: "0 0 0 3px #fff" }}
                    >
                      +{game.pendingDraw}
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>
            </div>
          )}
        </div>

        <motion.p
          key={ev?.at ?? 0}
          initial={{ y: 8, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.2 }}
          aria-live="polite"
          className="shrink-0 text-balance text-center font-semibold leading-tight sm:text-lg short:text-sm"
        >
          {eventLine}
        </motion.p>
      </div>
    </section>
  );
}

/** The card that was on top just before, so the pile looks like a pile. */
function useUnder(top: UnoCard | null) {
  const last = useRef<{ top: UnoCard | null; under: UnoCard | null }>({ top, under: null });
  if (last.current.top?.id !== top?.id) last.current = { top, under: last.current.top };
  return last.current.under;
}

/* ── Wild: pick a colour ────────────────────────────────────────────────── */
function ColorSheet({
  open, hand, note, onClose, onPick, t,
}: {
  open: boolean;
  hand: UnoCard[];
  note: string;
  onClose: () => void;
  onPick: (c: UnoColor) => void;
  t: T;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={t("uno.pickColor")}>
      <p className="mb-3 leading-snug">{note}</p>
      <div className="grid grid-cols-2 gap-3 short:grid-cols-4">
        {UNO_COLORS.map((c) => {
          const have = hand.filter((x) => x.color === c).length;
          return (
            <motion.button
              key={c}
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => onPick(c)}
              className="piece flex min-h-28 flex-col items-center justify-center gap-1.5 rounded-panel px-2 py-4 leading-none"
              style={{ background: PAINT[c].fill, color: PAINT[c].on }}
            >
              <Suit color={c} size={30} />
              <span className="font-display text-3xl leading-none">{t(`uno.color.${c}`)}</span>
              <span className="text-sm font-medium">{have ? t("uno.pickHave", { n: have }) : t("uno.pickNone")}</span>
            </motion.button>
          );
        })}
      </div>
    </Sheet>
  );
}

/* ── Between rounds (points match) ──────────────────────────────────────── */
function RoundOver({ room, game, players, youId, t }: Shared) {
  const gameAction = useStore((s) => s.gameAction);
  const id = game.roundWinnerId ?? "";
  const winner = players[id];
  const gained = game.roundPoints?.[id] ?? 0;
  const rows = [...game.players].filter((p) => players[p.id]).sort((a, b) => b.score - a.score);
  return (
    <div className="flex flex-1 flex-col">
      <StatusBar
        mine={false}
        aside={t("uno.round", { n: game.round })}
        timer={game.turnDeadline ? { start: game.turnDeadline - 25_000, deadline: game.turnDeadline } : undefined}
      >
        {t("uno.nextAuto")}
      </StatusBar>
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-3 py-2 short:grid short:max-w-4xl short:grid-cols-2 short:content-center short:gap-x-6">
        <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.25 }} className="flex items-center justify-center gap-4">
          {winner && <Avatar emoji={winner.avatar} color={winner.color} size={72} />}
          <div className="min-w-0">
            <h2 className="text-balance font-display text-2xl leading-none sm:text-3xl">{id === youId ? t("uno.roundWonYou") : t("uno.roundWon", { name: winner?.name ?? "…" })}</h2>
            <p className="mt-1.5 text-lg font-bold">{t("uno.gained", { n: gained })}</p>
            <p className="text-sm leading-tight text-soft">{t("uno.gainedWhy")}</p>
          </div>
        </motion.div>
        <ol className="rounded-panel bg-paper px-4 py-1 short:row-span-3" aria-label={t("uno.rule.target", { n: game.scoreTarget })}>
          {rows.map((r) => {
            const p = players[r.id];
            return (
              <li key={r.id} className="flex min-h-11 items-center gap-3 border-b border-line py-1 last:border-0 short:min-h-8 short:py-0.5">
                <Avatar emoji={p.avatar} color={p.color} size={28} />
                <span className="w-24 shrink-0 truncate font-semibold sm:w-36">{r.id === youId ? t("common.youCap") : p.name}</span>
                <span className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-ink/10">
                  <span className="block h-full rounded-full bg-ink" style={{ width: `${Math.min(100, (r.score / game.scoreTarget) * 100)}%` }} />
                </span>
                <span className="w-9 text-right font-bold tabular-nums">{r.score}</span>
              </li>
            );
          })}
        </ol>
        <p className="-mt-2 text-center text-sm text-soft first-letter:uppercase">{t("uno.rule.target", { n: game.scoreTarget })}</p>
        <div className="sticky bottom-0 bg-table pb-1 pt-1">
          <HostAction room={room} label={t("uno.nextRound")} onClick={() => gameAction({ type: "next" })} />
        </div>
      </div>
    </div>
  );
}

/* ── The end ────────────────────────────────────────────────────────────── */
function End({ room, game, players, youId, t }: Shared) {
  const win = game.matchWinnerId;
  const match = game.scoreTarget > 0;
  const rows = game.players
    .filter((p) => players[p.id])
    .sort((a, b) => Number(b.id === win) - Number(a.id === win) || (match ? b.score - a.score : a.count - b.count));
  const value = (p: UnoView["players"][number]) => (match ? p.score : p.count);
  let rank = 0;
  return (
    <Results
      room={room}
      title={!win ? t("uno.gameOver") : win === youId ? t("uno.winnerYou") : t("uno.winner", { name: players[win]?.name ?? "…" })}
      subtitle={match ? t(game.round === 1 ? "uno.allInOne" : "uno.allIn", { n: game.round }) : undefined}
      ranks={rows.map((p, i) => {
        // The winner stands alone; the others share a rank when tied.
        if (i < 2 || value(p) !== value(rows[i - 1])) rank = i + 1;
        return {
          player: players[p.id],
          rank,
          score: match ? t("uno.points", { n: p.score }) : p.count === 0 ? t("uno.emptied") : t(p.count === 1 ? "uno.card" : "uno.cards", { n: p.count }),
        };
      })}
    />
  );
}
