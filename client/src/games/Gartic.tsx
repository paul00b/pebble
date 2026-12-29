import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useAnimationControls } from "framer-motion";
import { Avatar, Button, TextField, cx } from "@/components/primitives";
import { FIRST_BRUSH, GarticBoard, GarticTools, type BoardHandle } from "./GarticBoard";
import { HostAction, PlayerStrip, Results, StatusBar, useSize, type Rank } from "./kit";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/useT";
import { playSound } from "@/lib/sound";
import type { GarticMessage, GarticPlayerScore, GarticView, Player, RoomState } from "@shared";

type Players = Record<string, Player>;
interface Props {
  room: RoomState;
  game: GarticView;
  players: Players;
}

/** Order at the reveal: the fastest first, then those who didn't find it. */
const compareSpeed = (a: GarticPlayerScore, b: GarticPlayerScore) => (a.foundMs ?? 1e9) - (b.foundMs ?? 1e9);
const secs = (ms = 0) => Math.max(1, Math.round(ms / 1000));

export function Gartic({ room }: { room: RoomState }) {
  const game = room.game as GarticView;
  const players = useMemo(() => Object.fromEntries(room.players.map((p) => [p.id, p])) as Players, [room.players]);
  if (game.phase === "done") return <Final room={room} game={game} players={players} />;
  return <Turn room={room} game={game} players={players} />;
}

/* ── One turn, from the word choice to the reveal ────────────────────────── */
function Turn({ room, game, players }: Props) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const gameAction = useStore((s) => s.gameAction);
  const [brush, setBrush] = useState(FIRST_BRUSH);
  const board = useRef<BoardHandle>(null);
  useTurnSounds(game);

  const drawer = players[game.drawerId]?.name ?? "…";
  const me = game.players.find((p) => p.id === youId);
  const { phase, youAreDrawer } = game;
  const searching = phase === "drawing" && !!me && !youAreDrawer && !game.youGuessed;
  const left = game.players.filter((p) => p.id !== game.drawerId && !p.guessed).length;
  const mine = (phase === "choosing" || phase === "drawing") && youAreDrawer ? true : searching;

  const status =
    phase === "choosing"
      ? youAreDrawer ? t("ga.choose") : t("ga.choosing", { name: drawer })
      : phase === "reveal"
        ? t("ga.wordWas")
        : youAreDrawer
          ? t("ga.draw", { word: game.word })
          : game.youGuessed
            ? t("ga.foundWait", { n: left })
            : me ? t("ga.guess", { name: drawer }) : t("ga.watching", { name: drawer });
  const showWord = phase === "reveal" || (phase === "drawing" && !youAreDrawer);

  return (
    <div className="flex flex-1 flex-col">
      <StatusBar
        mine={mine}
        timer={{ start: game.deadline - game.duration, deadline: game.deadline }}
        aside={<span className={cx(showWord && "short:hidden")}>{t("ga.turn", { round: game.round, total: game.totalRounds })}</span>}
      >
        {/* Little height (keyboard open): the word takes the status line. */}
        <span className={cx(showWord && "short:hidden")}>{status}</span>
        {showWord && <span className="hidden short:block"><Word word={game.word} sizes={[24, 21, 18, 16, 14, 12, 10]} /></span>}
      </StatusBar>
      <PlayerStrip
        className="lg:hidden short:hidden"
        seats={game.players
          .filter((p) => players[p.id])
          .sort((a, b) => (phase === "reveal" ? compareSpeed(a, b) : 0))
          .map((p) => ({
            player: players[p.id],
            active: p.id === game.drawerId,
            value: phase === "reveal" ? `+${p.gained}` : p.score,
            note: p.id === game.drawerId ? "✏️" : phase === "reveal" ? p.guessed && t("ga.secs", { s: secs(p.foundMs) }) : p.guessed ? "✓" : undefined,
          }))}
      />

      <div className="flex flex-1 flex-col gap-2 pt-1 lg:flex-row lg:gap-5 sm:short:flex-row sm:short:gap-3">
        {phase === "drawing" && youAreDrawer && (
          <div className="order-2 lg:order-none lg:flex sm:short:order-none sm:short:flex">
            <GarticTools brush={brush} onChange={setBrush} onUndo={() => board.current?.undo()} onClear={() => board.current?.clear()} />
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {showWord && (
            <div className="shrink-0 short:hidden">
              <Word word={game.word} big={phase === "reveal"} sizes={phase === "reveal" ? [52, 44, 38, 32, 28, 24, 21] : [36, 31, 27, 24, 21, 18, 16, 14]} />
            </div>
          )}
          {phase === "choosing" ? (
            <Choosing game={game} onChoose={(index) => gameAction({ type: "choose", index })} />
          ) : (
            <GarticBoard key={game.round} canDraw={youAreDrawer && phase === "drawing"} brush={brush} handle={board} />
          )}
        </div>
        <Side room={room} game={game} players={players} searching={searching} />
      </div>
    </div>
  );
}

function useTurnSounds(game: GarticView) {
  const myTurn = game.phase === "choosing" && game.youAreDrawer;
  useEffect(() => {
    if (myTurn) playSound("alert");
  }, [myTurn]);
  const last = game.messages.at(-1);
  const seen = useRef(last?.id);
  useEffect(() => {
    if (!last || last.id === seen.current) return;
    seen.current = last.id;
    if (last.correct) playSound("right");
    else if (last.close) playSound("pop");
  }, [last]);
}

/* ── Choosing ────────────────────────────────────────────────────────────── */
function Choosing({ game, onChoose }: { game: GarticView; onChoose: (i: number) => void }) {
  const t = useT();
  if (!game.youAreDrawer)
    return (
      <div className="grid min-h-28 flex-1 place-items-center">
        <motion.span aria-hidden className="text-8xl short:text-6xl" animate={{ rotate: [-10, 10, -10] }} transition={{ repeat: Infinity, duration: 1.4, ease: "easeInOut" }}>
          ✏️
        </motion.span>
      </div>
    );
  return (
    <div className="mx-auto grid w-full max-w-3xl flex-1 content-center gap-4 sm:grid-cols-2 sm:short:grid-cols-2">
      {game.choices.map((c, i) => (
        <motion.button
          key={c.word}
          type="button"
          onClick={() => onChoose(i)}
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: i * 0.08, duration: 0.22 }}
          whileTap={{ scale: 0.97 }}
          className="piece flex min-h-40 flex-col items-center justify-center gap-3 rounded-panel p-5 text-center sm:min-h-64 short:min-h-28"
        >
          <span className="text-balance font-display text-4xl leading-tight short:text-2xl">{c.word}</span>
          <span className="font-semibold">{t(`ga.diff.${c.difficulty}`)}</span>
        </motion.button>
      ))}
    </div>
  );
}

