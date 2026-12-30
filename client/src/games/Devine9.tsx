import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { Avatar, Button, cx } from "@/components/primitives";
import { Icon } from "@/components/Icon";
import { playSound } from "@/lib/sound";
import { useStore } from "@/lib/store";
import { useClock } from "@/lib/useClock";
import { useT } from "@/lib/useT";
import { HostAction, PlayerStrip, Results, StatusBar, type Rank, type SeatInfo } from "./kit";
import { FitText, TEAMS, TEAM_LIGHT, TEAM_PANEL, TEAM_TEXT, TeamMark, TeamScore, TeamTag, clock, otherTeam, useTeamWords, type Team } from "./teams";
import type { Devine9View, Player, RoomState } from "@shared";

type Players = Record<string, Player>;
const NINE = [0, 1, 2, 3, 4, 5, 6, 7, 8];
/** Keep in sync with REVEAL_MS in server/src/games/devine9.ts (bar only). */
const REVEAL_MS = 60_000;
const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

export function Devine9({ room }: { room: RoomState }) {
  const game = room.game as Devine9View;
  const players: Players = Object.fromEntries(room.players.map((p) => [p.id, p]));
  if (game.phase === "setup") return <Setup room={room} game={game} players={players} />;
  if (game.phase === "over") return <Over room={room} game={game} players={players} />;
  return <Turn room={room} game={game} players={players} />;
}

/* ── Setup ──────────────────────────────────────────────────────────────── */

function Setup({ room, game, players }: { room: RoomState; game: Devine9View; players: Players }) {
  const t = useT();
  const words = useTeamWords();
  const youId = useStore((s) => s.youId);
  const gameAction = useStore((s) => s.gameAction);
  const empty = TEAMS.find((team) => !game.members.some((m) => m.team === team));
  const missing = empty && t("d9.missing", { les: words(empty).les });

  return (
    <div className="flex flex-1 flex-col">
      <StatusBar mine={false}>{t("d9.setup")}</StatusBar>
      <p className="mx-auto max-w-xl py-1.5 text-center leading-snug short:hidden">{t("d9.setupHint")}</p>
      <div className="mx-auto grid w-full max-w-4xl flex-1 grid-cols-2 gap-2 pt-1 sm:max-h-[32rem] sm:gap-4">
        {TEAMS.map((team) => {
          const mine = game.youTeam === team;
          const people = game.members.filter((m) => m.team === team);
          return (
            <button
              key={team}
              type="button"
              disabled={mine}
              aria-pressed={mine}
              onClick={() => gameAction({ type: "setTeam", team })}
              data-light={TEAM_LIGHT[team]}
              className={cx("flex flex-col gap-2.5 p-2.5 text-left sm:p-4", TEAM_PANEL[team], mine && "outline-4 outline-hot")}
            >
              <span className={cx("flex w-full items-center justify-center gap-2 py-1 text-2xl leading-none sm:py-2 sm:text-4xl", TEAM_TEXT[team])}>
                <TeamMark team={team} size={20} />
                {words(team).name}
              </span>
              <span className="flex w-full flex-1 flex-col gap-1.5 short:flex-row short:flex-wrap short:content-start short:gap-x-4 rounded-control bg-paper p-2.5 text-ink sm:gap-2.5 sm:p-4">
                {people.length === 0 && <span className="text-soft">{t("d9.nobody")}</span>}
                {people.map(({ id }) => (
                  <span key={id} className="flex min-w-0 items-center gap-2">
                    <Avatar spirit={players[id]?.avatar ?? "craie"} color={players[id]?.color ?? "#fff"} size={30} dim={!players[id]?.connected} />
                    <span className={cx("min-w-0 truncate sm:text-lg", id === youId ? "font-bold" : "font-medium")}>
                      {id === youId ? t("common.youCap") : players[id]?.name}
                    </span>
                  </span>
                ))}
              </span>
              <span className={cx("grid min-h-11 w-full place-items-center rounded-control font-semibold", mine ? "bg-ink text-paper" : "bg-paper text-ink")}>
                {mine ? t("d9.yourTeam") : t("d9.join")}
              </span>
            </button>
          );
        })}
      </div>
      <div className="sticky bottom-0 mx-auto w-full max-w-4xl bg-table pt-3">
        {missing ? (
          room.hostId === youId ? <Button full disabled>{missing}</Button> : <p className="py-3 text-center font-medium">{missing}</p>
        ) : (
          <HostAction room={room} label={t("d9.begin")} onClick={() => gameAction({ type: "begin" })} />
        )}
      </div>
    </div>
  );
}

