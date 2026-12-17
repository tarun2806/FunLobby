const { MIN_PLAYERS, MAX_PLAYERS } = require('./ludo.constants');

module.exports = {
  id: 'ludo',
  name: 'Ludo',
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  defaultMaxPlayers: MAX_PLAYERS,
  category: 'Board Game',
  description: '2-4 player classic Ludo with safe zones, stacked blocks, captures, and three-sixes rule.',
  supportsRematch: true,
  turnBased: true,
};
