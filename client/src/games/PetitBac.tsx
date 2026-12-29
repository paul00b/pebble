import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Avatar, Button, Segmented, cx } from "@/components/primitives";
import { PlayerStrip, Results, StatusBar, useSize, type Rank, type SeatInfo } from "./kit";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/useT";
import { useClock } from "@/lib/useClock";
import { playSound } from "@/lib/sound";
import { foldNoArticle, startsWithLetter } from "@shared/text";
import type { PetitBacReviewCell, PetitBacView, Player, RoomState } from "@shared";

type Players = Record<string, Player>;
interface Props {
  room: RoomState;
  game: PetitBacView;
  players: Players;
}

export function PetitBac({ room }: { room: RoomState }) {
  const game = room.game as PetitBacView;
  const players = useMemo(() => Object.fromEntries(room.players.map((p) => [p.id, p])) as Players, [room.players]);
  const props = { room, game, players };

  if (game.stage === "done") return <Final {...props} />;
  if (game.stage === "reveal") return <Reveal {...props} />;
  if (game.stage === "review") return <Review {...props} />;
  // The round is the identity of the form: its fields live and die with it.
  return <Writing key={game.round} {...props} />;
}

const timerOf = (game: PetitBacView) => ({ start: game.deadline - (game.duration ?? 0), deadline: game.deadline });

/* ── The exercise book ───────────────────────────────────────────────────── */
/** A white page with its red margin line. Rows inside draw the ruled lines. It
 *  takes the space that's left and scrolls inside itself, so the letter, the
 *  timer and the main button never move. */
function Page({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx("relative min-h-24 flex-1 overflow-hidden rounded-panel bg-paper", className)}>
      <span aria-hidden className="absolute inset-y-0 left-12 w-0.5 bg-bad/45" />
      <div className="absolute inset-0 overflow-y-auto overscroll-contain">{children}</div>
    </div>
  );
}

/** The letter of the round, on its own slip of paper. */
function Letter({ letter, className }: { letter: string; className?: string }) {
  return (
    <motion.div
      key={letter}
      initial={{ rotate: -14, scale: 0.6 }}
      animate={{ rotate: -3, scale: 1 }}
      transition={{ type: "spring", stiffness: 320, damping: 16 }}
      className={cx("piece grid shrink-0 place-items-center rounded-card font-display leading-none", className)}
    >
      {letter}
    </motion.div>
  );
}

/** Letter + status, side by side: the two things you keep glancing at. */
function Head({ letter, children }: { letter: string; children: ReactNode }) {
  return (
    <div className="mb-2 mt-1 flex shrink-0 items-stretch gap-3">
      <Letter letter={letter} className="w-14 text-4xl short:w-11 short:text-3xl lg:hidden" />
      <div className="min-w-0 flex-1 [&>div]:mb-0 [&>div]:h-full [&>div]:min-h-14 short:[&>div]:min-h-11">{children}</div>
    </div>
  );
}

const BIG = "px-3 short:min-h-11 short:text-base";

