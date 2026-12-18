<div align="center">

# FunLobby

**Open-Access Real-Time Multiplayer & AI Gaming Platform**

Play **12 classic & modern multiplayer games** in instant private rooms or Party Lobbies — zero login, zero signup, real-time Socket.IO sync, smart AI bots, and room-scoped WebRTC voice chat.

[![CI](https://github.com/tarun2806/FunLobby/actions/workflows/ci.yml/badge.svg)](https://github.com/tarun2806/FunLobby/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A518-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-4.8-010101?logo=socket.io&logoColor=white)](https://socket.io/)

[Live App](https://fun-lobby.vercel.app) · [Report Issue](https://github.com/tarun2806/FunLobby/issues)

</div>

---

## 12 Playable Games

| Game | Players | AI Bots | Core Mechanics & Rules |
| :--- | :--- | :--- | :--- |
| **Tic Tac Toe** | 2 | Easy / Medium / Hard | 3×3 duel, SVG win line, session history, rematch |
| **UNO** | 2–6 | Easy / Medium / Hard (Multi-bot) | 108-card deck, Skip, Reverse (2p acts as Skip), Draw 2, Wild, Wild Draw 4, UNO catch penalty, 500-pt match |
| **Connect 4** | 2 | Easy / Medium / Hard | 6×7 gravity grid, column hover & landing preview, win-line highlight, draw detection |
| **Word Duel** | 2–4 | Easy / Medium / Hard (Multi-bot) | 4×4 letter grid, 76k+ Trie dictionary, `2L`/`2W` multipliers, duplicate-word cancellation, 5 rounds |
| **Speed Chess** | 2 | Easy / Medium / Hard | Full FIDE rules, Blitz clocks (`1+0`, `3+0`, `3+2`, `5+0`), castling, en passant, promotion, stalemate & insufficient material |
| **Quiz Battle** | 2–8 | Easy / Medium / Hard (Multi-bot) | Category voting, 60+ questions, read-lock anti-cheat, speed bonus, streak & round multipliers |
| **Ludo** | 2–4 | Easy / Medium / Hard (Multi-bot) | 15×15 track, safe zones, stacked doubles, captures, three-sixes forfeit, exact home entry |
| **Draw & Guess** | 3–8 | Friends Only | Normalized canvas sync, touch & mouse drawing, progressive hints, Levenshtein close-guess alerts |
| **Werewolf** | 5–12 | Easy / Medium / Hard (Multi-bot) | Night priority queue, Werewolves, Seer, Doctor, Bodyguard, Witch, Hunter, Jester, private role isolation |
| **Battleship** | 2 | Easy / Medium / Hard | 10×10 fleet deployment (`noTouchRule` support), fog-of-war radar, sunk-ship tracking |
| **Checkers** | 2 | Easy / Medium / Hard | American Draughts, mandatory captures, multi-jump chains, King promotion, 40-move draw rule |
| **8-Ball Pool** | 2 | Easy / Medium / Hard | 3D/2D arena, 8-substep rigid-body physics, cue English spin, solids & stripes, WPA/BCA foul & 8-ball rules |

---

## Platform Features

- **Open-Access Guest Identity**: Instant play with guest display names, avatars, and ephemeral room-scoped session tokens (`sessionStorage` recovery) — no accounts or OAuth.
- **Party Lobby & Leader Controls**: Create a game-neutral Party Lobby, switch between compatible games (`select-game`), trigger a **Ready Check** (`ready-check`), and return the squad **Back to Lobby** (`return-to-lobby`) without disconnecting. Host migrates automatically if the leader leaves or expires.
- **AI Bot Opponents**: Play solo or fill multi-player lobbies against **Easy**, **Medium**, and **Hard** bots that read only public/authorized player state and follow server-authoritative move validation.
- **Room-Scoped WebRTC Voice Chat**: Opt-in peer-to-peer audio mesh with mute/deafen, speaking activity detection (VAD), configurable STUN/TURN (`STUN_URL`, `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL`), and automatic cleanup on disconnect or room close.
- **Selective 3D & Lifecycle Safety**: Lazy-loaded Three.js WebGL stage for **8-Ball Pool** with full renderer/geometry/material disposal (`disposeAll`) on navigation, paired with crisp responsive 2D/SVG interfaces for board, card, and party games.

---

## Architecture & Project Structure

```text
├── server.js                  # Entry point & graceful shutdown
├── src/
│   ├── app/                   # Express 5 app, security headers, CORS
│   ├── config/                # Environment, CORS checker, game config
│   ├── controllers/           # HTTP route handlers (/health, /api/games, /api/rooms/:code)
│   ├── core/                  # Constants, logger, rate-limiter, payload validation
│   ├── modules/
│   │   ├── bots/              # Bot factory, registry, scheduler, difficulty policies
│   │   ├── games/             # 12 server-authoritative game engines + game-registry
│   │   ├── identity/          # Ephemeral guest session service
│   │   └── rooms/             # Room lifecycle, TTL expiry, host migration, grace timers
│   └── realtime/              # Socket.IO gateway & handlers (room, player, game, voice)
├── public/
│   ├── index.html             # Single-page shell (Home, Lobby, Game Arena)
│   ├── games/<game>/          # Co-located per-game CSS & ES module UI controllers
│   ├── scripts/               # Core lifecycle, 3D stage, Socket.IO & WebRTC services
│   └── styles/                # Obsidian Gaming Universe design tokens & shared styles
├── scripts/
│   └── build-static.js        # Copies vendor bundles (Socket.IO, Three.js) & writes config.js
├── tests/
│   ├── unit/                  # Engine, bot, room, lifecycle, and security unit tests
│   ├── multiplayer/           # Socket.IO integration tests for all 12 games + voice + APIs
│   └── e2e/                   # Playwright browser automation across desktop & mobile
├── vercel.json                # Static frontend deployment config
└── render.yaml                # Node.js backend deployment config
```

---

## Getting Started

```bash
git clone https://github.com/tarun2806/FunLobby.git
cd FunLobby
npm install
npm run build:static
npm start
```

Open `http://localhost:3000` in two or more browser tabs, or switch to **Play with Bots** for instant solo matches.

### Environment Variables

See [`.env.example`](.env.example) for all options:
- `PORT` (default `3000`), `NODE_ENV`, `TRUST_PROXY`
- `ALLOWED_ORIGINS` (comma-separated frontend origins for production CORS)
- `PUBLIC_SOCKET_URL` (injected into `public/config.js` by `npm run build:static` for split frontend/backend hosting)
- `WAITING_ROOM_TTL_MS`, `RECONNECT_GRACE_MS`, `MAX_SOCKET_BUFFER_BYTES`
- `STUN_URL`, `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL`

---

## Testing & CI

All checks run automatically in [`.github/workflows/ci.yml`](.github/workflows/ci.yml) on push and pull requests to `main`:

| Command | Scope |
| :--- | :--- |
| `npm run check` | Node syntax validation across server, handlers, core, bots, and all 12 engines |
| `npm run build:static` | Copies Socket.IO & Three.js vendor bundles and generates `public/config.js` |
| `npm run test:unit` | Unit tests for game registry, rooms, lifecycle, bots, security, and all 12 game engines |
| `npm run test:multiplayer` | Socket.IO integration tests for all 12 games, HTTP APIs, and WebRTC voice signaling |
| `npm test` | Runs both `test:unit` and `test:multiplayer` (127 tests) |
| `npm run test:e2e` | Playwright headless Chromium suite across desktop (`1440px`/`1280px`) and mobile (`390px`/`360px`) |
