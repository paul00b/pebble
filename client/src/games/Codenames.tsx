import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Avatar, Button, IconButton, TextField, cx } from "@/components/primitives";
import { DrawBoard } from "@/components/DrawBoard";
import { Sheet } from "@/components/Sheet";
import { playSound } from "@/lib/sound";
import { useStore } from "@/lib/store";
import { useClock } from "@/lib/useClock";
import { useT } from "@/lib/useT";
import { HostAction, PlayerStrip, Results, StatusBar, useSize, type Rank, type SeatInfo } from "./kit";
import { FitText, TEAMS, TEAM_BG, TEAM_LIGHT, TEAM_PANEL, TEAM_TEXT, TeamMark, TeamScore, TeamTag, clock, otherTeam, useTeamWords } from "./teams";
import type { CodenamesCardColor, CodenamesMember, CodenamesRole, CodenamesTeam, CodenamesView, Player, RoomState } from "@shared";

type Players = Record<string, Player>;

export function Codenames({ room }: { room: RoomState }) {
  const game = room.game as CodenamesView;
  const players: Players = Object.fromEntries(room.players.map((p) => [p.id, p]));
  if (game.phase === "setup") return <Setup room={room} game={game} players={players} />;
  if (game.phase === "over") return <Over room={room} game={game} players={players} />;
  return <Table room={room} game={game} players={players} />;
}

/* ── Setup: two camps, two roles each. Tap the spot you want. ───────────── */

function Setup({ room, game, players }: { room: RoomState; game: CodenamesView; players: Players }) {
  const t = useT();
  const words = useTeamWords();
  const isHost = useStore((s) => room.hostId === s.youId);
  const gameAction = useStore((s) => s.gameAction);
  const of = (team: CodenamesTeam, role: CodenamesRole) => game.members.filter((m) => m.team === team && m.role === role);

  const missing = TEAMS.flatMap((team) => [
    ...(of(team, "spymaster").length ? [] : [t("cn.missingSpymaster", { les: words(team).les })]),
    ...(of(team, "operative").length ? [] : [t("cn.missingAgent", { les: words(team).les })]),
  ])[0];

  const take = (team: CodenamesTeam, role: CodenamesRole) => {
    if (game.youTeam !== team) gameAction({ type: "setTeam", team });
    gameAction({ type: "setRole", role });
  };

  return (
    <div className="flex flex-1 flex-col">
      <StatusBar mine={false}>{t("cn.setup")}</StatusBar>
      <div className="mx-auto grid w-full max-w-4xl flex-1 grid-cols-2 gap-2 pt-1 sm:max-h-[44rem] sm:gap-4">
        {TEAMS.map((team) => (
          <section key={team} aria-label={words(team).name} data-light={TEAM_LIGHT[team]} className={cx("flex flex-col gap-2 p-2 sm:gap-3 sm:p-4", TEAM_PANEL[team])}>
            <h2 className={cx("flex items-center justify-center gap-2 py-1 text-2xl leading-none sm:text-3xl", TEAM_TEXT[team])}>
              <TeamMark team={team} size={20} />
              {words(team).name}
            </h2>
            <div className="flex flex-1 flex-col gap-2 sm:gap-3 short:sm:flex-row">
            <Spot
              title={t("cn.spymaster")}
              does={t("cn.spymasterDo")}
              join={t("cn.takeRole")}
              people={of(team, "spymaster")}
              players={players}
              mine={game.youTeam === team && game.youRole === "spymaster"}
              onTake={() => take(team, "spymaster")}
            />
            <Spot
              grow
              title={t("cn.operatives")}
              does={t("cn.operativeDo")}
              join={t("cn.joinAgents")}
              people={of(team, "operative")}
              players={players}
              mine={game.youTeam === team && game.youRole === "operative"}
              onTake={() => take(team, "operative")}
            />
            </div>
          </section>
        ))}
      </div>
      <div className="sticky bottom-0 mx-auto w-full max-w-4xl bg-table pt-3">
        {missing ? (
          isHost ? <Button full disabled>{missing}</Button> : <p className="py-3 text-center font-medium">{missing}</p>
        ) : (
          <HostAction room={room} label={t("cn.begin")} onClick={() => gameAction({ type: "begin" })} />
        )}
      </div>
    </div>
  );
}