/* ── Writing ─────────────────────────────────────────────────────────────── */
function Writing({ game, players }: Props) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const gameAction = useStore((s) => s.gameAction);
  const total = game.categories.length;
  const playing = !!youId && youId in game.scores;

  // Seeded once from the server, so a refresh mid-round loses nothing. After
  // that the form belongs to the player: no broadcast may touch it.
  const [answers, setAnswers] = useState<string[]>(() => game.categories.map((_, i) => game.yourAnswers?.[i] ?? ""));
  const [stopping, setStopping] = useState(false);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  // Keep the server's copy fresh: someone else's stop collects it. Compared with
  // what the server says it has, so words typed offline go out on reconnection.
  const saved = JSON.stringify(game.categories.map((_, i) => game.yourAnswers?.[i] ?? ""));
  const latest = useRef(answers);
  latest.current = answers;
  useEffect(() => {
    if (!playing || stopping || JSON.stringify(answers) === saved) return;
    const id = setTimeout(() => gameAction({ type: "draft", answers: latest.current }), 180);
    return () => clearTimeout(id);
  }, [answers, saved, playing, stopping, gameAction]);
  useEffect(() => {
    const flush = () => playing && gameAction({ type: "draft", answers: latest.current });
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, [playing, gameAction]);

  // With a mouse and a real keyboard, you can type right away.
  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) inputs.current[0]?.focus({ preventScroll: true });
  }, []);

  // The phone's keyboard just opened (or closed): keep the current line in view.
  const { ref: pageRef, height } = useSize<HTMLDivElement>();
  useEffect(() => {
    const el = document.activeElement;
    if (el instanceof HTMLInputElement && pageRef.current?.contains(el)) el.closest("label")?.scrollIntoView({ block: "center" });
  }, [height, pageRef]);

  const filled = answers.filter((a) => a.trim()).length;
  const lock = Math.max(0, Math.ceil((game.canStopAt - useClock(250)) / 1000));

  const next = (i: number) => {
    const after = i + 1 < total ? i + 1 : answers.findIndex((a, k) => k !== i && !a.trim());
    if (after < 0) return inputs.current[i]?.blur();
    inputs.current[after]?.focus();
  };
  const stop = () => {
    setStopping(true);
    gameAction({ type: "submit", answers });
    gameAction({ type: "stop" });
  };

  const stopButton = (
    <Button full size="lg" className={BIG} disabled={stopping || lock > 0 || filled === 0} onClick={stop}>
      {stopping
        ? t("pb.stopping")
        : lock > 0
          ? t("pb.stopIn", { n: lock })
          : filled === 0
            ? t("pb.stopEmpty")
            : t("pb.stop")}
    </Button>
  );
  const twoCols = total > 8;

  return (
    <div className="flex flex-1 flex-col">
      <Head letter={game.letter}>
        <StatusBar mine={playing} timer={timerOf(game)} aside={t("pb.round", { round: game.round, total: game.totalRounds })}>
          {playing ? t("pb.write", { letter: game.letter }) : t("pb.watchWrite", { letter: game.letter })}
        </StatusBar>
      </Head>
      <PlayerStrip
        className="short:hidden"
        seats={seatsOf(game, players, (id) => {
          const n = id === youId && playing ? filled : game.filled[id] ?? 0;
          return { value: `${n}/${total}`, note: n === total ? "✓" : undefined };
        })}
      />
      <div className="flex flex-1 flex-col gap-2 pt-1 lg:flex-row lg:gap-5">
        <div className="hidden w-64 shrink-0 flex-col gap-4 pt-2 lg:flex">
          <Letter letter={game.letter} className="aspect-square w-full text-[11rem]" />
          {playing && <p className="text-center text-lg font-semibold tabular-nums">{t("pb.filled", { n: filled, total })}</p>}
          {playing && stopButton}
        </div>
        <Page>
          <div
            ref={pageRef}
            className={cx(
              "grid min-h-full auto-rows-[minmax(3.6rem,1fr)] sm:short:grid-cols-2",
              twoCols && "sm:grid-cols-2"
            )}
          >
            {game.categories.map((cat, i) => {
              const value = answers[i];
              const bad = !!value.trim() && !startsWithLetter(value, game.letter);
              return (
                <label key={i} className="flex min-w-0 cursor-text items-end border-b border-line focus-within:border-ink focus-within:bg-ink/8">
                  <span aria-hidden className={cx("w-12 shrink-0 pb-1.5 text-center text-lg font-bold tabular-nums", bad && "text-bad")}>
                    {!value.trim() ? i + 1 : bad ? "!" : "✓"}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col px-3 pt-1.5">
                    <span className="flex justify-between gap-2 text-sm leading-tight lg:text-base">
                      <span className="truncate text-soft">{cat}</span>
                      {bad && <span role="status" className="shrink-0 font-semibold text-bad">{t("pb.starts", { letter: game.letter })}</span>}
                    </span>
                    <input
                      ref={(el) => {
                        inputs.current[i] = el;
                      }}
                      value={value}
                      readOnly={!playing || stopping}
                      onChange={(e) => setAnswers((a) => a.map((x, k) => (k === i ? e.target.value : x)))}
                      onFocus={(e) => e.currentTarget.closest("label")?.scrollIntoView({ block: "nearest" })}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                        e.preventDefault();
                        next(i);
                      }}
                      placeholder={playing ? `${game.letter}…` : ""}
                      maxLength={40}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="sentences"
                      spellCheck={false}
                      enterKeyHint={i + 1 < total ? "next" : "done"}
                      className={cx(
                        // (!) index.css sets a font size and a focus outline on every input
                        "h-9 w-full bg-transparent text-xl! font-semibold outline-none! placeholder:font-normal placeholder:text-ink/40",
                        !twoCols && "sm:h-11 sm:text-2xl! lg:h-13 lg:text-3xl! short:h-9 short:text-xl!"
                      )}
                    />
                  </span>
                </label>
              );
            })}
          </div>
        </Page>
        {playing && <div className="shrink-0 pb-1 lg:hidden">{stopButton}</div>}
      </div>
    </div>
  );
}

