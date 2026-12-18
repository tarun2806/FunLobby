# FunLobby — Security & Performance Audit

**Repository:** `https://github.com/tarun2806/FunLobby`  
**Branch / Commit Audited:** `main` (`0808fc4`)  
**Files Inspected:** `src/app/app.js`, `src/config/environment.js`, `src/server.js`, `src/realtime/socket.gateway.js`, `src/core/validation/payloads.js`, `src/modules/identity/session.service.js`, `src/modules/rooms/room.manager.js`

---

## 1. Security Controls Already in Place (Verified)

- **HTTP Headers (`src/app/app.js`)**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(), microphone=(self), geolocation=()`, `Cross-Origin-Opener-Policy: same-origin`, CSP (`script-src 'self'`, `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`).
- **CORS (`src/config/environment.js`)**: Rejects `ALLOWED_ORIGINS` containing `*` in production.
- **Session Auth (`src/modules/identity/session.service.js`)**: `st_` tokens hashed with SHA-256 and verified using `crypto.timingSafeEqual`.
- **Input & Flood Guards (`src/core/validation/payloads.js`, `src/server.js`, `src/realtime/socket.gateway.js`)**: Plain-object payload guard (`isPlainObject`), `DISALLOWED_NAME_CHARS_RE` (`< >` + control chars), per-socket flood (`120/10s`), per-socket/per-IP create/join/move/reconnect/restart rate limits.
- **Anti-Cheat State Stripping**: `getPublicState(state, playerId)` strips private hands (UNO), unhit ships (Battleship), secret roles (Werewolf), secret word (Draw & Guess), opponent words (Word Duel), and correct answers/explanations (Quiz Battle) during active phases.

---

## 2. Confirmed Security & Performance Findings

| ID | Severity | File Path | Symbol / Selector | Evidence | User Impact | Technical Impact | Recommended Fix | Dependencies | Verification |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **SEC-01** | **Medium** | `src/modules/identity/session.service.js` | `sessions`, `clientToPlayer` Maps | Sessions created in `sessions` and `clientToPlayer` Maps are never pruned by TTL/eviction when a player disconnects permanently or never rejoins. | Negligible short-term, but on a long-running server, memory grows monotonically with unique visitors. | Unbounded in-memory growth (`Map` leak) over weeks of uptime. | Add periodic TTL sweep for unbound/inactive sessions (e.g. `lastSeenAt` > 24h and `activeRoomCode === null`). | None | Unit test for session eviction. |
| **SEC-02** | **Medium** | `src/modules/rooms/room.manager.js`<br>`src/realtime/socket.gateway.js` | `clearPlayerTimers`<br>`returnToLobby` | `quizBattleTimer`, `drawGuessTimer`, `werewolfTimer`, `battleshipTimer` are not cleared when a room closes or returns to lobby. | Background timers continue firing after match ends or room closes. | Retained `room` object closures and wasted CPU timers. | Clear all 5 game timers in `clearPlayerTimers()` and `returnToLobby()`. | None | Unit test in `rooms.test.js`. |
| **SEC-03** | **Low** | `src/realtime/handlers/voice.handler.js` | `handleVoiceSignal` (L121-145) | Relays `signal` between room members without schema-checking `signal.type` (`offer`/`answer`/`candidate`) or bounding `signal` payload size beyond Socket.IO's `maxHttpBufferSize`. | Malicious room member could send oversized/malformed signaling objects to peers in the same room. | Minor DoS vector inside an already-joined room. | Validate `signal.type` in `['offer', 'answer', 'candidate']` and enforce a size cap on `signal.sdp`. | None | Unit test for voice signal validation. |
| **PERF-01** | **Low** | `public/games/{ludo,speed-chess,battleship}/*.ui.js` | Static `*.3d.js` imports | Unused `ludo.3d.js` (173 lines), `speed-chess.3d.js` (292 lines), `battleship.3d.js` (178 lines) are still imported on page boot. | Extra JS module fetches on initial load. | Unnecessary network waterfall on cold load. | Remove unused `*.3d.js` imports from the 3 UI modules. | None | Network tab check / `npm run build:static`. |
