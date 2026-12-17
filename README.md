# FunLobby

**A real-time multiplayer game hub for playing with friends.**

FunLobby is a browser-based multiplayer gaming project. Players can create a private room, share a room code, and play together in real time. The project currently contains a multiplayer Tic Tac Toe game and is being developed toward a unified platform that can host multiple independent games.

<p align="center">
  <a href="https://fun-lobby.vercel.app">Live Website</a>
  ·
  <a href="https://github.com/tarun2806/FunLobby">GitHub Repository</a>
</p>

---

## Project Status

| Area | Status |
|---|---|
| Tic Tac Toe | Existing game |
| Private room creation and joining | Implemented |
| Real-time gameplay | Implemented with Socket.IO |
| Reconnection support | Present in the current implementation; requires continued multiplayer testing |
| Unified multi-game library | Planned |
| UNO | Planned |
| Persistent player accounts and match history | Not implemented |
| Automated test suite | Not currently configured |

> **Important:** The repository currently implements Tic Tac Toe. UNO, a generalized game registry, matchmaking, persistent accounts, and the broader multi-game platform are roadmap items—not existing features.

## Features

### Current application

- Create a private Tic Tac Toe room.
- Join a room using a six-character room code.
- Play against another player in real time.
- Server-side board and turn handling.
- Win and draw detection.
- Rematch requests.
- Room and player connection events.
- Responsive, dark-themed interface.

### Technology

| Layer | Technology |
|---|---|
| Runtime | Node.js |
| HTTP server | Express 5 |
| Real-time communication | Socket.IO 4 |
| Frontend | HTML5, CSS3, vanilla JavaScript |
| Room state | In-memory server-side data |
| Package manager | npm |

The application uses a deliberately lightweight stack. A framework, database, or distributed cache should only be introduced when a concrete product or scaling requirement justifies it.

## Getting Started

### Prerequisites

- Node.js (use a currently supported LTS release)
- npm

### Installation

1. Clone the repository:

   ~~~bash
   git clone https://github.com/tarun2806/FunLobby.git
   cd FunLobby
   ~~~

2. Install dependencies:

   ~~~bash
   npm install
   ~~~

3. Start the server:

   ~~~bash
   npm start
   ~~~

4. Open the application:

   ~~~text
   http://localhost:3000
   ~~~

For development, run:

~~~bash
npm run dev
~~~

The current development script starts the same Node.js server; automatic file watching is not configured.

## How to Play

1. Open FunLobby in a browser.
2. Enter a display name.
3. Select **Create Game** to create a room.
4. Share the displayed room code with a friend.
5. Your friend enters the code and selects **Join**.
6. Play Tic Tac Toe together.

Both players should connect to the same running backend instance. Opening two browser tabs against separate backend instances will not share in-memory room state.

## Current Architecture

The current repository is intentionally small:

~~~text
FunLobby/
├── public/
│   ├── index.html       # Game screens and page markup
│   ├── script.js        # Browser state, UI and Socket.IO client events
│   └── style.css        # Visual styling and responsive rules
├── server.js            # Express server, Socket.IO handlers and game logic
├── package.json
├── package-lock.json
├── .gitignore
└── README.md
~~~

Express serves the static frontend from the public directory. Socket.IO handles real-time room and game communication. The server currently stores active rooms in process memory.

## Planned Multi-Game Architecture

The long-term product direction is one platform with a shared multiplayer foundation and isolated game implementations.

~~~text
FunLobby/
├── docs/
│   ├── architecture/
│   ├── games/
│   ├── security/
│   └── deployment/
│
├── public/
│   ├── assets/
│   ├── styles/
│   │   ├── shared/
│   │   └── games/
│   │       ├── tic-tac-toe/
│   │       └── uno/
│   └── scripts/
│       ├── platform/
│       └── games/
│           ├── tic-tac-toe/
│           └── uno/
│
├── src/
│   ├── app/
│   ├── config/
│   ├── core/
│   ├── middleware/
│   ├── realtime/
│   └── modules/
│       ├── identity/
│       ├── players/
│       ├── lobby/
│       ├── rooms/
│       ├── matchmaking/
│       └── games/
│           ├── registry/
│           ├── shared/
│           ├── tic-tac-toe/
│           └── uno/
│
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── multiplayer/
│   └── e2e/
│
├── scripts/
├── package.json
└── README.md
~~~

This is a **target architecture**, not a description of the current checked-in folder tree. The structure should be introduced incrementally and only where real code belongs.

