const metadata = require('./uno.metadata');
const { MIN_PLAYERS, MAX_PLAYERS, TARGET_SCORE } = require('./uno.constants');
const { createInitialState, reset } = require('./uno.state');
const { canPlayCard, isWild, isValidWildColor } = require('./uno.card-validator');
const {
  applyPlayCard,
  applyDrawAction,
  applyPassDrawn,
  applyDeclareUno,
  applyCatchUno,
} = require('./uno.rules');
const { getPublicState } = require('./uno.visibility');
const { isPlainObject } = require('../../../core/validation/payloads');

function fail(code, message) {
  return { ok: false, code, message };
}

function validateConfiguration(config = {}) {
  if (config !== undefined && !isPlainObject(config)) {
    return fail('INVALID_CONFIG', 'Invalid UNO configuration.');
  }
  const maxPlayers = config?.maxPlayers !== undefined ? config.maxPlayers : MAX_PLAYERS;
  if (!Number.isInteger(maxPlayers) || maxPlayers < MIN_PLAYERS || maxPlayers > MAX_PLAYERS) {
    return fail('INVALID_CONFIG', `UNO supports between ${MIN_PLAYERS} and ${MAX_PLAYERS} players.`);
  }
  const targetScore = config?.targetScore !== undefined ? config.targetScore : TARGET_SCORE;
  if (!Number.isInteger(targetScore) || targetScore < 50 || targetScore > 5000) {
    return fail('INVALID_CONFIG', 'Target score must be an integer between 50 and 5000.');
  }
  return { ok: true, config: { maxPlayers, targetScore } };
}

function findPlayerIndex(state, playerId) {
  return state.players.findIndex(p => p.playerId === playerId);
}

function validateMove(state, playerId, move) {
  if (!state || typeof state !== 'object') {
    return fail('INVALID_STATE', 'Game state is unavailable.');
  }
  if (state.status !== 'playing' || state.phase !== 'playing') {
    return fail('GAME_FINISHED', 'Round is not in progress.');
  }
  if (typeof playerId !== 'string' || !playerId) {
    return fail('UNAUTHORIZED_PLAYER', 'Invalid player identity.');
  }
  const playerIndex = findPlayerIndex(state, playerId);
  if (playerIndex === -1) {
    return fail('UNAUTHORIZED_PLAYER', 'You are not a player in this game.');
  }
  if (!isPlainObject(move)) {
    return fail('INVALID_PAYLOAD', 'Invalid move payload.');
  }
  if (move.expectedVersion !== undefined) {
    if (!Number.isInteger(move.expectedVersion) || move.expectedVersion !== state.version) {
      return fail('STALE_STATE', 'Game state has changed. Please try again.');
    }
  }

  const player = state.players[playerIndex];

  if (move.type === 'declareUno') {
    if (player.declaredUno) {
      return fail('ALREADY_DECLARED', 'UNO already declared.');
    }
    const isMyTurn = playerIndex === state.currentPlayerIndex;
    const validTiming = (player.hand.length === 2 && isMyTurn) || player.hand.length === 1;
    if (!validTiming) {
      return fail('INVALID_ACTION', 'You can only declare UNO with 1 card (or 2 cards on your turn before playing).');
    }
    return { ok: true, action: 'declareUno', playerIndex };
  }

  if (move.type === 'catchUno') {
    if (typeof move.targetPlayerId !== 'string' || !move.targetPlayerId) {
      return fail('INVALID_PAYLOAD', 'Target player is required.');
    }
    if (move.targetPlayerId === playerId) {
      return fail('INVALID_ACTION', 'You cannot catch yourself.');
    }
    const target = state.players.find(p => p.playerId === move.targetPlayerId);
    if (!target) {
      return fail('PLAYER_NOT_FOUND', 'Target player not found.');
    }
    if (target.hand.length !== 1 || target.declaredUno) {
      return fail('NOT_CATCHABLE', 'That player is not vulnerable to an UNO penalty.');
    }
    return { ok: true, action: 'catchUno', playerIndex, target };
  }

  // Turn-bound actions below
  if (playerIndex !== state.currentPlayerIndex) {
    return fail('WRONG_TURN', "It's not your turn!");
  }

  if (move.type === 'draw') {
    if (state.drawnCardPending) {
      return fail('DRAWN_CARD_PENDING', 'Play your drawn card or pass your turn.');
    }
    return { ok: true, action: 'draw', playerIndex };
  }

  if (move.type === 'pass') {
    if (!state.drawnCardPending || state.drawnCardPending.playerId !== playerId) {
      return fail('INVALID_ACTION', 'You must draw a card before passing.');
    }
    return { ok: true, action: 'pass', playerIndex };
  }

  if (move.type === 'play') {
    if (typeof move.cardId !== 'string' || !move.cardId) {
      return fail('INVALID_CARD', 'Card ID is required.');
    }
    const handIndex = player.hand.findIndex(c => c.id === move.cardId);
    if (handIndex === -1) {
      return fail('INVALID_CARD', 'Card is not in your hand.');
    }
    const card = player.hand[handIndex];
    const playCheck = canPlayCard(state, card, player.hand);
    if (!playCheck.ok) return playCheck;

    if (isWild(card) && !isValidWildColor(move.color)) {
      return fail('INVALID_COLOR', 'Choose a valid wild color (red, blue, green, or yellow).');
    }

    return {
      ok: true,
      action: 'play',
      playerIndex,
      handIndex,
      card,
      color: isWild(card) ? move.color : card.color,
    };
  }

  return fail('INVALID_ACTION', 'Unsupported UNO move type.');
}

function applyMove(state, playerId, move) {
  const check = validateMove(state, playerId, move);
  if (!check.ok) return check;

  const player = state.players[check.playerIndex];

  switch (check.action) {
    case 'declareUno':
      return applyDeclareUno(state, player);
    case 'catchUno':
      return applyCatchUno(state, player, check.target);
    case 'draw':
      return applyDrawAction(state, check.playerIndex);
    case 'pass':
      return applyPassDrawn(state, player);
    case 'play':
      return applyPlayCard(state, check.playerIndex, check.handIndex, check.color);
    default:
      return fail('INVALID_ACTION', 'Unsupported UNO action.');
  }
}

function getGameStatus(state) {
  return state ? state.status : 'unknown';
}

function getResult(state) {
  if (!state) return null;
  return {
    status: state.status,
    phase: state.phase,
    winner: state.roundWinner || null,
    winnerPlayerId: state.roundWinner || null,
    winnerName: state.roundWinnerName || null,
    roundPoints: state.roundPoints || 0,
    matchWinner: state.matchWinner || null,
    matchWinnerName: state.matchWinnerName || null,
    scores: Object.fromEntries(state.players.map(p => [p.playerId, p.score || 0])),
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
