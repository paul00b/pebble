// ── Public, client-facing projections of in-progress games ─────────────────
// The server owns the full authoritative state; these are the trimmed views it
// broadcasts. Clients render exactly what's here and send back GameActions.

import type { ChateauDeck } from "./chateauCards";
import type { MatchInfo } from "./settings";

export type Language = "fr" | "en";

/* ── Bomb Party ──────────────────────────────────────────────────────────── */

/** Why a word was refused, so the player knows what to change.
 *  - `short`: under BOMB_MIN_WORD_LENGTH letters
 *  - `syllable`: doesn't contain the syllable
 *  - `used`: somebody already played it this game
 *  - `otherLanguage`: a real word, but in the language the room isn't playing in
 *  - `unknown`: not in the dictionary */
export type BombRejectReason = "short" | "syllable" | "used" | "otherLanguage" | "unknown";

/** One player's numbers, for the results screen. */
export interface BombPartyStats {
  /** Accepted words. */
  words: number;
  /** Their longest accepted word, as typed ("" if none). */
  longest: string;
  /** Quickest accepted answer in ms, null if none. */
  fastestMs: number | null;
  /** Bombs that blew up in their hands. */
  explosions: number;
}

export interface BombPartyView {
  kind: "bombparty";
  language: Language;
  /** The syllable the current player must include in a real word. */
  prompt: string;
  /** Turn order (player ids), still-alive players only. */
  order: string[];
  /** Whose turn it is. */
  current: string;
  /** Live, in-progress text from the current player (for spectator tension). */
  typed: string;
  /** Epoch ms when the bomb explodes. */
  deadline: number;
  /** Epoch ms when the current fuse started (lets clients draw a ring %). */
  fuseStart: number;
  /** Remaining lives per player id. */
  lives: Record<string, number>;
  /** Lives every player started with (for heart rows). */
  startLives: number;
  /** Hard cap on lives (heart row length; bonus lives can grow up to here). */
  maxLives: number;
  /** Bonus-alphabet letters each player has banked so far (normalized a–z). */
  alphabet: Record<string, string>;
  /** Each player's most recently accepted word + the syllable it matched -
   *  floated above their avatar for a moment. */
  recent: Record<
    string,
    { word: string; syllable: string; match?: [number, number]; at: number }
  >;
  /** Last thing that happened, for feedback + animation cues. */
  lastEvent?: {
    type: "valid" | "invalid" | "used" | "explode";
    playerId: string;
    word?: string;
    /** On "invalid" and "used": why the word was refused. */
    reason?: BombRejectReason;
    /** The syllable in play: matched, missed, or blown up on. */
    syllable?: string;
    /** On "valid": where the syllable sits in `word`, as [start, end) - exact even
     *  across accents, ligatures, hyphens and apostrophes. */
    match?: [number, number];
    /** True when this valid word completed the alphabet → a life was gained. */
    bonus?: boolean;
    at: number;
  };
  /** Bomb number (increments each explosion). */
  round: number;
  /** Knocked-out players, first out first (`order` only lists who's still in). */
  eliminated: string[];
  /** The last syllable that blew somebody up, revealed once it's out of play
   *  (never while a player can still use the hint): everyday words that would
   *  have worked. Show it for a few seconds whenever `at` changes. */
  missed?: { playerId: string; syllable: string; examples: string[]; at: number };
  /** How many explosions the current syllable has already caused (0 = fresh). */
  syllableAge: number;
  over: boolean;
  winnerId?: string | null;
  /** Per player id, only sent once the game is over. */
  stats?: Record<string, BombPartyStats>;
}

export type BombPartyAction =
  | { type: "type"; value: string }
  | { type: "submit"; word: string };

/* ── Petit Bac ───────────────────────────────────────────────────────────── */

export type PetitBacStage = "writing" | "review" | "reveal" | "done";

export interface PetitBacCell {
  playerId: string;
  answer: string;
  points: number;
  valid: boolean;
  unique: boolean;
}

/** One answer being checked during the vote-based review stage. */
export interface PetitBacReviewCell {
  playerId: string;
  answer: string;
  /** False when the answer doesn't start with the round's letter (a leading
   *  article is ignored). Refused from the start, unless a majority saves it. */
  letterOk: boolean;
  /** Counted right now? The default verdict, or its opposite once
   *  `votesNeeded` players contest it. */
  valid: boolean;
  /** What it would score if the vote closed now: 2 unique, 1 shared, 0 refused. */
  points: number;
  /** Who contests the default verdict. The same answer written by several players
   *  is judged once: they share these votes. */
  voterIds: string[];
  /** Same for every player who wrote the same answer. Empty when blank. */
  key: string;
}