/* ── The word: one dash per letter ───────────────────────────────────────── */
/** The biggest letters that fit on one line. When they would get too small to
 *  count, two lines. A word is never cut. */
function Word({ word, sizes, big }: { word: string; sizes: number[]; big?: boolean }) {
  const t = useT();
  const { ref, width } = useSize<HTMLSpanElement>();
  const parts = word.split(" ").filter(Boolean).map((w) => [...w]);
  const wide = (ch: string) => /[\p{L}_]/u.test(ch);
  const cell = (s: number) => s * 0.8;
  const gap = (s: number) => Math.max(2, s * 0.16);
  const measure = (w: string[], s: number) => w.reduce((sum, ch) => sum + (wide(ch) ? cell(s) : s * 0.4) + gap(s), -gap(s));
  const fits = (s: number, max: number) => {
    let lines = 1;
    let x = 0;
    for (const w of parts) {
      const len = measure(w, s);
      if (len > width) return false;
      if (x > 0 && x + s * 0.7 + len > width) {
        lines++;
        x = len;
      } else x += (x > 0 ? s * 0.7 : 0) + len;
    }
    return lines <= max;
  };
  const size = sizes.find((s) => s >= 18 && fits(s, 1)) ?? sizes.find((s) => fits(s, 2)) ?? sizes[sizes.length - 1];
  const masked = word.includes("_");
  const label = masked ? `${t("ga.wordLetters", { n: parts.map((w) => w.filter(wide).length).join(" + ") })}. ${word.replace(/_/g, "").trim()}` : word;

  return (
    <span ref={ref} role="img" aria-label={label} className="block w-full">
      {big ? (
        <motion.span
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 340, damping: 20 }}
          className="block text-balance text-center font-display leading-none"
          style={{ fontSize: size }}
        >
          {word}
        </motion.span>
      ) : (
        <span className="flex flex-wrap items-end justify-center" style={{ columnGap: size * 0.7, rowGap: size * 0.2, visibility: width ? undefined : "hidden" }}>
          {parts.map((w, i) => (
            <span key={i} className="flex" style={{ gap: gap(size) }}>
              {w.map((ch, k) =>
                wide(ch) ? (
                  <span
                    key={k}
                    className="grid place-items-center border-b-[3px] border-current font-bold uppercase leading-none"
                    style={{ width: cell(size), height: size * 1.12, fontSize: size * 0.86 }}
                  >
                    {ch !== "_" && <motion.span initial={{ y: -6, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>{ch}</motion.span>}
                  </span>
                ) : (
                  <span key={k} className="grid place-items-center font-bold leading-none" style={{ width: size * 0.4, height: size * 1.12, fontSize: size * 0.86 }}>
                    {ch}
                  </span>
                )
              )}
            </span>
          ))}
        </span>
      )}
    </span>
  );
}

