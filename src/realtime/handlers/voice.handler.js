const { isPlainObject, isValidPlayerId } = require('../../core/validation/payloads');
const { CLIENT_EVENTS, SERVER_EVENTS } = require('../socket.events');

function createVoiceRegistry() {
  const rooms = new Map(); // roomCode -> Map<playerId, { playerId, name, muted, deafened }>
  const socketIndex = new Map(); // socketId -> { roomCode, playerId }

  function getRoomMap(roomCode) {
    if (!rooms.has(roomCode)) rooms.set(roomCode, new Map());
    return rooms.get(roomCode);
  }

  function join(roomCode, peer, socketId) {
    const map = getRoomMap(roomCode);
    const existing = Array.from(map.values()).filter(p => p.playerId !== peer.playerId);
    map.set(peer.playerId, peer);
    if (socketId) socketIndex.set(socketId, { roomCode, playerId: peer.playerId });
    return existing;
  }

  function leave(roomCode, playerId, socketId) {
    if (socketId) socketIndex.delete(socketId);
    const map = rooms.get(roomCode);
    if (!map) return false;
    const removed = map.delete(playerId);
    if (map.size === 0) rooms.delete(roomCode);
    return removed;
  }

  function leaveBySocket(socketId) {
    const meta = socketIndex.get(socketId);
    if (!meta) return null;
    socketIndex.delete(socketId);
    const removed = leave(meta.roomCode, meta.playerId);
    return removed ? meta : null;
  }

  function updateState(roomCode, playerId, patch) {
    const map = rooms.get(roomCode);
    const peer = map?.get(playerId);
    if (!peer) return null;
    if (typeof patch.muted === 'boolean') peer.muted = patch.muted;
    if (typeof patch.deafened === 'boolean') peer.deafened = patch.deafened;
    return peer;
  }

  function clearRoom(roomCode) {
    const map = rooms.get(roomCode);
    if (!map) return false;
    for (const [sid, meta] of socketIndex.entries()) {
      if (meta.roomCode === roomCode) socketIndex.delete(sid);
    }
    rooms.delete(roomCode);
    return true;
  }

  return { join, leave, leaveBySocket, updateState, clearRoom };
}

