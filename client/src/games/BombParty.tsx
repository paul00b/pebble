import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Icon } from "@/components/Icon";
import { Avatar, Button, TextField, cx } from "@/components/primitives";
import { PlayerStrip, Results, useSize, type Rank } from "./kit";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/useT";
import { useClock } from "@/lib/useClock";
import { playSound } from "@/lib/sound";
import { tintIndex } from "@/pixel/palette";
import { PixelStage } from "@/pixel/react";
import { BombScene, circle, compact } from "@/pixel/scenes/bomb";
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
  const mine = game.current === youId && !game.over;
  useYourTurn(mine);
  const ids = useSeating(game, youId).filter((id) => players[id]);

  if (game.over) return <BombResults room={room} game={game} players={players} />;

  const alive = !!youId && game.order.includes(youId);
  const next = game.order[(game.order.indexOf(game.current) + 1) % game.order.length];
  const who = players[game.current];

  return (
    <div className="flex flex-1 flex-col">
      {/* Your turn sets the whole screen on fire: frame, banner, syllable, field.
          Nothing else in this game is that warm, so you see it without reading. */}
      {mine && <div aria-hidden className="animate-ember pointer-events-none fixed inset-x-0 top-0 z-50 h-[var(--app-h,100dvh)] border-8 border-hot short:border-6" />}

      <div className="shrink-0">
        <div data-light={mine ? "" : undefined} className={cx("rim relative flex min-h-14 items-center justify-center gap-3 px-3 short:min-h-11", mine ? "sheen overflow-hidden bg-hot text-night" : "bg-paper")}>
          {mine ? (
            <motion.p key="mine" role="alert" initial={{ scale: 1.5 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 16 }} className="text-center text-4xl leading-none short:text-2xl">
              {t("bomb.yourTurn")}
              <span className="sr-only"> {t("bomb.wordWith")} {game.prompt}</span>
            </motion.p>
          ) : (
            <>
              {who && <Avatar spirit={who.avatar} color={who.color} size={34} />}
              <p role="status" className="min-w-0 truncate text-2xl leading-none">{t("bomb.theirTurn", { name: who?.name ?? "…" })}</p>
              {alive && next === youId && <p className="shrink-0 border-3 border-hot px-2 py-1 leading-none text-hot max-sm:hidden short:hidden">{t("bomb.next")}</p>}
            </>
          )}
        </div>
      </div>

      <Arena game={game} players={players} ids={ids} mine={mine} />
      <Caption game={game} players={players} mine={mine} />
      {/* The syllable sits on the field, where your eyes are while you type. */}
      <div className="mx-auto flex w-full max-w-xl shrink-0 flex-col gap-2.5 short:max-w-3xl short:flex-row short:items-center short:justify-center">
        <Syllable prompt={game.prompt} mine={mine} />
        {alive && <WordField game={game} mine={mine} soon={next === youId} />}
      </div>
      {!alive && <p className="py-3 text-center text-lg">{t("bomb.watching")}</p>}
      {alive && <Letters have={game.alphabet[youId!] ?? ""} />}
    </div>
  );
}

function Syllable({ prompt, mine }: { prompt: string; mine: boolean }) {
  const t = useT();
  return (
    <div className="flex shrink-0 items-center justify-center gap-4">
      <span className="text-xl leading-none short:hidden">{t("bomb.wordWith")}</span>
      <motion.span
        key={prompt}
        initial={{ y: -14, scale: 1.25 }}
        animate={{ y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 500, damping: 18 }}
        className={cx("border-4 bg-night px-4 pb-0.5 pt-1 text-6xl leading-none short:px-3 short:text-4xl", mine ? "border-hot text-hot" : "border-ink/30 text-ink")}
      >
        {prompt}
      </motion.span>
    </div>
  );
}

/** Seats don't move when somebody is out: the first order seen is kept, turned so
 *  that you sit at the bottom. */
function useSeating(game: BombPartyView, youId: string | null) {
  const seen = useRef<string[]>([]);
  for (const id of [...game.order, ...game.eliminated]) if (!seen.current.includes(id)) seen.current = [...seen.current, id];
  const me = youId ? seen.current.indexOf(youId) : -1;
  return me > 0 ? [...seen.current.slice(me), ...seen.current.slice(0, me)] : seen.current;
}

