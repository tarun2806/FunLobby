# FunLobby — Full System Architecture Audit

**Repository:** `https://github.com/tarun2806/FunLobby`  
**Branch / Commit Audited:** `main` (`0808fc4`)  
**Audit Mode:** Read-only evidence-based inspection (no application code modified)

---

## 1. Executive Architecture Summary

FunLobby is a single-process Node.js + Express 5 + Socket.IO 4 real-time multiplayer gaming platform serving a vanilla ES-module frontend (`public/`) and 12 server-authoritative game engines (`src/modules/games/*/`).

| Layer | Technology / Location | Key Responsibilities |
| :--- | :--- | :--- |
| **HTTP & Static Host** | `src/app/app.js`, `src/routes/api.routes.js`, `scripts/build-static.js` | Express 5 static serving, CSP/security headers, `/health`, `/api/games`, `/api/rooms/:code`, `/config.js` |
| **Real-Time Transport** | `src/realtime/socket.gateway.js`, `src/realtime/socket.events.js` | Socket.IO 4 gateway, IP/socket rate limiting, `safeHandler` payload guard, phase schedulers, bot hooks |
| **Handlers** | `src/realtime/handlers/{room,player,game,voice}.handler.js` | Room lifecycle, reconnects, move routing, rematch voting, WebRTC signaling relay |
| **Domain Managers** | `src/modules/rooms/room.manager.js`, `room.repository.js`, `src/modules/identity/session.service.js` | In-memory `Map` stores, SHA-256 session tokens, 6-char room codes, grace timers, score tracking |
| **Game Registry & Engines** | `src/modules/games/game-registry/`, `src/modules/games/*/*.engine.js` | 12 stateless/server-authoritative engines implementing `metadata`, `validateConfiguration`, `createInitialState`, `applyMove`/`submitMove`, `getPublicState` |
| **AI Bot Engine** | `src/modules/bots/{bot.manager,bot.policies,bot.validation}.js` + `*.bot.js` | Per-room bot turn scheduler, `inFlightKeys` version lock, 11 game policies (`draw-guess` unsupported) |
| **Frontend Core & Pages** | `public/scripts/main.js`, `core/game-lifecycle.js`, `pages/{home,lobby}.page.js`, `state/store.js` | Screen switching (`home` / `lobby` / `game`), `GameLifecycleManager`, Socket.IO client state |
| **Game UIs & Selective 3D** | `public/games/*/*.ui.js`, `public/scripts/3d/stage.js` | 12 game views; Three.js active on `eight-ball-pool`, detached stubs in `ludo`, `speed-chess`, `battleship` |
| **Voice Chat** | `public/scripts/services/voice.service.js`, `src/realtime/handlers/voice.handler.js` | Full-mesh WebRTC `RTCPeerConnection` audio + `AudioContext` VAD loop (`130ms`) |

---

## 2. End-to-End Architecture & Flow Diagrams

### 2.1 End-to-End System Pipeline
```mermaid
flowchart LR
  B[Browser DOM / Canvas / Three.js] --> UI[Game UI Module public/games/*/*.ui.js]
  UI --> S[Socket Service emitWithAck]
  S -->|Socket.IO| GW[socket.gateway.js safeHandler + RateLimiter]
  GW --> H[Handlers: room / player / game / voice]
  H --> RM[room.manager.js + session.service.js]
  RM --> GE[Game Engine *.engine.js]
  GE --> GS[room.gameState + version]
  GS --> SNAP[buildPlayerSnapshot + getPublicState]
  SNAP -->|room-updated / game-update / game-over| MAIN[public/scripts/main.js applySnapshot]
  MAIN --> LC[game-lifecycle.js]
  LC --> UI
```

### 2.2 Player Joining a Room
```mermaid
sequenceDiagram
  participant G as Guest Browser
  participant GW as room.handler.js
  participant RM as room.manager.js
  participant H as Host Browser
  G->>GW: join-room { roomCode, playerName, installationId }
  GW->>GW: checkRateLimit + isClientAlreadyActive + validatePlayerName
  GW->>RM: joinRoom({ roomCode, playerId, playerName })
  RM-->>GW: { room, guest, started }
  GW-->>G: join-success + room-joined + room-updated (or game-started)
  GW-->>H: player-joined + room-updated (or game-started)
```

