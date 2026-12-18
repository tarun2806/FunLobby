const { DEFAULT_TURN_MS, PHASES } = require('./battleship.constants');

function normalizePlayers(players) {
  if (!Array.isArray(players) || players.length !== 2) {
    throw new Error('Battleship requires exactly 2 players.');
  }
  return players.map((p, idx) => ({
    playerId: p.playerId || p.id,
    name: p.name || `Player ${idx + 1}`,
    mark: idx === 0 ? 'P1' : 'P2',
    isReady: false,
    ships: [],
    shotsFired: [],
    shotsReceived: [],
  }));
}

function createInitialState(players, config = {}) {
  const normalized = normalizePlayers(players);
  const turnDurationMs = Number.isInteger(config.turnDurationMs) ? config.turnDurationMs : DEFAULT_TURN_MS;

  return {
    gameId: 'battleship',
    status: 'playing',
    phase: PHASES.PLACEMENT,
    turnIndex: 0,
    currentPlayerId: null,
    turnDurationMs,
    streakMode: Boolean(config.streakMode),
    noTouchRule: Boolean(config.noTouchRule),
    stateEndsAt: null,
    players: normalized,
    battleLog: ['Fleet Deployment: Position your 5 ships and lock in.'],
    winner: null,
    winnerPlayerId: null,
    winnerName: null,
    version: 0,
  };
}

function reset(state, players) {
  const nextPlayers = players
    ? players.map(p => ({ playerId: p.playerId || p.id, name: p.name }))
    : state.players.map(p => ({ playerId: p.playerId, name: p.name }));
  const fresh = createInitialState(nextPlayers, {
    turnDurationMs: state.turnDurationMs,
    streakMode: state.streakMode,
    noTouchRule: state.noTouchRule,
  });
  fresh.version = (state && Number.isInteger(state.version)) ? state.version + 1 : 0;
  Object.assign(state, fresh);
  return state;
}

module.exports = {
  createInitialState,
  reset,
};
