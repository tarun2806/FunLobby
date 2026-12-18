const engine = require('./battleship.engine');
const gameRegistry = require('../game-registry/game.registry');

gameRegistry.register(engine);

module.exports = engine;
