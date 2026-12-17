const { MIN_PLAYERS, MAX_PLAYERS } = require('./werewolf.constants');

module.exports = {
  id: 'werewolf',
  name: 'Werewolf / Mafia',
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  defaultMaxPlayers: MAX_PLAYERS,
  category: 'Social Deduction',
  description: '5-12 player hidden-role deduction with Night Priority Queue, Seer, Doctor, Witch, Hunter, and Jester.',
  supportsRematch: true,
  turnBased: false,
};
