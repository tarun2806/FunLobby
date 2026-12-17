const gameConfig = require('../../config/game-config');

function createLobbyService({ gameRegistry, roomManager }) {
  function listAvailableGames() {
    return gameRegistry.list().map((entry) => {
      const configured = gameConfig.games[entry.id] || {};
      return {
        id: entry.id,
        name: configured.name || entry.metadata.name || entry.id,
        category: configured.category || entry.metadata.category || 'Multiplayer',
        minPlayers: configured.minPlayers ?? entry.metadata.minPlayers,
        maxPlayers: configured.maxPlayers ?? entry.metadata.maxPlayers,
        defaultMaxPlayers: configured.defaultMaxPlayers ?? entry.metadata.maxPlayers,
        description: configured.description || entry.metadata.description || '',
        accent: configured.accent || 'cyan',
        available: true,
      };
    });
  }

  function getStats() {
    return {
      activeRooms: roomManager.rooms.size,
      gamesCount: gameRegistry.list().length,
    };
  }

  return {
    listAvailableGames,
    getStats,
  };
}

module.exports = { createLobbyService };
