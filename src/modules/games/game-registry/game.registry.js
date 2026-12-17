const { assertGameContract } = require('./game.interface');

function createGameRegistry() {
  const games = new Map();

  function register(game) {
    assertGameContract(game);
    games.set(game.id, game);
    return game;
  }

  function get(id) {
    return games.get(id) || null;
  }

  function list() {
    return [...games.values()].map(game => ({
      id: game.id,
      metadata: { ...game.metadata },
    }));
  }

  function has(id) {
    return games.has(id);
  }

  return { register, get, list, has, games };
}

const defaultRegistry = createGameRegistry();

module.exports = {
  ...defaultRegistry,
  createGameRegistry,
};
