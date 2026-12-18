# FunLobby — Party Room & Lobby Audit

**Repository:** `https://github.com/tarun2806/FunLobby`  
**Branch / Commit Audited:** `main` (`0808fc4`)  
**Files Inspected:** `src/modules/rooms/room.manager.js`, `src/modules/rooms/room.repository.js`, `src/realtime/handlers/room.handler.js`, `src/realtime/handlers/player.handler.js`, `public/scripts/pages/lobby.page.js`, `public/scripts/pages/home.page.js`

---

## 1. Current Party Room Capabilities

- **Game-Neutral Party Room**: Supported in backend (`room.handler.js:69`: `payload.gameId === null || (payload.isPartyRoom === true && payload.gameId === undefined)`), tested in `tests/unit/rooms/rooms.test.js` (test #20) and `tests/e2e/funlobby.e2e.test.js:258`.
- **Leader Controls**: Host can switch among all 12 games (`select-game`), adjust UNO `maxPlayers`, send a `ready-check` prompt to seated guests, and click `Start Game` once `canStart` is satisfied.
- **Return to Lobby Without Disconnecting**: Host can call `return-to-lobby` (`room.handler.js:452`) to bring all seated players back to `#lobby-screen` and switch games without dropping room membership or voice chat.
- **Duplicate Join & Tab Superseding Guard**: `room.handler.js:33-45` (`isClientAlreadyActive`) prevents duplicate browser joins; `player.handler.js:55-65` emits `session-superseded` to stale sockets.

---

## 2. Confirmed Party Room Defects

| ID | Severity | File Path | Symbol / Selector | Evidence | User Impact | Technical Impact | Recommended Fix | Dependencies | Verification |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **PARTY-01** | **High** | `src/modules/rooms/room.manager.js` | `leaveRoom` (L437-452) | When `room.hostPlayerId === playerId`, `leaveRoom()` always sets `roomClosed = true` and calls `cleanupRoom(room)` instead of transferring host to another connected human player. | If the host leaves or loses connection permanently in a 4–12 player Party Room, the entire squad is kicked out. | Destroys group session instead of promoting seat #2. | Promote the earliest connected human player (`!p.isBot && p.connected`) to `room.hostPlayerId` when `roomStatus` is `WAITING`/`READY` (and optionally in `FINISHED`). | `lobby.page.js` already renders host controls dynamically from `State.isHost` | Unit + multiplayer test for host leave -> guest promoted to host. |
| **PARTY-02** | **High** | `public/scripts/pages/home.page.js` | `sendCreate` (L268-273, L375-388) | `#create-party-btn` calls `sendCreate(null, createPartyBtn, { isPartyRoom: true, autoStart: false, maxPlayers: 12 })`, but `sendCreate` ignores `extraConfig.maxPlayers` (when `gameId !== 'uno'`) and `extraConfig.isPartyRoom`. | Party room capacity defaults to engine/room fallback instead of 12 seats when created from Home. | `maxPlayers: 12` is never transmitted on `create-room`. | Forward `maxPlayers` and `isPartyRoom` in `sendCreate`. | None | E2E test asserting Party Lobby opens with `1 / 12 Players`. |
| **PARTY-03** | **Medium** | `src/modules/rooms/room.manager.js` | `returnToLobby` (L700-703) | `returnToLobby()` clears only `room.wordDuelTimer`, leaving `quizBattleTimer`, `drawGuessTimer`, `werewolfTimer`, and `battleshipTimer` active. | If the host returns to lobby mid-match in timed games, background phase timers keep firing. | Potential timer leaks and stale callbacks after returning to lobby. | Clear all 5 game timers in `returnToLobby()` and `clearPlayerTimers()`. | None | Unit test verifying all 5 timer handles are cleared on `returnToLobby()`. |
| **PARTY-04** | **Medium** | `public/scripts/pages/lobby.page.js` | `leaderControls` (L168-224) | Leader can change `maxPlayers` only for UNO (`#leader-uno-row` / `#leader-uno-max`). Ludo (2–4), Word Duel (2–4), Draw & Guess (3–8), Quiz Battle (2–8), Werewolf (5–12) have no max-player selector in the Party Lobby. | Once inside a Party Room, the leader cannot adjust seat cap for multi-player games other than UNO. | Inconsistent configuration UX between Home cards and Party Lobby. | Show a generic `#leader-capacity-row` when the selected game has `minPlayers < maxPlayers`. | `room.manager.js` `selectGame` | E2E test switching capacity in Party Lobby. |
| **PARTY-05** | **Low** | `public/scripts/pages/lobby.page.js` | `lobbyReadyPrompt` (L227-233) | `lobbyReadyPrompt` displays whenever `!State.isHost && !State.ready` regardless of whether `State.readyCheckAt` was triggered. | Guests always see `"Leader selected ... — click Ready Up to join the match!"` even before the leader clicks `Ask Players to Ready`. | `ready-check` button has no distinct visual pulse/toast compared to initial join state. | Highlight/animate `#lobby-ready-prompt` specifically when `State.readyCheckAt` updates. | None | Manual / E2E check of `ready-check-requested`. |