/* ── Review: one category at a time ──────────────────────────────────────── */
interface Answer extends PetitBacReviewCell {
  authors: Player[];
}

/** Same answer = one line, with everyone who wrote it. Shared ones come first:
 *  that's the first thing you laugh about. The order doesn't depend on votes. */
function groupAnswers(cells: PetitBacReviewCell[], players: Players): { answers: Answer[]; blanks: Player[] } {
  const byKey = new Map<string, Answer>();
  const blanks: Player[] = [];
  for (const cell of cells) {
    const p = players[cell.playerId];
    if (!p) continue;
    const known = byKey.get(cell.key);
    if (!cell.key) blanks.push(p);
    else if (known) known.authors.push(p);
    else byKey.set(cell.key, { ...cell, authors: [p] });
  }
  return { answers: [...byKey.values()].sort((a, b) => b.authors.length - a.authors.length), blanks };
}

function Review({ room, game, players }: Props) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const gameAction = useStore((s) => s.gameAction);
  const review = game.review!;
  const playing = !!youId && youId in game.scores;
  const ready = !!youId && !!game.readyIds?.includes(youId);
  const { answers, blanks } = groupAnswers(review.cells, players);
  const dense = answers.length > 4;
  const twoCols = answers.length > 6;

  // This screen mounts on the first category: that's when "who stopped" is news.
  const first = useRef(review.index).current === review.index;
  useEffect(() => playSound(first ? "alert" : "flip"), [first, review.index]);

  const stopper = game.stoppedBy ? players[game.stoppedBy] : undefined;
  const intro = !first || !stopper ? null : stopper.id === youId ? t("pb.youStopped") : t("pb.stoppedBy", { name: stopper.name });
  const button = <ReadyButton room={room} game={game} label={review.index >= review.total - 1 ? t("pb.seeScores") : t("pb.allGood")} />;

  return (
    <div className="flex flex-1 flex-col">
      <Head letter={game.letter}>
        <StatusBar mine={playing && !ready} timer={timerOf(game)}>
          {!playing ? t("pb.watchReview") : ready ? <Waiting game={game} players={players} /> : intro ?? t("pb.check")}
        </StatusBar>
      </Head>
      <PlayerStrip
        className="short:hidden"
        seats={seatsOf(game, players, (id) => ({ value: game.scores[id], note: game.readyIds?.includes(id) ? "✓" : undefined }))}
      />
      <div className="flex flex-1 flex-col gap-2 pt-1 lg:flex-row lg:gap-5">
        <div className="hidden w-64 shrink-0 flex-col gap-5 pt-2 lg:flex">
          <Letter letter={game.letter} className="aspect-square w-full text-[11rem]" />
          {button}
        </div>
        <Page>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={review.index}
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -30 }}
              transition={{ duration: 0.16 }}
              className="flex min-h-full flex-col"
            >
              <h2 className="flex items-baseline justify-between gap-3 border-b-2 border-line py-3 pl-16 pr-4 short:py-1.5">
                <span className={cx("min-w-0 text-balance font-display leading-none short:text-2xl", review.category.length > 14 ? "text-2xl sm:text-3xl lg:text-4xl" : "text-3xl lg:text-5xl")}>{review.category}</span>
                <span className="shrink-0 text-sm tabular-nums">{t("pb.cat", { n: review.index + 1, total: review.total })}</span>
              </h2>
              <ul className={cx("grid", twoCols && "sm:grid-cols-2")}>
                {answers.map((a) => (
                  <AnswerLine
                    key={a.key}
                    answer={a}
                    need={review.votesNeeded}
                    players={players}
                    dense={dense}
                    // You can concede your own answer, not save it.
                    locked={!playing || (!a.letterOk && a.authors.some((p) => p.id === youId))}
                    onVote={() => gameAction({ type: "toggle", category: review.index, playerId: a.playerId })}
                  />
                ))}
              </ul>
              {blanks.length > 0 && (
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5 pl-16 pr-4 text-sm">
                  {t("pb.blank")}
                  <Faces list={blanks} size={26} />
                </p>
              )}
            </motion.div>
          </AnimatePresence>
        </Page>
        <div className="shrink-0 pb-1 lg:hidden">{button}</div>
      </div>
    </div>
  );
}