### 2.3 Party Creation (Game-Neutral Room)
```mermaid
sequenceDiagram
  participant Host as Host Browser (home.page.js)
  participant RH as room.handler.js
  participant RM as room.manager.js
  Host->>RH: create-room { gameId: null, isPartyRoom: true, autoStart: false, maxPlayers: 12 }
  Note over Host: BUG ARCH-01: sendCreate drops isPartyRoom and maxPlayers!
  RH->>RM: createRoom({ playerId, gameId: null, config })
  RM-->>RH: room (roomStatus: WAITING, gameId: null)
  RH-->>Host: room-created { roomCode, isHost: true, gameId: null }
```

### 2.4 Game Selection in Party Lobby
```mermaid
sequenceDiagram
  participant Host as Host (lobby.page.js)
  participant RH as room.handler.js
  participant RM as room.manager.js
  participant All as All Seated Players
  Host->>RH: select-game { gameId, maxPlayers }
  RH->>RM: selectGame({ roomCode, playerId, gameId, config })
  RM-->>RH: updated room (ready states reset or re-evaluated)
  RH-->>All: room-updated (per-player snapshot)
```

### 2.5 Ready Check
```mermaid
sequenceDiagram
  participant Host as Host (lobby.page.js)
  participant RH as room.handler.js
  participant Guest as Guest (lobby.page.js)
  Host->>RH: ready-check {}
  RH->>RH: roomManager.requestReadyCheck()
  RH-->>Host: room-updated
  RH-->>Guest: room-updated + ready-check-requested
  Guest->>RH: player-ready { ready: true }
  RH-->>Host: room-updated (canStart: true)
  RH-->>Guest: room-updated
```

### 2.6 Game Launch
```mermaid
sequenceDiagram
  participant Host as Host (lobby.page.js)
  participant RH as room.handler.js
  participant GW as socket.gateway.js
  participant BM as bot.manager.js
  Host->>RH: start-game {}
  RH->>RH: roomManager.startGame() -> engine.createInitialState()
  RH-->>Host: game-started (snapshot)
  RH->>GW: scheduleWordDuelRound / QuizBattle / DrawGuess / Werewolf
  RH->>BM: evaluateRoom(room)
```

### 2.7 Player Making a Move
```mermaid
sequenceDiagram
  participant P as Player UI
  participant GH as game.handler.js
  participant RM as room.manager.js
  participant ENG as *.engine.js
  participant BM as bot.manager.js
  P->>GH: make-move { ...move, expectedVersion }
  GH->>RM: submitMove({ roomCode, playerId, move })
  RM->>ENG: applyMove / submitMove(room.gameState, playerId, move)
  ENG-->>RM: { ok, gameStatus, outcome, lastMove, phaseChanged }
  RM-->>GH: moveResult
  alt gameStatus === 'finished'
    GH->>BM: cleanupRoom(room.code)
    GH-->>P: game-over + game-finished
  else playing
    GH-->>P: game-update
    GH->>BM: evaluateRoom(room)
  end
```

### 2.8 Bot Making a Move
```mermaid
sequenceDiagram
  participant BM as bot.manager.js
  participant POL as *.bot.js
  participant RM as room.manager.js
  participant GW as socket.gateway.js
  BM->>BM: getActionableBots(room) -> acquire inFlightKeys lock
  BM->>GW: handleBotThinking -> emit bot-thinking
  BM->>POL: selectMove({ publicState, botPlayer, difficulty })
  POL-->>BM: move
  BM->>RM: submitMove({ roomCode, playerId: botId, move })
  BM->>GW: handleBotMoveResult -> emit bot-action + game-update/game-over
  BM->>BM: evaluateRoom(room) (recursive if next turn is also a bot)
```

### 2.9 Voice Chat Connection (WebRTC Mesh)
```mermaid
sequenceDiagram
  participant P1 as Peer 1 (voice.service.js)
  participant VH as voice.handler.js
  participant P2 as Peer 2 (voice.service.js)
  P1->>P1: getUserMedia({ audio: true }) + AudioContext VAD
  P1->>VH: voice-join { muted, deafened }
  VH-->>P1: voice-peers { peers: [P2] }
  VH-->>P2: voice-peer-joined { peer: P1 }
  P1->>P2: voice-signal (offer SDP via VH)
  P2->>P1: voice-signal (answer SDP via VH)
  P1-->>P2: voice-signal (ICE candidates via VH)
```

