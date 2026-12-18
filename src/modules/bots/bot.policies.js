'use strict';

const { createBotRegistry } = require('./bot.registry');
const ticTacToeBot = require('../games/tic-tac-toe/tic-tac-toe.bot');
const connect4Bot = require('../games/connect-4/connect-4.bot');
const checkersBot = require('../games/checkers/checkers.bot');
const speedChessBot = require('../games/speed-chess/speed-chess.bot');
const unoBot = require('../games/uno/uno.bot');
const battleshipBot = require('../games/battleship/battleship.bot');
const ludoBot = require('../games/ludo/ludo.bot');
const wordDuelBot = require('../games/word-duel/word-duel.bot');
const quizBattleBot = require('../games/quiz-battle/quiz-battle.bot');
const werewolfBot = require('../games/werewolf/werewolf.bot');
const eightBallPoolBot = require('../games/eight-ball-pool/eight-ball-pool.bot');

function createDefaultBotRegistry() {
  const registry = createBotRegistry();

  registry.register(ticTacToeBot);
  registry.register(connect4Bot);
  registry.register(checkersBot);
  registry.register(speedChessBot);
  registry.register(unoBot);
  registry.register(battleshipBot);
  registry.register(ludoBot);
  registry.register(wordDuelBot);
  registry.register(quizBattleBot);
  registry.register(werewolfBot);
  registry.register(eightBallPoolBot);

  registry.register({
    gameId: 'draw-guess',
    supported: false,
    supportsMultipleBots: false,
    reason: 'Draw & Guess requires live visual drawing/guessing and does not support AI bots yet.',
  });

  return registry;
}

module.exports = {
  createDefaultBotRegistry,
};