export interface PetitBacView {
  kind: "petitbac";
  stage: PetitBacStage;
  letter: string;
  categories: string[];
  round: number;
  totalRounds: number;
  /** Deadline of the current stage (epoch ms): writing, one review category, or
   *  the reveal (which then moves on by itself). */
  deadline: number;
  /** Full length (ms) of the current timed stage - for animating the timer. */
  duration?: number;
  /** Earliest epoch-ms at which a player may Stop / lock in (the host-set
   *  minimum write time). Before this, the "I'm done" button is disabled. */
  canStopAt: number;
  /** How many boxes each player has filled, while writing. */
  filled: Record<string, number>;
  /** Player id who slammed "Stop!", if any. */
  stoppedBy?: string | null;
  /** The viewer's own answers as saved on the server. Personalized. Use it to
   *  refill the form after a refresh or reconnect. */
  yourAnswers?: string[];
  /** Players who tapped "ready" on the current review category / reveal. Once
   *  everyone is in, the game moves on without waiting for the timer. */
  readyIds?: string[];
  /** During "review": the single category being checked + everyone's answer.
   *  `votesNeeded` is how many votes overturn a verdict (majority of the others). */
  review?: {
    index: number;
    total: number;
    category: string;
    cells: PetitBacReviewCell[];
    votesNeeded: number;
  };
  /** Reveal grid: reveal[categoryIndex] = rows of cells. */
  reveal?: PetitBacCell[][];
  /** Points scored this round, per player id. */
  roundScores?: Record<string, number>;
  /** Cumulative score per player id. */
  scores: Record<string, number>;
  over: boolean;
}

export type PetitBacAction =
  /** Lock in answers (Stop / everyone-done) - also marks the player finished. */
  | { type: "submit"; answers: string[] }
  /** Live sync of in-progress answers (so partials are saved if someone Stops). */
  | { type: "draft"; answers: string[] }
  | { type: "stop" }
  /** Contest (or stop contesting) the verdict on that player's answer: strike a
   *  counted one, save a refused one. Current category only. */
  | { type: "toggle"; category: number; playerId: string }
  /** "I'm done here" during review or reveal - all ready skips the timer. */
  | { type: "ready" }
  | { type: "next" };

/* ── 6 Qui Prend (6 nimmt!) ──────────────────────────────────────────────── */

/** Penalty "bull heads" on a card (1–104). Shared by server scoring + client. */
export function bullHeads(card: number): number {
  if (card === 55) return 7;
  if (card % 11 === 0) return 5;
  if (card % 10 === 0) return 3;
  if (card % 5 === 0) return 2;
  return 1;
}

export interface SixPlayerPublic {
  id: string;
  bulls: number;
  handCount: number;
  hasChosen: boolean;
}

/** One card's placement during a turn's resolution, for display. */
export interface SixTurnEntry {
  playerId: string;
  card: number;
  rowIndex: number;
  /** True if the player had to take the row (gaining its bulls). */
  tookRow: boolean;
  gained: number;
}

export interface SixQuiPrendView {
  kind: "sixquiprend";
  phase: "choosing" | "takeRow" | "done";
  /** The four rows on the table (each 1–5 cards). */
  rows: number[][];
  turn: number;
  totalTurns: number;
  players: SixPlayerPublic[];
  /** The viewer's own hand (sorted) - personalized per player. */
  hand: number[];
  /** Whether the viewer has locked a card this turn. */
  youChose: boolean;
  /** The viewer's tentatively chosen card this turn (null until they pick). */
  youChoseCard?: number | null;
  /** During "takeRow": the player who must pick a row to take. */
  pendingPlayerId?: string | null;
  /** During "takeRow": the card that is too low for every row. */
  pendingCard?: number | null;
  /** Every card revealed this turn, ascending (kept until the next reveal). */
  turnCards?: { playerId: string; card: number }[];
  /** Epoch ms after which the server plays for whoever is still missing. Null
   *  while no countdown runs. */
  deadline?: number | null;
  /** Full length (ms) of that countdown. */
  duration?: number;
  /** Summary of the most recently resolved turn. */
  lastTurn?: SixTurnEntry[];
  /** Snapshot of the rows at the START of the last resolution - lets the client
   *  forward-replay each placement in `lastTurn` as an animation (scoops destroy
   *  the pre-scoop row content, so it can't be reconstructed from `rows` alone). */
  lastStartRows?: number[][];
  /** Rounds and running totals. Between two rounds: `phase` is "done", `over` false. */
  match: MatchInfo;
  over: boolean;
  winnerId?: string | null;
  /** Every player tied for first (one entry when there is no tie). */
  winnerIds?: string[];
}

export type SixQuiPrendAction =
  | { type: "choose"; card: number }
  | { type: "unchoose" }
  | { type: "takeRow"; rowIndex: number };

/* ── Codenames ───────────────────────────────────────────────────────────── */

export type CodenamesTeam = "red" | "blue";
export type CodenamesCardColor = "red" | "blue" | "neutral" | "assassin";
export type CodenamesRole = "spymaster" | "operative";
export type CodenamesPhase = "setup" | "clue" | "guess" | "over";

export interface CodenamesMember {
  id: string;
  team: CodenamesTeam | null;
  role: CodenamesRole;
}

