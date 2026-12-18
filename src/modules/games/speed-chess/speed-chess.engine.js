const metadata = require('./speed-chess.metadata');
const { MARKS, TIME_PRESETS, DEFAULT_TIME_CONTROL } = require('./speed-chess.constants');
const {
  createInitialState,
  reset,
  cloneBoard,
  isInCheck,
  getLegalMovesForSquare,
  getAllLegalMoves,
  applyMoveRaw,
  buildSAN,
  isInsufficientMaterial,
} = require('./speed-chess.rules');
const { isPlainObject } = require('../../../core/validation/payloads');

function validateConfiguration(config = {}) {
  if (config !== undefined && !isPlainObject(config)) {
    return { ok: false, code: 'INVALID_CONFIG', message: 'Invalid game configuration.' };
  }
  if (config?.maxPlayers !== undefined && config.maxPlayers !== 2) {
    return { ok: false, code: 'INVALID_CONFIG', message: 'Speed Chess requires exactly 2 players.' };
  }
  const timeControl = config?.timeControl && TIME_PRESETS[config.timeControl]
    ? config.timeControl
    : DEFAULT_TIME_CONTROL;
  const normalized = { maxPlayers: 2, timeControl };
  if (config?.baseMs !== undefined) {
    if (!Number.isInteger(config.baseMs) || config.baseMs < 50 || config.baseMs > 3600000) {
      return { ok: false, code: 'INVALID_CONFIG', message: 'Invalid baseMs.' };
    }
    normalized.baseMs = config.baseMs;
  }
  return { ok: true, config: normalized };
}

function finishGame(state, winnerColor, reason) {
  const winnerPlayer = winnerColor ? state.players.find(p => p.mark === winnerColor) : null;
  state.status = 'finished';
  state.winner = winnerColor || null;
  state.winnerPlayerId = winnerPlayer ? winnerPlayer.playerId : null;
  state.winnerName = winnerPlayer ? winnerPlayer.name : null;
  state.winReason = reason;
  state.currentPlayerId = null;
}

function validateMove(state, playerId, move) {
  if (!state || state.status !== 'playing') {
    return { ok: false, code: 'GAME_FINISHED', message: 'Match has already finished.' };
  }
  if (!isPlainObject(move)) {
    return { ok: false, code: 'INVALID_MOVE', message: 'Invalid move payload.' };
  }
  if (move.expectedVersion !== undefined && move.expectedVersion !== state.version) {
    return { ok: false, code: 'STALE_STATE', message: 'Game state changed. Syncing latest board.' };
  }
  const player = state.players.find(p => p.playerId === playerId);
  if (!player) {
    return { ok: false, code: 'UNAUTHORIZED', message: 'You are not a player in this match.' };
  }
  if (move.type === 'resign' || move.type === 'flag') {
    return { ok: true, player };
  }
  if (player.mark !== state.turn) {
    return { ok: false, code: 'NOT_YOUR_TURN', message: 'Wait for your turn.' };
  }
  const { from, to } = move;
  if (!isPlainObject(from) || !isPlainObject(to) ||
      !Number.isInteger(from.r) || !Number.isInteger(from.c) ||
      !Number.isInteger(to.r) || !Number.isInteger(to.c)) {
    return { ok: false, code: 'INVALID_COORDS', message: 'Invalid square coordinates.' };
  }
  const legalMoves = getLegalMovesForSquare(state, from.r, from.c);
  const chosen = legalMoves.find(m => m.to.r === to.r && m.to.c === to.c);
  if (!chosen) {
    return { ok: false, code: 'ILLEGAL_MOVE', message: 'Illegal chess move.' };
  }
  return { ok: true, player, chosen };
}

