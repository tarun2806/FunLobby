const express = require('express');
const path = require('path');
const { createErrorMiddleware } = require('../middleware/error.middleware');

function createExpressApp({ config, logger, lobbyService, roomManager, invitationService }) {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) {
    app.set('trust proxy', 1);
  }

  // Security headers & CORS
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && config.allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');

    const connectSources = ["'self'", 'ws:', 'wss:'];
    if (config.publicSocketUrl) {
      connectSources.push(config.publicSocketUrl);
    }
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com",
        "img-src 'self' data:",
        `connect-src ${connectSources.join(' ')}`,
        "frame-ancestors 'none'",
        "base-uri 'self'",
      ].join('; '),
    );
    next();
  });

  app.get('/health', (req, res) => {
    const games = lobbyService.listAvailableGames().map(g => g.id);
    res.json({
      ok: true,
      status: 'healthy',
      rooms: roomManager.rooms.size,
      uptime: process.uptime(),
      games,
    });
  });

  app.get('/api/games', (req, res) => {
    res.json({
      ok: true,
      games: lobbyService.listAvailableGames(),
    });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const result = invitationService.validateInvitationCode(req.params.code);
    if (!result.ok) {
      return res.status(result.code === 'INVALID_ROOM_CODE' ? 400 : 404).json(result);
    }
    return res.json(result);
  });

  app.get('/config.js', (req, res) => {
    res.type('application/javascript');
    res.setHeader('Cache-Control', 'no-store');
    const publicConfig = {
      socketUrl: config.publicSocketUrl || '',
      reconnectGraceMs: config.reconnectGraceMs,
    };
    res.send(`window.__FUNLOBBY_CONFIG__ = ${JSON.stringify(publicConfig)};`);
  });

  app.use(express.static(path.join(config.ROOT_DIR, 'public')));
  app.use(createErrorMiddleware(logger));

  return app;
}

module.exports = { createExpressApp };
