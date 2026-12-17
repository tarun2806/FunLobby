const engine = require('./quiz-battle.engine');
const gameRegistry = require('../game-registry/game.registry');

gameRegistry.register(engine);

module.exports = engine;
