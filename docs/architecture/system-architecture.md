# FunLobby System Architecture

FunLobby is a **modular monolith** built on Node.js, Express 5, and Socket.IO 4 with an ES-module vanilla JavaScript frontend.

## Architectural Layers

1. **Bootstrap & Transport (`server.js`, `src/server.js`, `src/app/app.js`, `src/realtime/`)**
   - `server.js` boots `createAppServer()` from `src/server.js` and manages `SIGINT`/`SIGTERM` graceful shutdown.
   - `src/app/app.js` configures HTTP security headers, CORS, `/health`, `/api/games`, `/api/rooms/:code`, `/config.js`, and static asset serving.
   - `src/realtime/socket.gateway.js` delegates incoming Socket.IO events to focused handlers: `room.handler.js`, `player.handler.js`, and `game.handler.js`.
2. **Platform Core (`src/modules/identity/`, `src/modules/rooms/`, `src/modules/lobby/`, `src/modules/invitations/`)**
   - `session.service.js`: Server-issued `playerId` + SHA-256-hashed `sessionToken`s, socket bindings, and multi-tab superseding.
   - `room.repository.js`: `Map`-backed room storage & collision-checked 6-character code generation.
   - `room.manager.js`: Game-agnostic room lifecycle (`WAITING`, `READY`, `PLAYING`, `FINISHED`, `RESTART_PENDING`, `CLOSED`), configurable player limits, ready/start flow, `instanceId` + `disconnectEpoch` timer guards, and rematch voting.
   - `lobby.service.js` & `invitation.service.js`: Game library metadata and room invitation validation.
3. **Game Registry & Isolated Game Modules (`src/modules/games/`)**
   - `game-registry/game.registry.js` & `game.interface.js`: Contract enforcement and dynamic lookup.
   - `tic-tac-toe/` & `uno/`: Self-contained game engines owning only their own rules, state, validation, and player-safe public projections (`getPublicState`).
4. **Frontend (`public/`)**
   - Shared platform shell (`scripts/main.js`, `scripts/state/store.js`, `scripts/services/socket.service.js`, `scripts/pages/home.page.js`, `scripts/pages/lobby.page.js`).
   - Isolated game views (`scripts/games/tic-tac-toe/tic-tac-toe.ui.js`, `scripts/games/uno/uno.ui.js`).

## In-Memory Persistence & Scaling Limitations

- Room and session state live in process memory (`Map`).
- All players in a room must connect to the same Node.js process.
- Process restarts clear active rooms and sessions.
- Horizontal scaling requires a future Redis adapter (`@socket.io/redis-adapter`) and externalized room/session repository implementations.
