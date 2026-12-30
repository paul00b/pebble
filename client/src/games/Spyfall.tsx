import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Avatar, Button, Segmented, cx } from "@/components/primitives";
import { Sheet } from "@/components/Sheet";
import { playSound } from "@/lib/sound";
import { useStore } from "@/lib/store";
import { useClock } from "@/lib/useClock";
import { useT } from "@/lib/useT";
import { PlayerStrip, Results, StatusBar, type Rank, type SeatInfo } from "./kit";
import type { Player, RoomState, SpyfallView } from "@shared";

type Players = Record<string, Player>;

/** A picture for each place, by name (FR and EN banks). Unknown name: a pin. */
const PICTURE: Record<string, string> = {
  "Station spatiale": "🛰️", "Space station": "🛰️", "Sous-marin": "🌊", Submarine: "🌊",
  "Plage tropicale": "🏝️", "Tropical beach": "🏝️", Casino: "🎰", "Hôpital": "🏥", Hospital: "🏥",
  "École primaire": "🏫", "Elementary school": "🏫", "Train de nuit": "🚂", "Night train": "🚂",
  "Restaurant gastronomique": "🍽️", "Fancy restaurant": "🍽️", "Bateau de croisière": "🛳️", "Cruise ship": "🛳️",
  Cirque: "🎪", Circus: "🎪", Banque: "🏦", Bank: "🏦", "Base polaire": "🐧", "Polar station": "🐧",
  "Château médiéval": "🏰", "Medieval castle": "🏰", "Cinéma": "🍿", "Movie theater": "🍿",
  "Station de ski": "⛷️", "Ski resort": "⛷️", "Supermarché": "🛒", Supermarket: "🛒",
  "Avion de ligne": "✈️", "Passenger plane": "✈️", "Salle de sport": "🏋️", Gym: "🏋️",
  "Plateau de télévision": "📺", "TV studio": "📺", "Marché de Noël": "🎄", "Christmas market": "🎄",
  "Boîte de nuit": "🪩", Nightclub: "🪩", "Kebab à 3 h du matin": "🥙", "Kebab shop at 3 a.m.": "🥙",
  Mariage: "💒", Wedding: "💒", "Festival de musique": "🎸", "Music festival": "🎸",
  "Open space de start-up": "💻", "Start-up office": "💻", Camping: "⛺", Campsite: "⛺",
  Commissariat: "🚓", "Police station": "🚓", "Parc d'attractions": "🎢", "Theme park": "🎢",
  "Salon de coiffure": "💇", "Hair salon": "💇", "Bateau pirate": "🏴‍☠️", "Pirate ship": "🏴‍☠️",
};
const picture = (place: string | null) => PICTURE[(place ?? "").normalize("NFC")] ?? "📍";

export function Spyfall({ room }: { room: RoomState }) {
  const game = room.game as SpyfallView;
  const players: Players = Object.fromEntries(room.players.map((p) => [p.id, p]));
  // Personal notes: they survive a vote, not the game.
  const [crossed, setCrossed] = useState<ReadonlySet<number>>(new Set());
  useEffect(() => {
    if (game.over) setCrossed(new Set());
  }, [game.over]);

  if (game.phase === "over") return <Over room={room} game={game} players={players} />;
  if (game.phase === "voting") return <Vote game={game} players={players} />;
  if (game.phase === "spyguess") return <LastChance game={game} players={players} />;
  return <Questions room={room} game={game} players={players} crossed={crossed} setCrossed={setCrossed} />;
}

const timerOf = (game: SpyfallView) => ({ start: game.deadline - game.duration, deadline: game.deadline });

function seatsOf(game: SpyfallView, players: Players, extra: (id: string) => Partial<SeatInfo>): SeatInfo[] {
  return game.order.filter((id) => players[id]).map((id) => ({ player: players[id], ...extra(id) }));
}

/* ── Questions ──────────────────────────────────────────────────────────── */

