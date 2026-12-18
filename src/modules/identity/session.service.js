const crypto = require('crypto');
const { isValidPlayerId, isValidSessionToken } = require('../../core/validation/payloads');

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest();
}

function createSessionManager() {
  const sessions = new Map();       // playerId -> session record
  const socketToPlayer = new Map(); // socketId -> playerId
  const clientToPlayer = new Map(); // clientId -> playerId

  function pruneStaleSessions(maxAgeMs = 24 * 60 * 60 * 1000) {
    const cutoff = Date.now() - maxAgeMs;
    let removed = 0;
    for (const [playerId, session] of sessions.entries()) {
      if (!session.socketId && !session.activeRoomCode && session.lastSeenAt < cutoff) {
        sessions.delete(playerId);
        if (session.clientId && clientToPlayer.get(session.clientId) === playerId) {
          clientToPlayer.delete(session.clientId);
        }
        removed += 1;
      }
    }
    return removed;
  }

  function createSession({ playerName, clientId = null } = {}) {
    if (sessions.size > 1000) {
      pruneStaleSessions();
    }
    const playerId = 'p_' + crypto.randomBytes(16).toString('base64url');
    const sessionToken = 'st_' + crypto.randomBytes(24).toString('base64url');
    const tokenHash = hashToken(sessionToken);
    const now = Date.now();

    const session = {
      playerId,
      tokenHash,
      clientId: isValidPlayerId(clientId) ? clientId : null,
      playerName,
      socketId: null,
      activeRoomCode: null,
      createdAt: now,
      lastSeenAt: now,
    };

    sessions.set(playerId, session);
    if (session.clientId) {
      clientToPlayer.set(session.clientId, playerId);
    }

    return { session, sessionToken };
  }

  function authenticate({ playerId, sessionToken } = {}) {
    if (!isValidPlayerId(playerId) || !isValidSessionToken(sessionToken)) {
      return null;
    }
    const session = sessions.get(playerId);
    if (!session) return null;

    const candidateHash = hashToken(sessionToken);
    if (candidateHash.length !== session.tokenHash.length) return null;
    if (!crypto.timingSafeEqual(candidateHash, session.tokenHash)) {
      return null;
    }

    session.lastSeenAt = Date.now();
    return session;
  }

  function getOrCreateSession({ playerId, sessionToken, playerName, clientId } = {}) {
    if (playerId && sessions.has(playerId)) {
      const existing = authenticate({ playerId, sessionToken });
      if (!existing) {
        return { ok: false, code: 'INVALID_SESSION', message: 'Invalid client session. Please refresh and try again.' };
      }
      if (playerName) existing.playerName = playerName;
      if (isValidPlayerId(clientId) && !existing.clientId) {
        existing.clientId = clientId;
        clientToPlayer.set(clientId, existing.playerId);
      }
      return { ok: true, session: existing, sessionToken: null, reused: true };
    }

    const { session, sessionToken: issuedToken } = createSession({ playerName, clientId });
    return { ok: true, session, sessionToken: issuedToken, reused: false };
  }

  function bindSocket(playerId, socketId) {
    const session = sessions.get(playerId);
    if (!session) return null;

    const previousSocketId = session.socketId && session.socketId !== socketId
      ? session.socketId
      : null;

    if (previousSocketId && socketToPlayer.get(previousSocketId) === playerId) {
      socketToPlayer.delete(previousSocketId);
    }

    session.socketId = socketId;
    session.lastSeenAt = Date.now();
    socketToPlayer.set(socketId, playerId);

    return previousSocketId;
  }

  function unbindSocket(socketId) {
    const playerId = socketToPlayer.get(socketId);
    if (!playerId) return null;
    socketToPlayer.delete(socketId);

    const session = sessions.get(playerId);
    if (session && session.socketId === socketId) {
      session.socketId = null;
      session.lastSeenAt = Date.now();
      return session;
    }
    return null;
  }

  function getSessionBySocket(socketId) {
    const playerId = socketToPlayer.get(socketId);
    return playerId ? sessions.get(playerId) || null : null;
  }

  function getSessionById(playerId) {
    return sessions.get(playerId) || null;
  }

  function getSessionByClientId(clientId) {
    const playerId = clientToPlayer.get(clientId);
    return playerId ? sessions.get(playerId) || null : null;
  }

  function setActiveRoom(playerId, roomCode) {
    const session = sessions.get(playerId);
    if (session) session.activeRoomCode = roomCode;
  }

  function clearActiveRoom(playerId, expectedRoomCode = null) {
    const session = sessions.get(playerId);
    if (!session) return;
    if (!expectedRoomCode || session.activeRoomCode === expectedRoomCode) {
      session.activeRoomCode = null;
    }
  }

  function clearAll() {
    sessions.clear();
    socketToPlayer.clear();
    clientToPlayer.clear();
  }

  return {
    sessions,
    createSession,
    authenticate,
    getOrCreateSession,
    bindSocket,
    unbindSocket,
    getSessionBySocket,
    getSessionById,
    getSessionByClientId,
    setActiveRoom,
    clearActiveRoom,
    pruneStaleSessions,
    clearAll,
  };
}

module.exports = { createSessionManager };