function Spot({
  title,
  does,
  join,
  people,
  players,
  mine,
  grow,
  onTake,
}: {
  title: string;
  does: string;
  join: string;
  people: CodenamesMember[];
  players: Players;
  mine: boolean;
  grow?: boolean;
  onTake: () => void;
}) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  return (
    <button
      type="button"
      onClick={onTake}
      disabled={mine}
      aria-pressed={mine}
      className={cx("rim flex flex-col gap-2 bg-paper p-2.5 text-left sm:p-4", grow ? "flex-1" : "short:sm:flex-1", mine && "outline-3 -outline-offset-3 outline-hot")}
    >
      <span>
        <span className="block font-bold leading-tight sm:text-lg">{title}</span>
        <span className="block text-sm leading-tight text-soft">{does}</span>
      </span>
      <span className={cx("flex flex-col gap-1.5", !grow && "min-h-8")}>
        {people.map(({ id }) => (
          <span key={id} className="flex min-w-0 items-center gap-2">
            <Avatar spirit={players[id]?.avatar ?? "craie"} color={players[id]?.color ?? "#fff"} size={28} dim={!players[id]?.connected} />
            <span className={cx("min-w-0 truncate text-sm sm:text-base", id === youId ? "font-bold" : "font-medium")}>
              {id === youId ? t("common.youCap") : players[id]?.name}
            </span>
          </span>
        ))}
      </span>
      {!mine && <span className="mt-auto text-sm font-semibold underline underline-offset-4">{join}</span>}
    </button>
  );
}

/* ── The table ──────────────────────────────────────────────────────────── */

