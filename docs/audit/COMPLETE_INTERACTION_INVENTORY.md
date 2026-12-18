# FunLobby — Complete Interaction Inventory

**Repository:** `https://github.com/tarun2806/FunLobby`  
**Branch / Commit Audited:** `main` (`0808fc4`)  
**Total Interactive Elements in `public/index.html`:** `184` (`<button>`, `<input>`, `<select>`, `<textarea>`, `<a>`)  
**ID-Bearing Elements Unreferenced in `public/` JS:** `0`

---

## 1. Global Topbar & Voice HUD

| Element / Selector | Type | Handler Location | Backend Event / Action | Status | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `a.launcher-nav-link` (Games) | `<a>` | `index.html:48` | Anchor `#game-library-grid` | Working | Scrolls to library |
| `#nav-friends-link` | `<button>` | `home.page.js:304` | Local state `botMode = false` | Working | Scrolls to library |
| `#nav-bots-link` | `<button>` | `home.page.js:309` | Local state `botMode = true` + `GET /api/games` | Working | Scrolls to library |
| `#voice-join-btn` | `<button>` | `voice.service.js:317` | `getUserMedia` + `voice-join` | Working | Sets `inVoice = true` before ack completes |
| `#voice-mute-btn` | `<button>` | `voice.service.js:318` | `voice-state` (`muted`) | Working | Toggles local audio track |
| `#voice-deafen-btn` | `<button>` | `voice.service.js:319` | `voice-state` (`deafened`) | Working | Mutes remote `<audio>` elements |
| `#voice-leave-btn` | `<button>` | `voice.service.js:320` | `voice-leave` | Working | Stops tracks & closes peer connections |

---

## 2. Home Screen (`#home-screen`)

| Element / Selector | Handler Location | Backend Event | Status | Defect / Note |
| :--- | :--- | :--- | :--- | :--- |
| `#your-name` | `home.page.js:215` | Client state `State.myName` | Working | Updates `#player-avatar-preview` |
| `.avatar-chip` (6 buttons) | `home.page.js:295` | None | **Partial (UI-04)** | Updates preview only; never sent in `create-room` / `join-room` |
| `#room-code-input` | `home.page.js:218,276` | Uppercase normalize / Enter -> `join-room` | Working | 6-char alphanumeric |
| `#join-btn` | `home.page.js:275` | `join-room` | Working | Managed by `setHomeBusy` |
| `#mode-friends-btn` / `#mode-bots-btn` | `home.page.js:280,284` | `GET /api/games` | Working | Toggles bot setup bar |
| `#bot-difficulty-select` / `#bot-count-select` | `home.page.js:289` | Passed to `create-bot-room` | Working | Updates card button labels |
| `#game-search-input` / `.filter-pill` (5) / `#reset-filters-btn` | `home.page.js:340-353` | Client DOM filter | Working | Filters 12 `.game-card` items |
| `#create-btn` (Tic Tac Toe) | `home.page.js:225` | `create-room` / `create-bot-room` | Working | Covered by `setHomeBusy` |
| `#uno-max-players` + `#create-uno-btn` | `home.page.js:226` | `create-room` / `create-bot-room` | Working | `maxPlayers` forwarded |
| `#create-c4-btn` (Connect 4) | `home.page.js:228` | `create-room` / `create-bot-room` | Working | Covered by `setHomeBusy` |
| `#create-wd-btn` (Word Duel) | `home.page.js:231` | `create-room` / `create-bot-room` | Working | Covered by `setHomeBusy` |
| `#sc-time-control` + `#create-sc-btn` | `home.page.js:234` | `create-room` / `create-bot-room` | Working | `config.timeControl` forwarded |
| `#qb-rounds-select` + `#create-qb-btn` | `home.page.js:239` | `create-room` / `create-bot-room` | **Broken Config (UI-01, UI-02)** | `totalRounds` & `maxPlayers` dropped; omitted from `setHomeBusy` |
| `#ludo-max-players` + `#create-ludo-btn` | `home.page.js:245` | `create-room` / `create-bot-room` | **Broken Config (UI-01, UI-02)** | `maxPlayers` dropped; omitted from `setHomeBusy` |
| `#dg-max-players` + `#create-dg-btn` | `home.page.js:250` | `create-room` / `create-bot-room` | **Broken Config (UI-01, UI-02)** | `maxPlayers` dropped; omitted from `setHomeBusy` |
| `#ww-max-players` + `#create-ww-btn` | `home.page.js:255` | `create-room` / `create-bot-room` | **Broken Config (UI-01, UI-02)** | `maxPlayers` dropped; omitted from `setHomeBusy` |
| `#create-bs-btn` (Battleship) | `home.page.js:260` | `create-room` / `create-bot-room` | **Partial (UI-01)** | Omitted from `setHomeBusy` |
| `#create-ck-btn` (Checkers) | `home.page.js:263` | `create-room` / `create-bot-room` | **Partial (UI-01)** | Omitted from `setHomeBusy` |
| `#create-pool-btn` (8-Ball Pool) | `home.page.js:266` | `create-room` / `create-bot-room` | **Partial (UI-01)** | Omitted from `setHomeBusy` |
| `#create-party-btn` (Party Lobby) | `home.page.js:269` | `create-room` (`gameId: null`) | **Partial (UI-02)** | `isPartyRoom` & `maxPlayers: 12` dropped by `sendCreate` |

