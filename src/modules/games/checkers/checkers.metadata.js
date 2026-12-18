const { MIN_PLAYERS, MAX_PLAYERS, RED, BLACK } = require('./checkers.constants');

module.exports = {
  id: 'checkers',
  name: 'Checkers',
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  defaultMaxPlayers: MAX_PLAYERS,
  roles: [RED, BLACK],
  category: 'Strategy',
  description: '2-player American Checkers with forced captures, multi-jump chains, king promotions, and move log.',
  supportsRematch: true,
  turnBased: true,
};