function Questions({
  room,
  game,
  players,
  crossed,
  setCrossed,
}: {
  room: RoomState;
  game: SpyfallView;
  players: Players;
  crossed: ReadonlySet<number>;
  setCrossed: (s: ReadonlySet<number>) => void;
}) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const gameAction = useStore((s) => s.gameAction);
  const [tab, setTab] = useState<"card" | "places">("card");
  const [calling, setCalling] = useState(false);
  /** The spy is naming the place: null = no, -1 = not picked yet. */
  const [pick, setPick] = useState<number | null>(null);
  const picking = pick !== null;
  const playing = game.order.includes(youId ?? "");
  const asking = game.askerId === youId;
  const canPass = asking || room.hostId === youId;
  const failed = useRecentFailure(game);

  const voteButton = (
    <Button variant="secondary" className="w-full shrink-0 short:!px-3" disabled={!game.canCallVote} onClick={() => setCalling(true)}>
      {game.canCallVote ? <><span aria-hidden>🚨</span> {t("sf.callVote")}</> : t("sf.voteUsed")}
    </Button>
  );

  const toggle = (i: number) => {
    const next = new Set(crossed);
    if (!next.delete(i)) next.add(i);
    setCrossed(next);
  };

  return (
    <div className="flex flex-1 flex-col">
      <StatusBar mine={picking || (asking && !failed)} timer={timerOf(game)}>
        {picking
          ? t("sf.st.pick")
          : failed
            ? t(`sf.st.failed.${failed}`)
            : asking
              ? t("sf.st.youAsk")
              : t("sf.st.asks", { name: players[game.askerId]?.name ?? "…" })}
      </StatusBar>
      <PlayerStrip
        className="short:max-sm:hidden"
        seats={seatsOf(game, players, (id) => ({
          active: id === game.askerId,
          value: id === game.askerId ? <span aria-hidden>🗣️</span> : undefined,
          targetable: asking && id !== youId,
          onClick: canPass && id !== game.askerId ? () => gameAction({ type: "nextAsker", playerId: id }) : undefined,
        }))}
      />

      <div className="flex min-h-0 flex-1 gap-4 pt-1 short:sm:gap-3 lg:gap-8">
        {playing && (
          <div className={cx("min-h-56 flex-1 flex-col md:flex md:max-w-96 short:min-h-44 short:sm:flex short:sm:max-w-60", tab === "card" && !picking ? "flex" : "hidden")}>
            {/* Leaving the tab turns the card face down again. */}
            <SecretCard
              key={tab}
              game={game}
              onPropose={() => {
                setPick(-1);
                setTab("places");
              }}
            >
              {/* Next to the card when there's room, else in the bottom bar. */}
              <div className="hidden flex-1 md:block short:sm:block">{voteButton}</div>
            </SecretCard>
          </div>
        )}
        <div className={cx("min-w-0 flex-1 flex-col md:flex short:sm:flex", tab === "places" || picking || !playing ? "flex" : "hidden")}>
          <p className="shrink-0 pb-1 text-center text-sm font-medium leading-tight sm:pb-2 short:hidden">{t(picking ? "sf.pickHint" : "sf.placesHint")}</p>
          <Places
            places={game.locations}
            crossed={crossed}
            pick={picking ? pick : undefined}
            onTap={picking ? setPick : playing ? toggle : undefined}
          />
        </div>
      </div>

      <div className={cx("sticky bottom-0 z-10 mx-auto flex w-full max-w-xl gap-2 bg-table pt-2", !picking && "md:hidden short:sm:hidden")}>
        {picking ? (
          <>
            <Button variant="secondary" onClick={() => setPick(null)}>{t("common.cancel")}</Button>
            <Button className="min-w-0 flex-1" disabled={pick < 0} onClick={() => gameAction({ type: "spyGuess", index: pick })}>
              {pick < 0 ? t("sf.pickFirst") : t("sf.sayPlace", { place: game.locations[pick] })}
            </Button>
          </>
        ) : playing ? (
          <>
            <Segmented
              className="flex-1 !bg-paper"
              value={tab}
              onChange={setTab}
              options={[
                { value: "card", label: t("sf.tabCard") },
                { value: "places", label: t("sf.tabPlaces") },
              ]}
            />
            <div className="shrink-0">{voteButton}</div>
          </>
        ) : null}
      </div>

      <Sheet
        open={calling}
        onClose={() => setCalling(false)}
        title={t("sf.callTitle")}
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" full onClick={() => setCalling(false)}>{t("common.cancel")}</Button>
            <Button full onClick={() => gameAction({ type: "callVote" })}>{t("sf.callYes")}</Button>
          </div>
        }
      >
        <p className="leading-relaxed">{t("sf.callBody")}</p>
      </Sheet>
    </div>
  );
}

