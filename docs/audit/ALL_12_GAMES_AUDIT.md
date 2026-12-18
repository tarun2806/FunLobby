# FunLobby — All 12 Games Audit

**Repository:** `https://github.com/tarun2806/FunLobby`  
**Branch / Commit Audited:** `main` (`0808fc4`)  
**Scope:** All 12 game engines (`src/modules/games/*/*.engine.js`) and frontend UIs (`public/games/*/*.ui.js`)

---

## 1. Per-Game Status & Findings Matrix

| # | Game | Players | Rendering | Engine & Rules Status | UI / Interaction Defects |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 1 | **Tic Tac Toe** | 2 | 2D DOM | Complete (`102` lines); win/draw/rematch/versioning tested (17 unit + 18 multiplayer tests). | None critical. |
| 2 | **UNO** | 2–6 | 2D DOM | Complete (`193` lines); 108-card deck, Skip/Reverse/Draw2/Wild/+4, UNO call & catch, 500-pt scoring. | Disconnect re-renders UNO, but `restart-*` uses `if/else` chain in `main.js`. |
| 3 | **Connect 4** | 2 | 2D DOM | Complete (`102` lines); 6×7 gravity, diagonal/ortho win, draw, rematch. | None critical. |
| 4 | **Word Duel** | 2–4 | 2D DOM | Complete (`203` lines); 4×4 board, 4+ vowels, 2L/2W multipliers, collision cancellation, 70k+ word dictionary. | Timer uses `room.wordDuelTimer` (only timer properly cleared in `room.manager.js`). |
| 5 | **Speed Chess** | 2 | 2D DOM | Complete (`273` lines); FIDE moves, castling, en passant, promotion, clocks, flag-fall, draw/resign. | **GAME-01**: `speed-chess.ui.js:5` still imports `createSc3DController` (`speed-chess.3d.js`, 292 lines) and exports empty `disposeSc3D() {}`. |
| 6 | **Quiz Battle** | 2–8 | 2D DOM | Complete (`329` lines); 60+ questions, category vote, read-lock, speed+streak scoring, anti-cheat stripping. | **GAME-02**: `quiz-battle.ui.js:326,329` emits `cancel-rematch`/`decline-rematch` (broken). **GAME-03**: `quizBattleTimer` leaked in `room.manager.js`. **GAME-04**: `home.page.js` drops `totalRounds`! |
| 7 | **Ludo** | 2–4 | 2D Canvas | Complete (`185` lines); 6-to-deploy, bonus rolls, 3-sixes penalty, safe zones, stacked doubles, exact home entry. | **GAME-02**: `ludo.ui.js:383,386` emits `cancel-rematch`/`decline-rematch` (broken). **GAME-01**: `ludo.ui.js:5` imports unused `ludo.3d.js` (173 lines). **GAME-04**: `home.page.js` drops `maxPlayers`! |
| 8 | **Draw & Guess** | 3–8 | 2D Canvas | Complete (`345` lines); word choices, progressive hints (50%/25%), Levenshtein close-guess, drawer/guesser scoring. | **GAME-02**: `draw-guess.ui.js:373,376` emits `cancel-rematch`/`decline-rematch` (broken). **GAME-03**: `drawGuessTimer` leaked in `room.manager.js`. **GAME-04**: `home.page.js` drops `maxPlayers`! `botSupported: false`. |
| 9 | **Werewolf** | 5–12 | 2D DOM | Complete (`382` lines); 5–12p role matrix, night priority queue, private seer/wolf info, day vote, Jester win. | **GAME-02**: `werewolf.ui.js:328,331` emits `cancel-rematch`/`decline-rematch` (broken). **GAME-03**: `werewolfTimer` leaked. **GAME-04**: `home.page.js` drops `maxPlayers`! **GAME-05**: `#ww-role-card` lacks keyboard reveal. |
| 10 | **Battleship** | 2 | 2D Grid | Complete (`215` lines); 10×10, 5-ship fleet, fog-of-war stripping, hit/miss/sunk/win. | **GAME-02**: `battleship.ui.js:446,449` emits `cancel-rematch`/`decline-rematch` (broken). **GAME-03**: `battleshipTimer` leaked. **GAME-01**: `battleship.ui.js:5` imports unused `battleship.3d.js` (178 lines). |
| 11 | **Checkers** | 2 | 2D DOM | Complete (`215` lines); 8×8, mandatory capture, multi-jump lock, king promotion, no-legal-move win. | **GAME-02**: `checkers.ui.js:251,254` emits `cancel-rematch`/`decline-rematch` (broken). |
| 12 | **8-Ball Pool** | 2 | 3D + 2D Canvas | Complete (`206` lines); WPA rack, break, open table, solids/stripes, ball-in-hand fouls, 8-ball win/loss. | **GAME-06**: `eight-ball-pool.ui.js:993` wires `#pool-decline-restart-btn` to `onReturnLobby()` instead of `reject-restart`. |

---

## 2. Detailed Defect Records

| ID | Severity | File Path | Evidence | Recommended Fix |
| :--- | :--- | :--- | :--- | :--- |
| **GAME-01** | **Low** | `public/games/{ludo,speed-chess,battleship}/*.ui.js` | Dead imports of `*.3d.js` (total 643 lines of unused 3D code) and empty `dispose*3D() {}` stubs. | Remove unused `*.3d.js` imports/files or clearly archive them to slim down frontend module graph. |
| **GAME-02** | **Critical** | `public/games/{checkers,ludo,draw-guess,quiz-battle,battleship,werewolf}/*.ui.js` | Emit `'cancel-rematch'` and `'decline-rematch'`, neither of which is handled by `src/realtime/handlers/game.handler.js`. | Change all 6 UIs to emit `'cancel-restart'` / `'reject-restart'` and add server aliases. |
| **GAME-03** | **Critical** | `src/modules/rooms/room.manager.js` | `quizBattleTimer`, `drawGuessTimer`, `werewolfTimer`, `battleshipTimer` not cleared in `clearPlayerTimers()` or `returnToLobby()`. | Clear all 5 game timers in both functions. |
| **GAME-04** | **High** | `public/scripts/pages/home.page.js` | `sendCreate()` drops `totalRounds` (Quiz Battle) and `maxPlayers` (Ludo, Draw & Guess, Werewolf, Party). | Forward `extraConfig.maxPlayers`, `extraConfig.isPartyRoom`, and `extraConfig.totalRounds` in `sendCreate()`. |
| **GAME-05** | **Low** | `public/index.html:1336` (`#ww-role-card`) | Secret role reveal relies on pointer hold without `role="button"`, `tabindex="0"`, or `keydown` Space/Enter support. | Add `role="button"`, `tabindex="0"`, and keyboard toggle/hold handler. |
| **GAME-06** | **Medium** | `public/games/eight-ball-pool/eight-ball-pool.ui.js:993` | `poolDeclineRestartBtn` calls `onReturnLobby?.()` instead of `emitWithAck('reject-restart')`. | Emit `'reject-restart'` on click. |