/* ── Scores, guesses, field ──────────────────────────────────────────────── */
function Side({ room, game, players, searching }: Props & { searching: boolean }) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const me = game.players.find((p) => p.id === youId);
  const reveal = game.phase === "reveal";
  const board = [...game.players].filter((p) => players[p.id]).sort((a, b) => b.score - a.score);

  return (
    <div className="order-3 flex shrink-0 flex-col gap-2 lg:w-72 sm:short:w-60">
      <ul className="hidden max-h-[60%] shrink-0 overflow-y-auto rounded-panel bg-paper px-3 py-1 lg:block">
        {board.map((p) => (
          <motion.li layout="position" key={p.id} className="flex min-h-9 items-center gap-2.5 border-b border-line last:border-0">
            <Avatar emoji={players[p.id].avatar} color={players[p.id].color} size={24} />
            <span className="min-w-0 flex-1 truncate font-semibold">{p.id === youId ? t("common.youCap") : players[p.id].name}</span>
            {p.id === game.drawerId ? <span aria-hidden>✏️</span> : p.guessed && <span className="text-sm">{t("ga.secs", { s: secs(p.foundMs) })}</span>}
            {reveal && p.gained > 0 && <span className="text-sm font-bold text-good">+{p.gained}</span>}
            <span className="w-10 text-right font-bold tabular-nums">{p.score}</span>
          </motion.li>
        ))}
      </ul>

      {reveal ? (
        <Reveal room={room} game={game} players={players} />
      ) : (
        game.phase === "drawing" && (
          <>
            <Feed messages={game.messages} players={players} />
            {searching ? (
              <GuessField key={game.round} messages={game.messages} />
            ) : (
              game.youGuessed && (
                <p role="status" className="grid min-h-12 place-items-center rounded-control bg-good px-3 text-center font-semibold text-white short:min-h-11">
                  {t("ga.youFound", { s: secs(me?.foundMs), n: me?.gained ?? 0 })}
                </p>
              )
            )}
          </>
        )
      )}
    </div>
  );
}

/** What people tried. A phone shows one line, newest first. With room on the
 *  side, a list that grows upwards from the field. */
