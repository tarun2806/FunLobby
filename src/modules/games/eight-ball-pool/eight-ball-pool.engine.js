/**
 * 8-Ball Pool Engine — implements FunLobby's shared game contract.
 */
'use strict';

const metadata = require('./eight-ball-pool.metadata');
const { STATES, MAX_POWER, MIN_POWER } = require('./eight-ball-pool.constants');
const { simulateShot } = require('./eight-ball-pool.physics');
const { isValidCuePlacement, evaluateShot } = require('./eight-ball-pool.rules');
const { createInitialState, resetState } = require('./eight-ball-pool.state');

function validateConfiguration(config = {}) {
  if (config !== undefined && (typeof config !== 'object' || config === null || Array.isArray(config))) {
    return { ok: false, code: 'INVALID_CONFIG', message: 'Invalid game configuration.' };
  }
  if (config?.maxPlayers !== undefined && config.maxPlayers !== 2) {
    return { ok: false, code: 'INVALID_CONFIG', message: '8-Ball Pool requires exactly 2 players.' };
  }
  return { ok: true, config: { maxPlayers: 2 } };
}

function getPlayerByRole(state, role) {
  return state.players.find((p) => p.role === role) || null;
}

function getPlayerRole(state, playerId) {
  const p = state.players.find((pl) => pl.playerId === playerId || pl.id === playerId);
  return p ? p.role : null;
}

function validateMove(state, playerId, move) {
  if (!state || state.phase === STATES.GAME_OVER) {
    return { ok: false, code: 'GAME_FINISHED', message: 'The match is already over.' };
  }

  const role = getPlayerRole(state, playerId);
  if (!role) {
    return { ok: false, code: 'UNAUTHORIZED', message: 'Player is not in this match.' };
  }

  if (role !== state.turn) {
    return { ok: false, code: 'NOT_YOUR_TURN', message: 'Wait for your turn.' };
  }

  if (!move || typeof move !== 'object') {
    return { ok: false, code: 'INVALID_MOVE', message: 'Invalid move payload.' };
  }

  if (move.type === 'place-cue') {
    if (state.phase !== STATES.BREAK_HAND && state.phase !== STATES.BALL_IN_HAND) {
      return { ok: false, code: 'INVALID_PHASE', message: 'Ball-in-hand is not active.' };
    }
    const isBreak = state.phase === STATES.BREAK_HAND;
    if (!isValidCuePlacement(state.balls, move.x, move.y, isBreak)) {
      return {
        ok: false,
        code: 'INVALID_PLACEMENT',
        message: isBreak
          ? 'Cue ball must be placed behind the head string without overlapping another ball.'
          : 'Cue ball must be placed on the felt without overlapping another ball.',
      };
    }
    return { ok: true };
  }

  if (move.type === 'shot') {
    if (
      state.phase !== STATES.AIMING &&
      state.phase !== STATES.BREAK_HAND &&
      state.phase !== STATES.BALL_IN_HAND
    ) {
      return { ok: false, code: 'INVALID_PHASE', message: 'Cannot shoot right now.' };
    }
    const angle = Number(move.angle);
    const power = Number(move.power);
    if (!Number.isFinite(angle)) {
      return { ok: false, code: 'INVALID_MOVE', message: 'Invalid aim angle.' };
    }
    if (!Number.isFinite(power) || power < MIN_POWER || power > MAX_POWER) {
      return {
        ok: false,
        code: 'INVALID_MOVE',
        message: `Shot power must be between ${MIN_POWER} and ${MAX_POWER}.`,
      };
    }
    return { ok: true };
  }

  return { ok: false, code: 'INVALID_MOVE', message: `Unknown move type: ${move.type}` };
}

function applyMove(state, playerId, move) {
  const validation = validateMove(state, playerId, move);
  if (!validation.ok) {
    return validation;
  }

  if (move.type === 'place-cue') {
    state.balls = state.balls.map((b) =>
      b.id === 0
        ? { ...b, x: Math.round(move.x * 100) / 100, y: Math.round(move.y * 100) / 100, pocketed: false }
        : b
    );
    state.version = (state.version || 0) + 1;
    return { ok: true, outcome: 'continue', state };
  }

  // move.type === 'shot'
  const angle = Number(move.angle);
  const power = Number(move.power);
  const spinX = Math.max(-1, Math.min(1, Number(move.spinX) || 0));
  const spinY = Math.max(-1, Math.min(1, Number(move.spinY) || 0));

  const cueBefore = state.balls.find((b) => b.id === 0);
  const preShotBalls = state.balls.map((b) => ({ ...b }));
  const simResult = simulateShot(state.balls, { angle, power, spinX, spinY });
  const outcome = evaluateShot(state, simResult);

  const nextScores = { ...state.scores };
  if (outcome.phase === STATES.GAME_OVER && outcome.winnerRole) {
    nextScores[outcome.winnerRole] = (nextScores[outcome.winnerRole] || 0) + 1;
  }

  state.balls = outcome.balls;
  state.turn = outcome.turn;
  state.groups = outcome.groups;
  state.phase = outcome.phase;
  state.isBreakShot = outcome.isBreakShot;
  state.winnerRole = outcome.winnerRole;
  state.foulReason = outcome.foulReason;
  state.statusText = outcome.statusText;
  state.shotCount += 1;
  state.version = (state.version || 0) + 1;
  state.scores = nextScores;
  state.lastShot = {
    version: state.shotCount,
    shooterRole: outcome.phase === STATES.GAME_OVER ? state.turn : undefined,
    angle,
    power,
    spinX,
    spinY,
    cueStart: cueBefore ? { x: cueBefore.x, y: cueBefore.y } : null,
    preShotBalls,
    pocketed: simResult.pocketedThisShot,
  };

  return {
    ok: true,
    outcome: outcome.phase === STATES.GAME_OVER ? 'finished' : 'continue',
    state,
  };
}

function getGameStatus(state) {
  return state.phase === STATES.GAME_OVER ? 'finished' : 'playing';
}

function getResult(state) {
  if (state.phase !== STATES.GAME_OVER) {
    return null;
  }
  const winnerPlayer = getPlayerByRole(state, state.winnerRole);
  return {
    winner: state.winnerRole,
    winnerPlayerId: winnerPlayer ? winnerPlayer.playerId : null,
    winnerName: winnerPlayer ? winnerPlayer.name : null,
    isDraw: false,
    reason: state.statusText,
    scores: state.scores,
  };
}

function getPublicState(state) {
  return {
    gameId: metadata.id,
    players: state.players,
    balls: state.balls,
    turn: state.turn,
    groups: state.groups,
    phase: state.phase,
    isBreakShot: state.isBreakShot,
    winnerRole: state.winnerRole,
    foulReason: state.foulReason,
    statusText: state.statusText,
    shotCount: state.shotCount,
    version: state.version,
    lastShot: state.lastShot,
    scores: state.scores,
    status: getGameStatus(state),
    result: getResult(state),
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
  reset: resetState,
};
