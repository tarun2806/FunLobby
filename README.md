# FunLobby

**A real-time multiplayer gaming arena for playing live with friends.**

FunLobby is a full-stack multiplayer gaming platform built with Node.js, Express 5, Socket.IO 4, WebRTC, and vanilla ES modules. Players can open instant private rooms or Party Lobbies, switch games as Leader, run Ready Checks, talk over room-scoped voice chat, and play twelve live multiplayer games.

<p align="center">
  <a href="https://fun-lobby.vercel.app">Live Website</a>
  ·
  <a href="https://github.com/tarun2806/FunLobby">GitHub Repository</a>
</p>

---

## Live Games & Roadmap

| Game | Status | Players | Highlights |
| :--- | :--- | :--- | :--- |
| **Tic Tac Toe** | Live | 2 | 3×3 duel, SVG win line, session history, rematch |
| **UNO** | Live | 2–6 | Felt table, classic cards/backs, fanned hands, action cards, 500-pt match |
| **Connect 4** | Live | 2 | 6×7 Tactical Drop, hover preview, gravity animation, win detection |
| **Word Duel** | Live | 2–4 | 4×4 speed word duel, 76k+ Trie dictionary, duplicate-word cancellation, 5 rounds |
| **Speed Chess** | Live | 2 | 8×8 FIDE rules, Blitz clocks (`1+0`, `3+0`, `3+2`, `5+0`), castling, en passant, SAN log |
| **Quiz Battle** | Live | 2–8 | Category voting, read-lock anti-cheat, speed bonus, streak & round multipliers |
| **Ludo** | Live | 2–4 | 15×15 board, safe zones, stacked blocks, captures, three-sixes rule |
| **Draw & Guess** | Live | 3–8 | Normalized 16:9 canvas, progressive hints, close-guess alerts |
| **Battleship** | Live | 2 | 10×10 secret fleet deployment, fog-of-war radar, sunk ship tracking |
| **Werewolf / Mafia** | Live | 5–12 | Night priority queue, Seer, Doctor, Witch, Hunter, Jester, hold-to-reveal |
| **Checkers** | Live | 2 | Forced captures, multi-jump chains, King promotion, move log |
| **8-Ball Pool** | Live | 2 | 8-substep 2D rigid-body physics, cue spin (English), solids &amp; stripes, WPA rules |

---

## Platform Features

- **Party Lobby & Leader Controls**: Create a Party Lobby, switch between any compatible game (`select-game`), trigger a live **Ready Check** (`ready-check`), and return the squad from any active/finished game **Back to Lobby** (`return-to-lobby`) without disconnecting.
- **Room-Scoped WebRTC Voice Chat**: Opt-in peer-to-peer audio mesh with mute/unmute, deafen, speaking activity indicators, configurable STUN/TURN (`STUN_URL`, `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL`), and automatic cleanup on disconnect.
- **MVC + Per-Game Architecture**:
  - Backend: `src/routes/`, `src/controllers/`, `src/modules/games/<game>/`, `src/realtime/handlers/`
  - Frontend: `public/games/<game>/` (co-located CSS & UI modules), `public/scripts/`
- **Session Recovery & Reconnection**: In-memory room/session lifecycle with grace-period reconnection and `sessionStorage` recovery. *(Note: active rooms are stored in memory per backend instance.)*

---

## Getting Started

```bash
git clone https://github.com/tarun2806/FunLobby.git
cd FunLobby
npm install
npm run build:static
npm start
```

Open `http://localhost:3000` in two or more browser tabs.

---

## Testing & CI

| Command | Scope |
| :--- | :--- |
| `npm run check` | Node syntax checks across server, routes, controllers, handlers, and game engines |
| `npm run build:static` | Copies Socket.IO client & generates `public/config.js` |
| `npm run test:unit` | Unit tests for game registry, rooms, Tic Tac Toe, UNO, Connect 4, Word Duel, and Speed Chess |
| `npm run test:multiplayer` | Socket.IO integration tests for all 5 games, HTTP APIs, and WebRTC voice signaling |
| `npm run test:e2e` | Playwright headless Chromium tests across desktop and mobile viewports |