function registerVoiceHandlers({ socket, io, ctx, voiceRegistry }) {
  const { config, sessionManager, roomManager, respond, safeHandler, emitError } = ctx;

  function getActiveMembership() {
    const session = sessionManager.getSessionBySocket(socket.id);
    if (!session?.activeRoomCode) return null;
    const room = roomManager.getRoom(session.activeRoomCode);
    if (!room) return null;
    const player = room.players.find(p => p.playerId === session.playerId);
    if (!player) return null;
    return { session, room, player };
  }

  function handleVoiceJoin(payload, ack) {
    const membership = getActiveMembership();
    if (!membership) {
      emitError(socket, SERVER_EVENTS.ERROR_RESPONSE, 'NOT_IN_ROOM', 'Join a room before enabling voice chat.', ack);
      return;
    }

    const { session, room, player } = membership;
    const peer = {
      playerId: session.playerId,
      name: player.name,
      muted: Boolean(payload.muted),
      deafened: Boolean(payload.deafened),
    };

    const existingPeers = voiceRegistry.join(room.code, peer, socket.id);
    socket.emit(SERVER_EVENTS.VOICE_PEERS, {
      roomCode: room.code,
      peers: existingPeers,
    });
    socket.to(room.code).emit(SERVER_EVENTS.VOICE_PEER_JOINED, {
      roomCode: room.code,
      peer,
    });

    respond(ack, {
      ok: true,
      peers: existingPeers,
      iceServers: config?.voiceIceServers || [],
    });
  }

  function handleVoiceLeave(payload, ack) {
    const session = sessionManager.getSessionBySocket(socket.id);
    if (!session?.activeRoomCode) {
      respond(ack, { ok: true, left: false });
      return;
    }

    const removed = voiceRegistry.leave(session.activeRoomCode, session.playerId, socket.id);
    if (removed) {
      socket.to(session.activeRoomCode).emit(SERVER_EVENTS.VOICE_PEER_LEFT, {
        roomCode: session.activeRoomCode,
        playerId: session.playerId,
      });
    }
    respond(ack, { ok: true, left: removed });
  }

  function handleVoiceSignal(payload, ack) {
    const membership = getActiveMembership();
    if (!membership) {
      emitError(socket, SERVER_EVENTS.ERROR_RESPONSE, 'NOT_IN_ROOM', 'You are not in an active room.', ack);
      return;
    }

    const { targetPlayerId, signal } = payload;
    const validTypes = new Set(['offer', 'answer', 'candidate']);
    const rawSdp = typeof signal?.sdp === 'string' ? signal.sdp : signal?.sdp?.sdp;
    if (
      !isValidPlayerId(targetPlayerId) ||
      !isPlainObject(signal) ||
      !validTypes.has(signal.type) ||
      (typeof rawSdp === 'string' && rawSdp.length > 32768)
    ) {
      emitError(socket, SERVER_EVENTS.ERROR_RESPONSE, 'INVALID_PAYLOAD', 'Invalid voice signaling payload.', ack);
      return;
    }

    const { session, room } = membership;
    if (targetPlayerId === session.playerId) return;

    const targetInRoom = room.players.some(p => p.playerId === targetPlayerId);
    if (!targetInRoom) {
      emitError(socket, SERVER_EVENTS.ERROR_RESPONSE, 'INVALID_TARGET', 'Target player is not in your room.', ack);
      return;
    }

    const targetSession = sessionManager.getSessionById(targetPlayerId);
    if (!targetSession?.socketId || !io.sockets.sockets.has(targetSession.socketId)) {
      return;
    }

    io.to(targetSession.socketId).emit(SERVER_EVENTS.VOICE_SIGNAL, {
      roomCode: room.code,
      fromPlayerId: session.playerId,
      signal,
    });
    respond(ack, { ok: true });
  }

  function handleVoiceState(payload, ack) {
    const membership = getActiveMembership();
    if (!membership) return;

    const { session, room } = membership;
    const updated = voiceRegistry.updateState(room.code, session.playerId, payload);
    if (!updated) return;

    socket.to(room.code).emit(SERVER_EVENTS.VOICE_PEER_STATE, {
      roomCode: room.code,
      playerId: session.playerId,
      muted: updated.muted,
      deafened: updated.deafened,
    });
    respond(ack, { ok: true, muted: updated.muted, deafened: updated.deafened });
  }

  function cleanupOnLeaveOrDisconnect() {
    const left = voiceRegistry.leaveBySocket(socket.id);
    if (!left) return;
    socket.to(left.roomCode).emit(SERVER_EVENTS.VOICE_PEER_LEFT, {
      roomCode: left.roomCode,
      playerId: left.playerId,
    });
  }

  socket.on(CLIENT_EVENTS.VOICE_JOIN, safeHandler(CLIENT_EVENTS.VOICE_JOIN, { socket, run: handleVoiceJoin }));
  socket.on(CLIENT_EVENTS.VOICE_LEAVE, safeHandler(CLIENT_EVENTS.VOICE_LEAVE, { socket, run: handleVoiceLeave }));
  socket.on(CLIENT_EVENTS.VOICE_SIGNAL, safeHandler(CLIENT_EVENTS.VOICE_SIGNAL, { socket, run: handleVoiceSignal }));
  socket.on(CLIENT_EVENTS.VOICE_STATE, safeHandler(CLIENT_EVENTS.VOICE_STATE, { socket, run: handleVoiceState }));
  socket.on('disconnect', cleanupOnLeaveOrDisconnect);
  socket.on(CLIENT_EVENTS.LEAVE_ROOM, safeHandler(CLIENT_EVENTS.LEAVE_ROOM, {
    socket,
    run: () => cleanupOnLeaveOrDisconnect(),
  }));
}

module.exports = { createVoiceRegistry, registerVoiceHandlers };
