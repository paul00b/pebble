# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Pebble - a no-signup web app to play party minigames with friends over a shared room code. Server-authoritative Node + Socket.IO backend holding ephemeral in-memory rooms; React + Vite client. See `plan.md` for the product plan and `plan.md §13` for the living build-status log.

## Games

13 games ship today. Each is registered in `server/src/games/registry.ts` (`ENGINES`, keyed by `GameId` from `shared/src/types.ts`), with metadata (emoji, player range) in the `GAMES` array of `shared/src/types.ts`; the display name and duration are i18n keys (`game.<id>.name`, `game.<id>.duration`). Per-game files follow a fixed naming convention: engine `server/src/games/<id>.ts`, view `client/src/games/<Name>.tsx`, strings `client/src/lib/i18n/<id>.ts`, rules `client/src/rules/<id>.ts`, engine test `scripts/<id>-test.ts`.

| Game | `id` | Players | Length | Rules in one breath | Notes |
|---|---|---|---|---|---|
| 💣 Bomb Party | `bombparty` | 2–16 | 5–10 min | A bomb passes around; on your turn type any valid dictionary word containing the shown syllable before the fuse blows. Fail → lose a life; last alive wins. | ~307k EN / ~433k FR word `Set`s in `dictionary.ts`; server owns the fuse via `tick()`. Content language per room. |
| ✏️ Petit Bac | `petitbac` | 2–12 | 8–15 min | A random letter + a list of categories; race to fill one answer per category starting with that letter, then answers are revealed and scored. | Categories localized by room content language; round deadline via `tick()`. |
| 🐂 6 Qui Prend | `sixquiprend` | 2–10 | 10–20 min | Each turn everyone secretly picks a card; revealed low→high, each joins the row ending just below it; lay the 6th in a row and you take the row's bull-head 🐂 penalties. Fewest bull heads wins. | Hidden hands → `playerView`. One round or up to a `scoreTarget`. |
| 🕵️ Codenames | `codenames` | 4–8 | 15–25 min | Two teams; each spymaster sees the secret key and gives one-word + number clues so teammates guess their own agents without hitting the assassin. | Spymaster key is secret → `playerView`. |
| 🃏 Skyjo | `skyjo` | 2–8 | 10–15 min | Face-down 3×4 grid, flip 2 to start; draw or take the discard to swap/flip; a column of three matching cards clears; reveal your grid to end the round (doubled if you weren't lowest). Lowest total wins. | Hidden grids → `playerView`. |
| 🎨 Gartic | `gartic` | 2–12 | 10–20 min | One player draws the secret word while everyone else races to guess it in chat; points for speed, then the turn rotates. | Strokes ride the dedicated `draw:op`/`draw:sync` side-channel, not `room:state`. |
| 🎯 Devine 9 | `devine9` | 2–12 | 10–15 min | Two teams, a theme with nine valid answers to shout out — but never say the hidden bomb word. | — |
| 🔎 Spyfall | `spyfall` | 3–10 | 6–10 min | Everyone shares a secret location except the spy; question and bluff to expose the spy (or, as the spy, guess the place). | Per-player role/location → `playerView`; timed round. |
| 🎭 Complots | `complots` | 3–6 | 10–15 min | Coup-style. Two hidden role cards (Duke/Assassin/Captain/Contessa) + coins; claim any role's action (bluffing allowed), others may call "Liar!" or block with a counter-claim; lose both influences = out; last standing wins. | Hidden roles → `playerView`; timed challenge window via `tick()`. |
| 🏰 Château Combo | `chateau` | 2–5 | 15–25 min | Build a 3×3 tableau from two markets gated by the Messenger pawn; each card fires an instant effect on placement and scores end-game combos (blasons, adjacency, purses, positions). Most points wins. | All public (one shared view). Floating x/y tableau, six blason families, per-deck discounts, messenger-switch cards — see `shared/src/chateauCards.ts`. |
| 💌 Love Letter | `loveletter` | 2–6 | 10–20 min | Hold one secret card; each turn draw a second and play one, resolving its effect (Guard accuses, Baron duels, Prince discards, King trades…); last standing or highest card when the deck empties wins the round; first to the token target wins the match. | Hidden hands → `playerView`. |
| 🎴 Uno | `uno` | 2–10 | 10–20 min | Match color/number, play action cards (skip/reverse/+2/wild/+4), stack draws, and shout Uno at one card. Empty your hand to score opponents' remaining card points; first past the target wins. | Hidden hands → `playerView`. |
| 🐱 Exploding Kittens | `exploding` | 2–5 | 10–15 min | Play cards then draw to end your turn; draw an Exploding Kitten and you're out unless you Defuse it (then secretly reinsert it). Attack/Skip/Favor/Shuffle/See-the-Future/Cat-combos bend the game, and almost anything can be Noped. Last player standing wins. | Hidden hands → `playerView`; tick-driven Nope window, favor-give and kitten-insert deadlines. |

When adding a game, follow the 5-step checklist under **The GameEngine abstraction** below.

## Commands

```bash
npm install          # installs both workspaces (client + server)
npm run dev          # runs server (:3001) AND client (:5173) together via concurrently
npm run dev:server   # server only (tsx watch)
npm run dev:client   # client only (vite)
npm run build        # production build of the client (Vite); server runs from source via tsx
npm run start        # run the server from source (tsx, no build step)
npm run typecheck    # tsc --noEmit on BOTH server and client tsconfigs
```

Tests:
```bash
npm run test:engine  # deterministic engine logic, NO server needed (tsx scripts)
npm run test:lobby   # live socket e2e: create/join/chat/start - server must be running
npm run test:games   # live socket e2e: full Bomb Party + Petit Bac + 6 Qui Prend rounds
npm run test:lifecycle  # live socket e2e: refresh, disconnects, kick, spectators, host migration
npm run test:visual  # real browsers at 6 screen sizes play each game; screenshots + layout report
```

- **Run a single engine test suite directly:** `npx tsx scripts/skyjo-test.ts` (each game has its own `scripts/<game>-test.ts`).
- `test:engine` is the fast inner loop - pure reducer logic, no network. `test:lobby`/`test:games`/`test:visual` need `npm run dev` running first; `test:lifecycle` starts its own server.
- `node scripts/visual.mjs uno skyjo` tests only those games (`home` = landing + lobby). Env: `BASE`, `OUT`, `STEPS`, `LOCALE_UI`. It also reports text under 4.5:1 contrast. Look at the screenshots, not only at the report.
- There is **no lint step** and **no compiled build for the server** - it runs straight from TypeScript source via `tsx` in dev and prod.

## Architecture

The whole platform is built around one idea: **the server is the single source of truth, and each game is a pluggable engine.**

### Three workspaces, one shared protocol
- `shared/src/` - the **single source of truth for the wire format**. Domain types (`types.ts`), per-game view/action types (`games.ts`), and the typed Socket.IO event contracts (`protocol.ts`). Both sides import these so client and server can never disagree.
- `server/src/` - authoritative Socket.IO server. In-memory rooms, game engines, dictionaries.
- `client/src/` - React app: design system, lobby flow, and one view component per game.

**Import quirk that matters:** `shared` is *not* a built package. The **server** imports it by relative path with `.js` extensions (`../../shared/src/index.js`) - required because the server is ESM (`"type": "module"`) run through `tsx`. The **client** imports it via the `@shared` alias (configured in `vite.config.ts` and `client/tsconfig.json`). When adding shared types, keep both import styles working.

### Server-authoritative flow
1. Client emits an *intent* (`game:action`, `room:start`, etc.) - never mutates game state itself.
2. `server/src/index.ts` is a thin socket-event router; all logic lives in `RoomManager` (`server/src/rooms.ts`).
3. `RoomManager` validates, mutates the room's authoritative state, bumps `version`, and calls `touch()` → the `onChange` listener re-broadcasts the snapshot.
4. Clients render exactly the broadcast `RoomState`. The Zustand store (`client/src/lib/store.ts`) just stuffs every `room:state` into state; views are pure functions of it.

A single shared `setInterval` (200ms tick in `index.ts`) drives **all** active games' time-based state (bomb fuse, round deadlines) via `engine.tick()`. Clients only *animate* timers - the server owns the clock. Deadlines are sent as epoch-ms so clients can render rings/bars locally.

### The GameEngine abstraction (how to add a game)
Every game implements `GameEngine<State>` in `server/src/games/engine.ts`: `init`, `view`, `isOver`, `action`, `tick`, `onLeave`. The room is game-agnostic - it routes validated actions into the active engine and broadcasts `engine.view(state)`. Adding a game is mechanical:

1. **Shared** (`shared/src/`): add the id to `GameId` (`types.ts`), add a `GAMES` metadata entry (min/max players, emoji), and add the game's `View` + `Action` types to `games.ts` (union them into `GameView`/`GameAction`).
2. **Server**: write `server/src/games/<game>.ts` implementing `GameEngine`, then register it in `server/src/games/registry.ts` (`ENGINES` map, keyed by `GameId`).
3. **Client**: write `client/src/games/<Game>.tsx` and wire it into the `room.game?.kind === "..."` dispatch in `client/src/games/GamePlay.tsx`.
4. **i18n + rules**: add `client/src/lib/i18n/<id>.ts` (EN + FR), `game.<id>.name/.duration` in `i18n/core.ts`, an 11x11 rune in `RUNES` (`client/src/pixel/stone.ts`), and the rules sheet `client/src/rules/<id>.ts` registered in `rules/index.ts`. Rules must describe what the engine really does: change both together.
5. **Test**: add `scripts/<game>-test.ts` and append it to the `test:engine` script in root `package.json`.

### Hidden-information games (per-player views)
Most games broadcast one snapshot to the whole room. Games with secret state (card hands in Skyjo/6 Qui Prend, the spymaster key in Codenames) implement the optional `playerView(state, playerId)`. When present, `RoomManager.hasPrivateViews()` is true and `index.ts` sends each socket its own tailored snapshot instead of a single room broadcast. Never put secret state in `view()`.

### Gartic's drawing side-channel
Drawing strokes are high-frequency and must **not** ride the heavy room snapshot. They travel on dedicated `draw:op` / `draw:sync` / `draw:request` Socket.IO events (defined in `protocol.ts`, relayed in `index.ts`, backed by the optional `drawOps()`/`applyDrawOp()` engine methods). This is the pattern for any future real-time stream that shouldn't bloat `room:state`.

### Player lifecycle
- Identity is a client-persisted `sessionId` (in `localStorage`, see `client/src/lib/session.ts`). Rejoining with the same `sessionId` reclaims the seat - this is how refresh/reconnect works.
- `player.id` is public; the `sessionId` is a secret known only to its owner and the server. Never put it in a snapshot.
- Disconnect holds the seat for a grace window before removal (90 s in the lobby, 180 s in a game, see `TIMING` in `rooms.ts`, all overridable by env); a turn that belongs to an absent or idle player is played for them so nobody waits forever. Someone who joins mid-game watches as a spectator until the next game. The client auto-rejoins `activeCode` on socket reconnect (`wireSocket` in `store.ts`).
- Host migration is automatic: if the host leaves, the earliest-joined remaining player becomes host.

## Conventions

- **Two languages, two axes.** The *UI* language (EN/FR) is a client-side `locale` toggle driving `client/src/lib/i18n/` (`core.ts` + one file per game, `translate`/`useT`). The *game-content* language (`Language = "fr" | "en"`) is a per-room setting controlling Bomb Party's dictionary and Petit Bac's categories - passed into `engine.init()`. Don't conflate them. Server-originated notices send i18n **keys** (`room:notice`), which the client localizes.
- Engines must be **pure-ish reducers**: mutate the passed state, return `true` if anything changed (so `RoomManager` knows whether to re-broadcast). No I/O, no sockets inside an engine.
- The Bomb Party dictionary (`server/src/games/dictionary.ts`) loads ~307k EN / ~433k FR words from the compressed lists in `server/data/` into accent-insensitive `Set`s. The lists are built by `server/data/build.mjs`, sources and licences are in `server/data/README.md`. To accept one more word, add it to `extra-words.ts`.
- **Design system "la nuit"** (`client/src/index.css`). Dark pixel art, nine colours: `--c0..c5` go from night to bone, `--c6..c8` are the ember. One rule: **cold is scenery, warm (`hot`) is what matters** (your turn, the one main action, danger). Square pixels only: no blur, soft gradient or rounded corner. Printed cards use `.piece` (bone) or `.print` (black ink on a `--hue-*`); inside them the text tokens flip to dark. Never put light text on a hue. Four palettes (Encre by default, Lac, Mousse, Os) in `client/src/pixel/palette.ts`: use the variables, never a hex colour. Tailwind v4 is configured in CSS (no `tailwind.config.js`).
- **Pixel engine** (`client/src/pixel/`). `Surface` = a buffer of palette indices, `Stage` = an animated surface (30 fps, sleeps off screen, still with reduced motion). Scenes: `title` (home), `camp` (lobby, results), `bomb` (Bomb Party), `table` (the lit ground behind every screen), `sparks` (in front). Scenes are decoration: what a player must read is DOM.
- **Light** (`components/Ambiance.tsx`, mounted once). A game lights the ground without importing anything: `data-light` on what matters now (`"soft"` for less, `"--hue-green"` for a coloured light), `outline-3 outline-hot` on a selected card, and `playSound()`, which also gives its flash. `.rim`, `.sheen` and `.glow` are the lights on surfaces.
- **Avatars are pebble spirits**, not emojis: 16 ids in `SPIRITS` (`shared/src/types.ts`), drawn by `client/src/pixel/spirits.ts`, shown with `<Avatar spirit color>`. `toSpirit()` converts anything older.
- **Fonts** are built: `client/src/assets/build-font.py` (text) and `build-emoji.py` (every emoji of the code, redrawn in pixels). Run `build-emoji.py` again after using a new emoji, or it shows as a system emoji. Text sizes are multiples of the font's grid: use the `text-*` scale.
- **Sound** (`client/src/lib/sound.ts`) is synthesised, no audio files. Volume and music (0 to 10) and the palette are per device, in the settings sheet.
- **Game screens never scroll as a page.** `GameShell` fills the visible height (keyboard included, see `lib/viewport.ts`), and each view is built from `client/src/games/kit.tsx`: `StatusBar` (whose turn, what to do), `PlayerStrip`, the board, then the hand/actions at the bottom (`Hand`, `Results`, `HostAction`, `useSize`, `useLastSeconds`, `useMedia` live there too). The `short:` variant targets landscape phones and an open keyboard. Touch targets are at least 44px.
- **Turns without a timer** are wrapped by `withTurnClock` (`server/src/games/turnClock.ts`): 90 s by default, then the server plays a harmless legal move. **Multi-round matches** (6 Qui Prend, Skyjo) use `match.ts` and the `scoreTarget` setting (0 = one round).
- **Clocks**: compare deadlines with `serverNow()` / `useClock()` from `lib/useClock.ts`, never with `Date.now()`: phones are often off by several seconds.
- Animations are Framer Motion; keep them GPU-only (`transform`/`opacity`) and respect `prefers-reduced-motion`.

## Config

| Variable | Side | Default | Purpose |
|---|---|---|---|
| `PORT` | server | `3001` | Listen port |
| `CLIENT_ORIGIN` | server | `*` | CORS origin (set to your domain in prod) |
| `VITE_SERVER_URL` | client | `http://localhost:3001` | Socket server URL |

Health check: `GET /health` returns `{ ok, rooms, players, playing }`. `playing` is the number of games in progress: check it before redeploying.

## Deployment

Production runs as a **single Docker container**: the server also serves the built client
(`client/dist`) from the same origin, so API + WebSocket + site share one hostname. The
client auto-targets `window.location.origin` in prod (no `VITE_SERVER_URL` needed). See
`Dockerfile`, `docker-compose.yml`, and `DEPLOY.md`.

Live instance: **https://pebble.paulbr.fr** - a CasaOS home server behind a *locally
configured* Cloudflare tunnel (`cloudflared` as a host systemd service, ingress in
`/etc/cloudflared/config.yml` routing `pebble.paulbr.fr → http://127.0.0.1:3001`).

**Updating the live server is manual** (no auto-deploy/CI). On the box, the `pebble-update`
shell alias runs:

```bash
cd ~/pebble && git pull && docker compose up -d --build
```

A rebuild restarts the container, and room state is **in-memory** - redeploying drops every
in-progress game. Deploy when nobody's mid-party.
