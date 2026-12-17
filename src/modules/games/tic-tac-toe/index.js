const engine = require('./tic-tac-toe.engine');
const registry = require('../game-registry/game.registry');

if (!registry.has(engine.id)) {
  registry.register(engine);
}

module.exports = engine;
