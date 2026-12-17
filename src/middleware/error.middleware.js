function createErrorMiddleware(logger) {
  return function errorMiddleware(err, req, res, next) {
    logger.error('HTTP request error', { message: err?.message, path: req.path });
    if (res.headersSent) return next(err);
    return res.status(err?.statusCode || 500).json({
      ok: false,
      code: err?.code || 'INTERNAL_ERROR',
      message: 'Internal server error.',
    });
  };
}

module.exports = { createErrorMiddleware };