function Table({ room, game, players }: { room: RoomState; game: CodenamesView; players: Players }) {
  const t = useT();
  const words = useTeamWords();
  const gameAction = useStore((s) => s.gameAction);
  const [sheet, setSheet] = useState<null | "clues" | "draw">(null);

  const team = game.turnTeam;
  const myTurn = game.youTeam === team;
  const giving = myTurn && game.phase === "clue" && game.youRole === "spymaster";
  const guessing = myTurn && game.phase === "guess" && game.youRole === "operative";
  const acting = giving || guessing;
  useTableSounds(game, acting);
  // Your turn: nothing may sit on top of the board.
  useEffect(() => {
    if (acting) setSheet(null);
  }, [acting]);

  const spymaster = players[game.members.find((m) => m.team === team && m.role === "spymaster")?.id ?? ""]?.name ?? "…";
  const status = giving
    ? t("cn.st.giveClue")
    : guessing
      ? t("cn.st.guess")
      : game.phase === "clue"
        ? t(myTurn ? "cn.st.yourSpymaster" : "cn.st.theirSpymaster", { name: spymaster, des: words(team).des })
        : myTurn
          ? t("cn.st.hush")
          : t("cn.st.theyGuess", { Les: words(team).Les });

  const seats: SeatInfo[] = TEAMS.flatMap((tm) =>
    game.members
      .filter((m) => m.team === tm)
      .sort((a, b) => Number(b.role === "spymaster") - Number(a.role === "spymaster"))
  )
    .filter((m) => players[m.id])
    .map((m) => ({
      player: players[m.id],
      active: m.team === team && (m.role === "spymaster") === (game.phase === "clue"),
      value: <TeamMark team={m.team!} size={12} className={m.team === "red" ? "text-team-red" : "text-team-blue"} />,
      note: t(`cn.role.${m.role}`),
    }));

  return (
    <div className="flex flex-1 flex-col short:sm:grid short:sm:grid-cols-[minmax(0,1fr)_19rem] short:sm:grid-rows-[auto_auto_auto_minmax(0,1fr)] short:sm:gap-x-3">
      <div className="short:sm:col-span-2">
        <StatusBar
          mine={acting}
          aside={game.youTeam && <TeamTag team={game.youTeam}>{t(`cn.role.${game.youRole}`)}</TeamTag>}
        >
          {status}
        </StatusBar>
      </div>
      <PlayerStrip seats={seats} className="short:max-sm:hidden short:sm:col-start-2 short:sm:mx-0 short:sm:px-0" />

      <div className="mb-2 mt-1 flex shrink-0 items-stretch justify-center gap-2 short:max-sm:hidden short:sm:col-start-2 sm:gap-4 short:sm:gap-2">
        <TeamScore team="red" value={game.remaining.red} label={t("cn.toFind")} active={team === "red"} />
        <Clue game={game} onOpen={() => setSheet("clues")} />
        <TeamScore team="blue" value={game.remaining.blue} label={t("cn.toFind")} active={team === "blue"} />
      </div>

      <div className="flex min-h-56 flex-1 short:sm:col-start-1 short:sm:row-span-3 short:sm:row-start-2">
        <Grid
          game={game}
          players={players}
          onTap={guessing ? (index) => gameAction({ type: "vote", index }) : undefined}
        />
      </div>

      <div className="sticky bottom-0 z-10 mx-auto flex w-full max-w-2xl flex-col gap-2 bg-table pt-2.5 short:sm:static short:sm:col-start-2 short:sm:self-end short:sm:pt-0">
        {giving && <GiveClue game={game} />}
        {guessing && <Guess game={game} />}
        {!acting && !!game.youTeam && !myTurn && (
          <Button variant="secondary" full onClick={() => setSheet("draw")}>
            {t("cn.draw")}
          </Button>
        )}
        <SkipTurn room={room} game={game} acting={acting} />
      </div>

      <Sheet open={sheet === "clues"} onClose={() => setSheet(null)} title={t("cn.cluesTitle")}>
        <ClueLog game={game} />
      </Sheet>
      <Sheet open={sheet === "draw"} onClose={() => setSheet(null)} title={t("board.title")} wide>
        <p className="mb-3 text-soft">{t("cn.drawHint")}</p>
        {/* The server only takes strokes from the team that isn't playing. */}
        <DrawBoard canDraw={!!game.youTeam && !myTurn} wrapClassName="w-full max-w-[calc((92dvh-18rem)*1.33)] mx-auto min-w-64" />
      </Sheet>
    </div>
  );
}

function useTableSounds(game: CodenamesView, acting: boolean) {
  const key = JSON.stringify(game.last ?? null);
  const seen = useRef(key);
  useEffect(() => {
    if (seen.current === key) return;
    seen.current = key;
    if (game.last?.type === "reveal") playSound(game.last.color === game.last.team ? "right" : "wrong");
  }, [key]);
  const was = useRef(acting);
  useEffect(() => {
    if (acting && !was.current) playSound("alert");
    was.current = acting;
  }, [acting]);
}

/** The current clue, as big as it gets. Between clues: what just happened. */
function Clue({ game, onOpen }: { game: CodenamesView; onOpen: () => void }) {
  const t = useT();
  const words = useTeamWords();
  const n = game.clueLog?.length ?? 0;
  const tries = !game.clue
    ? null
    : game.clue.count === 0
      ? t("cn.triesFree")
      : game.guessesLeft === 1
        ? t("cn.triesOne")
        : t("cn.tries", { n: game.guessesLeft });

  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={n === 0}
      className="flex min-h-17 min-w-0 max-w-xl flex-1 flex-col justify-center rounded-control bg-paper px-2.5 py-1.5 sm:min-h-20"
    >
      {game.clue ? (
        <motion.span
          key={n}
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 380, damping: 24 }}
          className="flex h-10 items-center justify-center gap-2 sm:h-12"
        >
          <FitText text={game.clue.word.toLocaleUpperCase()} display min={14} max={44} className="h-full flex-1" />
          <span className={cx("pebble-b grid h-10 w-10 shrink-0 place-items-center font-display text-2xl leading-none", TEAM_BG[game.turnTeam])}>
            {game.clue.count}
          </span>
        </motion.span>
      ) : (
        <span className="grid h-10 place-items-center text-balance font-semibold leading-tight sm:h-12 sm:text-lg">
          {eventText(game, t, words) ?? t("cn.firstClue", { Les: words(game.turnTeam).Les })}
        </span>
      )}
      <span className="flex items-center justify-center gap-x-2.5 whitespace-nowrap text-xs leading-tight sm:text-sm short:!text-xs">
        {tries && <span className="font-semibold">{tries}</span>}
        {n > 0 && <span className="underline underline-offset-2">{t("cn.clues", { n })}</span>}
      </span>
    </button>
  );
}