export interface CodenamesView {
  kind: "codenames";
  phase: CodenamesPhase;
  /** The 25 code words. */
  words: string[];
  /** Revealed color per cell, or null if still face-down. */
  revealed: (CodenamesCardColor | null)[];
  /** Full key - populated only for spymasters (else all null). Personalized. */
  key: (CodenamesCardColor | null)[];
  members: CodenamesMember[];
  turnTeam: CodenamesTeam;
  clue: { word: string; count: number } | null;
  /** Guesses the current team has left this turn. */
  guessesLeft: number;
  /** Cards each team still needs to find. */
  remaining: { red: number; blue: number };
  /** Viewer's own assignment. */
  youTeam: CodenamesTeam | null;
  youRole: CodenamesRole;
  /** Player ids who voted for each card this turn (current team's operatives). */
  votes: string[][];
  /** Card index the viewer is currently voting for, or null. */
  youVote: number | null;
  winner: CodenamesTeam | null;
  /** Reason the game ended, for display. "forfeit" = the other team no longer
   *  has a spymaster and an operative. */
  endReason?: "swept" | "assassin" | "forfeit" | null;
  /** Every clue given so far, oldest first. */
  clueLog?: { team: CodenamesTeam; word: string; count: number }[];
  /** Only for the spymaster whose last clue was refused, and why. */
  clueError?: "empty" | "onBoard" | null;
  /** What just happened on the table, so every screen can say it. */
  last?: CodenamesEvent | null;
  /** Epoch ms from which the other team or the host may skip this turn
   *  (nobody has moved for a while). Null outside of a turn. */
  skipAt?: number | null;
}

export type CodenamesEvent =
  | { type: "reveal"; team: CodenamesTeam; index: number; color: CodenamesCardColor; by: string }
  | { type: "stop" | "skip"; team: CodenamesTeam; by: string };

export type CodenamesAction =
  | { type: "setTeam"; team: CodenamesTeam }
  | { type: "setRole"; role: CodenamesRole }
  | { type: "begin" }
  | { type: "clue"; word: string; count: number }
  | { type: "vote"; index: number }
  /** Flip a card. You must be voting for it. */
  | { type: "guess"; index: number }
  | { type: "endTurn" }
  /** Pass a stalled turn (other team or host, once `skipAt` is reached). */
  | { type: "skip" };

/* ── Skyjo ───────────────────────────────────────────────────────────────── */

/** A grid slot: null = cleared column, else face-down (value hidden) or up. */
export type SkyjoCell = null | { up: boolean; value: number | null };

export interface SkyjoPlayerPublic {
  id: string;
  grid: SkyjoCell[];
  /** Sum of currently face-up cards (live, visible score). */
  score: number;
  /** Whether this player's grid is fully revealed (round-ender). */
  complete: boolean;
}

export interface SkyjoView {
  kind: "skyjo";
  phase: "flip2" | "turn" | "done";
  players: SkyjoPlayerPublic[];
  currentId: string;
  /** Current player's sub-stage: pick a source, or resolve a drawn card. */
  stage: "await" | "resolveDraw";
  /** The drawn card awaiting placement (visible to all), or null. */
  held: number | null;
  discardTop: number | null;
  deckCount: number;
  closerId?: string | null;
  finalScores?: Record<string, number>;
  /** Rounds and running totals. Between two rounds: `phase` is "done", `over` false. */
  match: MatchInfo;
  over: boolean;
  winnerId?: string | null;
  /** Everyone tied on the lowest score (a shared win has several ids). */
  winnerIds?: string[];
  /** Epoch ms when the server plays for the absent current player (0 = none). */
  turnDeadline?: number;
  /** Players whose last turn was played by the server because they were away. */
  afkIds?: string[];
}

export type SkyjoAction =
  | { type: "flip"; index: number }
  | { type: "drawDeck" }
  | { type: "takeDiscard"; index: number }
  | { type: "keepReplace"; index: number }
  | { type: "discardFlip"; index: number };

/* ── Gartic (draw & guess) ───────────────────────────────────────────────── */

export type GarticPhase = "choosing" | "drawing" | "reveal" | "done";

export type GarticDifficulty = "easy" | "medium" | "hard";

/** A word the drawer may pick during the choosing phase. */
export interface GarticChoice {
  word: string;
  difficulty: GarticDifficulty;
}

export interface GarticPlayerScore {
  id: string;
  score: number;
  guessed: boolean;
  /** Points won this turn (guessing, or drawing). */
  gained: number;
  /** How long they took to find the word, in ms. */
  foundMs?: number;
}

export interface GarticMessage {
  id: string;
  playerId: string;
  name: string;
  text: string;
  /** True if this was a correct guess (text is hidden from others). */
  correct: boolean;
  /** True when the guess was nearly right. Only the guesser sees this flag. */
  close?: boolean;
}

export interface GarticView {
  kind: "gartic";
  phase: GarticPhase;
  drawerId: string;
  round: number;
  totalRounds: number;
  /** Deadline (epoch ms) for the current phase: choosing, drawing, or the reveal
   *  (which then moves on by itself). */
  deadline: number;
  /** Full length (ms) of the current timed phase - for animating the timer. */
  duration: number;
  /** Full word for the drawer, those who found it, and at the reveal. Otherwise a
   *  mask: "_" per letter, spaces/hyphens/apostrophes kept, plus the letters
   *  given away as hints when time runs low. */
  word: string;
  wordMasked: boolean;
  /** The drawer's two word options - populated only for the drawer while choosing. */
  choices: GarticChoice[];
  players: GarticPlayerScore[];
  messages: GarticMessage[];
  youAreDrawer: boolean;
  youGuessed: boolean;
  over: boolean;
  winnerId?: string | null;
  /** Every player tied for first (one entry when there is no tie). */
  winnerIds?: string[];
}

export type GarticAction =
  | { type: "choose"; index: number }
  | { type: "guess"; text: string }
  | { type: "next" };

