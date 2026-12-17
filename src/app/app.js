const express = require('express');
const path = require('path');
const { createErrorMiddleware } = require('../middleware/error.middleware');
const { createApiRoutes } = require('../routes/api.routes');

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
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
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

  app.use(createApiRoutes({ config, lobbyService, roomManager, invitationService }));
  app.use(express.static(path.join(config.ROOT_DIR, 'public')));
  app.use(createErrorMiddleware(logger));

  return app;
}

module.exports = { createExpressApp };