/* ── A turn ─────────────────────────────────────────────────────────────── */

function Turn({ room, game, players }: { room: RoomState; game: Devine9View; players: Players }) {
  const t = useT();
  const words = useTeamWords();
  const gameAction = useStore((s) => s.gameAction);
  useTurnSounds(game);

  const guessers = game.activeTeam;
  const holders = otherTeam(guessers);
  const holding = game.youAreChecker;
  const guessing = game.youTeam === guessers;
  const reveal = game.phase === "reveal";

  const status = reveal
    ? holding
      ? t("d9.st.fix")
      : t("d9.st.reveal", { Les: words(holders).Les })
    : game.started
      ? holding
        ? t("d9.st.tick")
        : guessing
          ? t("d9.st.shout")
          : t("d9.st.watch", { Les: words(guessers).Les })
      : holding
        ? t("d9.st.read")
        : t("d9.st.waitRead", { Les: words(holders).Les });

  const timer = reveal
    ? { start: game.deadline - REVEAL_MS, deadline: game.deadline }
    : game.started
      ? { start: game.deadline - game.turnSec * 1000, deadline: game.deadline }
      : undefined;

  const seats: SeatInfo[] = [guessers, holders].flatMap((team) =>
    game.members
      .filter((m) => m.team === team && players[m.id])
      .map((m) => ({
        player: players[m.id],
        active: team === (game.started ? guessers : holders) && !reveal,
        value: <TeamMark team={team} size={12} className={TEAM_TEXT[team]} />,
        note: t(team === guessers ? "d9.guesses" : "d9.holds"),
      }))
  );

  return (
    <div className="flex flex-1 flex-col">
      <StatusBar mine={!reveal && (holding || (guessing && game.started))} timer={timer}>
        {status}
      </StatusBar>
      <PlayerStrip seats={seats} className="short:hidden" />
      <div className="mb-2.5 mt-1 flex shrink-0 items-stretch justify-center gap-2 short:hidden sm:gap-4">
        <TeamScore team="red" value={game.scores.red} label={t("d9.points")} active={guessers === "red"} />
        <div className="grid min-h-14 min-w-0 max-w-xl flex-1 place-items-center rounded-control bg-paper/50 px-2 text-center font-semibold leading-tight">
          {reveal ? (
            <motion.span
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 380, damping: 20 }}
              className="font-display text-xl leading-none min-[24rem]:text-2xl sm:text-4xl"
            >
              {t("d9.scored", { pts: signed(game.roundPoints ?? 0), les: words(guessers).les })}
            </motion.span>
          ) : (
            t("d9.turn", { n: game.turn, total: game.totalTurns })
          )}
        </div>
        <TeamScore team="blue" value={game.scores.blue} label={t("d9.points")} active={guessers === "blue"} />
      </div>

      {game.answers ? <Card game={game} /> : <Stage game={game} guessing={guessing} />}

      <div className="sticky bottom-0 mx-auto w-full max-w-3xl bg-table empty:hidden [&:not(:empty)]:pt-3">
        {reveal ? (
          <HostAction
            room={room}
            label={game.turn >= game.totalTurns ? t("d9.seeResults") : t("d9.next")}
            onClick={() => gameAction({ type: "next" })}
          />
        ) : game.started ? null : holding ? (
          <Button full size="lg" onClick={() => gameAction({ type: "start" })}>{t("d9.start", { n: game.turnSec })}</Button>
        ) : (
          <LateStart game={game} canStart={guessing || room.hostId === useStore.getState().youId} />
        )}
      </div>
    </div>
  );
}

