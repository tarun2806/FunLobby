const { MIN_PLAYERS, MAX_PLAYERS } = require('./draw-guess.constants');

module.exports = {
  id: 'draw-guess',
  name: 'Draw & Guess',
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  defaultMaxPlayers: MAX_PLAYERS,
  category: 'Party',
  description: '3-8 player live Pictionary with normalized canvas strokes, progressive hints, and close-guess alerts.',
  supportsRematch: true,
  turnBased: false,
};