### 2.10 Player Disconnect & Reconnection
```mermaid
sequenceDiagram
  participant P as Player
  participant PH as player.handler.js
  participant RM as room.manager.js
  participant Opp as Opponent
  P--xPH: disconnect
  PH->>RM: handleDisconnect({ graceMs }) -> sets player.reconnectTimer
  PH-->>Opp: opponent-disconnected + player-disconnected
  alt Reconnects before graceMs
    P->>PH: reconnect-room { roomCode, playerId, sessionToken }
    PH->>RM: reconnectPlayer() -> clears reconnectTimer
    PH-->>P: session-recovered
    PH-->>Opp: opponent-reconnected + player-reconnected
  else Grace expires
    RM-->>PH: onGraceExpired()
    PH-->>Opp: room-closed { reason: 'reconnect_timeout' }
  end
```

### 2.11 Game Restart / Rematch
```mermaid
sequenceDiagram
  participant P1 as Player 1
  participant GH as game.handler.js
  participant P2 as Player 2 / Bot
  P1->>GH: request-restart / request-rematch
  GH-->>P2: restart-requested { fromName }
  P2->>GH: request-restart (or cancel-restart / reject-restart)
  Note over P2,GH: BUG ARCH-02: 6 game UIs emit cancel-rematch / decline-rematch (unhandled!)
  GH-->>P1: game-restarted (if all agreed)
  GH-->>P2: game-restarted
```

### 2.12 Returning to the Lobby
```mermaid
sequenceDiagram
  participant Host as Host
  participant RH as room.handler.js
  participant RM as room.manager.js
  participant LC as game-lifecycle.js
  Host->>RH: return-to-lobby {}
  RH->>RM: returnToLobby({ roomCode, playerId })
  Note over RM: BUG ARCH-03: Only clears room.wordDuelTimer; leaks other game timers!
  RH-->>Host: room-updated (roomStatus: WAITING)
  Host->>LC: showScreen('lobby') -> deactivateAll()
```

---

## 3. Confirmed Architectural Defects

