const { MIN_PLAYERS, MAX_PLAYERS } = require('./quiz-battle.constants');

module.exports = {
  id: 'quiz-battle',
  name: 'Quiz Battle',
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  defaultMaxPlayers: MAX_PLAYERS,
  category: 'Trivia',
  description: '2-8 player live trivia arena with category voting, speed bonuses, and streak multipliers.',
  supportsRematch: true,
  turnBased: false,
};
