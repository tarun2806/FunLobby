const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_RE = /^[A-Z0-9]{6}$/;
const PLAYER_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;
const SESSION_TOKEN_RE = /^st_[A-Za-z0-9_-]{24,96}$/;
const GAME_ID_RE = /^[a-z0-9-]{2,32}$/;
const DISALLOWED_NAME_CHARS_RE = /[<>\u0000-\u001F\u007F]/;

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype;
}

function validatePlayerName(value, { defaultName = 'Player', maxLength = 16 } = {}) {
  if (value === undefined || value === null) {
    return { ok: true, name: defaultName };
  }
  if (typeof value !== 'string') {
    return { ok: false, message: 'Player name must be text.' };
  }
  if (DISALLOWED_NAME_CHARS_RE.test(value)) {
    return { ok: false, message: 'Player name contains disallowed characters.' };
  }
  const collapsed = value.replace(/\s+/g, ' ').trim();
  if (collapsed.length === 0) {
    if (value.length > 0) {
      return { ok: false, message: 'Player name cannot be only spaces.' };
    }
    return { ok: true, name: defaultName };
  }
  if (collapsed.length > maxLength) {
    return { ok: false, message: `Player name must be ${maxLength} characters or fewer.` };
  }
  return { ok: true, name: collapsed };
}

function normalizeRoomCode(roomCode) {
  if (typeof roomCode !== 'string') return '';
  return roomCode.trim().toUpperCase();
}

function isValidRoomCode(roomCode) {
  return typeof roomCode === 'string' && ROOM_CODE_RE.test(roomCode);
}

function isValidPlayerId(playerId) {
  return typeof playerId === 'string' && PLAYER_ID_RE.test(playerId);
}

function isValidSessionToken(token) {
  return typeof token === 'string' && SESSION_TOKEN_RE.test(token);
}

function isValidGameId(gameId) {
  return typeof gameId === 'string' && GAME_ID_RE.test(gameId);
}

module.exports = {
  ROOM_ALPHABET,
  ROOM_CODE_RE,
  PLAYER_ID_RE,
  SESSION_TOKEN_RE,
  GAME_ID_RE,
  isPlainObject,
  validatePlayerName,
  normalizeRoomCode,
  isValidRoomCode,
  isValidPlayerId,
  isValidSessionToken,
  isValidGameId,
};