/** For a few seconds after an emergency vote that accused nobody: why. */
function useRecentFailure(game: SpyfallView) {
  const now = useClock(1000);
  const f = game.failedVote;
  return f && now - f.at < 9000 ? f.why : null;
}

/** Your secret. Face down until you tap it, and identical for everyone while
 *  hidden: nothing on a neighbour's screen may give the spy away. */
function SecretCard({ game, onPropose, children }: { game: SpyfallView; onPropose: () => void; children?: ReactNode }) {
  const t = useT();
  const [shown, setShown] = useState(false);
  return (
    <div className="mx-auto flex w-full max-w-96 flex-1 flex-col justify-center gap-2.5">
      <button
        type="button"
        aria-expanded={shown}
        aria-label={shown ? t("sf.hide") : t("sf.peek")}
        onClick={() => {
          setShown(!shown);
          playSound("flip");
        }}
        className="flex max-h-[30rem] min-h-44 w-full flex-1 short:min-h-24"
        style={{ perspective: 1200 }}
      >
        <motion.span
          key={String(shown)}
          initial={{ rotateY: shown ? 90 : -90 }}
          animate={{ rotateY: 0 }}
          transition={{ duration: 0.28, ease: "easeOut" }}
          className="flex w-full"
        >
          {!shown ? <CardBack /> : game.youAreSpy ? <SpyFace /> : <PlaceFace game={game} />}
        </motion.span>
      </button>
      <div className="flex shrink-0 flex-col gap-2 short:sm:flex-row">
        {shown && game.youAreSpy ? (
          <Button variant="secondary" className="short:!px-2" onClick={onPropose}>{t("sf.propose")}</Button>
        ) : (
          <p className="grid min-h-12 place-items-center text-center text-sm font-medium short:hidden">{t(shown ? "sf.hide" : "sf.peekHint")}</p>
        )}
        {children}
      </div>
    </div>
  );
}

const FACE = "flex w-full flex-col items-center justify-center gap-4 rounded-panel p-5 text-center short:gap-2 short:p-3";

function CardBack() {
  const t = useT();
  return (
    <span className={cx(FACE, "bg-ink text-night")}>
      <span className="pebble-a grid h-36 w-40 place-items-center bg-table text-7xl leading-none text-ink short:h-20 short:w-24 short:text-4xl" aria-hidden>
        🔎
      </span>
      <span className="text-balance text-xl font-bold leading-tight">{t("sf.peek")}</span>
    </span>
  );
}

function PlaceFace({ game }: { game: SpyfallView }) {
  const t = useT();
  return (
    <span className="piece flex w-full flex-col overflow-hidden rounded-panel text-center">
      <span className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-4 short:gap-1 short:p-2">
        <span className="text-8xl leading-none short:text-5xl" aria-hidden>{picture(game.location)}</span>
        <span className="text-balance font-display text-4xl leading-none short:text-2xl">{game.location}</span>
      </span>
      <span className="bg-ink px-4 py-3.5 text-lg leading-tight text-night short:py-2">{t("sf.youAre", { role: game.role ?? "" })}</span>
    </span>
  );
}

/** Not a place card with a hole in it: the spy's own card. */
function SpyFace() {
  const t = useT();
  return (
    <span className={cx(FACE, "relative overflow-hidden bg-ink text-night")}>
      <motion.span
        aria-hidden
        className="pebble-b grid h-32 w-36 place-items-center bg-bad text-7xl leading-none short:h-14 short:w-16 short:text-4xl"
        initial={{ scale: 0.4, rotate: -14 }}
        animate={{ scale: 1, rotate: -4 }}
        transition={{ type: "spring", stiffness: 300, damping: 14, delay: 0.15 }}
      >
        🕶️
      </motion.span>
      <span className="text-balance font-display text-4xl leading-none short:text-2xl">{t("sf.spyTitle")}</span>
      <span className="max-w-72 text-balance leading-snug short:hidden">{t("sf.spyBody")}</span>
    </span>
  );
}

