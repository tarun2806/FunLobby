const REDACT_KEYS = new Set(['sessionToken', 'token', 'tokenHash', 'secret', 'password', 'authorization']);

function redact(value, depth = 0) {
  if (depth > 4 || value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(item => redact(item, depth + 1));

  const out = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = REDACT_KEYS.has(k) ? '[REDACTED]' : redact(v, depth + 1);
  }
  return out;
}

const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };

function createLogger(level = 'info') {
  const threshold = LEVELS[level] ?? LEVELS.info;

  function log(lvl, message, meta) {
    if ((LEVELS[lvl] ?? LEVELS.info) > threshold) return;
    const prefix = `[${new Date().toISOString()}] [${lvl.toUpperCase()}]`;
    const method = lvl === 'debug' ? 'log' : lvl;
    if (meta !== undefined) {
      console[method](`${prefix} ${message}`, redact(meta));
    } else {
      console[method](`${prefix} ${message}`);
    }
  }

  return {
    error: (msg, meta) => log('error', msg, meta),
    warn: (msg, meta) => log('warn', msg, meta),
    info: (msg, meta) => log('info', msg, meta),
    debug: (msg, meta) => log('debug', msg, meta),
  };
}

module.exports = { createLogger, redact };