function applyMove(state, playerId, move) {
  if (!state || state.status !== 'playing') {
    return { ok: false, code: 'GAME_FINISHED', message: 'Match has already finished.' };
  }
  if (!isPlainObject(move)) {
    return { ok: false, code: 'INVALID_MOVE', message: 'Invalid move payload.' };
  }
  if (move.expectedVersion !== undefined && move.expectedVersion !== state.version) {
    return { ok: false, code: 'STALE_STATE', message: 'Game state changed. Syncing latest board.' };
  }

  const player = state.players.find(p => p.playerId === playerId);
  if (!player) {
    return { ok: false, code: 'UNAUTHORIZED', message: 'You are not a player in this match.' };
  }

  const now = Date.now();
  const elapsed = Math.max(0, now - (state.lastTurnStartedAt || now));

  if (move.type === 'resign') {
    const winnerColor = player.mark === 'w' ? 'b' : 'w';
    state.version += 1;
    finishGame(state, winnerColor, `${player.name} resigned.`);
    return { ok: true, outcome: 'win', state };
  }

  if (move.type === 'flag') {
    const activeColor = state.turn;
    if (state.clocks[activeColor] - elapsed > 250) {
      return { ok: false, code: 'CLOCK_NOT_EXPIRED', message: 'Clock has not expired yet.' };
    }
    state.clocks[activeColor] = 0;
    const winnerColor = activeColor === 'w' ? 'b' : 'w';
    state.version += 1;
    finishGame(state, winnerColor, 'Victory on time (Flag Fall).');
    return { ok: true, outcome: 'win', state };
  }

  if (player.mark !== state.turn) {
    return { ok: false, code: 'NOT_YOUR_TURN', message: 'Wait for your turn.' };
  }

  // Deduct elapsed clock for active player
  state.clocks[state.turn] = Math.max(0, state.clocks[state.turn] - elapsed);
  if (state.clocks[state.turn] === 0) {
    const winnerColor = state.turn === 'w' ? 'b' : 'w';
    state.version += 1;
    finishGame(state, winnerColor, 'Victory on time (Flag Fall).');
    return { ok: true, outcome: 'win', state };
  }

  const { from, to } = move;
  if (!isPlainObject(from) || !isPlainObject(to) ||
      !Number.isInteger(from.r) || !Number.isInteger(from.c) ||
      !Number.isInteger(to.r) || !Number.isInteger(to.c)) {
    return { ok: false, code: 'INVALID_COORDS', message: 'Invalid square coordinates.' };
  }

  const legalMoves = getLegalMovesForSquare(state, from.r, from.c);
  const chosen = legalMoves.find(m => m.to.r === to.r && m.to.c === to.c);
  if (!chosen) {
    return { ok: false, code: 'ILLEGAL_MOVE', message: 'Illegal chess move.' };
  }

  const piece = state.board[chosen.from.r][chosen.from.c];
  const targetPiece = chosen.enPassant
    ? state.board[chosen.from.r][chosen.to.c]
    : state.board[chosen.to.r][chosen.to.c];

  if (targetPiece) {
    state.captured[piece.color].push(targetPiece.type);
  }

  const san = buildSAN(chosen, piece, Boolean(targetPiece));
  applyMoveRaw(state.board, chosen);

  if (piece.type === 'k') {
    if (piece.color === 'w') { state.castling.wK = false; state.castling.wQ = false; }
    else { state.castling.bK = false; state.castling.bQ = false; }
  }
  if (chosen.from.r === 7 && chosen.from.c === 0) state.castling.wQ = false;
  if (chosen.from.r === 7 && chosen.from.c === 7) state.castling.wK = false;
  if (chosen.from.r === 0 && chosen.from.c === 0) state.castling.bQ = false;
  if (chosen.from.r === 0 && chosen.from.c === 7) state.castling.bK = false;
  if (chosen.to.r === 7 && chosen.to.c === 0) state.castling.wQ = false;
  if (chosen.to.r === 7 && chosen.to.c === 7) state.castling.wK = false;
  if (chosen.to.r === 0 && chosen.to.c === 0) state.castling.bQ = false;
  if (chosen.to.r === 0 && chosen.to.c === 7) state.castling.bK = false;

  state.enPassant = chosen.doublePawn
    ? { r: (chosen.from.r + chosen.to.r) / 2, c: chosen.from.c }
    : null;

  // Add Blitz increment to completed player
  state.clocks[piece.color] += state.incrementMs;
  state.lastTurnStartedAt = now;

  state.turn = state.turn === 'w' ? 'b' : 'w';
  state.currentTurn = state.turn;
  if (state.turn === 'w') state.fullMoveNumber += 1;

  const nextLegal = getAllLegalMoves(state, state.turn);
  const nextInCheck = isInCheck(state.board, state.turn);
  const suffix = nextLegal.length === 0 && nextInCheck ? '#' : (nextInCheck ? '+' : '');

  state.history.push({
    moveNumber: state.fullMoveNumber - (state.turn === 'w' ? 1 : 0),
    color: piece.color,
    san: `${san}${suffix}`,
  });
  state.lastMove = { from: chosen.from, to: chosen.to };
  state.version += 1;

  if (nextLegal.length === 0) {
    if (nextInCheck) {
      finishGame(state, piece.color, 'Victory by Checkmate.');
      return { ok: true, outcome: 'win', state, lastMove: state.lastMove };
    }
    finishGame(state, null, 'Draw by Stalemate.');
    return { ok: true, outcome: 'draw', state, lastMove: state.lastMove };
  }

  if (isInsufficientMaterial(state.board)) {
    finishGame(state, null, 'Draw by Insufficient Material.');
    return { ok: true, outcome: 'draw', state, lastMove: state.lastMove };
  }

  const nextPlayer = state.players.find(p => p.mark === state.turn);
  state.currentPlayerId = nextPlayer ? nextPlayer.playerId : null;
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
    winReason: state.winReason || null,
  };
}

function getPublicState(state, playerId) {
  if (!state) return null;
  const player = state.players.find(p => p.playerId === playerId);
  const activeColor = state.turn;
  const legalMoves = state.status === 'playing' && player?.mark === activeColor
    ? getAllLegalMoves(state, activeColor).map(m => ({
      from: m.from,
      to: m.to,
      capture: Boolean(m.capture),
    }))
    : [];

  return {
    gameId: 'speed-chess',
    board: cloneBoard(state.board),
    turn: state.turn,
    currentTurn: state.turn,
    yourColor: player ? player.mark : null,
    inCheck: state.status === 'playing' ? isInCheck(state.board, state.turn) : false,
    legalMoves,
    clocks: { ...state.clocks },
    incrementMs: state.incrementMs,
    lastTurnStartedAt: state.lastTurnStartedAt,
    serverNow: Date.now(),
    timeControl: state.timeControl,
    castling: state.castling ? { ...state.castling } : undefined,
    enPassant: state.enPassant ? { ...state.enPassant } : null,
    lastMove: state.lastMove,
    history: state.history,
    captured: state.captured,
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
};
