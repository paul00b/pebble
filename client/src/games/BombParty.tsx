import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Button, TextField, cx } from "@/components/primitives";
import { PlayerStrip, Results, StatusBar, useSize, type Rank } from "./kit";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/useT";
import { remaining, useClock } from "@/lib/useClock";
import { playSound } from "@/lib/sound";
import { BOMB_BONUS_ALPHABET } from "@shared";
import type { BombPartyView, Player, RoomState } from "@shared";

/** How long "you could say…" stays up after an explosion. */
const AFTERMATH_MS = 4500;

export function BombParty({ room }: { room: RoomState }) {
  const t = useT();
  const game = room.game as BombPartyView;
  const youId = useStore((s) => s.youId);
  const players = useMemo(
    () => Object.fromEntries(room.players.map((p) => [p.id, p])) as Record<string, Player>,
    [room.players]
  );
  useEventSounds(game);

  if (game.over) return <BombResults room={room} game={game} players={players} />;

  const mine = game.current === youId;
  const alive = !!youId && game.order.includes(youId);
  const seats = [...game.order, ...game.eliminated].filter((id) => players[id]);

  return (
    <div className="flex flex-1 flex-col">
      <StatusBar mine={mine}>
        {mine
          ? t("bomb.yourTurn", { prompt: game.prompt })
          : t("bomb.theirTurn", { name: players[game.current]?.name ?? "…", prompt: game.prompt })}
      </StatusBar>
      <PlayerStrip
        className="short:hidden"
        seats={seats.map((id) => ({
          player: players[id],
          active: id === game.current,
          out: !game.order.includes(id),
          value: <Lives n={game.lives[id] ?? 0} label={t("bomb.lives", { n: game.lives[id] ?? 0 })} />,
        }))}
      />
      <Bomb game={game} mine={mine} />
      <Caption game={game} players={players} mine={mine} />
      {alive ? <WordField game={game} mine={mine} /> : <p className="py-3 text-center font-medium">{t("bomb.watching")}</p>}
      {alive && <Letters have={game.alphabet[youId!] ?? ""} />}
    </div>
  );
}

function Lives({ n, label }: { n: number; label: string }) {
  return (
    <span aria-label={label} className="text-xs leading-none">
      {n > 4 ? `❤️ ${n}` : "❤️".repeat(n) || "💀"}
    </span>
  );
}

/* ── The bomb ────────────────────────────────────────────────────────────── */
/** An ink pebble holding the syllable. The fuse is the ring around it, and it
 *  shakes harder as the fuse burns: no digits, you feel it instead. */
function Bomb({ game, mine }: { game: BombPartyView; mine: boolean }) {
  const { ref, width, height } = useSize<HTMLDivElement>();
  const { fraction } = remaining(useClock(80), game.fuseStart, game.deadline);
  const size = Math.max(96, Math.min(width * 0.8, height - 12, 420));
  const danger = fraction < 0.5 ? (0.5 - fraction) * 2 : 0;
  const boom = game.lastEvent?.type === "explode" ? game.lastEvent.at : 0;
  const R = 46;
  const C = 2 * Math.PI * R;

  return (
    <div ref={ref} className="relative grid min-h-24 flex-1 place-items-center">
      <div className="absolute grid place-items-center" style={{ width: size, height: size }}>
        <motion.div
          className="absolute inset-0"
          animate={danger > 0 ? { rotate: [0, -2.5 * danger, 2.5 * danger, 0], scale: 1 + danger * 0.05 } : { rotate: 0, scale: 1 }}
          transition={danger > 0 ? { rotate: { duration: 0.28, repeat: Infinity }, scale: { duration: 0.2 } } : { duration: 0.2 }}
        >
          <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden>
            <circle cx="50" cy="50" r={R} fill="none" stroke="var(--color-ink)" strokeOpacity="0.16" strokeWidth="5" />
            <circle
              cx="50"
              cy="50"
              r={R}
              fill="none"
              stroke={fraction < 0.3 ? "var(--color-bad)" : "#ffffff"}
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - fraction)}
            />
          </svg>
          <div className="pebble absolute inset-[11%] grid place-items-center bg-ink text-paper">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={game.prompt}
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 1.3, opacity: 0 }}
                transition={{ type: "spring", stiffness: 420, damping: 24 }}
                className="font-display leading-none"
                style={{ fontSize: size * (game.prompt.length > 2 ? 0.25 : 0.32) }}
              >
                {game.prompt}
              </motion.span>
            </AnimatePresence>
          </div>
        </motion.div>
        <AnimatePresence>
          {boom > 0 && (
            <motion.span
              key={boom}
              aria-hidden
              className="pointer-events-none absolute leading-none"
              style={{ fontSize: size * 0.95 }}
              initial={{ scale: 0.3, opacity: 1 }}
              animate={{ scale: 1.5, opacity: 0 }}
              transition={{ duration: 0.75, ease: "easeOut" }}
            >
              💥
            </motion.span>
          )}
        </AnimatePresence>
      </div>
      {mine && <span className="sr-only" role="alert">{game.prompt}</span>}
    </div>
  );
}

