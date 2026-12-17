function createLobbyController({ config, lobbyService, roomManager, invitationService }) {
  function getHealth(req, res) {
    const games = lobbyService.listAvailableGames().map(g => g.id);
    res.json({
      ok: true,
      status: 'healthy',
      rooms: roomManager.rooms.size,
      uptime: process.uptime(),
      games,
    });
  }

  function listGames(req, res) {
    res.json({
      ok: true,
      games: lobbyService.listAvailableGames(),
    });
  }

  function validateRoom(req, res) {
    const result = invitationService.validateInvitationCode(req.params.code);
    if (!result.ok) {
      return res.status(result.code === 'INVALID_ROOM_CODE' ? 400 : 404).json(result);
    }
    return res.json(result);
  }

  function getPublicConfig(req, res) {
    res.type('application/javascript');
    res.setHeader('Cache-Control', 'no-store');
    const publicConfig = {
      socketUrl: config.publicSocketUrl || '',
      reconnectGraceMs: config.reconnectGraceMs,
    };
    res.send(`window.__FUNLOBBY_CONFIG__ = ${JSON.stringify(publicConfig)};`);
  }

  return { getHealth, listGames, validateRoom, getPublicConfig };
}

module.exports = { createLobbyController };
