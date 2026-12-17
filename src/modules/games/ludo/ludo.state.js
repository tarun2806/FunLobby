const { COLORS } = require('./ludo.constants');

function normalizePlayers(players) {
  if (!Array.isArray(players) || players.length < 2 || players.length > 4) {
    throw new Error('Ludo requires 2 to 4 players.');
  }
  // In 2-player mode, players sit diagonally opposite (Red [0] vs Yellow [2])
  const colorIndices = players.length === 2 ? [0, 2] : [0, 1, 2, 3].slice(0, players.length);
  return players.map((p, idx) => {
    const color = COLORS[colorIndices[idx]];
    return {
      playerId: p.playerId || p.id,
      name: p.name || `Player ${idx + 1}`,
      colorId: color.id,
      colorName: color.name,
      hex: color.hex,
      light: color.light,
      startOffset: color.startOffset,
      tokens: [-1, -1, -1, -1],
    };
  });
}

function createInitialState(players, config = {}) {
  const normalized = normalizePlayers(players);
  return {
    gameId: 'ludo',
    status: 'playing',
    phase: 'ROLLING', // ROLLING | SELECTING | GAME_OVER
    turnIndex: 0,
    currentPlayerId: normalized[0].playerId,
    dice: null,
    consecutiveSixes: 0,
    validTokens: [],
    lastEvent: `${normalized[0].name}'s turn — roll the dice!`,
    players: normalized,
    seedRolls: Array.isArray(config?.seedRolls) ? [...config.seedRolls] : null,
    winner: null,
    winnerPlayerId: null,
    winnerName: null,
    version: 0,
  };
}

function reset(state, players) {
  const nextPlayers = players
    ? normalizePlayers(players)
    : state.players.map(p => ({ playerId: p.playerId, name: p.name }));
  const fresh = createInitialState(nextPlayers);
  fresh.version = (state && Number.isInteger(state.version)) ? state.version + 1 : 0;
  Object.assign(state, fresh);
  return state;
}

module.exports = {
  normalizePlayers,
  createInitialState,
  reset,
};
