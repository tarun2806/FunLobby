# FunLobby — AI Bot System Audit

**Repository:** `https://github.com/tarun2806/FunLobby`  
**Branch / Commit Audited:** `main` (`0808fc4`)  
**Files Inspected:** `src/modules/bots/{bot.manager,bot.policies,bot.validation}.js`, `src/modules/games/*/*.bot.js`, `src/realtime/handlers/room.handler.js`, `public/scripts/pages/home.page.js`

---

## 1. Bot Architecture & Coverage

- **Shared Infrastructure**: `bot.manager.js` integrates directly with `roomManager`, `gameRegistry`, and `socket.gateway.js` (`handleBotThinking`, `handleBotMoveResult`).
- **Concurrency Lock**: `executeBotTurn` uses `inFlightKeys` (`${roomCode}:${instanceId}:${currentVersion}:${botId}`) to prevent duplicate bot moves on the same state version, and feeds bots strictly `engine.getPublicState(room.gameState, botId)` (preventing cheating in hidden-information games like UNO, Battleship, Werewolf, Word Duel).
- **Coverage**: 11 of 12 games have implemented bot policies (`tic-tac-toe`, `connect-4`, `checkers`, `speed-chess`, `uno`, `battleship`, `ludo`, `word-duel`, `quiz-battle`, `werewolf`, `eight-ball-pool`). `draw-guess` is explicitly marked `supported: false` in `src/modules/bots/bot.policies.js:31-36`.

---

## 2. Confirmed Bot System Defects & Gaps

| ID | Severity | File Path | Symbol / Selector | Evidence | User Impact | Technical Impact | Recommended Fix | Dependencies | Verification |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **BOT-01** | **High** | `public/scripts/pages/home.page.js` | `botCountSelect` / `sendCreate` (L390-407) | In bot mode, `home.page.js` allows selecting `botCount` and `difficulty`, then calls `create-bot-room` with `startNow !== false` (immediate start). However, `lobby.page.js` has no UI to add/remove bots inside an existing Party Room or mixed human+bot lobby. | Players cannot mix friends + bots (e.g., 2 humans + 2 bots in UNO or Werewolf) from the Party Lobby. | Bot attachment is restricted to solo-human `create-bot-room` at room creation. | Add `add-bot` / `remove-bot` host controls in `lobby.page.js` and `room.handler.js` (reusing `botManager.attachBotsToRoom`). | `room.handler.js`, `lobby.page.js` | Multiplayer + bot integration test. |
| **BOT-02** | **Medium** | `src/modules/bots/bot.policies.js` | `draw-guess` policy (L31-36) | `draw-guess` registers `supported: false` (`"Draw & Guess requires live visual drawing/guessing and does not support AI bots yet."`). | Selecting Play with Bots disables Draw & Guess (`Friends Only`). | 1 of 12 games lacks single-player/bot support. | Optional future enhancement: pre-recorded stroke/guess bot or keep explicitly `Friends Only` with clear badge. | Product decision | N/A |
| **BOT-03** | **Medium** | `src/modules/bots/bot.manager.js` | `executeBotTurn` | If `roomManager.submitMove()` returns `{ ok: false }` (e.g., race with a timer transition in Quiz Battle / Werewolf / Battleship), `bot.manager.js` needs clean retry/reschedule on the next version without leaving the bot stalled. | Under rare phase-boundary timing races, a bot could miss its turn until the phase timer expires. | Potential missed turn on boundary version mismatch. | Verify `submitMove` failure re-evaluates `evaluateRoom(room)` after a short backoff if game is still `PLAYING`. | None | Unit test in `tests/unit/bots/bot-foundation.test.js`. |
| **BOT-04** | **Low** | `public/scripts/pages/home.page.js` | `gameMetaMap` (L37-50) | `home.page.js` duplicates `gameMetaMap` client-side as a fallback and only fetches `/api/games` when `modeBotsBtn` or `nav-bots-link` is clicked. | If server bot policies change, Friends Mode or initial page load uses hardcoded metadata until Bots mode is clicked. | Duplicated metadata source of truth. | Fetch `/api/games` once on `initHomePage()`. | None | E2E check. |