/** One line of the book: the mark in the margin, the word, who wrote it. The
 *  whole line is the vote button. */
function AnswerLine({
  answer: a,
  need,
  players,
  dense,
  locked,
  onVote,
}: {
  answer: Answer;
  need: number;
  players: Players;
  dense: boolean;
  locked: boolean;
  onVote: () => void;
}) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const voted = !!youId && a.voterIds.includes(youId);
  const voters = a.voterIds.map((id) => players[id]).filter(Boolean);
  const verdict = a.valid ? (a.letterOk ? null : t("pb.saved")) : a.letterOk ? t("pb.struck") : t("pb.badLetter");
  const names = a.authors.map((p) => (p.id === youId ? t("common.youCap") : p.name)).join(", ");

  return (
    <li className="min-w-0 border-b border-line">
      <button
        type="button"
        disabled={locked}
        aria-pressed={voted}
        aria-label={`${t(a.letterOk ? "pb.wrongAria" : "pb.saveAria", { answer: a.answer })}. ${names}. ${verdict ?? ""} ${t("pb.points", { n: a.points })}. ${t("pb.votes", { n: a.voterIds.length, need })}`}
        onClick={onVote}
        className={cx("flex w-full items-center text-left transition-colors enabled:hover:bg-ink/5", dense ? "min-h-13 sm:min-h-17" : "min-h-17 lg:min-h-22")}
      >
        <motion.span
          key={a.points}
          initial={{ scale: 1.7, rotate: -12 }}
          animate={{ scale: 1, rotate: -6 }}
          transition={{ type: "spring", stiffness: 420, damping: 20 }}
          className="w-12 shrink-0 text-center font-display text-2xl leading-none text-bad"
        >
          {a.points}
        </motion.span>
        <span className="min-w-0 flex-1 py-1.5 pl-4 pr-2">
          <span
            className={cx(
              "block break-words font-semibold leading-tight",
              dense ? "text-lg sm:text-2xl" : "text-xl sm:text-2xl lg:text-3xl",
              !a.valid && "line-through decoration-bad decoration-[3px]"
            )}
          >
            {a.answer}
          </span>
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-sm leading-tight">
            <Faces list={a.authors} size={dense ? 18 : 22} />
            {verdict ? (
              <b className={cx("truncate", a.valid ? "text-good" : "text-bad")}>{verdict}</b>
            ) : (
              a.authors.length < 4 && <span className="truncate">{names}</span>
            )}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1 pr-3">
          {!locked && (
            <span className={cx("rounded-full px-3 py-1.5 text-sm font-semibold leading-none", voted ? "bg-ink text-paper" : "ring-1 ring-inset ring-ink/40")}>
              {t(`pb.${a.letterOk ? "wrong" : "save"}${voted ? "On" : ""}`)}
            </span>
          )}
          {voters.length > 0 && (
            <span className="flex items-center gap-1.5 text-sm font-semibold tabular-nums" title={t("pb.votedBy", { names: voters.map((p) => p.name).join(", ") })}>
              <Faces list={voters} size={18} max={3} />
              {a.voterIds.length}/{need}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}

function Faces({ list, size, max = 12 }: { list: Player[]; size: number; max?: number }) {
  return (
    <span className={cx("flex flex-wrap items-center gap-1", list.length < 4 && "shrink-0")} role="img" aria-label={list.map((p) => p.name).join(", ")}>
      {list.slice(0, max).map((p) => (
        <Avatar key={p.id} emoji={p.avatar} color={p.color} size={size} />
      ))}
    </span>
  );
}

/* ── Ready, together ─────────────────────────────────────────────────────── */
function Waiting({ game, players }: { game: PetitBacView; players: Players }) {
  const t = useT();
  const left = Object.keys(game.scores).filter((id) => !game.readyIds?.includes(id) && players[id]).map((id) => players[id].name);
  return <>{left.length > 3 ? t("pb.waitingMore", { names: left.slice(0, 2).join(", "), n: left.length - 2 }) : t("pb.waiting", { names: left.join(", ") })}</>;
}

/** "I'm done here." Once everyone is, the game moves on. The host may then skip
 *  whoever fell asleep. */
function ReadyButton({ room, game, label }: { room: RoomState; game: PetitBacView; label: string }) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const gameAction = useStore((s) => s.gameAction);
  const playing = !!youId && youId in game.scores;
  const n = game.readyIds?.length ?? 0;
  const total = Object.keys(game.scores).length;

  if (playing && !game.readyIds?.includes(youId!))
    return <Button full size="lg" className={BIG} onClick={() => gameAction({ type: "ready" })}>{label}</Button>;
  if (room.hostId === youId)
    return <Button full size="lg" variant="secondary" className={BIG} onClick={() => gameAction({ type: "next" })}>{t("pb.skip", { n, total })}</Button>;
  return <p className="grid min-h-14 place-items-center text-center font-semibold short:min-h-11">{t("pb.ready", { n, total })}</p>;
}

/* ── End of a round ──────────────────────────────────────────────────────── */
function Reveal({ room, game, players }: Props) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const [tab, setTab] = useState<"scores" | "answers">("scores");
  const gains = game.roundScores ?? {};
  const best = Math.max(0, ...Object.values(gains));
  const winners = Object.keys(gains).filter((id) => gains[id] === best && players[id]);
  const ready = !!youId && !!game.readyIds?.includes(youId);
  const playing = !!youId && youId in game.scores;

  const title =
    best === 0
      ? t("pb.roundNone")
      : winners.length > 1
        ? t("pb.roundTie")
        : winners[0] === youId
          ? t("pb.youRound")
          : t("pb.roundWinner", { name: players[winners[0]]?.name ?? "…" });

  return (
    <div className="flex flex-1 flex-col">
      <Head letter={game.letter}>
        <StatusBar mine={playing && !ready} timer={timerOf(game)} aside={t("pb.round", { round: game.round, total: game.totalRounds })}>
          {ready ? <Waiting game={game} players={players} /> : title}
        </StatusBar>
      </Head>
      <Segmented
        className="mb-2 shrink-0 lg:hidden"
        value={tab}
        onChange={setTab}
        options={[
          { value: "scores", label: t("pb.tabScores") },
          { value: "answers", label: t("pb.tabAnswers") },
        ]}
      />
      <div className="flex flex-1 gap-5 lg:pt-2">
        <Page className={cx("lg:max-w-md", tab !== "scores" && "max-lg:hidden")}>
          <ol className="flex min-h-full flex-col">
            {ranking(game, players).map(({ player: p, rank }, i) => (
              <motion.li
                key={p.id}
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.05, duration: 0.2 }}
                className="flex max-h-20 min-h-9 flex-1 items-center border-b border-line pr-4"
              >
                <span className="w-12 shrink-0 text-center text-lg font-bold tabular-nums">{rank}</span>
                <span className="flex min-w-0 flex-1 items-center gap-2.5 pl-4">
                  <Avatar emoji={p.avatar} color={p.color} size={26} />
                  <span className="truncate font-semibold">{p.id === youId ? t("common.youCap") : p.name}</span>
                </span>
                <span className="shrink-0 px-3 font-semibold tabular-nums text-bad">+{gains[p.id] ?? 0}</span>
                <span className="w-10 shrink-0 text-right font-display text-2xl leading-none tabular-nums">{game.scores[p.id]}</span>
              </motion.li>
            ))}
          </ol>
        </Page>
        <Page className={cx(tab !== "answers" && "max-lg:hidden")}>
          <Recap game={game} players={players} />
        </Page>
      </div>
      <div className="shrink-0 pb-1 pt-2">
        <ReadyButton room={room} game={game} label={game.round >= game.totalRounds ? t("pb.finalResults") : t("pb.nextRound")} />
      </div>
    </div>
  );
}