function eventText(game: CodenamesView, t: ReturnType<typeof useT>, words: ReturnType<typeof useTeamWords>) {
  const e = game.last;
  if (!e) return null;
  if (e.type !== "reveal") return t(`cn.ev.${e.type}`, { Les: words(e.team).Les });
  const word = game.words[e.index];
  if (e.color === e.team) return t("cn.ev.good", { word });
  if (e.color === "red" || e.color === "blue") return t("cn.ev.gift", { word, des: words(e.color).des });
  return t("cn.ev.neutral", { word });
}

function ClueLog({ game }: { game: CodenamesView }) {
  return (
    <ol className="flex flex-col">
      {[...(game.clueLog ?? [])].reverse().map((c, i) => (
        <li key={i} className="flex min-h-12 items-center gap-3 border-b border-line py-1.5 last:border-0">
          <TeamName team={c.team} />
          <span className="min-w-0 flex-1 break-words text-lg font-bold uppercase leading-tight">{c.word}</span>
          <span className="font-display text-2xl leading-none">{c.count}</span>
        </li>
      ))}
    </ol>
  );
}

function TeamName({ team }: { team: CodenamesTeam }) {
  return <TeamTag team={team}>{useTeamWords()(team).name}</TeamTag>;
}

/* ── The 25 words ───────────────────────────────────────────────────────── */

function Grid({
  game,
  players,
  onTap,
}: {
  game: CodenamesView;
  players: Players;
  /** Set when the viewer may propose a word. */
  onTap?: (index: number) => void;
}) {
  const { ref, width, height } = useSize<HTMLDivElement>();
  const gap = width < 480 ? 4 : 10;
  const slotW = (width - gap * 4) / 5;
  const slotH = (height - gap * 5) / 5;
  const w = Math.floor(Math.min(slotW, slotH * 2.1));
  const h = Math.floor(Math.min(slotH, slotW * 1.25));
  return (
    <div ref={ref} className="relative w-full flex-1">
      {w > 0 && h > 0 && (
        <div className="absolute inset-0 grid grid-cols-[repeat(5,auto)] place-content-center" style={{ gap }}>
          {game.words.map((word, i) => (
            <WordCard key={i} game={game} players={players} index={i} word={word} style={{ width: w, height: h }} onTap={onTap} />
          ))}
        </div>
      )}
    </div>
  );
}

/** What a colour looks like. Always a fill AND a mark. */
const FILL: Record<CodenamesCardColor, string> = {
  red: "bg-team-red text-night",
  blue: "bg-team-blue text-night",
  neutral: "bg-ink/20 text-ink",
  assassin: "bg-ink text-night",
};

function Mark({ color, size }: { color: CodenamesCardColor; size: number }) {
  if (color === "red" || color === "blue") return <TeamMark team={color} size={size} />;
  if (color === "assassin") return <span style={{ fontSize: size * 1.15, lineHeight: 1 }}>💀</span>;
  return <span className=" bg-current" style={{ width: size * 1.3, height: Math.max(2, size / 5) }} />;
}

