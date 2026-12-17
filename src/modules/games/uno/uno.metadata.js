const { MIN_PLAYERS, MAX_PLAYERS, TARGET_SCORE } = require('./uno.constants');

module.exports = {
  id: 'uno',
  name: 'UNO',
  category: 'Card Game',
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  targetScore: TARGET_SCORE,
  roles: ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'],
  description: 'Fast-paced 2-6 player color and number card game with action cards and UNO calls.',
};