/** Every answer of the round, by category, with its points. */
function Recap({ game, players }: { game: PetitBacView; players: Players }) {
  const t = useT();
  return (
    <ul>
      {game.categories.map((cat, c) => {
        const lines = new Map<string, { text: string; points: number; valid: boolean; authors: Player[] }>();
        for (const cell of game.reveal?.[c] ?? []) {
          const word = foldNoArticle(cell.answer);
          const p = players[cell.playerId];
          if (!word || !p) continue;
          const key = `${cell.valid}:${word}`;
          const known = lines.get(key);
          if (known) known.authors.push(p);
          else lines.set(key, { text: cell.answer, points: cell.points, valid: cell.valid, authors: [p] });
        }
        return (
          <li key={c} className="border-b border-line py-2 pl-16 pr-4">
            <h3 className="text-sm text-soft">{cat}</h3>
            {lines.size === 0 && <p>{t("pb.blank")}</p>}
            <ul className="flex flex-wrap gap-x-5 gap-y-1">
              {[...lines].sort((a, b) => b[1].points - a[1].points).map(([key, l]) => (
                <li key={key} className="flex min-w-0 items-center gap-1.5">
                  <span className="font-display text-xl leading-none text-bad">{l.points}</span>
                  <span className={cx("min-w-0 break-words font-semibold", !l.valid && "line-through decoration-bad decoration-2")}>{l.text}</span>
                  <Faces list={l.authors} size={20} />
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}

/* ── Scores ──────────────────────────────────────────────────────────────── */
function seatsOf(game: PetitBacView, players: Players, info: (id: string) => Partial<SeatInfo>): SeatInfo[] {
  return Object.keys(game.scores)
    .filter((id) => players[id])
    .map((id) => ({ player: players[id], ...info(id) }));
}

/** Best first. Equal scores share a rank. */
function ranking(game: PetitBacView, players: Players): Rank[] {
  const totals = Object.values(game.scores);
  return Object.entries(game.scores)
    .filter(([id]) => players[id])
    .sort((a, b) => b[1] - a[1])
    .map(([id, score]) => ({ player: players[id], score, rank: 1 + totals.filter((x) => x > score).length }));
}

function Final({ room, game, players }: Props) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const ranks = ranking(game, players);
  const winners = ranks.filter((r) => r.rank === 1);
  const title =
    winners.length > 1
      ? t("pb.tie")
      : winners[0]?.player.id === youId
        ? t("pb.youWin")
        : t("pb.win", { name: winners[0]?.player.name ?? "…" });
  return <Results room={room} title={title} ranks={ranks} />;
}
