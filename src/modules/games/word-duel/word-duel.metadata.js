const { MIN_PLAYERS, MAX_PLAYERS } = require('./word-duel.constants');

module.exports = {
  id: 'word-duel',
  name: 'Word Duel',
  category: 'Word Game',
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  roles: ['P1', 'P2', 'P3', 'P4'],
  description: '2-4 player 4x4 speed word duel across 5 rounds — duplicate words cancel out.',
};
