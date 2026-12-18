const { MIN_PLAYERS, MAX_PLAYERS } = require('./battleship.constants');

module.exports = {
  id: 'battleship',
  name: 'Battleship',
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  defaultMaxPlayers: MAX_PLAYERS,
  roles: ['P1', 'P2'],
  category: 'Strategy',
  description: '2-player 10x10 naval warfare with secret fleet deployment, fog-of-war radar, and sunk ship tracking.',
  supportsRematch: true,
  turnBased: true,
};