function WordCard({
  game,
  players,
  index,
  word,
  style,
  onTap,
}: {
  game: CodenamesView;
  players: Players;
  index: number;
  word: string;
  style: { width: number; height: number };
  onTap?: (index: number) => void;
}) {
  const t = useT();
  const shown = game.revealed[index];
  const secret = shown ? null : game.key[index];
  const color = shown ?? secret;
  const mine = game.youVote === index;
  const voters = (game.votes[index] ?? []).filter((id) => players[id]);
  const live = !!onTap && !shown;
  const band = Math.max(14, Math.round(style.height * 0.24));
  const justFlipped = game.last?.type === "reveal" && game.last.index === index;

  return (
    <motion.button
      type="button"
      disabled={!live}
      aria-pressed={live ? mine : undefined}
      aria-label={color ? `${word}, ${t(`cn.card.${color}`)}` : word}
      onClick={() => onTap?.(index)}
      whileTap={live ? { scale: 0.95 } : undefined}
      animate={{ y: mine ? -3 : 0 }}
      className="relative disabled:cursor-default"
      style={{ ...style, perspective: 500 }}
    >
      <motion.span
        key={shown ? "up" : "down"}
        initial={shown && justFlipped ? { rotateY: 90 } : false}
        animate={{ rotateY: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className={cx(
          "flex h-full w-full flex-col overflow-hidden rounded-card",
          // Hidden = a white piece you could pick up. Flipped = flat, full colour.
          shown ? FILL[shown] : "piece",
          mine && "outline-3 outline-hot"
        )}
      >
        <span className="block min-h-0 flex-1 px-0.5 sm:px-1.5">
          <FitText text={word} min={12} max={Math.min(32, Math.max(14, Math.round(style.width * 0.21)))} />
        </span>
        {color && (
          <span className={cx("grid shrink-0 place-items-center", secret && FILL[secret])} style={{ height: band }}>
            <Mark color={color} size={Math.min(22, band - 5)} />
          </span>
        )}
      </motion.span>
      {voters.length > 0 && (
        <span className="absolute -bottom-1.5 -right-1 z-10 flex -space-x-1.5">
          {voters.slice(0, 3).map((id) => (
            <motion.span key={id} initial={{ scale: 0 }} animate={{ scale: 1 }}>
              <Avatar spirit={players[id].avatar} color={players[id].color} size={22} />
            </motion.span>
          ))}
        </span>
      )}
    </motion.button>
  );
}

/* ── Your move ──────────────────────────────────────────────────────────── */

function GiveClue({ game }: { game: CodenamesView }) {
  const t = useT();
  const gameAction = useStore((s) => s.gameAction);
  const [word, setWord] = useState("");
  const [count, setCount] = useState(1);
  const [refused, setRefused] = useState("");
  const clean = word.trim();
  const send = () => {
    if (!clean) return;
    setRefused(clean);
    gameAction({ type: "clue", word: clean, count });
  };
  const error = game.clueError && refused === clean ? t(`cn.err.${game.clueError}`, { word: clean.toLocaleUpperCase() }) : null;

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      {count === 0 && <p className="text-center text-sm font-medium leading-tight">{t("cn.zero")}</p>}
      <div className="flex gap-2">
        <TextField
          value={word}
          onChange={(e) => setWord(e.target.value)}
          maxLength={30}
          placeholder={t("cn.clueWord")}
          aria-label={t("cn.clueWord")}
          autoComplete="off"
          autoCapitalize="characters"
          enterKeyHint="send"
          className="flex-1 font-semibold"
        />
        <div role="group" aria-label={t("cn.clueCount")} className="flex shrink-0 items-center rounded-control bg-paper">
          <IconButton icon="minus" label={t("cn.less")} disabled={count <= 0} onClick={() => setCount(count - 1)} />
          <span aria-live="polite" className="w-6 text-center font-display text-2xl leading-none">{count}</span>
          <IconButton icon="plus" label={t("cn.more")} disabled={count >= 9} onClick={() => setCount(count + 1)} />
        </div>
      </div>
      {error ? (
        <p role="alert" className="grid min-h-12 place-items-center rounded-control bg-bad px-3 py-1 text-center font-semibold leading-tight text-night">{error}</p>
      ) : (
        <Button type="submit" full disabled={!clean}>
          {clean ? t("cn.submitClue", { word: clean.toLocaleUpperCase(), n: count }) : t("cn.writeClue")}
        </Button>
      )}
    </form>
  );
}

function Guess({ game }: { game: CodenamesView }) {
  const t = useT();
  const gameAction = useStore((s) => s.gameAction);
  const [stopping, setStopping] = useState(false);
  const pick = game.youVote;
  useEffect(() => setStopping(false), [pick]);

  if (stopping)
    return (
      <Row note={t("cn.stopSure")}>
        <Button variant="secondary" className="flex-1" onClick={() => setStopping(false)}>{t("cn.goOn")}</Button>
        <Button className="flex-1" onClick={() => gameAction({ type: "endTurn" })}>{t("cn.stopYes")}</Button>
      </Row>
    );
  return (
    <Row>
      <Button variant="secondary" className="shrink-0" onClick={() => setStopping(true)}>{t("cn.stop")}</Button>
      <Button className="min-w-0 flex-1" disabled={pick == null} onClick={() => pick != null && gameAction({ type: "guess", index: pick })}>
        {pick != null ? t("cn.flip", { word: game.words[pick] }) : t("cn.pickWord")}
      </Button>
    </Row>
  );
}

function Row({ note, children }: { note?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {note && <p className="w-full text-center font-semibold leading-tight">{note}</p>}
      {children}
    </div>
  );
}

/** A turn that drags on can be passed by the other team or the host. */
function SkipTurn({ room, game, acting }: { room: RoomState; game: CodenamesView; acting: boolean }) {
  const t = useT();
  const des = useTeamWords()(game.turnTeam).des;
  const youId = useStore((s) => s.youId);
  const gameAction = useStore((s) => s.gameAction);
  const now = useClock(500);
  if (!game.skipAt || !game.youTeam) return null;
  const left = game.skipAt - now;
  const mayskip = game.youTeam !== game.turnTeam || room.hostId === youId;

  if (left > 0)
    return game.youTeam !== game.turnTeam ? (
      <p className="text-center text-sm leading-tight">{t("cn.skipIn", { des, time: clock(left) })}</p>
    ) : null;
  if (acting || !mayskip) return <p className="text-center text-sm font-semibold leading-tight">{t("cn.hurry")}</p>;
  return <Button full onClick={() => gameAction({ type: "skip" })}>{t("cn.skip", { des })}</Button>;
}

/* ── The end ────────────────────────────────────────────────────────────── */

function Over({ room, game, players }: { room: RoomState; game: CodenamesView; players: Players }) {
  const t = useT();
  const words = useTeamWords();
  const [board, setBoard] = useState(false);
  const win = game.winner;
  const last = game.last;
  useEffect(() => playSound(game.endReason === "assassin" ? "explode" : "win"), []);

  const ranks: Rank[] = !win
    ? []
    : [win, otherTeam(win)].flatMap((team) =>
        game.members
          .filter((m) => m.team === team && players[m.id])
          .map((m) => ({
            player: players[m.id],
            rank: team === win ? 1 : 2,
            detail: t(`cn.role.${m.role}`),
            score: <TeamName team={team} />,
          }))
      );

  return (
    <Results
      room={room}
      title={!win ? t("cn.over") : win === game.youTeam ? t("cn.youWin") : t("cn.teamWins", { Les: words(win).Les })}
      subtitle={
        win && game.endReason
          ? t(`cn.end.${game.endReason}`, {
              Les: words(otherTeam(win)).Les,
              les: words(otherTeam(win)).les,
              word: last?.type === "reveal" ? game.words[last.index] : "",
            })
          : undefined
      }
      ranks={ranks}
    >
      <Button variant="secondary" full onClick={() => setBoard(true)}>{t("cn.seeBoard")}</Button>
      <Sheet open={board} onClose={() => setBoard(false)} title={t("cn.board")} wide>
        <div className="-mx-2 flex h-[min(60dvh,28rem)] rounded-control bg-table px-2">
          <Grid game={game} players={players} />
        </div>
      </Sheet>
    </Results>
  );
}