/** Real-time drawing operation (normalized 0–1 coordinates). `w` is stroke
 *  width as a fraction of canvas width; `c` is the colour (eraser = background).
 *  `s` groups the ops of one gesture, so that undo removes a whole stroke. */
export type DrawOp =
  | { t: "line"; x0: number; y0: number; x1: number; y1: number; c: string; w: number; s?: number }
  | { t: "rect"; x0: number; y0: number; x1: number; y1: number; c: string; w: number; s?: number }
  | { t: "ellipse"; x0: number; y0: number; x1: number; y1: number; c: string; w: number; s?: number }
  | { t: "fill"; x: number; y: number; c: string; s?: number }
  | { t: "clear" };

/** Remove the last gesture: every trailing op with the same `s`, or one clear. */
export function undoDrawOp(ops: DrawOp[]): void {
  const last = ops.pop();
  if (!last || last.t === "clear" || last.s === undefined) return;
  for (let prev = ops.at(-1); prev && prev.t !== "clear" && prev.s === last.s; prev = ops.at(-1)) ops.pop();
}

/* ── Sandbox (shared physics playground) ─────────────────────────────────────
 * A side-channel relayed like DrawOp (not part of a game). Every client runs
 * its own local sim over its own lobby cards; we only broadcast spawns and
 * clears so the same shapes appear for everyone (positions drift per screen,
 * since each plays on its own card layout). */

export const SANDBOX_SHAPES = ["circle", "square", "flat", "triangle", "pentagon", "hexagon"] as const;
export type SandboxShape = (typeof SANDBOX_SHAPES)[number];

export type SandboxOp =
  /** A shape was dropped: shapeIdx, normalized x (0–1), colorIdx, angle (rad). */
  | { t: "spawn"; s: number; x: number; c: number; a: number }
  /** The board was wiped. */
  | { t: "clear" };

/* ── Devine 9 (guess 9) ──────────────────────────────────────────────────── */

export type Devine9Team = "red" | "blue";
export type Devine9Phase = "setup" | "play" | "reveal" | "over";

export interface Devine9Member {
  id: string;
  team: Devine9Team | null;
}

export interface Devine9View {
  kind: "devine9";
  phase: Devine9Phase;
  members: Devine9Member[];
  /** Team currently guessing aloud. The other team holds the card (checker). */
  activeTeam: Devine9Team;
  /** 1-based current turn / total turns to play. */
  turn: number;
  totalTurns: number;
  /** The theme prompt - shown to the checker team (play) and everyone (reveal). */
  prompt: string | null;
  /** The 9 answers - only revealed to the checker (play) or everyone (reveal). */
  answers: string[] | null;
  /** The bomb word - same visibility as `answers`. */
  bomb: string | null;
  /** Which of the 9 answers have been ticked (aligned to `answers`). */
  found: boolean[];
  foundCount: number;
  /** Whether the bomb word has been said. */
  bombHit: boolean;
  /** The theme for everyone, once it has been read aloud (timer launched).
   *  Unlike `prompt`, the guessing team gets it too. */
  spokenPrompt?: string | null;
  /** Has the checker launched the timer yet? */
  started: boolean;
  /** Before the timer starts: epoch ms from which the guessing team or the host
   *  may launch it too (the card holders are away). Null once started. */
  anyoneStartsAt?: number | null;
  /** Epoch ms when the turn ends (0 before the timer starts). During "reveal",
   *  when the game moves on by itself. */
  deadline: number;
  /** Configured turn length in seconds (for the timer ring). */
  turnSec: number;
  scores: Record<Devine9Team, number>;
  /** Points scored on the just-finished turn (shown on the reveal). */
  roundPoints: number | null;
  youTeam: Devine9Team | null;
  /** True when the viewer is on the team holding the card this turn. */
  youAreChecker: boolean;
  winner: Devine9Team | "tie" | null;
}

export type Devine9Action =
  | { type: "setTeam"; team: Devine9Team }
  | { type: "begin" }
  | { type: "start" }
  /** Tick an answer / the bomb. Send `on` (the state you want): several players
   *  hold the card, and two of them ticking the same answer must not undo it.
   *  Without `on`, it toggles. */
  | { type: "validate"; index: number; on?: boolean }
  | { type: "bomb"; on?: boolean }
  | { type: "next" };

/* ── Spyfall ─────────────────────────────────────────────────────────────── */

export type SpyfallPhase = "playing" | "voting" | "spyguess" | "over";

/** How the round ended:
 *  guess      - the spy guessed the location mid-round (spy wins)
 *  wrongGuess - the spy guessed wrong (crew wins)
 *  innocent   - the vote accused an innocent (spy wins)
 *  escaped    - the vote was inconclusive / tied (spy wins)
 *  caught     - the spy was voted out and missed the steal guess (crew wins)
 *  steal      - the spy was voted out but named the location (spy wins)
 *  left       - the spy left the game (crew wins) */
export type SpyfallReason =
  | "guess"
  | "wrongGuess"
  | "innocent"
  | "escaped"
  | "caught"
  | "steal"
  | "left";

