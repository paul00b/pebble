# 🪨 Pebble

A free, beautiful website to play party minigames online with friends. Spin up a
room, share the 4-letter code, and drop straight into a game together - no app,
no signup.

> 13 games, a live multiplayer lobby and a bilingual UI (French / English).
> The list of games and the architecture are in [`CLAUDE.md`](./CLAUDE.md), the
> build log is in [`plan.md`](./plan.md).

## Stack

- **Client** - React + TypeScript + Vite, Tailwind v4, Framer Motion, Zustand
- **Server** - Node + Socket.IO, authoritative in-memory rooms
- **Shared** - one TypeScript package of types + the socket protocol, imported by
  both sides so the wire format can never drift

```
pebble/
├─ shared/    # types + socket event contracts (source of truth)
├─ server/    # authoritative Socket.IO game server
└─ client/    # React web app (design system + lobby)
```

## Run it locally

Requires Node 20+.

```bash
npm install      # installs client + server workspaces
npm run dev      # starts BOTH the server (:3001) and client (:5173)
```

Then open **http://localhost:5173**.

To try multiplayer on one machine: open the app, click **Create a room**, copy the
invite, and paste it into a second browser window (or an incognito window, or
your phone on the same network).

### Run them separately

```bash
npm run dev:server   # Socket.IO server on :3001
npm run dev:client   # Vite dev server on :5173
```

## Configuration

| Variable | Where | Default | Purpose |
|---|---|---|---|
| `PORT` | server | `3001` | Server listen port |
| `CLIENT_ORIGIN` | server | `*` | CORS origin (set to your domain in prod) |
| `VITE_SERVER_URL` | client | `http://localhost:3001` (dev) | Socket server URL |

## What works today

- Create a room, share the 4-letter code or the `/r/CODE` link, play on phone,
  tablet or computer
- 13 games: Bomb Party, Petit Bac, 6 Qui Prend, Codenames, Skyjo, Gartic,
  Devine 9, Spyfall, Complots, Château Combo, Love Letter, Uno, Exploding Kittens
- Rules one tap away, in the lobby and during the game, with the host's settings
- Votes, chat, a shared whiteboard, kick, host migration
- Refresh or lose the network and you keep your seat; late joiners watch until
  the next game; idle players don't block the table
- French and English interface, plus a separate language for the words of each room

## Tests

The server must be running (`npm run dev`) for the socket tests.

```bash
npm run typecheck     # type-check client + server
npm run test:engine   # deterministic engine logic (no server needed)
npm run test:lobby    # live: create/join/chat/start
npm run test:games    # live: full rounds of several games
npm run test:lifecycle # live: refresh, disconnects, kick, spectators
npm run test:visual   # real browsers at 6 screen sizes, with screenshots
```

## Next

More games build on the `GameEngine` abstraction (`plan.md §6`) - each is one
server engine + one client view. Deployment to your VPS is `plan.md §9`.
