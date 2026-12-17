const express = require('express');
const { createLobbyController } = require('../controllers/lobby.controller');

function createApiRoutes(deps) {
  const router = express.Router();
  const lobbyController = createLobbyController(deps);

  router.get('/health', lobbyController.getHealth);
  router.get('/api/games', lobbyController.listGames);
  router.get('/api/rooms/:code', lobbyController.validateRoom);
  router.get('/config.js', lobbyController.getPublicConfig);

  return router;
}

module.exports = { createApiRoutes };