export interface SpyfallView {
  kind: "spyfall";
  phase: SpyfallPhase;
  /** Players still in the round, in turn order. */
  order: string[];
  /** Whose turn it is to ask a question (purely a social cue). */
  askerId: string;
  /** Deadline (epoch ms) of the current timed phase. */
  deadline: number;
  /** Full length (ms) of the current timed phase - for animating the timer. */
  duration: number;
  /** Every possible location - common knowledge, the spy's guess menu. */
  locations: string[];
  youAreSpy: boolean;
  /** Your secret card. Null for the spy until the reveal. */
  location: string | null;
  role: string | null;
  /** Who called the emergency vote (null when the timer triggered it). */
  calledBy: string | null;
  /** The last emergency vote that accused nobody; the round went on. `at` is the
   *  epoch ms it was settled. */
  failedVote?: { by: string; why: "tie" | "noMajority" | "noVotes"; at: number } | null;
  /** Whether the viewer can still call a vote (one per player per round). */
  canCallVote: boolean;
  /** Player ids who have cast a vote (targets stay secret). */
  voted: string[];
  /** The viewer's current vote target, or null. */
  youVote: string | null;
  /** The spy, revealed once caught (spyguess) or at the end. */
  spyId: string | null;
  /** The player the vote landed on, if any. */
  accusedId: string | null;
  /** The spy's final location guess (shown at the end). */
  spyGuess: string | null;
  winner: "spy" | "crew" | null;
  reason: SpyfallReason | null;
  over: boolean;
}

export type SpyfallAction =
  /** Pass the question on: to `playerId` (the one who just answered), or to the
   *  next player in order when omitted. */
  | { type: "nextAsker"; playerId?: string }
  | { type: "callVote" }
  | { type: "vote"; playerId: string }
  | { type: "spyGuess"; index: number };

/* ── Complots (one-card Coup) ────────────────────────────────────────────── */

export type ComplotsRole = "duke" | "assassin" | "captain" | "contessa";

export type ComplotsActKind = "income" | "foreign" | "tax" | "steal" | "assassin" | "coup";

export type ComplotsPhase =
  | "action"
  | "react"
  | "blockReact"
  | "lose"
  | "resolve"
  | "over";

export interface ComplotsPlayerPublic {
  id: string;
  coins: number;
  /** Still in the game (holds at least one face-down influence). */
  alive: boolean;
  /** Face-down influence still held (0–2). */
  influence: number;
  /** Face-up lost influence, in the order they fell. */
  revealed: ComplotsRole[];
}

/** The declared action awaiting reactions - claims are public, cards are not. */
export interface ComplotsPending {
  act: ComplotsActKind;
  actorId: string;
  targetId: string | null;
  /** The role the actor claims for this action (tax/steal/assassin). */
  claim: ComplotsRole | null;
  /** Someone has declared a counter-claim block. */
  blockerId: string | null;
  blockRole: ComplotsRole | null;
  /** The claim survived a "liar!" call: only the target may still react (block). */
  proven?: boolean;
}

/** What just resolved - drives the dramatic splash + toasts client-side. */
export interface ComplotsEvent {
  type: "income" | "foreign" | "tax" | "steal" | "coup" | "assassinated" | "blocked" | "challenge";
  actorId: string;
  act: ComplotsActKind;
  targetId?: string | null;
  /** Challenge verification: who called liar, who was checked, what was shown. */
  challengerId?: string;
  challengedId?: string;
  claimed?: ComplotsRole;
  /** The proven card on a truthful challenge; null when the claim was a bluff. */
  shown?: ComplotsRole | null;
  truthful?: boolean;
  /** Influence lost as this resolved — each a face-up card and whether it was the last. */
  losses?: { id: string; card: ComplotsRole; eliminated: boolean }[];
  /** Whoever was fully knocked out (lost their last influence) this event. */
  eliminatedId?: string | null;
  /** Coins gained/stolen, for display. */
  amount?: number;
  blockerId?: string | null;
  blockRole?: ComplotsRole | null;
  at: number;
}

export interface ComplotsView {
  kind: "complots";
  phase: ComplotsPhase;
  players: ComplotsPlayerPublic[];
  /** Whose turn it is to act. */
  currentId: string;
  /** The viewer's hidden influence cards (empty once eliminated). */
  youCards: ComplotsRole[];
  deckCount: number;
  pending: ComplotsPending | null;
  /** Reaction-window / resolve-pause / lose-pick deadline (epoch ms; 0 when none). */
  deadline: number;
  duration: number;
  /** Players who have waved the pending action through. */
  passed: string[];
  /** What the viewer may do right now (server-computed eligibility). */
  youCanPass: boolean;
  youCanChallenge: boolean;
  youCanBlock: boolean;
  /** During the "lose" phase: the player who must reveal an influence. */
  losingId: string | null;
  /** True when the viewer is the one who must pick a card to lose. */
  youMustLose: boolean;
  /** With 10+ coins the current player must coup. */
  mustCoup: boolean;
  lastEvent: ComplotsEvent | null;
  /** The latest events, newest first, `lastEvent` included. */
  history: ComplotsEvent[];
  /** Knocked-out players, first out first. */
  out: string[];
  winnerId: string | null;
  over: boolean;
  /** Epoch ms when the server plays for the absent current player (0 = none). */
  turnDeadline?: number;
  /** Players whose last turn was played by the server because they were away. */
  afkIds?: string[];
}