| ID | Severity | File Path | Symbol / Selector | Evidence | User Impact | Technical Impact | Recommended Fix | Dependencies | Verification |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **ARCH-01** | **Critical** | `src/modules/rooms/room.manager.js`<br>`src/realtime/socket.gateway.js` | `clearPlayerTimers`<br>`returnToLobby`<br>`schedule*` | `clearPlayerTimers(room)` (`room.manager.js:21-37`) only clears `expireTimer`, `wordDuelTimer`, `botManager`, and `reconnectTimer`. `returnToLobby()` (`room.manager.js:700-703`) only clears `wordDuelTimer`. `socket.gateway.js` attaches `quizBattleTimer` (L171), `drawGuessTimer` (L226), `werewolfTimer` (L260), `battleshipTimer` (L294). | Returning to lobby or closing a room during Quiz Battle, Draw & Guess, Werewolf, or Battleship leaves background phase timers ticking. | Dangling timer callbacks hold references to closed `room` objects and fire late phase transitions. | Centralize `room.gameTimers` / clear all 5 game timers in both `clearPlayerTimers()` and `returnToLobby()`. | None | Unit test in `tests/unit/rooms/rooms.test.js` asserting all timers cleared on `returnToLobby` & `cleanupRoom`. |
| **ARCH-02** | **Critical** | `public/games/{checkers,ludo,draw-guess,quiz-battle,battleship,werewolf}/*.ui.js`<br>`src/realtime/handlers/game.handler.js` | `cancel-rematch`<br>`decline-rematch` | `game.handler.js:196-199` registers `request-restart`, `request-rematch`, `cancel-restart`, `reject-restart`. Six game UIs emit `cancel-rematch` and `decline-rematch` (`checkers.ui.js:251,254`, `ludo.ui.js:383,386`, `draw-guess.ui.js:373,376`, `quiz-battle.ui.js:326,329`, `battleship.ui.js:446,449`, `werewolf.ui.js:328,331`). | Clicking **Cancel** or **Decline** on the rematch overlay in those 6 games silently does nothing. | Unhandled Socket.IO events are dropped with no ack, leaving UI stuck in `RESTART_PENDING`. | Standardize all UIs to `cancel-restart` / `reject-restart` AND add server aliases for `cancel-rematch` / `decline-rematch` in `game.handler.js`. | None | Multiplayer + E2E test verifying cancel & decline rematch in all 12 games. |
| **ARCH-03** | **High** | `src/modules/rooms/room.manager.js` | `leaveRoom` (L437-452) | `leaveRoom()` keeps the room open only if `room.hostPlayerId !== playerId && remainingPlayers.some(p => !p.isBot)` in `WAITING`/`READY`. If the host leaves or expires, `cleanupRoom(room)` closes the entire room. | If a Party Room host disconnects or leaves, all 2–11 guests are kicked out. | Single point of failure on `hostPlayerId`. | Reassign `hostPlayerId` to the next connected human player when the host leaves in `WAITING`/`READY`. | `lobby.page.js` re-renders host controls on `room-updated` | Unit + multiplayer test for host migration in party lobby. |
| **ARCH-04** | **High** | `public/scripts/pages/home.page.js` | `sendCreate` (L375-389) | `sendCreate` forwards `maxPlayers` ONLY `if (gameId === 'uno')` and ignores `extraConfig.totalRounds` and `extraConfig.isPartyRoom`. Calls for Quiz Battle (`totalRounds`, `maxPlayers: 8`), Ludo (`maxPlayers`), Draw & Guess (`maxPlayers`), Werewolf (`maxPlayers`), and Party Room (`isPartyRoom`, `maxPlayers: 12`) are silently dropped. | Selecting 15 rounds in Quiz Battle or 2/3/4 players in Ludo/Draw & Guess/Werewolf on Home has no effect. | Frontend UI controls are decoupled from actual socket payload. | Forward `maxPlayers`, `isPartyRoom`, and game-specific `config` (e.g., `totalRounds`) generically in `sendCreate`. | `room.handler.js` already reads `payload.maxPlayers` & `payload.config` | E2E test verifying selected round/player counts propagate to room snapshot. |
| **ARCH-05** | **Medium** | `src/modules/rooms/room.repository.js`<br>`src/modules/identity/session.service.js` | `rooms` Map<br>`sessions` Map | All room, session, and voice state lives in single-process in-memory `Map`s. | Server restart drops all active rooms/sessions; horizontal scaling across multiple Node instances will break room lookups and WebSocket rooms. | Zero multi-instance state sharing or persistence. | Document as single-instance constraint; introduce Redis adapter + shared store if scaling beyond 1 instance. | Infrastructure | Multi-process load test. |
| **ARCH-06** | **Medium** | `public/scripts/main.js` | `socket.on('room-closed')` (L810-834)<br>`socket.on('restart-*')` (L729-785) | `room-closed` on `'game'` screen resets state and opens closed overlay without calling `leaveVoice()`. Rematch & closed overlays still use 12-branch `if/else` instead of `gameLifecycle` adapter hooks. | Voice chat audio remains connected after room closes mid-game until user clicks Leave. Adding a new game requires editing 4+ switch chains in `main.js`. | Tight coupling in `main.js` despite `game-lifecycle.js` existing. | Call `leaveVoice({ silent: true })` in `room-closed`; move `syncRestartOverlay` & `showClosedOverlay` into `gameLifecycle` adapters. | `game-lifecycle.js` | Unit test in `game-lifecycle.test.js` + E2E test. |

---

## 4. Technical Debt & Positive Foundations

- **Strengths**: Clean `gameRegistry` contract validated by `tests/unit/game-registry.test.js`; `game-lifecycle.js` enforces 1 active `.game-view`; SHA-256 hashed `sessionToken` with `crypto.timingSafeEqual`; `safeHandler` plain-object guard + IP/socket rate limiting; 117 passing unit + multiplayer tests.
- **Technical Debt**:
  - `public/games/{ludo,speed-chess,battleship}/*.3d.js` remain on disk and are still imported by their `*.ui.js` files even though selective 3D detached them (`dispose*3D() {}` are empty no-ops).
  - `public/scripts/pages/home.page.js:89-121` (`setHomeBusy`) only toggles/resets 6 of the 12 game create buttons.
