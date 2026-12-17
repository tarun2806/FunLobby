module.exports = {
  games: {
    'tic-tac-toe': {
      id: 'tic-tac-toe',
      name: 'Tic Tac Toe',
      category: 'Strategy',
      minPlayers: 2,
      maxPlayers: 2,
      defaultMaxPlayers: 2,
      description: 'Classic 3x3 head-to-head strategy duel with instant rematch.',
      accent: 'cyan',
    },
    uno: {
      id: 'uno',
      name: 'UNO',
      category: 'Card Game',
      minPlayers: 2,
      maxPlayers: 4,
      defaultMaxPlayers: 4,
      targetScore: 500,
      description: 'Fast-paced 2-4 player color & number card game with action cards and UNO calls.',
      accent: 'amber',
    },
  },
};
