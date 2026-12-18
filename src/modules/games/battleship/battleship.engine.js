const metadata = require('./battleship.metadata');
const { MIN_PLAYERS, MAX_PLAYERS, GRID_SIZE, PHASES } = require('./battleship.constants');
const { createInitialState, reset } = require('./battleship.state');
const { validatePlacement, processShot } = require('./battleship.rules');
const { isPlainObject } = require('../../../core/validation/payloads');

function validateConfiguration(config = {}) {
  if (config !== undefined && !isPlainObject(config)) {
    return { ok: false, code: 'INVALID_CONFIG', message: 'Invalid game configuration.' };
  }
  if (config?.maxPlayers !== undefined && config.maxPlayers !== 2) {
    return { ok: false, code: 'INVALID_CONFIG', message: `Battleship requires ${MIN_PLAYERS} players.` };
  }
  const normalized = {
    maxPlayers: MAX_PLAYERS,
    streakMode: Boolean(config?.streakMode),
    noTouchRule: Boolean(config?.noTouchRule),
  };
  if (config?.turnDurationMs !== undefined) {
    if (!Number.isInteger(config.turnDurationMs) || config.turnDurationMs < 50 || config.turnDurationMs > 300_000) {
      return { ok: false, code: 'INVALID_CONFIG', message: 'Invalid turnDurationMs.' };
    }
    normalized.turnDurationMs = config.turnDurationMs;
  }
  return { ok: true, config: normalized };
}

function logBattle(state, msg) {
  state.battleLog.unshift(msg);
  if (state.battleLog.length > 30) state.battleLog.pop();
}

function validateMove(state, playerId, move) {
  if (!state || state.status !== 'playing') {
    return { ok: false, code: 'GAME_FINISHED', message: 'Match has already finished.' };
  }
  if (!isPlainObject(move)) {
    return { ok: false, code: 'INVALID_MOVE', message: 'Invalid move payload.' };
  }
  const playerIdx = state.players.findIndex(p => p.playerId === playerId);
  if (playerIdx === -1) {
    return { ok: false, code: 'UNAUTHORIZED', message: 'You are not a player in this match.' };
  }
  const player = state.players[playerIdx];
  const opponent = state.players[playerIdx === 0 ? 1 : 0];

  if (move.type === 'place-fleet') {
    if (state.phase !== PHASES.PLACEMENT) {
      return { ok: false, code: 'PHASE_MISMATCH', message: 'Fleet deployment is already locked.' };
    }
    if (player.isReady) {
      return { ok: false, code: 'ALREADY_LOCKED', message: 'Your fleet is already locked in.' };
    }
    const check = validatePlacement(move.ships, state.noTouchRule);
    if (!check.ok) return check;
    return { ok: true, action: 'place-fleet', player, ships: check.ships };
  }

  if (move.type === 'fire') {
    if (state.phase !== PHASES.COMBAT) {
      return { ok: false, code: 'PHASE_MISMATCH', message: 'Combat has not started yet.' };
    }
    if (state.currentPlayerId !== playerId) {
      return { ok: false, code: 'NOT_YOUR_TURN', message: 'Wait for your turn.' };
    }
    return { ok: true, action: 'fire', player, opponent, x: move.x, y: move.y };
  }

  return { ok: false, code: 'INVALID_MOVE', message: 'Unknown Battleship action.' };
}

