const { RED, BLACK } = require('./checkers.constants');
const { createInitialBoard } = require('./checkers.rules');

function normalizePlayers(players) {
  if (!Array.isArray(players) || players.length !== 2) {
    throw new Error('Checkers requires exactly 2 players.');
  }
  return players.map((p, idx) => ({
    playerId: p.playerId || p.id,
    name: p.name || `Player ${idx + 1}`,
    mark: idx === 0 ? RED : BLACK,
  }));
}

function createInitialState(players) {
  const normalized = normalizePlayers(players);
  return {
    gameId: 'checkers',
    status: 'playing',
    board: createInitialBoard(),
    players: normalized,
    turn: RED,
    currentPlayerId: normalized[0].playerId,
    lockedJumpPos: null,
    activeChainNotation: [],
    moveHistory: [],
    noProgressCount: 0,
    winner: null,
    winnerPlayerId: null,
    winnerName: null,
    winReason: null,
    version: 0,
  };
}

function reset(state, players) {
  const nextPlayers = players ? normalizePlayers(players) : state.players;
  const fresh = createInitialState(nextPlayers);
  fresh.version = (state && Number.isInteger(state.version)) ? state.version + 1 : 0;
  Object.assign(state, fresh);
  return state;
}

module.exports = {
  createInitialState,
  reset,
};