/** Your turn reaches you even if you look away: its own sound, a buzz, the tab. */
function useYourTurn(mine: boolean) {
  const t = useT();
  useEffect(() => {
    if (!mine) return;
    playSound("turn");
    try {
      navigator.vibrate?.([70, 50, 110]);
    } catch {
      /* not allowed before a first tap */
    }
    const title = document.title;
    document.title = t("bomb.title");
    return () => {
      document.title = title;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine]);
}

function Lives({ n }: { n: number }) {
  const t = useT();
  return (
    <span role="img" aria-label={t("bomb.lives", { n })} className={cx("flex items-center gap-0.5 bg-table/85 px-1 py-0.5 leading-none", n ? "text-bad" : "text-soft")}>
      {n > 4 ? <><Icon name="heart" size={16.5} />{n}</> : n > 0 ? Array.from({ length: n }, (_, i) => <Icon key={i} name="heart" size={14} />) : <Icon name="skull" size={16.5} />}
    </span>
  );
}

/* ── The arena ───────────────────────────────────────────────────────────── */
/** Everybody in a circle, the bomb in front of whoever must play. No digits: the
 *  bomb is the clock. She sleeps, wakes up, cracks, and blows. */
function Arena({ game, players, ids, mine }: { game: BombPartyView; players: Record<string, Player>; ids: string[]; mine: boolean }) {
  const youId = useStore((s) => s.youId);
  const t = useT();
  const { ref, width, height } = useSize<HTMLDivElement>();
  const scene = useRef<BombScene | null>(null);
  const small = height > 0 && compact(ids.length, height);
  const crowd = ids.length > 8;

  const sync = () =>
    scene.current?.sync({
      seats: ids.map((id) => ({ id, spirit: players[id].avatar, tint: tintIndex(players[id].color), out: !game.order.includes(id) })),
      current: game.current,
      mine,
      fuseStart: game.fuseStart,
      deadline: game.deadline,
    });
  const seen = useRef(game.lastEvent?.at ?? 0);
  useEffect(() => {
    const e = game.lastEvent;
    if (e && e.at !== seen.current) {
      seen.current = e.at;
      if (e.type === "explode") scene.current?.boom(e.playerId);
      else if (e.type === "valid") scene.current?.passed(e.playerId, e.word ?? "");
      else scene.current?.refused(e.playerId);
    }
    sync(); // after the event: a boom must happen where the bomb still is
  });

  const at = width && !small ? circle(ids.length, width, height) : [];
  return (
    <>
      {(small || crowd) && (
        <PlayerStrip
          className="short:hidden"
          seats={ids.map((id) => ({ player: players[id], active: id === game.current, out: !game.order.includes(id), value: <Lives n={game.lives[id] ?? 0} /> }))}
        />
      )}
      <div ref={ref} className="relative min-h-16 flex-1">
        <PixelStage
          className="absolute inset-0"
          make={(cv) => new BombScene(cv)}
          onScene={(s) => {
            scene.current = s;
            sync();
          }}
        />
        {!crowd && (
          <ul className="pointer-events-none absolute inset-0">
            {at.map((s, i) => {
              const id = ids[i], now = id === game.current, out = !game.order.includes(id);
              return (
                <li key={id} className="absolute flex w-24 flex-col items-center gap-0.5" style={{ left: `calc(${s.x * 100}% - 3rem)`, top: `calc(${s.y * 100}% + 7px)` }}>
                  <span className={cx("max-w-full truncate px-1.5 leading-[1.2rem]", now ? "bg-hot text-night" : out ? "text-soft line-through" : "bg-table/85")}>
                    {id === youId ? t("common.youCap") : players[id].name}
                  </span>
                  <Lives n={game.lives[id] ?? 0} />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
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
      <p key={why.at} role="alert" className="animate-nudge bg-bad px-4 py-1.5 text-center text-lg leading-tight text-night">
        {t(`bomb.why.${why.reason ?? (why.type === "used" ? "used" : "unknown")}`, { word: why.word ?? "", prompt: game.prompt })}
      </p>
    );
  } else if (!mine && game.typed) {
    body = <p className="max-w-full truncate text-3xl leading-tight"><Marked word={game.typed} part={game.prompt} /></p>;
  } else if (missed) {
    body = (
      <p className="text-balance text-center leading-tight">
        <span className="text-hot">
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
      <motion.p key={e.at} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="flex max-w-full items-center gap-2.5 text-2xl leading-tight">
        {p && <Avatar spirit={p.avatar} color={p.color} size={28} />}
        <span className="min-w-0 truncate">{e.bonus ? <span className="text-hot">{t("bomb.bonusLife")}</span> : <Marked word={e.word} range={e.match} />}</span>
      </motion.p>
    );
  }
  return <div className="flex min-h-14 shrink-0 items-center justify-center py-1 short:min-h-9">{body}</div>;
}

/** The word with its syllable lit up. */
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
      <span className="text-hot">{word.slice(r[0], r[1])}</span>
      {word.slice(r[1])}
    </>
  );
}

/* ── The field ───────────────────────────────────────────────────────────── */
/** Stays mounted and focused between turns: phones only open the keyboard on a
 *  tap, so closing it after each word would cost seconds of fuse every turn. */
function WordField({ game, mine, soon }: { game: BombPartyView; mine: boolean; soon: boolean }) {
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
      className="flex w-full min-w-0 items-center gap-2 short:flex-1"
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
          if (v.length > input.length) playSound("type", { n: v.length });
          const now = Date.now();
          if (mine && now - lastEmit.current > 90) {
            lastEmit.current = now;
            gameAction({ type: "type", value: v });
          }
        }}
        placeholder={mine ? t("bomb.placeholder") : soon ? t("bomb.next") : t("bomb.wait")}
        aria-label={t("bomb.placeholder")}
        maxLength={60}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="send"
        className={cx("min-h-15 border-4 text-2xl short:min-h-12", mine ? "border-hot" : "border-ink/20 bg-table focus:border-ink/40")}
      />
      <Button type="submit" disabled={!mine || !input.trim()} size="lg" className="min-h-13 px-5 short:min-h-10 short:max-sm:hidden">{t("common.send")}</Button>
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
            className={cx("grid h-7 flex-1 place-items-center text-base uppercase leading-none", have.includes(c) ? "bg-ink text-paper" : "bg-paper text-soft")}
          >
            {c}
          </span>
        ))}
      </div>
      <p className="mt-1.5 text-center text-soft">{t("bomb.letters", { n, total: BOMB_BONUS_ALPHABET.length })}</p>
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