function Feed({ messages, players }: { messages: GarticMessage[]; players: Players }) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const newest = [...messages].reverse().filter((m) => players[m.playerId]);
  return (
    <ul
      aria-label={t("ga.feedEmpty")}
      className="no-scrollbar flex min-h-8 items-center gap-1.5 overflow-x-auto max-lg:[@media(min-height:780px)]:h-19 max-lg:[@media(min-height:780px)]:flex-wrap max-lg:[@media(min-height:780px)]:content-start max-lg:[@media(min-height:780px)]:overflow-hidden max-sm:short:hidden lg:min-h-24 lg:flex-1 lg:flex-col-reverse lg:items-start lg:overflow-y-auto lg:overflow-x-hidden sm:short:min-h-0 sm:short:flex-1 sm:short:basis-0 sm:short:flex-col-reverse sm:short:items-start sm:short:overflow-y-auto"
    >
      {newest.length === 0 && <li className="text-sm text-soft">{t("ga.feedEmpty")}</li>}
      <AnimatePresence initial={false}>
        {newest.map((m) => (
          <motion.li
            layout="position"
            key={m.id}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.18 }}
            className={cx(
              "flex max-w-full shrink-0 items-center gap-1.5 rounded-full py-1 pl-1 pr-3 text-sm leading-tight",
              m.correct ? "bg-good font-semibold text-white" : m.close ? "bg-ink font-semibold text-paper" : "bg-paper/60"
            )}
          >
            <Avatar emoji={players[m.playerId].avatar} color={players[m.playerId].color} size={22} />
            <span className="truncate">
              {m.correct ? t("ga.found", { name: m.playerId === youId ? t("common.youCap") : players[m.playerId].name }) : m.text}
              {m.close && `, ${t("ga.closeShort").toLowerCase()}`}
            </span>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

/** Stays mounted while you search, so the keyboard stays open between guesses.
 *  The verdict on your last guess takes the place of the hint: no extra line. */
function GuessField({ messages }: { messages: GarticMessage[] }) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const gameAction = useStore((s) => s.gameAction);
  const [guess, setGuess] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  const last = [...messages].reverse().find((m) => m.playerId === youId);
  const shake = useAnimationControls();
  const shaken = useRef(last?.id);
  useEffect(() => {
    if (!last || last.id === shaken.current) return;
    shaken.current = last.id;
    shake.start({ x: [0, -6, 6, -4, 0], transition: { duration: 0.3 } });
  }, [last, shake]);

  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) ref.current?.focus({ preventScroll: true });
  }, []);

  return (
    <form
      className="flex shrink-0 gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        ref.current?.focus({ preventScroll: true });
        const text = guess.trim();
        if (!text) return;
        gameAction({ type: "guess", text });
        setGuess("");
      }}
    >
      {/* The shake must not remount the field: that would close the keyboard. */}
      <motion.div className="min-w-0 flex-1" animate={shake}>
          <TextField
            ref={ref}
            value={guess}
            onChange={(e) => setGuess(e.target.value)}
            placeholder={last ? t(last.close ? "ga.close" : "ga.no", { word: last.text }) : t("ga.guessPh")}
            aria-label={t("ga.guessPh")}
            maxLength={60}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="send"
            className={cx("border-[3px] border-ink! text-lg! outline-none! font-semibold placeholder:font-medium short:min-h-11", last?.close && "bg-[#ffe066]! placeholder:text-ink")}
          />
      </motion.div>
      <Button type="submit" disabled={!guess.trim()} onPointerDown={(e) => e.preventDefault()} className="px-4 short:min-h-11">
        {t("common.send")}
      </Button>
      <span className="sr-only" role="status">{last && t(last.close ? "ga.close" : "ga.no", { word: last.text })}</span>
    </form>
  );
}

/* ── Reveal ──────────────────────────────────────────────────────────────── */
function Reveal({ room, game, players }: Props) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const gameAction = useStore((s) => s.gameAction);
  const finders = game.players.filter((p) => p.guessed && players[p.id]).sort(compareSpeed);
  const last = game.round >= game.totalRounds;
  const at = game.players.findIndex((p) => p.id === game.drawerId);
  const next = !last && at >= 0 ? game.players[(at + 1) % game.players.length] : undefined;

  return (
    <>
      <div className="text-center leading-snug lg:rounded-panel lg:bg-paper lg:p-4 lg:text-left">
        <p className="font-semibold">
          {finders.length === 0
            ? t("ga.foundNone")
            : finders.length === 1
              ? t(finders[0].id === youId ? "ga.foundYou" : "ga.foundBy", { name: players[finders[0].id].name, s: secs(finders[0].foundMs) })
              : t("ga.foundCount", {
                n: finders.length,
                total: game.players.filter((p) => p.id !== game.drawerId).length,
                name: finders[0].id === youId ? t("common.you") : players[finders[0].id].name,
                s: secs(finders[0].foundMs),
              })}
        </p>
        {next && players[next.id] && <p>{next.id === youId ? t("ga.nextUpYou") : t("ga.nextUp", { name: players[next.id].name })}</p>}
      </div>
      {room.hostId === youId && <HostAction room={room} label={last ? t("ga.seeResults") : t("ga.next")} onClick={() => gameAction({ type: "next" })} />}
    </>
  );
}

function Final({ room, game, players }: Props) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const ranks: Rank[] = [...game.players]
    .filter((p) => players[p.id])
    .sort((a, b) => b.score - a.score)
    .map((p) => ({ player: players[p.id], score: p.score, rank: 1 + game.players.filter((o) => o.score > p.score).length }));
  const winners = ranks.filter((r) => r.rank === 1);
  const title =
    winners.length > 1
      ? t("ga.tie")
      : winners[0]?.player.id === youId
        ? t("ga.youWin")
        : t("ga.win", { name: winners[0]?.player.name ?? "…" });
  return <Results room={room} title={title} ranks={ranks} />;
}
