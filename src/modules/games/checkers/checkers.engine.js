const metadata = require('./checkers.metadata');
const { MIN_PLAYERS, MAX_PLAYERS, RED, BLACK } = require('./checkers.constants');
const { createInitialState, reset } = require('./checkers.state');
const { toSquareNumber, getPieceMoves, getLegalMovesForPlayer } = require('./checkers.rules');
const { isPlainObject } = require('../../../core/validation/payloads');

function validateConfiguration(config = {}) {
  if (config !== undefined && !isPlainObject(config)) {
    return { ok: false, code: 'INVALID_CONFIG', message: 'Invalid game configuration.' };
  }
  if (config?.maxPlayers !== undefined && config.maxPlayers !== 2) {
    return { ok: false, code: 'INVALID_CONFIG', message: `Checkers requires ${MIN_PLAYERS} players.` };
  }
  return { ok: true, config: { maxPlayers: MAX_PLAYERS } };
}

function validateMove(state, playerId, move) {
  if (!state || state.status !== 'playing') {
    return { ok: false, code: 'GAME_FINISHED', message: 'Match has already finished.' };
  }
  if (!isPlainObject(move)) {
    return { ok: false, code: 'INVALID_MOVE', message: 'Invalid move payload.' };
  }
  const player = state.players.find(p => p.playerId === playerId);
  if (!player) {
    return { ok: false, code: 'UNAUTHORIZED', message: 'You are not a player in this match.' };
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

  const { moves, mustCapture } = getLegalMovesForPlayer(state.board, state.turn, state.lockedJumpPos);
  const chosen = moves.find(m => m.fromR === from.r && m.fromC === from.c && m.toR === to.r && m.toC === to.c);
  if (!chosen) {
    return {
      ok: false,
      code: mustCapture ? 'MUST_CAPTURE' : 'ILLEGAL_MOVE',
      message: mustCapture ? 'A capture jump is mandatory.' : 'Illegal checkers move.',
    };
  }
  return { ok: true, player, chosen };
}

function applyMove(state, playerId, move) {
  const check = validateMove(state, playerId, move);
  if (!check.ok) return check;

  const { chosen } = check;
  const piece = state.board[chosen.fromR][chosen.fromC];
  const wasKing = piece.isKing;
  const startSq = toSquareNumber(chosen.fromR, chosen.fromC);
  const endSq = toSquareNumber(chosen.toR, chosen.toC);

  state.board[chosen.toR][chosen.toC] = piece;
  state.board[chosen.fromR][chosen.fromC] = null;

  if (chosen.isJump) {
    state.board[chosen.capturedR][chosen.capturedC] = null;
    if (state.activeChainNotation.length === 0) {
      state.activeChainNotation.push(startSq);
    }
    state.activeChainNotation.push(endSq);
  }

  let promotedNow = false;
  if (!piece.isKing) {
    if ((piece.color === RED && chosen.toR === 0) || (piece.color === BLACK && chosen.toR === 7)) {
      piece.isKing = true;
      promotedNow = true;
    }
  }

  // Multi-jump continuation (stops immediately if promoted on back rank)
  if (chosen.isJump && !promotedNow) {
    const nextJumps = getPieceMoves(state.board, chosen.toR, chosen.toC).jumps;
    if (nextJumps.length > 0) {
      state.lockedJumpPos = { r: chosen.toR, c: chosen.toC };
      state.version += 1;
      return { ok: true, outcome: 'continue', state, multiJump: true };
    }
  }

  const notation = chosen.isJump
    ? `${state.activeChainNotation.join('x')}${promotedNow ? ' (K)' : ''}`
    : `${startSq}-${endSq}${promotedNow ? ' (K)' : ''}`;

  state.moveHistory.push({
    turnNum: state.moveHistory.length + 1,
    player: state.turn,
    notation,
  });

  if (chosen.isJump || !wasKing) {
    state.noProgressCount = 0;
  } else {
    state.noProgressCount += 1;
  }

  state.lockedJumpPos = null;
  state.activeChainNotation = [];
  state.turn = state.turn === RED ? BLACK : RED;
  const nextPlayer = state.players.find(p => p.mark === state.turn);
  state.currentPlayerId = nextPlayer ? nextPlayer.playerId : null;

  // Check win/draw
  const nextLegal = getLegalMovesForPlayer(state.board, state.turn);
  if (nextLegal.moves.length === 0) {
    const winnerColor = state.turn === RED ? BLACK : RED;
    const winnerPlayer = state.players.find(p => p.mark === winnerColor);
    state.status = 'finished';
    state.winner = winnerColor;
    state.winnerPlayerId = winnerPlayer ? winnerPlayer.playerId : null;
    state.winnerName = winnerPlayer ? winnerPlayer.name : winnerColor;
    state.winReason = `${state.turn === RED ? 'Red' : 'Black'} has no legal moves remaining.`;
    state.currentPlayerId = null;
    state.version += 1;
    return { ok: true, outcome: 'win', state };
  }

  if (state.noProgressCount >= 40) {
    state.status = 'finished';
    state.winner = null;
    state.winnerPlayerId = null;
    state.winnerName = null;
    state.winReason = 'Draw after 40 moves without capture or advancement.';
    state.currentPlayerId = null;
    state.version += 1;
    return { ok: true, outcome: 'draw', state };
  }

  state.version += 1;
  return { ok: true, outcome: 'continue', state };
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
  const legal = state.status === 'playing'
    ? getLegalMovesForPlayer(state.board, state.turn, state.lockedJumpPos)
    : { moves: [], mustCapture: false };

  let redCount = 0;
  let redKings = 0;
  let blackCount = 0;
  let blackKings = 0;
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const p = state.board[r][c];
      if (!p) continue;
      if (p.color === RED) {
        redCount += 1;
        if (p.isKing) redKings += 1;
      } else {
        blackCount += 1;
        if (p.isKing) blackKings += 1;
      }
    }
  }

  return {
    gameId: 'checkers',
    status: state.status,
    board: state.board,
    turn: state.turn,
    currentPlayerId: state.currentPlayerId,
    lockedJumpPos: state.lockedJumpPos,
    mustCapture: legal.mustCapture,
    legalMoves: legal.moves,
    moveHistory: state.moveHistory,
    counts: { redCount, redKings, blackCount, blackKings },
    players: state.players.map(p => ({
      playerId: p.playerId,
      name: p.name,
      mark: p.mark,
      isYou: p.playerId === playerId,
    })),
    version: state.version,
    ...getResult(state),
  };
}

module.exports = {
  id: metadata.id,
  metadata,
  validateConfiguration,
  createInitialState,
  validateMove,
  applyMove,
  getGameStatus,
  getResult,
  getPublicState,
  reset,
};
