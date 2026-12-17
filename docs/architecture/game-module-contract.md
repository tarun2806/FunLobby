# Game Module Contract

Every game registered with `src/modules/games/game-registry/game.registry.js` must satisfy `assertGameContract(game)`:

## Required Interface

- `id` (`string`): Unique identifier (e.g. `'tic-tac-toe'`, `'uno'`).
- `metadata` (`object`): `{ id, name, category, minPlayers, maxPlayers, roles, description }`.
- `validateConfiguration(config)` → `{ ok: true, config }` | `{ ok: false, code, message }`.
- `createInitialState(players, config)` → canonical server game state.
- `validateMove(state, playerId, move)` → `{ ok: true, ... }` | `{ ok: false, code, message }` (must be pure / non-mutating).
- `applyMove(state, playerId, move)` → `{ ok: true, outcome, ... }` | `{ ok: false, code, message }`.
- `getGameStatus(state)` → `'playing' | 'finished'`.
- `getResult(state)` → `{ status, winner, winnerPlayerId, winnerName, ... }`.
- `getPublicState(state, playerId)` → player-safe projection (must never expose hidden opponents' cards or secret credentials).
- `reset(state, players)` → resets round state and increments state `version`.

## Adding a New Game

1. Create `src/modules/games/<game-id>/` with `index.js`, `<game>.engine.js`, `<game>.rules.js`, `<game>.state.js`, `<game>.constants.js`, `<game>.metadata.js`.
2. Register the module in `src/server.js` (`require('./modules/games/<game-id>')`).
3. Add game UI module under `public/scripts/games/<game-id>/` and styles under `public/styles/games/<game-id>/`, and mount it in `public/scripts/main.js`.
4. Add unit, multiplayer, and E2E tests under `tests/`.
