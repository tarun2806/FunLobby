const engine = require('./draw-guess.engine');
const gameRegistry = require('../game-registry/game.registry');

gameRegistry.register(engine);

module.exports = engine;