---

## 3. Party Lobby Screen (`#lobby-screen`)

| Element / Selector | Handler Location | Backend Event | Status |
| :--- | :--- | :--- | :--- |
| `#copy-btn` / `#copy-invite-btn` | `lobby.page.js:239,249` | Clipboard copy | Working |
| `#leader-game-ttt`, `#leader-game-uno`, `#leader-game-c4`, `#leader-game-wd`, `#leader-game-sc`, `#leader-game-qb`, `#leader-game-ludo`, `#leader-game-dg`, `#leader-game-ww`, `#leader-game-bs`, `#leader-game-ck`, `#leader-game-pool` (12 buttons) | `lobby.page.js:266-361` | `select-game` | Working |
| `#leader-uno-max` | `lobby.page.js:364` | `select-game` | Working |
| `#ready-check-btn` | `lobby.page.js:372` | `ready-check` | Working |
| `#ready-btn` | `lobby.page.js:258` | `player-ready` | Working |
| `#start-game-btn` | `lobby.page.js:381` | `start-game` | Working |
| `#cancel-lobby-btn` | `lobby.page.js:393` | `leave-room` | Working |

---

## 4. In-Game Controls & Rematch Matrix (All 12 Games)

| Game | Gameplay Controls | Return to Lobby / Leave | Play Again (`request-restart` / `request-rematch`) | Cancel Rematch | Decline Rematch |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Tic Tac Toe** | `#ttt-board` cells | `#ttt-return-lobby-btn`, `#ttt-leave-game-btn`, `#ttt-result-lobby-btn`, `#leave-btn`, `#leave-btn-disc` | `#play-again-btn` -> `request-rematch` (OK) | `#cancel-restart-btn` -> `cancel-restart` (OK) | `#decline-restart-btn` -> `reject-restart` (OK) |
| **UNO** | `#uno-hand`, `#uno-draw-pile`, `#uno-pass-btn`, `#uno-call-btn`, `.uno-color-choice` (4) | `#uno-return-lobby-btn`, `#uno-leave-game-btn`, `#uno-result-lobby-btn`, `#uno-leave-btn`, `#uno-leave-btn-disc` | `#uno-play-again-btn` -> `request-rematch` (OK) | `#uno-cancel-restart-btn` -> `cancel-restart` (OK) | `#uno-decline-restart-btn` -> `reject-restart` (OK) |
| **Connect 4** | `#c4-board` columns | `#c4-return-lobby-btn`, `#c4-leave-game-btn`, `#c4-result-lobby-btn`, `#c4-leave-btn`, `#c4-leave-btn-disc` | `#c4-play-again-btn` -> `request-rematch` (OK) | `#c4-cancel-restart-btn` -> `cancel-restart` (OK) | `#c4-decline-restart-btn` -> `reject-restart` (OK) |
| **Word Duel** | `#wd-grid`, `#wd-submit-btn`, `#wd-clear-btn` | `#wd-return-lobby-btn`, `#wd-leave-game-btn`, `#wd-result-lobby-btn`, `#wd-leave-btn`, `#wd-leave-btn-disc` | `#wd-play-again-btn` -> `request-rematch` (OK) | `#wd-cancel-restart-btn` -> `cancel-restart` (OK) | `#wd-decline-restart-btn` -> `reject-restart` (OK) |
| **Speed Chess** | `#sc-board` squares, `#sc-resign-btn` | `#sc-return-lobby-btn`, `#sc-leave-game-btn`, `#sc-result-lobby-btn`, `#sc-leave-btn`, `#sc-leave-btn-disc` | `#sc-play-again-btn` -> `request-rematch` (OK) | `#sc-cancel-restart-btn` -> `cancel-restart` (OK) | `#sc-decline-restart-btn` -> `reject-restart` (OK) |
| **Quiz Battle** | `#qb-vote-options`, `#qb-options-grid` | `#qb-return-lobby-btn`, `#qb-leave-game-btn`, `#qb-result-lobby-btn`, `#qb-leave-btn`, `#qb-leave-btn-disc` | `#qb-play-again-btn` -> `request-rematch` (OK) | `#qb-cancel-restart-btn` -> `cancel-rematch` (**BROKEN ARCH-02**) | `#qb-decline-restart-btn` -> `decline-rematch` (**BROKEN ARCH-02**) |
| **Ludo** | `#ludo-board`, `#ludo-roll-btn` | `#ludo-return-lobby-btn`, `#ludo-leave-game-btn`, `#ludo-result-lobby-btn`, `#ludo-leave-btn`, `#ludo-leave-btn-disc` | `#ludo-play-again-btn` -> `request-rematch` (OK) | `#ludo-cancel-restart-btn` -> `cancel-rematch` (**BROKEN ARCH-02**) | `#ludo-decline-restart-btn` -> `decline-rematch` (**BROKEN ARCH-02**) |
| **Draw & Guess** | `#dg-canvas`, `#dg-word-choices`, `#dg-colors`, `#dg-sizes`, `#dg-undo-btn`, `#dg-clear-btn`, `#dg-guess-form` + input + submit | `#dg-return-lobby-btn`, `#dg-leave-game-btn`, `#dg-result-lobby-btn`, `#dg-leave-btn`, `#dg-leave-btn-disc` | `#dg-play-again-btn` -> `request-rematch` (OK) | `#dg-cancel-restart-btn` -> `cancel-rematch` (**BROKEN ARCH-02**) | `#dg-decline-restart-btn` -> `decline-rematch` (**BROKEN ARCH-02**) |
| **Werewolf** | `#ww-players-grid`, `#ww-role-card`, `#ww-action-buttons`, `#ww-chat-form` + input + submit | `#ww-return-lobby-btn`, `#ww-leave-game-btn`, `#ww-result-lobby-btn`, `#ww-leave-btn`, `#ww-leave-btn-disc` | `#ww-play-again-btn` -> `request-rematch` (OK) | `#ww-cancel-restart-btn` -> `cancel-rematch` (**BROKEN ARCH-02**) | `#ww-decline-restart-btn` -> `decline-rematch` (**BROKEN ARCH-02**) |
| **Battleship** | `#bs-enemy-grid`, `#bs-friendly-grid`, `#bs-rotate-btn`, `#bs-randomize-btn`, `#bs-lock-fleet-btn` | `#bs-return-lobby-btn`, `#bs-leave-game-btn`, `#bs-result-lobby-btn`, `#bs-leave-btn`, `#bs-leave-btn-disc` | `#bs-play-again-btn` -> `request-rematch` (OK) | `#bs-cancel-restart-btn` -> `cancel-rematch` (**BROKEN ARCH-02**) | `#bs-decline-restart-btn` -> `decline-rematch` (**BROKEN ARCH-02**) |
| **Checkers** | `#ck-board` squares | `#ck-return-lobby-btn`, `#ck-leave-game-btn`, `#ck-result-lobby-btn`, `#ck-leave-btn`, `#ck-leave-btn-disc` | `#ck-play-again-btn` -> `request-rematch` (OK) | `#ck-cancel-restart-btn` -> `cancel-rematch` (**BROKEN ARCH-02**) | `#ck-decline-restart-btn` -> `decline-rematch` (**BROKEN ARCH-02**) |
| **8-Ball Pool** | `#pool-canvas`, `#pool-3d-stage`, `#pool-spin-pad`, `#pool-spin-reset-btn`, `#pool-power-slider`, `#pool-shoot-btn` | `#pool-return-lobby-btn`, `#pool-leave-game-btn`, `#pool-result-lobby-btn`, `#pool-leave-btn`, `#pool-leave-btn-disc` | `#pool-play-again-btn` -> `request-restart` (OK) | `#pool-cancel-restart-btn` -> `cancel-restart` (OK) | `#pool-decline-restart-btn` -> `onReturnLobby()` (**MISWIRED UI-05**) |
