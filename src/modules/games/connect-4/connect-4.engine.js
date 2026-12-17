const metadata = require('./connect-4.metadata');
const { MARKS } = require('./connect-4.constants');
const { createInitialState, createBoard, cloneBoard, reset } = require('./connect-4.state');
const { validateMove } = require('./connect-4.validation');
const { checkWin, checkDraw, getAvailableRow } = require('./connect-4.rules');
const { isPlainObject } = require('../../../core/validation/payloads');

function validateConfiguration(config = {}) {
  if (config !== undefined && !isPlainObject(config)) {
    return { ok: false, code: 'INVALID_CONFIG', message: 'Invalid game configuration.' };
  }
  if (config?.maxPlayers !== undefined && config.maxPlayers !== 2) {
    return { ok: false, code: 'INVALID_CONFIG', message: 'Connect 4 requires exactly 2 players.' };
  }
  return { ok: true, config: { maxPlayers: 2 } };
}

function applyMove(state, playerId, move) {
  const check = validateMove(state, playerId, move);
  if (!check.ok) return check;

  const { row, col, mark, player } = check;
  state.board[row][col] = mark;
  state.moveCount += 1;
  state.version += 1;
  state.lastMove = { row, col, mark };

  const winCells = checkWin(state.board, row, col, mark);
  if (winCells) {
    state.status = 'finished';
    state.winner = mark;
    state.winnerPlayerId = player.playerId;
    state.winnerName = player.name;
    state.winCells = winCells.map(pair => [...pair]);
    state.currentPlayerId = null;
    return { ok: true, outcome: 'win', state, lastMove: state.lastMove };
  }

  if (checkDraw(state.board)) {
    state.status = 'finished';
    state.winner = null;
    state.winnerPlayerId = null;
    state.winnerName = null;
    state.winCells = [];
    state.currentPlayerId = null;
    return { ok: true, outcome: 'draw', state, lastMove: state.lastMove };
  }

  const nextPlayer = state.players.find(p => p.playerId !== playerId);
  state.currentTurn = nextPlayer.mark;
  state.currentPlayerId = nextPlayer.playerId;
  return { ok: true, outcome: 'continue', state, lastMove: state.lastMove };
}

function getGameStatus(state) {
  return state ? state.status : 'unknown';
}

function getResult(state) {
  if (!state) return null;
  return {
    status: state.status,
    winner: state.winner || null,
    winnerPlayerId: state.winnerPlayerId || null,
    winnerName: state.winnerName || null,
    winCells: (state.winCells || []).map(pair => [...pair]),
  };
}

function getPublicState(state, playerId) {
  if (!state) return null;
  const player = state.players.find(p => p.playerId === playerId);
  return {
    board: cloneBoard(state.board),
    currentTurn: state.currentTurn,
    currentPlayerId: state.currentPlayerId,
    status: state.status,
    yourMark: player ? player.mark : null,
    lastMove: state.lastMove ? { ...state.lastMove } : null,
    version: state.version,
    ...getResult(state),
  };
}

module.exports = {
  id: metadata.id,
  metadata,
  MARKS,
  validateConfiguration,
  createInitialState,
  validateMove,
  applyMove,
  getGameStatus,
  getResult,
  getPublicState,
  reset,
  createBoard,
  getAvailableRow,
  checkWin,
  checkDraw,
};
