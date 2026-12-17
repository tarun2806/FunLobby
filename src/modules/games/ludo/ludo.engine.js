const metadata = require('./ludo.metadata');
const { MIN_PLAYERS, MAX_PLAYERS } = require('./ludo.constants');
const { createInitialState, reset } = require('./ludo.state');
const { getValidTokenIndices, applyTokenMove } = require('./ludo.rules');
const { isPlainObject } = require('../../../core/validation/payloads');

function validateConfiguration(config = {}) {
  if (config !== undefined && !isPlainObject(config)) {
    return { ok: false, code: 'INVALID_CONFIG', message: 'Invalid game configuration.' };
  }
  const maxPlayers = config?.maxPlayers !== undefined ? config.maxPlayers : MAX_PLAYERS;
  if (!Number.isInteger(maxPlayers) || maxPlayers < MIN_PLAYERS || maxPlayers > MAX_PLAYERS) {
    return { ok: false, code: 'INVALID_CONFIG', message: `Ludo supports ${MIN_PLAYERS} to ${MAX_PLAYERS} players.` };
  }
  const normalized = { maxPlayers };
  if (config?.seedRolls !== undefined) {
    if (!Array.isArray(config.seedRolls) || !config.seedRolls.every(n => Number.isInteger(n) && n >= 1 && n <= 6)) {
      return { ok: false, code: 'INVALID_CONFIG', message: 'Invalid seedRolls.' };
    }
    normalized.seedRolls = [...config.seedRolls];
  }
  return { ok: true, config: normalized };
}

function advanceTurn(state) {
  state.consecutiveSixes = 0;
  state.turnIndex = (state.turnIndex + 1) % state.players.length;
  state.currentPlayerId = state.players[state.turnIndex].playerId;
  state.phase = 'ROLLING';
  state.validTokens = [];
}

function validateMove(state, playerId, move) {
  if (!state || state.status !== 'playing') {
    return { ok: false, code: 'GAME_FINISHED', message: 'Match has already finished.' };
  }
  if (!isPlainObject(move)) {
    return { ok: false, code: 'INVALID_MOVE', message: 'Invalid move payload.' };
  }
  const currentPlayer = state.players[state.turnIndex];
  if (!currentPlayer || currentPlayer.playerId !== playerId) {
    return { ok: false, code: 'NOT_YOUR_TURN', message: 'Wait for your turn.' };
  }

  if (move.type === 'roll') {
    if (state.phase !== 'ROLLING') {
      return { ok: false, code: 'ALREADY_ROLLED', message: 'Select a token to move first.' };
    }
    return { ok: true, action: 'roll', player: currentPlayer };
  }

  if (move.type === 'move') {
    if (state.phase !== 'SELECTING') {
      return { ok: false, code: 'ROLL_FIRST', message: 'Roll the dice first.' };
    }
    if (!Number.isInteger(move.tokenIndex) || !state.validTokens.includes(move.tokenIndex)) {
      return { ok: false, code: 'INVALID_TOKEN', message: 'Select a valid highlighted token.' };
    }
    return { ok: true, action: 'move', tokenIndex: move.tokenIndex, player: currentPlayer };
  }

  return { ok: false, code: 'INVALID_MOVE', message: 'Unknown Ludo action.' };
}

function applyMove(state, playerId, move) {
  const check = validateMove(state, playerId, move);
  if (!check.ok) return check;

  const { player, action } = check;

  if (action === 'roll') {
    const dice = (state.seedRolls && state.seedRolls.length > 0)
      ? state.seedRolls.shift()
      : (Math.floor(Math.random() * 6) + 1);
    state.dice = dice;

    if (dice === 6) {
      state.consecutiveSixes += 1;
      if (state.consecutiveSixes >= 3) {
        state.lastEvent = `${player.name} rolled three 6s! Turn forfeited.`;
        advanceTurn(state);
        state.version += 1;
        return { ok: true, outcome: 'continue', state, lastMove: { type: 'roll', dice, forfeited: true } };
      }
    } else {
      state.consecutiveSixes = 0;
    }

    const validTokens = getValidTokenIndices(player, dice);
    if (validTokens.length === 0) {
      state.lastEvent = `${player.name} rolled ${dice} — no valid moves.`;
      advanceTurn(state);
      state.version += 1;
      return { ok: true, outcome: 'continue', state, lastMove: { type: 'roll', dice, noMoves: true } };
    }

    state.validTokens = validTokens;
    state.phase = 'SELECTING';
    state.lastEvent = `${player.name} rolled ${dice}! Choose a token.`;
    state.version += 1;
    return { ok: true, outcome: 'continue', state, lastMove: { type: 'roll', dice } };
  }

  // action === 'move'
  const res = applyTokenMove(state, player, check.tokenIndex, state.dice);
  state.validTokens = [];

  if (res.won) {
    state.status = 'finished';
    state.phase = 'GAME_OVER';
    state.winner = player.playerId;
    state.winnerPlayerId = player.playerId;
    state.winnerName = player.name;
    state.currentPlayerId = null;
    state.lastEvent = `🏆 ${player.name} wins Ludo!`;
    state.version += 1;
    return { ok: true, outcome: 'win', state, lastMove: { type: 'move', ...res } };
  }

  if (res.bonusTurn) {
    state.phase = 'ROLLING';
  } else {
    advanceTurn(state);
  }
  state.version += 1;
  return { ok: true, outcome: 'continue', state, lastMove: { type: 'move', ...res } };
}

function getGameStatus(state) {
  return state ? state.status : 'unknown';
}

function getResult(state) {
  if (!state) return null;
  return {
    status: state.status,
    phase: state.phase,
    winner: state.winner || null,
    winnerPlayerId: state.winnerPlayerId || null,
    winnerName: state.winnerName || null,
  };
}

function getPublicState(state, playerId) {
  if (!state) return null;
  return {
    gameId: 'ludo',
    status: state.status,
    phase: state.phase,
    turnIndex: state.turnIndex,
    currentPlayerId: state.currentPlayerId,
    dice: state.dice,
    consecutiveSixes: state.consecutiveSixes,
    validTokens: state.currentPlayerId === playerId ? [...state.validTokens] : [],
    lastEvent: state.lastEvent,
    players: state.players.map(p => ({
      playerId: p.playerId,
      name: p.name,
      colorId: p.colorId,
      colorName: p.colorName,
      hex: p.hex,
      light: p.light,
      startOffset: p.startOffset,
      tokens: [...p.tokens],
      homeCount: p.tokens.filter(s => s === 56).length,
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