### Platform responsibilities

Shared platform modules should own:

- Player identity and session recovery.
- Lobby and game discovery.
- Room creation, joining, membership and lifecycle.
- Invitations and room codes.
- Socket authentication and common event transport.
- Shared validation, logging and error handling.

### Game module responsibilities

Each game should own its own:

- Rules and move validation.
- Game state and configuration.
- Turn progression.
- Result and scoring logic.
- Player-specific state projection.
- Frontend interface and game-specific events.
- Unit, integration and multiplayer tests.

A future game should integrate through a documented game contract and registry. It should not need to rewrite room management or the common Socket.IO infrastructure.

### Planned games

| Game | Status |
|---|---|
| Tic Tac Toe | Existing |
| UNO | Planned |
| Ludo | Future consideration |
| Chess | Future consideration |
| Checkers | Future consideration |
| Connect Four | Future consideration |
| Snake | Future consideration |

Game names and feature ideas are roadmap intentions, not release commitments.

## Engineering Principles

1. **Server-authoritative gameplay:** The server validates moves and owns the canonical game state.
2. **Game isolation:** One game's rules and state must not leak into another game.
3. **Shared platform services:** Rooms, player sessions and real-time transport should be reusable.
4. **Small, understandable modules:** Avoid premature abstraction and unnecessary infrastructure.
5. **Testable rules:** Game engines should be testable independently from Socket.IO and the browser.
6. **Privacy by design:** Games with hidden information, such as UNO, must send each player only the state they are allowed to see.
7. **Incremental migration:** Preserve working behaviour while moving from the current compact implementation toward the target architecture.

## Deployment Notes

The live website is listed at:

- https://fun-lobby.vercel.app

The current application is an Express server with Socket.IO and in-memory room state. A production deployment must provide a persistent Node.js process and reliable WebSocket support for the backend. A static or serverless frontend deployment alone does not host the multiplayer server.

For the current in-memory implementation:

- All players in a room must connect to the same backend process.
- Restarting the backend clears active rooms.
- Multiple backend instances do not automatically share room state.
- Durable rooms, cross-instance coordination and match history require a future persistence design.

Configure production environment variables and allowed origins for the actual hosting environment. Do not use unrestricted cross-origin access in a production deployment.

## Development and Quality

The current package scripts are:

~~~bash
npm start
npm run dev
~~~

There is no test script or automated test suite configured in the current package manifest. Add tests as the platform is modularized, beginning with isolated game-rule tests, then room and Socket.IO integration tests, and finally browser-based multiplayer tests.

Before opening a release, verify:

- Two independent clients can create and join a room.
- Both clients receive consistent game updates.
- Invalid and out-of-turn moves are rejected by the server.
- Disconnect and reconnect behaviour is reliable.
- Leaving a room does not leave stale memberships.
- A completed game can be rematched safely.
- Hidden game information is never broadcast to unauthorized players.

## Contributing

1. Create a feature branch from the latest main branch.
2. Keep changes focused and document architectural decisions.
3. Preserve existing game behaviour unless a change is intentional and tested.
4. Add or update tests for changed business rules.
5. Run the available checks before opening a pull request.
6. Include a clear summary, test evidence and known limitations in the pull request.

Suggested branch naming:

- feat/game-library
- feat/uno-engine
- fix/room-lifecycle
- docs/architecture

## Roadmap

### Foundation
- [ ] Document and stabilize room lifecycle.
- [ ] Establish stable player identity and reconnection.
- [ ] Define common real-time event contracts.
- [ ] Add automated tests for the existing Tic Tac Toe game.

### Multi-game platform
- [ ] Introduce the shared game registry and engine contract.
- [ ] Migrate Tic Tac Toe into an isolated game module.
- [ ] Build a unified game library and room entry flow.

### UNO
- [ ] Implement and test the UNO rules engine.
- [ ] Add player-specific state projection for private hands.
- [ ] Build the multiplayer UNO interface.
- [ ] Test complete rounds, penalties, reconnects and edge cases.

### Future platform capabilities
- [ ] Decide whether player accounts and persistent profiles are needed.
- [ ] Add match history and leaderboards if required.
- [ ] Evaluate persistence and multi-instance scaling based on actual usage.
- [ ] Add more games through independent modules.

## License

No open-source license is currently declared in the repository. Unless a license is added, the project remains subject to the default copyright protections; do not assume that reuse or redistribution is permitted.
