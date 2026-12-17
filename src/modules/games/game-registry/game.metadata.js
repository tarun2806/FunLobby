const registry = require('./game.registry');
const gameConfig = require('../../../config/game-config');

function getGameMetadata(id) {
  const game = registry.get(id);
  const configured = gameConfig.games[id];
  return {
    id,
    name: configured?.name || game?.metadata?.name || id,
    minPlayers: configured?.minPlayers ?? game?.metadata?.minPlayers,
    maxPlayers: configured?.maxPlayers ?? game?.metadata?.maxPlayers,
    description: configured?.description || game?.metadata?.description || '',
    available: Boolean(game),
  };
}

function listGameMetadata() {
  return Object.keys(gameConfig.games).map(getGameMetadata);
}

module.exports = { getGameMetadata, listGameMetadata };
