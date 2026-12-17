const { COLS } = require('./connect-4.constants');
const { getAvailableRow } = require('./connect-4.rules');
const { isPlainObject } = require('../../../core/validation/payloads');

function validateMove(state, playerId, move) {
  if (!state || state.status !== 'playing') {
    return { ok: false, code: 'GAME_FINISHED', message: 'Game has already finished.' };
  }
  if (!isPlainObject(move)) {
    return { ok: false, code: 'INVALID_MOVE', message: 'Invalid move payload.' };
  }
  if (move.expectedVersion !== undefined && move.expectedVersion !== state.version) {
    return { ok: false, code: 'STALE_STATE', message: 'Game state changed. Syncing latest board.' };
  }

  const player = state.players.find(p => p.playerId === playerId);
  if (!player) {
    return { ok: false, code: 'UNAUTHORIZED', message: 'You are not a player in this game.' };
  }
  if (player.mark !== state.currentTurn) {
    return { ok: false, code: 'NOT_YOUR_TURN', message: 'Wait for your turn.' };
  }

  const { col } = move;
  if (!Number.isInteger(col) || col < 0 || col >= COLS) {
    return { ok: false, code: 'INVALID_COORDS', message: 'Column must be between 0 and 6.' };
  }

  const row = getAvailableRow(state.board, col);
  if (row === -1) {
    return { ok: false, code: 'COLUMN_FULL', message: 'That column is full.' };
  }

  return { ok: true, row, col, mark: player.mark, player };
}

module.exports = { validateMove };