export type ComplotsAction =
  | { type: "act"; act: ComplotsActKind; target?: string }
  | { type: "pass" }
  | { type: "block" }
  | { type: "challenge" }
  /** Choose which of your two influence cards to reveal when you must lose one. */
  | { type: "lose"; index: number };

/* ── Château Combo ───────────────────────────────────────────────────────── */

/** One placed card on a player's floating tableau. The tableau grows from the
 *  first card outward; its bounding box never exceeds 3×3. Coordinates are on an
 *  abstract plane (the first card is at 0,0) - the client crops to the box. */
export interface ChateauCell {
  /** Plane coordinates (first card at 0,0; x grows right, y grows down). */
  x: number;
  y: number;
  cardId: string | null;
  faceDown: boolean;
  /** Gold stored on this card's purse. */
  purse: number;
}

export interface ChateauPlayerPublic {
  id: string;
  gold: number;
  keys: number;
  /** Permanent purchase discounts, by deck scope. */
  discountCastle: number;
  discountVillage: number;
  /** Placed cards, in placement order. */
  cells: ChateauCell[];
  placed: number;
}

export interface ChateauPlayerScore {
  /** Points per placed card, aligned to `ChateauPlayerPublic.cells` order. */
  cells: number[];
  cardPts: number;
  keyPts: number;
  total: number;
}

export interface ChateauView {
  kind: "chateau";
  phase: "playing" | "over";
  players: ChateauPlayerPublic[];
  currentId: string;
  /** Which market row the Messenger sits on (the row you may buy from). */
  messenger: ChateauDeck;
  /** Card ids on display, 3 per deck (null = exhausted slot). */
  market: Record<ChateauDeck, (string | null)[]>;
  deckCounts: Record<ChateauDeck, number>;
  /** What the last purchase did, for toasts. */
  lastEvent: {
    playerId: string;
    cardId: string | null;
    x: number;
    y: number;
    gold: number;
    keys: number;
    at: number;
  } | null;
  /** What the last spent key did (cleared by the next purchase). */
  lastKey?: { playerId: string; kind: "messenger" | "refresh"; deck: ChateauDeck; at: number } | null;
  /** Populated once the game is over. */
  scores: Record<string, ChateauPlayerScore> | null;
  /** The score each player would get if the game stopped right now. */
  live?: Record<string, ChateauPlayerScore>;
  /** Everything the current player could take now, and what it would bring. */
  options?: ChateauOption[];
  winnerId: string | null;
  over: boolean;
  /** Epoch ms when the server plays for the absent current player (0 = none). */
  turnDeadline?: number;
  /** Players whose last turn was played by the server. */
  afkIds?: string[];
}

/** One way to take a card, with its exact outcome on every legal slot. */
export interface ChateauOption {
  /** Market slot of the open row. -1 = any card of the row, taken face-down. */
  index: number;
  cost: number;
  /** What the immediate effect gives you, whatever the slot. */
  gold: number;
  keys: number;
  /** `card` = points of the card there, `total` = change of your whole score. */
  spots: { x: number; y: number; card: number; total: number }[];
}

export type ChateauAction =
  /** Spend 1 key to move the Messenger to the other row. */
  | { type: "messenger" }
  /** Spend 1 key to replace the 3 cards of the active row. */
  | { type: "refresh" }
  /** Buy market card `index` from the active row and place it at plane (x,y);
   *  `faceDown` takes it as a free resource card (+6 gold, +2 keys) instead. */
  | { type: "buy"; index: number; x: number; y: number; faceDown?: boolean };

/* ── Love Letter (2019 edition, 21 cards, 2-6 players) ──────────────────── */

export type LoveLetterCard =
  | "spy"        // Espionne 0
  | "guard"      // Garde 1
  | "priest"     // Prêtre 2
  | "baron"      // Baron 3
  | "handmaid"   // Servante 4
  | "prince"     // Prince 5
  | "chancellor" // Chancelier 6
  | "king"       // Roi 7
  | "countess"   // Comtesse 8
  | "princess";  // Princesse 9

export const LL_VALUES: Record<LoveLetterCard, number> = {
  spy: 0, guard: 1, priest: 2, baron: 3, handmaid: 4,
  prince: 5, chancellor: 6, king: 7, countess: 8, princess: 9,
};

/** Copies of each card in the 21-card deck. */
export const LL_COUNTS: Record<LoveLetterCard, number> = {
  spy: 2, guard: 6, priest: 2, baron: 2, handmaid: 2,
  prince: 2, chancellor: 2, king: 1, countess: 1, princess: 1,
};

/** All cards by ascending value (the Guard's guess menu, minus the Guard). */
export const LL_CARD_ORDER: LoveLetterCard[] = [
  "spy", "guard", "priest", "baron", "handmaid",
  "prince", "chancellor", "king", "countess", "princess",
];

/** Favor tokens needed to win the match, by player count. */
export const LL_TOKENS_TO_WIN: Record<number, number> = { 2: 6, 3: 5, 4: 4, 5: 3, 6: 3 };

export interface LoveLetterPlayerPublic {
  id: string;
  tokens: number;
  /** Still in the current round. */
  alive: boolean;
  /** Protected by the Handmaid until their next turn. */
  shielded: boolean;
  handCount: number;
  /** Face-up pile, in play order (public information). */
  discards: LoveLetterCard[];
}