/** Every possible place. Tap to cross out, or to choose when `pick` is set. */
function Places({
  places,
  crossed,
  pick,
  onTap,
}: {
  places: string[];
  crossed?: ReadonlySet<number>;
  pick?: number;
  onTap?: (i: number) => void;
}) {
  const picking = pick !== undefined;
  return (
    <ul className="grid flex-1 auto-rows-[minmax(2.2rem,1fr)] grid-cols-3 gap-1 xs:gap-1.5 lg:grid-cols-5 lg:gap-2 short:sm:auto-rows-[minmax(2.25rem,1fr)] short:sm:grid-cols-5 short:sm:gap-1">
      {places.map((place, i) => {
        const off = crossed?.has(i);
        const on = pick === i;
        return (
          <li key={place} className="flex">
            <button
              type="button"
              disabled={!onTap}
              aria-pressed={picking ? on : !!off}
              onClick={() => onTap?.(i)}
              className={cx(
                "flex w-full flex-col items-center justify-center gap-1 rounded-card px-1 text-center text-xs font-semibold leading-tight transition disabled:cursor-default xs:text-[0.8125rem] md:text-sm lg:text-base lg:leading-tight",
                on ? "bg-ink text-night" : off ? "bg-paper/50 line-through decoration-2" : "piece"
              )}
            >
              <span className={cx("hidden text-2xl leading-none lg:block", off && "opacity-50")} aria-hidden>{picture(place)}</span>
              <span>{place}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/* ── The vote ───────────────────────────────────────────────────────────── */

function Vote({ game, players }: { game: SpyfallView; players: Players }) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const gameAction = useStore((s) => s.gameAction);
  const playing = game.order.includes(youId ?? "");
  const emergency = game.calledBy !== null;
  useEffect(() => playSound("alert"), []);
  const suspects = game.order.filter((id) => id !== youId && players[id]);
  const cols = suspects.length > 4 ? 3 : 2;

  return (
    <div className="flex flex-1 flex-col">
      <StatusBar mine={playing && !game.youVote} timer={timerOf(game)}>
        {!playing ? t("sf.st.watchVote") : game.youVote ? t("sf.st.voted") : t("sf.st.vote")}
      </StatusBar>
      <PlayerStrip
        className="short:hidden"
        seats={seatsOf(game, players, (id) => ({ note: game.voted.includes(id) ? t("sf.hasVoted") : "…" }))}
      />
      <div className="shrink-0 py-2 text-center sm:py-4 short:py-1">
        <h2 className="text-balance font-display text-2xl leading-tight sm:text-4xl short:!text-xl">
          {!emergency
            ? t("sf.vote.final")
            : game.calledBy === youId
              ? t("sf.vote.youCalled")
              : t("sf.vote.by", { name: players[game.calledBy!]?.name ?? "…" })}
        </h2>
        <p className="mx-auto mt-1 max-w-lg text-balance leading-snug short:mt-0 short:max-w-none short:text-sm">{t(emergency ? "sf.vote.rule" : "sf.vote.finalRule")}</p>
      </div>
      <ul
        className={cx(
          "mx-auto my-auto grid w-full max-w-3xl flex-1 auto-rows-[minmax(5.25rem,1fr)] gap-2 sm:gap-4 short:sm:grid-cols-5 short:sm:gap-2",
          cols === 3 ? "grid-cols-3" : "grid-cols-2"
        )}
        style={{ maxHeight: `${Math.ceil(suspects.length / cols) * 11}rem` }}
      >
        {suspects.map((id) => {
          const p = players[id];
          const mine = game.youVote === id;
          return (
            <li key={id} className="flex">
              <motion.button
                type="button"
                disabled={!playing}
                aria-pressed={mine}
                whileTap={{ scale: 0.95 }}
                animate={{ y: mine ? -4 : 0 }}
                onClick={() => gameAction({ type: "vote", playerId: id })}
                className={cx("flex w-full min-w-0 flex-col items-center justify-center gap-2 rounded-panel p-2", mine ? "bg-ink text-night" : "piece")}
              >
                <Avatar spirit={p.avatar} color={p.color} size={48} dim={!p.connected} />
                <span className="w-full truncate text-center font-semibold sm:text-lg">{p.name}</span>
              </motion.button>
            </li>
          );
        })}
      </ul>
      <p className="pt-2 text-center font-semibold">{t("sf.vote.count", { n: game.voted.length, total: game.order.length })}</p>
    </div>
  );
}

/* ── The unmasked spy's last chance ─────────────────────────────────────── */

function LastChance({ game, players }: { game: SpyfallView; players: Players }) {
  const t = useT();
  const gameAction = useStore((s) => s.gameAction);
  const [pick, setPick] = useState(-1);
  const spy = game.spyId ? players[game.spyId] : undefined;
  const name = spy?.name ?? "…";
  useEffect(() => playSound("clear"), []);

  if (game.youAreSpy)
    return (
      <div className="flex flex-1 flex-col">
        <StatusBar mine timer={timerOf(game)}>{t("sf.st.caught")}</StatusBar>
        <p className="shrink-0 pb-1.5 text-center text-sm font-medium">{t("sf.pickHint")}</p>
        <Places places={game.locations} pick={pick} onTap={setPick} />
        <div className="sticky bottom-0 z-10 mx-auto w-full max-w-xl bg-table pt-2.5">
          <Button full disabled={pick < 0} onClick={() => gameAction({ type: "spyGuess", index: pick })}>
            {pick < 0 ? t("sf.pickFirst") : t("sf.sayPlace", { place: game.locations[pick] })}
          </Button>
        </div>
      </div>
    );

  return (
    <div className="flex flex-1 flex-col">
      <StatusBar mine={false} timer={timerOf(game)}>{t("sf.st.steal", { name })}</StatusBar>
      <PlayerStrip className="short:hidden" seats={seatsOf(game, players, (id) => ({ active: id === game.spyId }))} />
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center short:flex-row short:gap-8">
        {spy && (
          <motion.span
            className="relative"
            initial={{ scale: 0.5, rotate: -12 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 14 }}
          >
            <Avatar spirit={spy.avatar} color={spy.color} size={132} />
            <span className="absolute -bottom-2 -right-3 text-6xl leading-none" aria-hidden>🕶️</span>
          </motion.span>
        )}
        <div>
          <h2 className="text-balance font-display text-4xl leading-none sm:text-6xl">{t("sf.caughtTitle", { name })}</h2>
          <p className="mt-3 text-lg leading-snug">{t("sf.caughtBody")}</p>
          {game.location && (
            <p className="mt-4 inline-flex items-center gap-2 rounded-control bg-paper px-4 py-2.5 font-semibold">
              <span aria-hidden>{picture(game.location)}</span> {game.location}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── The end ────────────────────────────────────────────────────────────── */

function Over({ room, game, players }: { room: RoomState; game: SpyfallView; players: Players }) {
  const t = useT();
  const spyWon = game.winner === "spy";
  const once = useRef(false);
  useEffect(() => {
    if (!once.current) playSound("win");
    once.current = true;
  }, []);
  // A spy who left is no longer in `order`, but may still be in the room.
  const ids = [...game.order].sort((a, b) => Number(b === game.spyId) - Number(a === game.spyId));
  const ranks: Rank[] = ids
    .filter((id) => players[id])
    .map((id) => ({
      player: players[id],
      rank: (id === game.spyId) === spyWon ? 1 : 2,
      detail: id === game.spyId ? <strong>🕶️ {t("sf.isSpy")}</strong> : t("sf.isCrew"),
    }))
    .sort((a, b) => a.rank - b.rank);
  const nameOf = (id: string | null) => players[id ?? ""]?.name ?? "…";

  return (
    <Results
      room={room}
      title={spyWon ? t(game.youAreSpy ? "sf.youWinSpy" : "sf.spyWins") : t("sf.crewWins")}
      subtitle={
        <>
          {t(`sf.reason.${game.reason ?? "escaped"}`, { name: nameOf(game.spyId), accused: nameOf(game.accusedId) })}
          <span className="mx-auto mt-3 flex w-fit items-center gap-3 rounded-control bg-paper px-4 py-2 text-left text-ink">
            <span className="text-4xl leading-none" aria-hidden>{picture(game.location)}</span>
            <span className="leading-tight">
              <strong className="block text-lg leading-tight">{game.location}</strong>
              {game.spyGuess && game.spyGuess !== game.location && t("sf.answered", { place: game.spyGuess })}
            </span>
          </span>
        </>
      }
      ranks={ranks}
    />
  );
}
