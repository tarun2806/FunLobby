# FunLobby Socket.IO Event Contract

## Room Lifecycle States

`WAITING` → `READY` → `PLAYING` → `FINISHED` → `RESTART_PENDING` → (`PLAYING` | `CLOSED`)

## Client → Server Events

All commands accept an optional acknowledgement `(res) => void` returning `{ ok: true, ... }` or `{ ok: false, error: { code, message }, message }`.

| Event | Aliases | Payload | Description |
|---|---|---|---|
| `create-room` | `create-game` | `{ gameId?, playerName?, maxPlayers?, targetScore?, autoStart?, installationId? }` | Create room & receive `playerId` + `sessionToken`. |
| `join-room` | `join-game` | `{ roomCode, playerName?, installationId? }` | Join existing `WAITING`/`READY` room. |
| `player-ready` | — | `{ ready? }` | Toggle player ready status in lobby. |
| `start-game` | — | `{}` | Host starts game when `minPlayers` are ready. |
| `make-move` | `game-action`, `uno:action` | Game-specific move + `expectedVersion?` | Submit move/action for server validation. |
| `request-rematch` | `request-restart` | `{}` | Vote for rematch / next round after `FINISHED`. |
| `cancel-restart` | — | `{}` | Withdraw own pending rematch vote. |
| `reject-restart` | — | `{}` | Decline pending rematch (`RESTART_PENDING` → `FINISHED`). |
| `leave-room` | — | `{}` | Leave room intentionally. |
| `reconnect-room` | `rejoin-room` | `{ roomCode, playerId, sessionToken, mark? }` | Authenticate and recover active room snapshot. |
| `get-room-state` | `request-room-state` | `{}` | Fetch current player snapshot. |

## Server → Client Events

| Event | Payload | Audience |
|---|---|---|
| `room-created` | Authoritative snapshot + `sessionToken?` | Host |
| `room-joined` / `join-success` | Authoritative snapshot + `sessionToken?` | Joiner |
| `room-updated` / `player-joined` / `player-left` | Updated lobby snapshot | Room players |
| `game-started` | Authoritative game snapshot | All players |
| `game-update` | Player-safe snapshot + `lastMove` | All players |
| `game-over` / `game-finished` | Player-safe snapshot + results/scores | All players |
| `rematch-requested` / `restart-requested` | `{ fromName, fromMark, roomStatus, votes, needed }` | Other players |
| `restart-accepted` / `restart-cancelled` / `restart-rejected` | Updated snapshot / actor | Room players |
| `game-restarted` | Reset snapshot with preserved scores | All players |
| `opponent-disconnected` / `player-disconnected` | `{ name, gracePeriodMs, roomStatus }` | Remaining players |
| `opponent-reconnected` / `player-reconnected` | `{ name, state }` | Remaining players |
| `opponent-left` / `room-closed` | `{ roomCode, reason, byName?, message }` | Remaining players |
| `session-recovered` | Full player-safe snapshot | Reconnecting player |
| `session-superseded` | `{ roomCode, message }` | Replaced tab socket |
| `error-response` (`create-error`, `join-error`, `move-error`, `restart-error`, `rejoin-error`) | `{ code, message }` | Caller |
