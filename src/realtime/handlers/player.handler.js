const { normalizeRoomCode } = require('../../core/validation/payloads');
const { SERVER_EVENTS } = require('../socket.events');

function registerPlayerHandlers({ socket, io, ctx }) {
  const {
    config,
    logger,
    sessionManager,
    roomManager,
    rateLimits,
    checkRateLimit,
    checkIpRateLimit,
    emitError,
    respond,
    safeHandler,
    reconnectGraceOverride,
  } = ctx;

  function handleReconnect(payload, ack) {
    if (!checkRateLimit(socket, 'reconnect', rateLimits.reconnectPerSocketLimit, 60_000, SERVER_EVENTS.REJOIN_ERROR, ack)) return;
    if (!checkIpRateLimit(socket, 'reconnect', rateLimits.joinPerIpLimit, 60_000, SERVER_EVENTS.REJOIN_ERROR, ack)) return;

    const session = sessionManager.authenticate({
      playerId: payload.playerId,
      sessionToken: payload.sessionToken,
    });
    if (!session) {
      emitError(socket, SERVER_EVENTS.REJOIN_ERROR, 'UNAUTHORIZED', 'Invalid or expired player session.', ack);
      return;
    }

    const requestedCode = normalizeRoomCode(payload.roomCode);
    const roomCode = requestedCode || session.activeRoomCode;
    if (!roomCode) {
      emitError(socket, SERVER_EVENTS.REJOIN_ERROR, 'ROOM_UNAVAILABLE', 'Room is no longer available.', ack);
      return;
    }

    const { room: existingRoom, player: existingPlayer } = roomManager.getMembership(roomCode, session.playerId);
    if (!existingRoom || !existingPlayer) {
      sessionManager.clearActiveRoom(session.playerId, roomCode);
      emitError(socket, SERVER_EVENTS.REJOIN_ERROR, 'ROOM_UNAVAILABLE', 'Room is no longer available.', ack);
      return;
    }
    if (payload.mark && payload.mark !== existingPlayer.mark) {
      emitError(socket, SERVER_EVENTS.REJOIN_ERROR, 'MARK_MISMATCH', 'Player mark mismatch.', ack);
      return;
    }

    const recovered = roomManager.reconnectPlayer({
      roomCode,
      playerId: session.playerId,
    });
    if (!recovered.ok) {
      sessionManager.clearActiveRoom(session.playerId, roomCode);
      emitError(socket, SERVER_EVENTS.REJOIN_ERROR, recovered.code, recovered.message, ack);
      return;
    }

    const { room, player, others } = recovered;

    const previousSocketId = sessionManager.bindSocket(session.playerId, socket.id);
    if (previousSocketId) {
      const prevSocket = io.sockets.sockets.get(previousSocketId);
      if (prevSocket) {
        prevSocket.emit(SERVER_EVENTS.SESSION_SUPERSEDED, {
          roomCode: room.code,
          message: 'Your session was opened in another tab.',
        });
        prevSocket.leave(room.code);
      }
    }

    socket.join(room.code);
    const snapshot = roomManager.buildPlayerSnapshot(room, player.playerId);
    socket.emit(SERVER_EVENTS.SESSION_RECOVERED, snapshot);
    respond(ack, { ok: true, ...snapshot });

    for (const other of others) {
      const oppSession = sessionManager.getSessionById(other.playerId);
      if (oppSession?.socketId && io.sockets.sockets.has(oppSession.socketId)) {
        const oppSnap = roomManager.buildPlayerSnapshot(room, other.playerId);
        io.to(oppSession.socketId).emit(SERVER_EVENTS.OPPONENT_RECONNECTED, {
          name: player.name,
          state: oppSnap,
        });
        io.to(oppSession.socketId).emit(SERVER_EVENTS.PLAYER_RECONNECTED, {
          name: player.name,
          state: oppSnap,
        });
      }
    }

    logger.info(`Room ${room.code} — ${player.name} reconnected`);
  }

  function handleGetRoomState(payload, ack) {
    const session = sessionManager.getSessionBySocket(socket.id);
    if (!session?.activeRoomCode) {
      respond(ack, { ok: false, error: { code: 'NOT_IN_ROOM', message: 'Not in an active room.' } });
      return;
    }
    const { room, player } = roomManager.getMembership(session.activeRoomCode, session.playerId);
    if (!room || !player) {
      respond(ack, { ok: false, error: { code: 'NOT_IN_ROOM', message: 'Room not found.' } });
      return;
    }
    const snapshot = roomManager.buildPlayerSnapshot(room, player.playerId);
    socket.emit(SERVER_EVENTS.SESSION_RECOVERED, snapshot);
    respond(ack, { ok: true, ...snapshot });
  }

  socket.on('reconnect-room', safeHandler('reconnect-room', { socket, run: handleReconnect }));
  socket.on('rejoin-room', safeHandler('rejoin-room', { socket, run: handleReconnect }));
  socket.on('get-room-state', safeHandler('get-room-state', { socket, run: handleGetRoomState }));
  socket.on('request-room-state', safeHandler('request-room-state', { socket, run: handleGetRoomState }));

  socket.on('disconnect', (reason) => {
    logger.info(`Disconnected: ${socket.id} (${reason})`);
    const session = sessionManager.unbindSocket(socket.id);
    if (!session?.activeRoomCode) return;

    const graceMs = reconnectGraceOverride ?? config.reconnectGraceMs;
    const disconnected = roomManager.handleDisconnect({
      roomCode: session.activeRoomCode,
      playerId: session.playerId,
      graceMs,
      onGraceExpired({ room: expiredRoom, expiredPlayer, remainingPlayers, roomClosed = true }) {
        logger.info(`Room ${expiredRoom.code} — Grace period expired for ${expiredPlayer.name}`);
        if (!roomClosed) {
          ctx.voiceRegistry?.leave(expiredRoom.code, expiredPlayer.playerId);
          for (const other of remainingPlayers) {
            const oppSession = sessionManager.getSessionById(other.playerId);
            if (oppSession?.socketId && io.sockets.sockets.has(oppSession.socketId)) {
              const snap = roomManager.buildPlayerSnapshot(expiredRoom, other.playerId);
              io.to(oppSession.socketId).emit(SERVER_EVENTS.PLAYER_LEFT, {
                byName: expiredPlayer.name,
                ...snap,
              });
              io.to(oppSession.socketId).emit(SERVER_EVENTS.ROOM_UPDATED, snap);
            }
          }
          return;
        }
        ctx.voiceRegistry?.clearRoom(expiredRoom.code);
        for (const other of remainingPlayers) {
          const oppSession = sessionManager.getSessionById(other.playerId);
          if (oppSession?.socketId && io.sockets.sockets.has(oppSession.socketId)) {
            const oppSocket = io.sockets.sockets.get(oppSession.socketId);
            oppSocket.emit(SERVER_EVENTS.ROOM_CLOSED, {
              roomCode: expiredRoom.code,
              reason: 'reconnect_timeout',
              byName: expiredPlayer.name,
              message: `${expiredPlayer.name} did not reconnect in time.`,
            });
            oppSocket.leave(expiredRoom.code);
          }
        }
      },
    });

    if (!disconnected.ok) return;
    const { room, player, others } = disconnected;

    for (const other of others) {
      const oppSession = sessionManager.getSessionById(other.playerId);
      if (oppSession?.socketId && io.sockets.sockets.has(oppSession.socketId)) {
        const notice = {
          name: player.name,
          gracePeriodMs: graceMs,
          roomStatus: room.roomStatus,
        };
        io.to(oppSession.socketId).emit(SERVER_EVENTS.OPPONENT_DISCONNECTED, notice);
        io.to(oppSession.socketId).emit(SERVER_EVENTS.PLAYER_DISCONNECTED, notice);
      }
    }
  });
}

module.exports = { registerPlayerHandlers };
