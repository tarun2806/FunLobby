function createCorsOriginChecker(config) {
  const allowed = config.allowedOrigins || [];
  const isProd = config.nodeEnv === 'production';

  return function corsOrigin(origin, callback) {
    if (!origin) return callback(null, true);
    if (!isProd && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
      return callback(null, true);
    }
    if (allowed.includes(origin)) return callback(null, true);
    return callback(new Error('Origin not allowed'), false);
  };
}

module.exports = { createCorsOriginChecker };