function applyShotOutcome(state, attacker, defender, shotRes) {
  const { result, sunkShip, allSunk, coordLabel } = shotRes;
  if (result === 'SUNK') {
    logBattle(state, `${attacker.name} fired at ${coordLabel} — SUNK ${sunkShip.name}!`);
  } else if (result === 'HIT') {
    logBattle(state, `${attacker.name} fired at ${coordLabel} — HIT!`);
  } else {
    logBattle(state, `${attacker.name} fired at ${coordLabel} — MISS.`);
  }

  if (allSunk) {
    state.status = 'finished';
    state.phase = PHASES.GAME_OVER;
    state.currentPlayerId = null;
    state.stateEndsAt = Date.now();
    state.winner = attacker.playerId;
    state.winnerPlayerId = attacker.playerId;
    state.winnerName = attacker.name;
    state.version += 1;
    return { ok: true, outcome: 'win', state, phaseChanged: true };
  }

  if (!(state.streakMode && result !== 'MISS')) {
    state.turnIndex = state.turnIndex === 0 ? 1 : 0;
    state.currentPlayerId = state.players[state.turnIndex].playerId;
  }
  state.stateEndsAt = Date.now() + state.turnDurationMs;
  state.version += 1;
  return { ok: true, outcome: 'continue', state, turnChanged: true };
}

function applyMove(state, playerId, move) {
  const check = validateMove(state, playerId, move);
  if (!check.ok) return check;

  if (check.action === 'place-fleet') {
    check.player.ships = check.ships;
    check.player.isReady = true;
    logBattle(state, `${check.player.name} locked in their fleet.`);

    let phaseChanged = false;
    if (state.players.every(p => p.isReady)) {
      state.phase = PHASES.COMBAT;
      state.turnIndex = 0;
      state.currentPlayerId = state.players[0].playerId;
      state.stateEndsAt = Date.now() + state.turnDurationMs;
      logBattle(state, `All fleets locked! Naval Combat begins — ${state.players[0].name} fires first.`);
      phaseChanged = true;
    }
    state.version += 1;
    return { ok: true, outcome: 'continue', state, phaseChanged };
  }

  // action === 'fire'
  const shotRes = processShot(check.player, check.opponent, check.x, check.y);
  if (!shotRes.ok) return shotRes;
  return applyShotOutcome(state, check.player, check.opponent, shotRes);
}

function advancePhase(state) {
  if (!state || state.status === 'finished' || state.phase !== PHASES.COMBAT) return state;
  const attacker = state.players[state.turnIndex];
  const defender = state.players[state.turnIndex === 0 ? 1 : 0];
  const firedSet = new Set(attacker.shotsFired.map(s => `${s.x},${s.y}`));
  const available = [];
  for (let y = 0; y < GRID_SIZE; y += 1) {
    for (let x = 0; x < GRID_SIZE; x += 1) {
      if (!firedSet.has(`${x},${y}`)) available.push({ x, y });
    }
  }
  if (available.length === 0) return state;
  const pick = available[Math.floor(Math.random() * available.length)];
  const shotRes = processShot(attacker, defender, pick.x, pick.y);
  if (shotRes.ok) {
    applyShotOutcome(state, attacker, defender, shotRes);
  }
  return state;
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
  const now = Date.now();
  const isGameOver = state.phase === PHASES.GAME_OVER || state.status === 'finished';

  return {
    gameId: 'battleship',
    status: state.status,
    phase: state.phase,
    currentPlayerId: state.currentPlayerId,
    timeLeftMs: state.stateEndsAt ? Math.max(0, state.stateEndsAt - now) : 0,
    battleLog: state.battleLog,
    noTouchRule: state.noTouchRule,
    streakMode: state.streakMode,
    players: state.players.map((p) => {
      const isYou = p.playerId === playerId;
      return {
        playerId: p.playerId,
        name: p.name,
        mark: p.mark,
        isYou,
        isReady: p.isReady,
        shotsFired: p.shotsFired,
        shotsReceived: p.shotsReceived,
        // Anti-cheat Fog of War: strip opponent unhit ships until GAME_OVER
        ships: (isYou || isGameOver)
          ? p.ships
          : p.ships.filter(s => s.isSunk).map(s => ({ ...s })),
        remainingShips: p.ships.filter(s => !s.isSunk).length,
      };
    }),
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
  advancePhase,
  getGameStatus,
  getResult,
  getPublicState,
  reset,
};