/* ── What's being typed / what just happened ─────────────────────────────── */
function Caption({ game, players, mine }: { game: BombPartyView; players: Record<string, Player>; mine: boolean }) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const now = useClock(250);
  const e = game.lastEvent;
  const missed = game.missed && now - game.missed.at < AFTERMATH_MS ? game.missed : null;
  const why = mine && e && e.playerId === youId && (e.type === "invalid" || e.type === "used") ? e : null;

  let body: React.ReactNode = null;
  if (why) {
    body = (
      <p key={why.at} role="alert" className="animate-nudge rounded-control bg-bad px-4 py-1.5 font-semibold leading-tight text-white">
        {t(`bomb.why.${why.reason ?? (why.type === "used" ? "used" : "unknown")}`, { word: why.word ?? "", prompt: game.prompt })}
      </p>
    );
  } else if (!mine && game.typed) {
    body = <p className="max-w-full truncate font-display text-3xl leading-tight"><Marked word={game.typed} part={game.prompt} /></p>;
  } else if (missed) {
    body = (
      <p className="text-balance text-center leading-tight">
        <span className="font-semibold">
          {missed.playerId === youId
            ? t("bomb.youExploded", { prompt: missed.syllable })
            : t("bomb.exploded", { name: players[missed.playerId]?.name ?? "…", prompt: missed.syllable })}
        </span>
        {missed.examples.length > 0 && <span className="block">{t("bomb.couldSay", { words: missed.examples.join(", ") })}</span>}
      </p>
    );
  } else if (e?.type === "valid" && e.word) {
    const p = players[e.playerId];
    body = (
      <motion.p key={e.at} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="max-w-full truncate text-lg leading-tight">
        <span aria-hidden>{p?.avatar} </span>
        {e.bonus ? <span className="font-semibold">{t("bomb.bonusLife")}</span> : <Marked word={e.word} range={e.match} />}
      </motion.p>
    );
  }
  return <div className="flex min-h-14 shrink-0 items-center justify-center py-1 short:min-h-9">{body}</div>;
}

/** The word with its syllable underlined thick. */
function Marked({ word, range, part }: { word: string; range?: [number, number]; part?: string }) {
  let r = range;
  if (!r && part) {
    const i = word.toLowerCase().indexOf(part.toLowerCase());
    if (i >= 0) r = [i, i + part.length];
  }
  if (!r) return <>{word}</>;
  return (
    <>
      {word.slice(0, r[0])}
      <span className="font-bold underline decoration-4 underline-offset-4">{word.slice(r[0], r[1])}</span>
      {word.slice(r[1])}
    </>
  );
}

/* ── The field ───────────────────────────────────────────────────────────── */
/** Stays mounted and focused between turns: phones only open the keyboard on a
 *  tap, so closing it after each word would cost seconds of fuse every turn. */
