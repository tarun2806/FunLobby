# Tic Tac Toe Module

Location: `src/modules/games/tic-tac-toe/`

- **Capacity**: Exactly 2 players (`X` and `O`).
- **Move Payload**: `{ row: 0|1|2, col: 0|1|2, expectedVersion?: number }`.
- **Rules**: Server validates player membership, turn ownership (`X` moves first), integer bounds `[0..2]`, unoccupied cell, and `expectedVersion`. Detects horizontal, vertical, and diagonal wins and 9-cell draws.
- **Scores & Rematch**: Room tracks `X` wins, `O` wins, and `draws` across rematches (`FINISHED → RESTART_PENDING → PLAYING`).
