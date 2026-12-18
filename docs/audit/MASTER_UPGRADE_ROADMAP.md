# FunLobby — Master Upgrade Roadmap

**Repository:** `https://github.com/tarun2806/FunLobby`  
**Baseline Commit:** `0808fc4` (`main`) — **Phases 1, 2 & Lifecycle Hardening Implemented in `54a0559` + follow-up**

---

## Priority Matrix

| Priority | Theme | Findings Covered | Target Outcome |
| :--- | :--- | :--- | :--- |
| **P0 (Critical)** | Fix broken rematch buttons & leaked game timers | `ARCH-01`, `ARCH-02`, `GAME-02`, `GAME-03` | All 12 games' Cancel/Decline Rematch buttons work; zero leaked timers on `returnToLobby` / `cleanupRoom`. |
| **P1 (High)** | Fix Home config dropping, `setHomeBusy`, host migration, and Voice state sync | `ARCH-03`, `ARCH-04`, `UI-01`, `UI-02`, `PARTY-01`, `PARTY-02`, `VOICE-01`, `VOICE-02`, `BOT-01` | Home dropdowns (`totalRounds`, `maxPlayers`, Party `12` seats) apply; host leave transfers host instead of closing party room; voice cleanly stops on `room-closed` and failed `voice-join`. |
| **P2 (Medium)** | Centralize overlays/disconnects, wire Avatar & Pool decline, Lobby capacity, TURN/session hygiene | `ARCH-06`, `UI-03`, `UI-04`, `UI-05`, `PARTY-03`, `PARTY-04`, `VOICE-03`, `SEC-01`, `SEC-03`, `BOT-03`, `TEST-01..04` | Eliminates 12-branch `if/else` chains in `main.js`; avatar chips persist; Pool decline emits `reject-restart`; session Map bounded by TTL. |
| **P3 (Low)** | Remove dead 3D imports, accessibility & mobile topbar polish | `GAME-01`, `GAME-05`, `GFX-01`, `UI-06`, `PARTY-05`, `BOT-04`, `PERF-01` | Cleaner module graph, keyboard-accessible Werewolf role card, tighter mobile header. |

---

## Recommended Implementation Phases

### Phase 1 — Critical Correctness & Lifecycle Fixes (P0)
1. **Rematch Event Unification**:
   - Update `checkers.ui.js`, `ludo.ui.js`, `draw-guess.ui.js`, `quiz-battle.ui.js`, `battleship.ui.js`, `werewolf.ui.js` to emit `'cancel-restart'` and `'reject-restart'`.
   - Fix `eight-ball-pool.ui.js:993` (`poolDeclineRestartBtn`) to emit `'reject-restart'`.
   - Add `'cancel-rematch'` and `'decline-rematch'` aliases in `src/realtime/handlers/game.handler.js` for backwards compatibility.
2. **Centralized Timer Cleanup**:
   - Clear `quizBattleTimer`, `drawGuessTimer`, `werewolfTimer`, `battleshipTimer`, and `wordDuelTimer` in both `clearPlayerTimers()` and `returnToLobby()` in `src/modules/rooms/room.manager.js`.

### Phase 2 — Lobby, Home Payload & Voice Reliability (P1)
1. **Home `sendCreate()` & `setHomeBusy()`**:
   - Forward `extraConfig.maxPlayers`, `extraConfig.isPartyRoom`, and `extraConfig.totalRounds` in `public/scripts/pages/home.page.js`.
   - Refactor `setHomeBusy()` to iterate all `.create-game-btn` and card `<select>` elements dynamically.
2. **Party Host Migration**:
   - Update `room.manager.js:leaveRoom()` so when the host leaves in `WAITING`/`READY` and another connected human exists, `hostPlayerId` transfers to that player instead of closing the room.
3. **Voice Lifecycle Fixes**:
   - In `voice.service.js:joinVoice()`, wait for `voice-join` ack before setting `inVoice = true` and starting VAD; clean up `localStream` on failure.
   - In `main.js:socket.on('room-closed')`, always call `leaveVoice({ silent: true })`.

### Phase 3 — Architecture Consolidation, Security & Bot Lobby Integration (P2)
1. Move `syncRestartOverlay`, `showClosedOverlay`, and `onDisconnect` hooks into `gameLifecycle` adapters (`public/scripts/core/game-lifecycle.js` + `main.js`).
2. Wire `selectedAvatar` from Home -> `room.handler.js` -> `room.manager.js` -> Lobby & In-Game HUD.
3. Add generic capacity selector in `lobby.page.js` for variable-size games and host `add-bot` / `remove-bot` controls.
4. Add periodic TTL cleanup for stale unbound sessions in `session.service.js` and schema validation in `voice.handler.js`.
5. Expand multiplayer & E2E tests for rematch cancel/decline across all 12 games and Home config propagation.

### Phase 4 — Cleanup & Polish (P3)
1. Remove unused `*.3d.js` imports and `dispose*3D()` no-op stubs from `ludo.ui.js`, `speed-chess.ui.js`, `battleship.ui.js`, and `main.js`.
2. Add keyboard reveal (`Space`/`Enter`) and `role="button"` to `#ww-role-card`.
3. Fetch `/api/games` on `initHomePage()` so `gameMetaMap` is always server-driven.