function WordField({ game, mine }: { game: BombPartyView; mine: boolean }) {
  const t = useT();
  const gameAction = useStore((s) => s.gameAction);
  const youId = useStore((s) => s.youId);
  const [input, setInput] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  const lastEmit = useRef(0);

  useEffect(() => {
    setInput("");
    if (mine) ref.current?.focus({ preventScroll: true });
  }, [mine, game.current]);

  // After a refusal, select the word so the next keystroke replaces it.
  const e = game.lastEvent;
  const refusedAt = mine && e?.playerId === youId && (e.type === "invalid" || e.type === "used") ? e.at : 0;
  useEffect(() => {
    if (refusedAt) ref.current?.select();
  }, [refusedAt]);

  return (
    <form
      className="mx-auto flex w-full max-w-xl shrink-0 gap-2"
      onSubmit={(ev) => {
        ev.preventDefault();
        ref.current?.focus({ preventScroll: true });
        if (mine && input.trim()) gameAction({ type: "submit", word: input.trim() });
      }}
    >
      <TextField
        ref={ref}
        value={input}
        onChange={(ev) => {
          const v = ev.target.value;
          setInput(v);
          const now = Date.now();
          if (mine && now - lastEmit.current > 90) {
            lastEmit.current = now;
            gameAction({ type: "type", value: v });
          }
        }}
        placeholder={mine ? t("bomb.placeholder") : t("bomb.wait")}
        aria-label={t("bomb.placeholder")}
        maxLength={60}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="send"
        className={cx("min-h-14 border-[3px] text-xl font-semibold short:min-h-11", mine ? "border-ink" : "border-transparent bg-paper/60")}
      />
      <Button type="submit" disabled={!mine || !input.trim()} className="min-h-14 px-5 short:min-h-11">{t("common.send")}</Button>
    </form>
  );
}

function Letters({ have }: { have: string }) {
  const t = useT();
  const n = BOMB_BONUS_ALPHABET.filter((c) => have.includes(c)).length;
  return (
    <div className="mx-auto mt-3 w-full max-w-xl shrink-0 short:hidden">
      <div className="flex gap-0.5 sm:gap-1" aria-hidden>
        {BOMB_BONUS_ALPHABET.map((c) => (
          <span
            key={c}
            className={cx("grid h-7 flex-1 place-items-center rounded-md text-xs font-bold uppercase transition-colors sm:text-sm", have.includes(c) ? "bg-ink text-paper" : "bg-paper/45")}
          >
            {c}
          </span>
        ))}
      </div>
      <p className="mt-1.5 text-center text-sm">{t("bomb.letters", { n, total: BOMB_BONUS_ALPHABET.length })}</p>
    </div>
  );
}

/* ── Sounds, results ─────────────────────────────────────────────────────── */
function useEventSounds(game: BombPartyView) {
  // Seeded with the current event so a mid-game joiner doesn't replay it.
  const seen = useRef(game.lastEvent?.at ?? 0);
  useEffect(() => {
    const e = game.lastEvent;
    if (!e || e.at === seen.current) return;
    seen.current = e.at;
    playSound(e.type === "valid" ? "right" : e.type === "explode" ? "explode" : e.type === "used" ? "used" : "wrong");
  }, [game.lastEvent]);
}

function BombResults({ room, game, players }: { room: RoomState; game: BombPartyView; players: Record<string, Player> }) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const winner = game.winnerId ? players[game.winnerId] : null;
  const order = [...game.order, ...[...game.eliminated].reverse()].filter((id, i, a) => players[id] && a.indexOf(id) === i);
  const ranks: Rank[] = order.map((id, i) => {
    const s = game.stats?.[id];
    return {
      player: players[id],
      rank: i + 1,
      detail: s ? (s.longest ? t("bomb.stat", { n: s.words, word: s.longest }) : t("bomb.statNone")) : undefined,
    };
  });
  return (
    <Results
      room={room}
      title={!winner ? t("bomb.gameOver") : winner.id === youId ? t("bomb.youWin") : t("bomb.win", { name: winner.name })}
      ranks={ranks}
    />
  );
}