function useTurnSounds(game: Devine9View) {
  const was = useRef(game);
  useEffect(() => {
    const before = was.current;
    was.current = game;
    if (before === game) return;
    if (game.bombHit && !before.bombHit) playSound("explode");
    else if (game.phase === "reveal" && before.phase === "play") playSound("alert");
    else if (game.foundCount > before.foundCount) playSound("right");
  }, [game]);
}

/** The card, for whoever may see it: the holders during the turn, all of us at
 *  the reveal. Nine big keys to tap, and the bomb. */
function Card({ game }: { game: Devine9View }) {
  const t = useT();
  const gameAction = useStore((s) => s.gameAction);
  const reveal = game.phase === "reveal";
  const live = game.youAreChecker && (game.started || reveal);

  return (
    <div className="mx-auto flex min-h-64 w-full max-w-4xl flex-1 flex-col gap-2 sm:gap-3 lg:max-h-[42rem]">
      <div className="h-15 shrink-0 rounded-control bg-paper px-3 py-1 sm:h-20 short:h-10">
        <FitText text={game.prompt ?? ""} display min={17} max={44} />
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-3 grid-rows-3 gap-2 sm:gap-3">
        {NINE.map((i) => {
          const on = game.found[i];
          const word = game.answers?.[i] ?? "";
          return (
            <motion.button
              key={i}
              type="button"
              disabled={!live}
              aria-pressed={on}
              aria-label={word}
              onClick={() => gameAction({ type: "validate", index: i, on: !on })}
              whileTap={live ? { scale: 0.94 } : undefined}
              className={cx(
                "relative flex min-h-11 flex-col rounded-control p-1.5 transition-colors disabled:cursor-default",
                on ? "bg-good text-night" : reveal && !live ? "bg-paper/50" : "piece"
              )}
            >
              <span className="min-h-0 w-full flex-1"><FitText text={word} min={14} max={34} /></span>
              {on ? (
                <span className="absolute bottom-0.5 right-0.5 short:hidden"><Icon name="check" size={16.5} /></span>
              ) : reveal ? (
                <span className="shrink-0 text-xs leading-tight short:hidden">{t("d9.notSaid")}</span>
              ) : null}
            </motion.button>
          );
        })}
      </div>
      <motion.button
        type="button"
        disabled={!live}
        aria-pressed={game.bombHit}
        onClick={() => gameAction({ type: "bomb", on: !game.bombHit })}
        whileTap={live ? { scale: 0.97 } : undefined}
        className={cx(
          "flex min-h-14 shrink-0 items-center gap-3 rounded-control px-4 py-1.5 text-left disabled:cursor-default sm:min-h-18 short:min-h-11",
          game.bombHit ? "bg-bad text-night" : "bg-ink text-paper"
        )}
      >
        <span className="text-3xl leading-none" aria-hidden>{game.bombHit ? "💥" : "💣"}</span>
        <span className="min-w-0 leading-tight">
          <span className="block font-bold sm:text-xl">{t("d9.bombLabel", { word: game.bomb ?? "" })}</span>
          <span className="block text-sm short:hidden">{game.bombHit ? t("d9.bombSaid") : reveal ? t("d9.notSaid") : t("d9.bombHint")}</span>
        </span>
      </motion.button>
    </div>
  );
}

