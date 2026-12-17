const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..', '..');

function parsePositiveInt(value, fallback, { min = 1, max = Number.MAX_SAFE_INTEGER } = {}) {
  if (value === undefined || value === null || value === '') return fallback;
  const num = Number(value);
  if (!Number.isInteger(num) || num < min || num > max) {
    throw new Error(`Invalid integer configuration value: "${value}"`);
  }
  return num;
}

function parseAllowedOrigins(raw) {
  if (!raw) return [];
  return String(raw)
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);
}

function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const port = parsePositiveInt(env.PORT, 3000, { min: 1, max: 65535 });
  const waitingRoomTtlMs = parsePositiveInt(env.WAITING_ROOM_TTL_MS, 10 * 60 * 1000, { min: 50 });
  const reconnectGraceMs = parsePositiveInt(env.RECONNECT_GRACE_MS, 60 * 1000, { min: 50 });
  const maxSocketBufferBytes = parsePositiveInt(env.MAX_SOCKET_BUFFER_BYTES, 16 * 1024, { min: 1024 });
  const pingIntervalMs = parsePositiveInt(env.PING_INTERVAL_MS, 25 * 1000, { min: 200 });
  const pingTimeoutMs = parsePositiveInt(env.PING_TIMEOUT_MS, 20 * 1000, { min: 200 });
  const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGINS);
  const trustProxy = env.TRUST_PROXY === 'true' || env.TRUST_PROXY === '1';
  const publicSocketUrl = env.PUBLIC_SOCKET_URL ? String(env.PUBLIC_SOCKET_URL).trim() : '';
  const logLevel = env.LOG_LEVEL || (nodeEnv === 'test' ? 'warn' : 'info');

  const voiceIceServers = [
    { urls: env.STUN_URL ? String(env.STUN_URL).trim() : 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];
  if (env.TURN_URL && String(env.TURN_URL).trim()) {
    const turnEntry = { urls: String(env.TURN_URL).trim() };
    if (env.TURN_USERNAME) turnEntry.username = String(env.TURN_USERNAME).trim();
    if (env.TURN_CREDENTIAL) turnEntry.credential = String(env.TURN_CREDENTIAL).trim();
    voiceIceServers.push(turnEntry);
  }

  if (nodeEnv === 'production' && allowedOrigins.includes('*')) {
    throw new Error('ALLOWED_ORIGINS must not contain "*" in production.');
  }

  return {
    ROOT_DIR,
    PORT: port,
    NODE_ENV: nodeEnv,
    ALLOWED_ORIGINS: allowedOrigins,
    WAITING_ROOM_TTL_MS: waitingRoomTtlMs,
    RECONNECT_GRACE_MS: reconnectGraceMs,
    MAX_PLAYER_NAME_LENGTH: 16,
    port,
    nodeEnv,
    allowedOrigins,
    waitingRoomTtlMs,
    reconnectGraceMs,
    maxSocketBufferBytes,
    pingIntervalMs,
    pingTimeoutMs,
    trustProxy,
    publicSocketUrl,
    logLevel,
    voiceIceServers,
  };
}

module.exports = {
  ...loadConfig(),
  loadConfig,
};
