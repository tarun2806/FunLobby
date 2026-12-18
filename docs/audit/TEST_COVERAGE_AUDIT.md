# FunLobby — Test Coverage & CI Audit

**Repository:** `https://github.com/tarun2806/FunLobby`  
**Branch / Commit Audited:** `main` (`0808fc4`)  
**Files Inspected:** `package.json`, `.github/workflows/ci.yml`, `tests/unit/`, `tests/multiplayer/`, `tests/e2e/funlobby.e2e.test.js`, `tests/e2e/bots-all-games.e2e.test.js`

---

## 1. Observed Test Execution Results (This Session)

- **`npm run check`**: **Passed** (exit code `0`) — syntax-checked `server.js`, `src/server.js`, `src/app/app.js`, handlers, managers, bot manager/policies, and all 12 game engines.
- **`npm test`** (run with local port binding enabled): **Passed `117 / 117` tests (`0` failed, `0` skipped, `4.00s`)** across 19 unit test files and 12 multiplayer integration test files.
  - Note: Inside a restricted sandbox without local TCP port binding, the 12 multiplayer suites and `tests/unit/bots/phase1-games.bot.test.js` fail on socket/keychain calls; when run unsandboxed (`BypassSandbox: true`), all 117 pass.
- **`npm run test:e2e`**: Not executed in this read-only audit session; inspected `tests/e2e/funlobby.e2e.test.js` (19 tests) and `tests/e2e/bots-all-games.e2e.test.js` (1 multi-game bot sweep).

---

## 2. Test Coverage Gaps

| ID | Severity | Location | Evidence / Gap | Recommended Fix |
| :--- | :--- | :--- | :--- | :--- |
| **TEST-01** | **High** | `tests/multiplayer/` & `tests/e2e/funlobby.e2e.test.js` | **Cancel Rematch & Decline Rematch** are only tested on Tic Tac Toe (multiplayer test 9-12). The 6 games emitting invalid `'cancel-rematch'` / `'decline-rematch'` (`checkers`, `ludo`, `draw-guess`, `quiz-battle`, `battleship`, `werewolf`) and 8-Ball Pool (`onReturnLobby` on decline) were never covered by rematch-decline/cancel assertions. | Add rematch request + cancel + decline assertions across all 12 games. |
| **TEST-02** | **High** | `tests/e2e/funlobby.e2e.test.js` | **Home Card Config Selectors** (`#qb-rounds-select`, `#ludo-max-players`, `#dg-max-players`, `#ww-max-players`) and **Party Room `maxPlayers: 12`** are not asserted after room creation, allowing `home.page.js` `sendCreate` to silently drop them. | Add E2E assertions verifying selected `maxPlayers` and `totalRounds` appear in the created Lobby/Game. |
| **TEST-03** | **Medium** | `tests/unit/rooms/rooms.test.js` | `returnToLobby()` timer cleanup is only tested for `wordDuelTimer` (or TTL re-arm in test #19), not for `quizBattleTimer`, `drawGuessTimer`, `werewolfTimer`, or `battleshipTimer`. | Add unit tests verifying all 5 game phase timers are cleared on `returnToLobby` and `cleanupRoom`. |
| **TEST-04** | **Medium** | `tests/e2e/funlobby.e2e.test.js` | **WebRTC Voice Chat** has a multiplayer signaling test (`tests/multiplayer/tic-tac-toe/multiplayer.test.js` #18), but no E2E browser test covering `voice-join` failure rollback or `room-closed` mid-game voice cleanup. | Add Playwright fake-media-stream E2E test for Voice HUD join/mute/leave/room-close. |
| **TEST-05** | **Low** | `tests/unit/identity/` | No dedicated unit test for session TTL eviction (currently unimplemented) or `voice.handler.js` malformed signal rejection. | Add unit tests alongside `SEC-01` and `SEC-03` fixes. |