/** What the guessing team looks at while shouting: the theme, huge. */
function Stage({ game, guessing }: { game: Devine9View; guessing: boolean }) {
  const t = useT();
  const theme = game.spokenPrompt;
  return (
    <div className="mx-auto flex min-h-56 w-full max-w-4xl flex-1 flex-col gap-2.5 sm:gap-4">
      <div className="flex min-h-28 flex-1 flex-col rounded-panel bg-paper p-4 sm:p-8 lg:max-h-[32rem]">
        {theme ? (
          <FitText text={theme} display min={24} max={104} className="min-h-0 w-full flex-1" />
        ) : (
          <div className="grid flex-1 place-items-center">
            <div className="flex max-w-md flex-col items-center gap-3 text-center">
              <span className="text-6xl leading-none short:hidden sm:text-8xl" aria-hidden>📣</span>
              {guessing && <h2 className="font-display text-3xl leading-none sm:text-5xl">{t("d9.ready")}</h2>}
              <p className="text-lg leading-snug">{t("d9.rule")} {t("d9.ruleBomb")}</p>
            </div>
          </div>
        )}
      </div>
      {theme && (
        <>
          <div className="flex shrink-0 flex-col items-center gap-2">
            <div className="flex gap-1.5 sm:gap-3" aria-hidden>
              {NINE.map((i) => (
                <motion.span
                  key={`${i}${i < game.foundCount}`}
                  initial={i < game.foundCount ? { scale: 0.5 } : false}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 420, damping: 14 }}
                  className={cx(
                    "grid h-8 w-8 place-items-center sm:h-14 sm:w-14",
                    ["pebble-a", "pebble-b", "pebble-c"][i % 3],
                    i < game.foundCount ? "bg-good text-night" : "bg-paper/50 outline-2 -outline-offset-2 outline-line"
                  )}
                >
                  {i < game.foundCount && <Icon name="check" size={18} />}
                </motion.span>
              ))}
            </div>
            <p role="status" className="font-display text-2xl leading-none sm:text-4xl">{t("d9.found", { n: game.foundCount })}</p>
          </div>
          <p className={cx("shrink-0 rounded-control px-3 py-2 text-center font-semibold leading-tight", game.bombHit ? "bg-bad text-night" : "short:hidden")}>
            {game.bombHit ? `💥 ${t("d9.bombSaid")}` : t("d9.rule")}
          </p>
        </>
      )}
    </div>
  );
}

/** The holders are away: after a while the guessers (or the host) can launch. */
function LateStart({ game, canStart }: { game: Devine9View; canStart: boolean }) {
  const t = useT();
  const gameAction = useStore((s) => s.gameAction);
  const now = useClock(500);
  if (!canStart || !game.anyoneStartsAt) return null;
  const left = game.anyoneStartsAt - now;
  return left > 0 ? (
    <p className="py-1.5 text-center text-sm leading-tight">{t("d9.startIn", { time: clock(left) })}</p>
  ) : (
    <Button full onClick={() => gameAction({ type: "start" })}>{t("d9.startAnyway")}</Button>
  );
}

/* ── The end ────────────────────────────────────────────────────────────── */

function Over({ room, game, players }: { room: RoomState; game: Devine9View; players: Players }) {
  const t = useT();
  const words = useTeamWords();
  const win = game.winner;
  useEffect(() => playSound("win"), []);
  const order: Team[] = win === "blue" ? ["blue", "red"] : ["red", "blue"];
  const ranks: Rank[] = order.flatMap((team) =>
    game.members
      .filter((m) => m.team === team && players[m.id])
      .map((m) => ({
        player: players[m.id],
        rank: win === "tie" || win === team ? 1 : 2,
        score: (
          <span className="flex items-center gap-2">
            <TeamTag team={team}>{words(team).name}</TeamTag>
            <span className="w-8 text-right">{game.scores[team]}</span>
          </span>
        ),
      }))
  );
  return (
    <Results
      room={room}
      title={!win || win === "tie" ? t("d9.tie") : win === game.youTeam ? t("d9.youWin") : t("d9.teamWins", { Les: words(win).Les })}
      subtitle={t("d9.final", { red: game.scores.red, blue: game.scores.blue })}
      ranks={ranks}
    />
  );
}