/** Public narration of the last play. */
export interface LoveLetterEvent {
  actor: string;
  card: LoveLetterCard;
  targetId?: string | null;
  guess?: LoveLetterCard | null;
  eliminatedId?: string | null;
  /** Baron duel ended even. */
  tie?: boolean;
  /** No legal target - the card fizzled. */
  noEffect?: boolean;
  at: number;
}

export interface LoveLetterRoundResult {
  winnerId: string | null;
  reason: "lastAlive" | "highest";
  /** Final hands of the players still in, revealed. */
  revealed: Record<string, LoveLetterCard>;
  /** Player who earned the Spy bonus token, if any. */
  spyBonusId: string | null;
}

export interface LoveLetterView {
  kind: "loveletter";
  phase: "turn" | "chancellor" | "roundEnd" | "over";
  players: LoveLetterPlayerPublic[];
  currentId: string;
  round: number;
  tokensToWin: number;
  deckCount: number;
  /** 2-player setup: three cards removed face-up (public). */
  faceUp: LoveLetterCard[];
  /** The viewer's hand (2 cards on their turn, 3 while resolving the Chancellor). */
  yourHand: LoveLetterCard[];
  /** Cards the viewer has legitimately seen (Priest/Baron/King), still current. */
  youKnow: Record<string, LoveLetterCard>;
  lastEvent: LoveLetterEvent | null;
  roundResult: LoveLetterRoundResult | null;
  winnerId: string | null;
  over: boolean;
  /** Epoch ms when the server plays for the absent current player, or deals the
   *  next round during `roundEnd` (0 = none). */
  turnDeadline?: number;
  /** Players whose last turn was played by the server because they were away. */
  afkIds?: string[];
}

export type LoveLetterAction =
  | { type: "play"; card: LoveLetterCard; target?: string; guess?: LoveLetterCard }
  /** Chancellor: which of the 3 cards to keep (the rest go under the deck). */
  | { type: "keep"; card: LoveLetterCard }
  /** Host advances to the next round after the reveal. */
  | { type: "next" };

/* ── Uno ─────────────────────────────────────────────────────────────────── */

export type UnoColor = "red" | "yellow" | "green" | "blue";
export const UNO_COLORS: UnoColor[] = ["red", "yellow", "green", "blue"];

/** Card kinds. `wild` / `wild4` are colorless until played. */
export type UnoCardKind = "num" | "skip" | "reverse" | "draw2" | "wild" | "wild4";

export interface UnoCard {
  /** Stable per-deck id (so the client can key/animate a specific card). */
  id: string;
  /** null for wilds while still in hand (a chosen color is reflected on the pile). */
  color: UnoColor | null;
  kind: UnoCardKind;
  /** 0–9 for `num`, else null. */
  value: number | null;
}

/** Point value of a card for end-of-round scoring. */
export function unoCardPoints(card: UnoCard): number {
  if (card.kind === "num") return card.value ?? 0;
  if (card.kind === "wild" || card.kind === "wild4") return 50;
  return 20; // skip / reverse / draw2
}

export interface UnoPlayerPublic {
  id: string;
  /** Cards left in hand (hands themselves are private). */
  count: number;
  /** Has declared "Uno!" while at one card. */
  saidUno: boolean;
  /** Cumulative match score (points scored by round winners). */
  score: number;
}

export interface UnoView {
  kind: "uno";
  /** play = normal turn; decideDrawn = current player just drew a playable card;
   *  roundOver = a hand was emptied (scoreboard); over = match finished. */
  phase: "play" | "decideDrawn" | "roundOver" | "over";
  players: UnoPlayerPublic[];
  /** Turn order (player ids), in seating order. */
  order: string[];
  /** The viewer's own hand (empty for the public/spectator view). */
  hand: UnoCard[];
  /** Ids of the viewer's cards that are legal to play right now (their turn). */
  playableIds: string[];
  currentId: string;
  /** 1 = clockwise through `order`, -1 = counter-clockwise. */
  dir: 1 | -1;
  /** Top of the discard pile (the card to match). */
  topCard: UnoCard | null;
  /** Active color to match (a wild sets this). */
  currentColor: UnoColor;
  /** Cards left in the draw pile. */
  drawCount: number;
  /** Accumulated +2/+4 the current player must eat (0 when none pending). */
  pendingDraw: number;
  /** The card the viewer just drew and may play, during `decideDrawn`. */
  drawnCardId: string | null;
  /** During `decideDrawn`: the host rule forces playing the drawn card. */
  mustPlayDrawn: boolean;
  /** Player ids the viewer may "catch" for not calling Uno. */
  catchable: string[];
  /** Last thing that happened, for feedback + animation cues. */
  lastEvent?: {
    type: "play" | "draw" | "skip" | "reverse" | "wild" | "uno" | "catch" | "stack";
    playerId: string;
    card?: UnoCard;
    /** Cards drawn (draw/eat/catch). */
    count?: number;
    at: number;
  };
  round: number;
  roundWinnerId?: string | null;
  /** Points scored on the just-finished round, by player id (roundOver only). */
  roundPoints?: Record<string, number>;
  scoreTarget: number;
  matchWinnerId?: string | null;
  over: boolean;
  /** Epoch ms when the server plays for the absent current player, or deals the
   *  next round during `roundOver` (0 = none). */
  turnDeadline?: number;
  /** Players whose last turn was played by the server because they were away. */
  afkIds?: string[];
}

