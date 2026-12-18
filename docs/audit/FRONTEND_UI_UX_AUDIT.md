# FunLobby — Frontend UI/UX Audit

**Repository:** `https://github.com/tarun2806/FunLobby`  
**Branch / Commit Audited:** `main` (`0808fc4`)  
**Audit Scope:** Design system (`tokens.css`, `shared.css`, `screens.css`, `library.css`, `lobby.css`), `public/index.html`, `main.js`, `home.page.js`, `lobby.page.js`, accessibility, and responsiveness.

---

## 1. Visual Identity & Design System Assessment

FunLobby currently uses a **Warm Editorial** theme (`tokens.css` / `screens.css` / `library.css`):
- Warm ivory surface palette, terracotta primary accent, Fraunces + Plus Jakarta Sans typography, subtle borders, and clean category filtering (`All`, `Strategy`, `Board & Card`, `Party`, `3D Arenas`).
- Topbar connection pill (`status-pill.js`), voice HUD pill (`voice.service.js`), and bot status banner (`bot-status-banner` in `main.js:521-548`).

### Preserved Strengths
1. **Focus & Screen Isolation (`main.js:420-433`)**: `showScreen(name)` properly blurs focused descendants before applying `inert` and `aria-hidden="true"` to inactive screens, preventing WAI-ARIA focus-trap violations.
2. **Game Discovery & Search (`home.page.js:322-353`)**: Live search + category pills + empty-state reset work cleanly across all 12 game cards.
3. **Zero Unreferenced Interactive IDs**: Static analysis of all 184 interactive elements in `public/index.html` confirmed all `id`-bearing controls are referenced in `public/` JS.

---

## 2. Confirmed Frontend UI/UX Defects

| ID | Severity | File Path | Symbol / Selector | Evidence | User Impact | Technical Impact | Recommended Fix | Dependencies | Verification |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **UI-01** | **High** | `public/scripts/pages/home.page.js` | `setHomeBusy` (L89-121) | `setHomeBusy(busy, activeBtn, activeLabel)` only disables and restores labels on `createTttBtn`, `createUnoBtn`, `createC4Btn`, `createWdBtn`, `createScBtn`, `createPartyBtn`, and `joinBtn`. It omits `createQbBtn`, `createLudoBtn`, `createDgBtn`, `createWwBtn`, `createBsBtn`, `createCkBtn`, `createPoolBtn`, plus `qbRoundsSelect`, `ludoMaxPlayersSelect`, `dgMaxPlayersSelect`, `wwMaxPlayersSelect`, `modeFriendsBtn`, `modeBotsBtn`. | Clicking Create on the 7 newer games leaves other buttons clickable during an in-flight request, and never restores `"Creating…"` text if `botMode` is false or on fast re-enable. | Incomplete DOM state synchronization when new games were added to `index.html`. | Query `.create-game-btn` and `.game-card select` dynamically using `originalBtnLabels` Map instead of hardcoding 6 buttons. | None | E2E test clicking Create on Quiz Battle / Ludo / Checkers and verifying disabled/label state. |
| **UI-02** | **High** | `public/scripts/pages/home.page.js` | `sendCreate` (L375-389) | `home.page.js:239-273` passes `{ totalRounds, maxPlayers }` for Quiz Battle, `{ maxPlayers }` for Ludo, Draw & Guess, Werewolf, and `{ isPartyRoom, maxPlayers: 12 }` for Party Room, but `sendCreate` only reads `maxPlayers` when `gameId === 'uno'`. | Home page dropdowns (`#qb-rounds-select`, `#ludo-max-players`, `#dg-max-players`, `#ww-max-players`) visibly change value but have zero effect on the created room. | Misleading UI controls cause user confusion when rooms cap at default player counts. | Pass `extraConfig.maxPlayers`, `extraConfig.isPartyRoom`, and `extraConfig.totalRounds` into `payload` / `payload.config`. | Backend `room.handler.js` | E2E test creating 2-player Ludo and 15-round Quiz Battle from Home. |
| **UI-03** | **Medium** | `public/scripts/main.js` | `socket.on('disconnect')` (L624-635) | On `disconnect`, `main.js` only calls `renderTttBoard()`, `renderC4Board()`, or `renderUno()`. The other 9 games are not re-rendered or disabled when socket drops. | Players in Chess, Checkers, Ludo, Pool, Battleship, Word Duel, Quiz Battle, Draw & Guess, or Werewolf can still click board controls while offline until `emitWithAck` fails. | Missing `onDisconnect` hook in `game-lifecycle.js` adapters. | Add `onDisconnect()` or `notifyFeedback(..., 'Disconnected…')` via `gameLifecycle` for the active game. | `game-lifecycle.js` | E2E offline/reconnect test across games. |
| **UI-04** | **Medium** | `public/scripts/pages/home.page.js` | `selectedAvatar` (L53, L294-301, L375-448) | `avatar-picker` updates `selectedAvatar` and `#player-avatar-preview`, but `sendCreate` and `sendJoin` never send `avatar: selectedAvatar` in socket payloads. | Selecting an emoji avatar on the Home screen only changes the local preview; the Lobby and in-game HUD show text initials instead. | Avatar selection is a UI-only placeholder on the client. | Include `avatar: selectedAvatar || undefined` in `create-room`, `create-bot-room`, `join-room` payloads and store on player record. | `room.handler.js`, `room.manager.js` | Multiplayer E2E test verifying selected avatar appears in Lobby. |
| **UI-05** | **Medium** | `public/games/eight-ball-pool/eight-ball-pool.ui.js` | `poolDeclineRestartBtn` (L993) | `poolDeclineRestartBtn?.addEventListener('click', () => onReturnLobby?.())` routes Decline Rematch to `return-to-lobby` instead of `reject-restart`. | If a guest clicks Decline Rematch in 8-Ball Pool, `return-to-lobby` fails (`NOT_HOST` error) instead of declining the rematch. | Incorrect callback wired to rematch decline button. | Emit `reject-restart` on `poolDeclineRestartBtn` click, matching Tic Tac Toe / UNO / Connect 4 / Speed Chess. | None | Multiplayer test for 8-Ball Pool rematch decline. |
| **UI-06** | **Low** | `public/scripts/main.js` | `showScreen` / `topbarBrand` (L417-419) | `topbarBrand` is hidden on `home` (`visible` class toggled when `name !== 'home'`), while `#nav-friends-link` and `#nav-bots-link` remain in the topbar. | On mobile (`<= 768px`), header controls (`Games`, `Play with Friends`, `Play with Bots`, `Join Voice`, `Connected`) can wrap tightly. | Minor visual crowding on small viewports. | Audit topbar flex-wrap breakpoints at `360px`–`480px` and collapse secondary links cleanly. | CSS only | Visual/overflow check at `360x740` and `390x844`. |

---

## 3. Accessibility & Responsiveness Notes

- **Verified Positive**: `tests/e2e/funlobby.e2e.test.js:1065` checks zero horizontal overflow across `1440px`, `768px`, and `360px` on Home and Lobby.
- **Gaps**:
  - Canvas-based games (`ludo`, `draw-guess`, `eight-ball-pool`) lack keyboard/screen-reader alternatives for canvas interactions.
  - `ww-role-card` (`public/index.html:1336`) uses "Hold to reveal secret role" pointer/mouse events without a `button` role or keyboard `Space`/`Enter` reveal support.
