const { BOARD_SIZE } = require('./tic-tac-toe.constants');
const { isPlainObject } = require('../../../core/validation/payloads');

function isValidCoordinate(value) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < BOARD_SIZE;
}

function isValidMove(board, row, col) {
  return Array.isArray(board) &&
    board.length === BOARD_SIZE &&
    isValidCoordinate(row) &&
    isValidCoordinate(col) &&
    Array.isArray(board[row]) &&
    board[row][col] === '';
}

function validateMovePayload(state, playerId, move) {
  if (!state || typeof state !== 'object') {
    return { ok: false, code: 'INVALID_STATE', message: 'Game state is unavailable.' };
  }
  if (state.status !== 'playing') {
    return { ok: false, code: 'GAME_FINISHED', message: 'Game is not in progress.' };
  }
  if (typeof playerId !== 'string' || !playerId) {
    return { ok: false, code: 'UNAUTHORIZED_PLAYER', message: 'Invalid player identity.' };
  }

  const player = state.players.find(p => p.playerId === playerId);
  if (!player) {
    return { ok: false, code: 'UNAUTHORIZED_PLAYER', message: 'You are not a player in this game.' };
  }
  if (state.currentPlayerId !== playerId || state.currentTurn !== player.mark) {
    return { ok: false, code: 'WRONG_TURN', message: "It's not your turn!" };
  }
  if (!isPlainObject(move)) {
    return { ok: false, code: 'INVALID_PAYLOAD', message: 'Invalid move payload.' };
  }
  if (move.expectedVersion !== undefined) {
    if (!Number.isInteger(move.expectedVersion) || move.expectedVersion !== state.version) {
      return { ok: false, code: 'STALE_STATE', message: 'Game state has changed. Please try again.' };
    }
  }
  if (!isValidCoordinate(move.row) || !isValidCoordinate(move.col)) {
    return { ok: false, code: 'INVALID_COORDINATES', message: 'Invalid move — coordinates must be integers between 0 and 2.' };
  }
  if (state.board[move.row][move.col] !== '') {
    return { ok: false, code: 'CELL_OCCUPIED', message: 'Invalid move — cell already taken.' };
  }

  return { ok: true, row: move.row, col: move.col, mark: player.mark, player };
}

module.exports = { isValidCoordinate, isValidMove, validateMove: validateMovePayload };