export type UnoAction =
  /** Play a card; `color` is required for wilds. */
  | { type: "play"; cardId: string; color?: UnoColor }
  /** Draw from the pile (or eat the pending +2/+4 stack). */
  | { type: "draw" }
  /** During `decideDrawn`: decline to play the card just drawn. */
  | { type: "pass" }
  /** Declare "Uno!" (protects you from a catch when you reach one card). */
  | { type: "callUno" }
  /** Catch a player who reached one card without calling Uno. */
  | { type: "catch"; targetId: string }
  /** Start the next round (host) after a round's scoreboard. */
  | { type: "next" };

/* ── Exploding Kittens ───────────────────────────────────────────────────── */

export type ExplodingCard =
  | "ek"        // Exploding Kitten
  | "defuse"
  | "attack"
  | "skip"
  | "favor"
  | "shuffle"
  | "future"    // See the Future
  | "nope"
  // five interchangeable cat cards (no solo effect; combine to steal)
  | "tacocat"
  | "cattermelon"
  | "potatocat"
  | "beardcat"
  | "rainbowcat";

export type ExplodingPhase = "play" | "react" | "favor" | "insert" | "over";

export interface ExplodingPlayerPublic {
  id: string;
  handCount: number;
  alive: boolean;
  /** True once this player drew an Exploding Kitten with no Defuse. */
  exploded: boolean;
}

export interface ExplodingPending {
  /** The card play awaiting Nope resolution. */
  kind: "attack" | "skip" | "favor" | "shuffle" | "future" | "pair" | "triple";
  actorId: string;
  targetId: string | null;
  /** For a triple: the card type the actor demands. */
  named: ExplodingCard | null;
  /** Nopes stacked so far (odd = currently negated). */
  nopes: number;
}

export interface ExplodingEvent {
  type:
    | "play" | "noped" | "drew" | "defused" | "exploded"
    | "favorGiven" | "stole" | "shuffled" | "attacked" | "skipped" | "future";
  actorId: string;
  targetId?: string | null;
  card?: ExplodingCard | null;
  /** A card changed hands but which one is secret to you: ignore `card`, which
   *  only says that something moved. */
  hidden?: boolean;
  /** Generic count (e.g. turns forced by an Attack). */
  n?: number;
  at: number;
}

export interface ExplodingView {
  kind: "exploding";
  phase: ExplodingPhase;
  players: ExplodingPlayerPublic[];
  currentId: string;
  /** Turns the current player still owes (1 normally, more under Attack). */
  turnsLeft: number;
  deckCount: number;
  /** Top of the discard pile, for display. */
  discardTop: ExplodingCard | null;
  /** Your hand (per-player view only). */
  youHand: ExplodingCard[];
  pending: ExplodingPending | null;
  /** Reaction / sub-step countdown (epoch ms) and its full length. */
  deadline: number;
  duration: number;
  /** You may play a Nope right now. */
  youCanNope: boolean;
  /** You may wave the pending action through. True whether or not you hold a
   *  Nope, so the button never gives your hand away. */
  youCanPass?: boolean;
  /** Who has waved it through; once everyone has, it resolves without waiting. */
  passed?: string[];
  /** While a Favor is owed: who must give, and whether it's you. */
  favorGiverId: string | null;
  youMustGive: boolean;
  /** While an Exploding Kitten must be reinserted into the deck. */
  inserterId: string | null;
  youMustInsert: boolean;
  /** See-the-Future peek - present only in the peeker's own view (top first). */
  future: ExplodingCard[] | null;
  lastEvent: ExplodingEvent | null;
  winnerId: string | null;
  over: boolean;
  /** Epoch ms when the server draws for the absent current player (0 = none). */
  turnDeadline?: number;
  /** Players whose last turn was played by the server because they were away. */
  afkIds?: string[];
}

export type ExplodingAction =
  /** Play a card: a solo action card, or a `pair`/`triple` of matching cats. */
  | { type: "play"; card: ExplodingCard; combo?: "single" | "pair" | "triple"; target?: string; named?: ExplodingCard }
  /** Draw the top card to end your turn. */
  | { type: "draw" }
  /** Play a Nope during a reaction window. */
  | { type: "nope" }
  /** Let the pending action through (closes the window once everyone passed). */
  | { type: "pass" }
  /** Give a card to the favor-asker (favor phase). */
  | { type: "give"; index: number }
  /** Reinsert a defused Exploding Kitten at `index` from the top (insert phase). */
  | { type: "insert"; index: number };

/* ── Unions ──────────────────────────────────────────────────────────────── */

export type GameView =
  | BombPartyView
  | PetitBacView
  | SixQuiPrendView
  | CodenamesView
  | SkyjoView
  | GarticView
  | Devine9View
  | SpyfallView
  | ComplotsView
  | ChateauView
  | LoveLetterView
  | UnoView
  | ExplodingView;
export type GameAction =
  | BombPartyAction
  | PetitBacAction
  | SixQuiPrendAction
  | CodenamesAction
  | SkyjoAction
  | GarticAction
  | Devine9Action
  | SpyfallAction
  | ComplotsAction
  | ChateauAction
  | LoveLetterAction
  | UnoAction
  | ExplodingAction;
