const {
  validatePlayerName,
  normalizeRoomCode,
  isValidPlayerId,
  isValidGameId,
} = require('../../core/validation/payloads');
const { SERVER_EVENTS } = require('../socket.events');

function resolveClientHint(payload) {
  if (isValidPlayerId(payload.installationId)) return payload.installationId;
  if (isValidPlayerId(payload.clientId)) return payload.clientId;
  if (!payload.sessionToken && isValidPlayerId(payload.playerId)) return payload.playerId;
  return null;
}

function sanitizeAvatar(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 8 || /[<>]/.test(trimmed)) return null;
  return trimmed;
}

function registerRoomHandlers({ socket, io, ctx }) {
  const {
    logger,
    gameRegistry,
    sessionManager,
    roomManager,
    botManager,
    botRegistry,
    rateLimits,
    checkRateLimit,
    checkIpRateLimit,
    emitError,
    emitSnapshotsToRoom,
    respond,
    safeHandler,
  } = ctx;

  function isClientAlreadyActive(clientId) {
    if (!clientId) return null;
    const existing = sessionManager.getSessionByClientId(clientId);
    if (!existing || !existing.activeRoomCode) return null;
    if (!roomManager.getRoom(existing.activeRoomCode)) {
      sessionManager.clearActiveRoom(existing.playerId);
      return null;
    }
    if (existing.socketId && existing.socketId !== socket.id && io.sockets.sockets.has(existing.socketId)) {
      return existing;
    }
    return null;
  }

  function handleCreateRoom(payload, ack) {
    if (!checkRateLimit(socket, 'create', rateLimits.createPerSocketLimit, 60_000, SERVER_EVENTS.CREATE_ERROR, ack)) return;
    if (!checkIpRateLimit(socket, 'create', rateLimits.createPerIpLimit, 60_000, SERVER_EVENTS.CREATE_ERROR, ack)) return;

    const existingSocketSession = sessionManager.getSessionBySocket(socket.id);
    if (existingSocketSession?.activeRoomCode && roomManager.getRoom(existingSocketSession.activeRoomCode)) {
      emitError(socket, SERVER_EVENTS.CREATE_ERROR, 'ALREADY_IN_ROOM', 'Leave your current game before creating a new one.', ack);
      return;
    }

    const clientId = resolveClientHint(payload);
    if (isClientAlreadyActive(clientId)) {
      emitError(socket, SERVER_EVENTS.CREATE_ERROR, 'BROWSER_IN_GAME', 'This browser is already in an active game.', ack);
      return;
    }

    const nameCheck = validatePlayerName(payload.playerName, { defaultName: 'Player 1' });
    if (!nameCheck.ok) {
      emitError(socket, SERVER_EVENTS.CREATE_ERROR, 'INVALID_NAME', nameCheck.message, ack);
      return;
    }

    const isPartyNeutral = payload.gameId === null || (payload.isPartyRoom === true && payload.gameId === undefined);
    const gameId = isPartyNeutral ? null : (payload.gameId !== undefined ? payload.gameId : 'tic-tac-toe');
    if (!isPartyNeutral && (!isValidGameId(gameId) || !gameRegistry.has(gameId))) {
      emitError(socket, SERVER_EVENTS.CREATE_ERROR, 'UNSUPPORTED_GAME', 'Unsupported game type.', ack);
      return;
    }

    const sessionResult = sessionManager.getOrCreateSession({
      playerId: payload.playerId,
      sessionToken: payload.sessionToken,
      playerName: nameCheck.name,
      clientId,
    });
    if (!sessionResult.ok) {
      emitError(socket, SERVER_EVENTS.CREATE_ERROR, sessionResult.code, sessionResult.message, ack);
      return;
    }

    const { session, sessionToken } = sessionResult;
    sessionManager.bindSocket(session.playerId, socket.id);

    const roomConfig = {
      ...(payload.config && typeof payload.config === 'object' ? payload.config : {}),
      ...(payload.isPartyRoom !== undefined ? { isPartyRoom: payload.isPartyRoom } : {}),
      ...(payload.maxPlayers !== undefined ? { maxPlayers: payload.maxPlayers } : {}),
      ...(payload.targetScore !== undefined ? { targetScore: payload.targetScore } : {}),
      ...(payload.autoStart !== undefined ? { autoStart: payload.autoStart } : {}),
    };

    const created = roomManager.createRoom({
      playerId: session.playerId,
      playerName: nameCheck.name,
      avatar: sanitizeAvatar(payload.avatar),
      gameId,
      config: roomConfig,
      onExpire(expiredRoom) {
        ctx.voiceRegistry?.clearRoom(expiredRoom.code);
        io.to(expiredRoom.code).emit(SERVER_EVENTS.ROOM_CLOSED, {
          roomCode: expiredRoom.code,
          reason: 'expired',
          message: 'Waiting room expired due to inactivity.',
        });
        logger.info(`Expired waiting room: ${expiredRoom.code}`);
      },
    });

    if (!created.ok) {
      emitError(socket, SERVER_EVENTS.CREATE_ERROR, created.code, created.message, ack);
      return;
    }

    const { room } = created;
    socket.join(room.code);

    const snapshot = roomManager.buildPlayerSnapshot(room, session.playerId);
    const responsePayload = {
      ok: true,
      ...snapshot,
      mark: snapshot.assignedMark,
      ...(sessionToken ? { sessionToken } : {}),
    };

    socket.emit(SERVER_EVENTS.ROOM_CREATED, responsePayload);
    respond(ack, responsePayload);
    logger.info(`Room created: ${room.code} (${room.gameId}, max ${room.maxPlayers}) by ${nameCheck.name}`);
  }

  function handleCreateBotRoom(payload, ack) {
    if (!checkRateLimit(socket, 'create', rateLimits.createPerSocketLimit, 60_000, SERVER_EVENTS.CREATE_ERROR, ack)) return;
    if (!checkIpRateLimit(socket, 'create', rateLimits.createPerIpLimit, 60_000, SERVER_EVENTS.CREATE_ERROR, ack)) return;

    if (!botManager || !botRegistry) {
      emitError(socket, SERVER_EVENTS.CREATE_ERROR, 'BOT_UNAVAILABLE', 'Bot system is not configured.', ack);
      return;
    }

    const existingSocketSession = sessionManager.getSessionBySocket(socket.id);
    if (existingSocketSession?.activeRoomCode && roomManager.getRoom(existingSocketSession.activeRoomCode)) {
      emitError(socket, SERVER_EVENTS.CREATE_ERROR, 'ALREADY_IN_ROOM', 'Leave your current game before creating a new one.', ack);
      return;
    }

    const clientId = resolveClientHint(payload);
    if (isClientAlreadyActive(clientId)) {
      emitError(socket, SERVER_EVENTS.CREATE_ERROR, 'BROWSER_IN_GAME', 'This browser is already in an active game.', ack);
      return;
    }

    const nameCheck = validatePlayerName(payload.playerName, { defaultName: 'Player 1' });
    if (!nameCheck.ok) {
      emitError(socket, SERVER_EVENTS.CREATE_ERROR, 'INVALID_NAME', nameCheck.message, ack);
      return;
    }

    const gameId = payload.gameId;
    if (!isValidGameId(gameId) || !gameRegistry.has(gameId)) {
      emitError(socket, SERVER_EVENTS.CREATE_ERROR, 'UNSUPPORTED_GAME', 'Unsupported game type.', ack);
      return;
    }

    const difficulty = typeof payload.difficulty === 'string' ? payload.difficulty.trim().toLowerCase() : 'medium';
    const engine = gameRegistry.get(gameId);
    const minBots = Math.max(1, (engine.metadata.minPlayers || 2) - 1);
    const botCount = payload.botCount !== undefined ? Number(payload.botCount) : minBots;

    const { validateBotMatchConfig } = require('../../modules/bots/bot.validation');
    const cfgValid = validateBotMatchConfig({
      gameRegistry,
      botRegistry,
      gameId,
      difficulty,
      botCount,
      humanCount: 1,
    });
    if (!cfgValid.ok) {
      emitError(socket, SERVER_EVENTS.CREATE_ERROR, cfgValid.code, cfgValid.message, ack);
      return;
    }

    const sessionResult = sessionManager.getOrCreateSession({
      playerId: payload.playerId,
      sessionToken: payload.sessionToken,
      playerName: nameCheck.name,
      clientId,
    });
    if (!sessionResult.ok) {
      emitError(socket, SERVER_EVENTS.CREATE_ERROR, sessionResult.code, sessionResult.message, ack);
      return;
    }

    const { session, sessionToken } = sessionResult;
    sessionManager.bindSocket(session.playerId, socket.id);

    const roomConfig = {
      ...(payload.config && typeof payload.config === 'object' ? payload.config : {}),
      maxPlayers: cfgValid.totalPlayers,
      autoStart: false,
    };

    const created = roomManager.createRoom({
      playerId: session.playerId,
      playerName: nameCheck.name,
      avatar: sanitizeAvatar(payload.avatar),
      gameId,
      config: roomConfig,
      onExpire(expiredRoom) {
        ctx.voiceRegistry?.clearRoom(expiredRoom.code);
        io.to(expiredRoom.code).emit(SERVER_EVENTS.ROOM_CLOSED, {
          roomCode: expiredRoom.code,
          reason: 'expired',
          message: 'Waiting room expired due to inactivity.',
        });
        logger.info(`Expired waiting room: ${expiredRoom.code}`);
      },
    });
    if (!created.ok) {
      emitError(socket, SERVER_EVENTS.CREATE_ERROR, created.code, created.message, ack);
      return;
    }

    const { room } = created;
    const attached = botManager.attachBotsToRoom({
      room,
      gameId,
      difficulty: cfgValid.difficulty,
      botCount: cfgValid.botCount,
    });
    if (!attached.ok) {
      roomManager.leaveRoom({ roomCode: room.code, playerId: session.playerId });
      emitError(socket, SERVER_EVENTS.CREATE_ERROR, attached.code, attached.message, ack);
      return;
    }

    socket.join(room.code);

    const startNow = payload.startNow !== false;
    if (startNow) {
      const started = roomManager.startGame({ roomCode: room.code, playerId: session.playerId });
      if (!started.ok) {
        roomManager.leaveRoom({ roomCode: room.code, playerId: session.playerId });
        socket.leave(room.code);
        emitError(socket, SERVER_EVENTS.CREATE_ERROR, started.code, started.message, ack);
        return;
      }
      const snapshot = roomManager.buildPlayerSnapshot(room, session.playerId);
      const responsePayload = {
        ok: true,
        ...snapshot,
        mark: snapshot.assignedMark,
        ...(sessionToken ? { sessionToken } : {}),
      };
      socket.emit(SERVER_EVENTS.ROOM_CREATED, responsePayload);
      socket.emit(SERVER_EVENTS.GAME_STARTED, responsePayload);
      respond(ack, responsePayload);
      if (typeof ctx.scheduleGameSchedulers === 'function') {
        ctx.scheduleGameSchedulers(room);
      }
      botManager.evaluateRoom(room);
      logger.info(`Bot room started: ${room.code} (${gameId}, ${cfgValid.difficulty}, ${cfgValid.botCount} bots) by ${nameCheck.name}`);
      return;
    }

    const snapshot = roomManager.buildPlayerSnapshot(room, session.playerId);
    const responsePayload = {
      ok: true,
      ...snapshot,
      mark: snapshot.assignedMark,
      ...(sessionToken ? { sessionToken } : {}),
    };
    socket.emit(SERVER_EVENTS.ROOM_CREATED, responsePayload);
    respond(ack, responsePayload);
  }

  function handleJoinRoom(payload, ack) {
    if (!checkRateLimit(socket, 'join', rateLimits.joinPerSocketLimit, 60_000, SERVER_EVENTS.JOIN_ERROR, ack)) return;
    if (!checkIpRateLimit(socket, 'join', rateLimits.joinPerIpLimit, 60_000, SERVER_EVENTS.JOIN_ERROR, ack)) return;

    const existingSocketSession = sessionManager.getSessionBySocket(socket.id);
    if (existingSocketSession?.activeRoomCode && roomManager.getRoom(existingSocketSession.activeRoomCode)) {
      emitError(socket, SERVER_EVENTS.JOIN_ERROR, 'ALREADY_IN_ROOM', 'Leave your current game before joining another one.', ack);
      return;
    }

    const code = normalizeRoomCode(payload.roomCode);
    const clientId = resolveClientHint(payload);
    const activeOnClient = isClientAlreadyActive(clientId);
    if (activeOnClient) {
      const message = activeOnClient.activeRoomCode === code
        ? 'You are already in this room.'
        : 'This browser is already in an active game.';
      emitError(socket, SERVER_EVENTS.JOIN_ERROR, 'DUPLICATE_JOIN', message, ack);
      return;
    }

    const nameCheck = validatePlayerName(payload.playerName, { defaultName: 'Player' });
    if (!nameCheck.ok) {
      emitError(socket, SERVER_EVENTS.JOIN_ERROR, 'INVALID_NAME', nameCheck.message, ack);
      return;
    }

    const sessionResult = sessionManager.getOrCreateSession({
      playerId: payload.playerId,
      sessionToken: payload.sessionToken,
      playerName: nameCheck.name,
      clientId,
    });
    if (!sessionResult.ok) {
      emitError(socket, SERVER_EVENTS.JOIN_ERROR, sessionResult.code, sessionResult.message, ack);
      return;
    }

    const { session, sessionToken } = sessionResult;
    const joined = roomManager.joinRoom({
      roomCode: code,
      playerId: session.playerId,
      playerName: nameCheck.name,
      avatar: sanitizeAvatar(payload.avatar),
    });

    if (!joined.ok) {
      emitError(socket, SERVER_EVENTS.JOIN_ERROR, joined.code, joined.message, ack);
      return;
    }

    sessionManager.bindSocket(session.playerId, socket.id);

    const { room, guest, started } = joined;
    socket.join(room.code);

    const guestSnapshot = roomManager.buildPlayerSnapshot(room, guest.playerId);
    const guestAuthPayload = {
      ok: true,
      ...guestSnapshot,
      ...(sessionToken ? { sessionToken } : {}),
    };

    socket.emit(SERVER_EVENTS.JOIN_SUCCESS, guestAuthPayload);
    socket.emit(SERVER_EVENTS.ROOM_JOINED, guestAuthPayload);

    // Notify existing players in room
    for (const p of room.players) {
      if (p.playerId === guest.playerId) continue;
      const pSession = sessionManager.getSessionById(p.playerId);
      if (pSession?.socketId && io.sockets.sockets.has(pSession.socketId)) {
        const snap = roomManager.buildPlayerSnapshot(room, p.playerId);
        io.to(pSession.socketId).emit(SERVER_EVENTS.PLAYER_JOINED, {
          joinedPlayerName: guest.name,
          ...snap,
        });
        io.to(pSession.socketId).emit(SERVER_EVENTS.ROOM_UPDATED, snap);
      }
    }

    if (started) {
      emitSnapshotsToRoom(room, SERVER_EVENTS.GAME_STARTED, (player) => (
        player.playerId === guest.playerId && sessionToken ? { sessionToken } : {}
      ));
      if (typeof ctx.scheduleWordDuelRound === 'function') {
        ctx.scheduleWordDuelRound(room);
      }
      if (typeof ctx.scheduleQuizBattlePhase === 'function') {
        ctx.scheduleQuizBattlePhase(room);
      }
      if (typeof ctx.scheduleDrawGuessPhase === 'function') {
        ctx.scheduleDrawGuessPhase(room);
      }
      if (typeof ctx.scheduleWerewolfPhase === 'function') {
        ctx.scheduleWerewolfPhase(room);
      }
      logger.info(`Room ${room.code} (${room.gameId}) auto-started with ${room.players.length} players`);
    } else {
      socket.emit(SERVER_EVENTS.ROOM_UPDATED, guestAuthPayload);
      logger.info(`Room ${room.code} (${room.gameId}) — ${guest.name} joined (${room.players.length}/${room.maxPlayers})`);
    }

    respond(ack, guestAuthPayload);
  }

  function handlePlayerReady(payload, ack) {
    const session = sessionManager.getSessionBySocket(socket.id);
    if (!session?.activeRoomCode) {
      emitError(socket, SERVER_EVENTS.ERROR_RESPONSE, 'NOT_IN_ROOM', 'You are not in an active room.', ack);
      return;
    }

    const res = roomManager.toggleReady({
      roomCode: session.activeRoomCode,
      playerId: session.playerId,
      ready: typeof payload.ready === 'boolean' ? payload.ready : undefined,
    });
    if (!res.ok) {
      emitError(socket, SERVER_EVENTS.ERROR_RESPONSE, res.code, res.message, ack);
      return;
    }

    emitSnapshotsToRoom(res.room, SERVER_EVENTS.ROOM_UPDATED);
    respond(ack, { ok: true, ...roomManager.buildPlayerSnapshot(res.room, session.playerId) });
  }

  function handleSelectGame(payload, ack) {
    const session = sessionManager.getSessionBySocket(socket.id);
    if (!session?.activeRoomCode) {
      emitError(socket, SERVER_EVENTS.ERROR_RESPONSE, 'NOT_IN_ROOM', 'You are not in an active room.', ack);
      return;
    }

    const res = roomManager.selectGame({
      roomCode: session.activeRoomCode,
      playerId: session.playerId,
      gameId: payload.gameId,
      config: {
        ...(payload.config && typeof payload.config === 'object' ? payload.config : {}),
        ...(payload.maxPlayers !== undefined ? { maxPlayers: payload.maxPlayers } : {}),
      },
    });
    if (!res.ok) {
      emitError(socket, SERVER_EVENTS.ERROR_RESPONSE, res.code, res.message, ack);
      return;
    }

    emitSnapshotsToRoom(res.room, SERVER_EVENTS.ROOM_UPDATED);
    respond(ack, { ok: true, ...roomManager.buildPlayerSnapshot(res.room, session.playerId) });
    logger.info(`Room ${res.room.code} game switched to ${res.room.gameId} (max ${res.room.maxPlayers})`);
  }

  function handleReadyCheck(payload, ack) {
    const session = sessionManager.getSessionBySocket(socket.id);
    if (!session?.activeRoomCode) {
      emitError(socket, SERVER_EVENTS.ERROR_RESPONSE, 'NOT_IN_ROOM', 'You are not in an active room.', ack);
      return;
    }

    const res = roomManager.requestReadyCheck({
      roomCode: session.activeRoomCode,
      playerId: session.playerId,
    });
    if (!res.ok) {
      emitError(socket, SERVER_EVENTS.ERROR_RESPONSE, res.code, res.message, ack);
      return;
    }

    emitSnapshotsToRoom(res.room, SERVER_EVENTS.ROOM_UPDATED);
    io.to(res.room.code).emit(SERVER_EVENTS.READY_CHECK_REQUESTED, {
      roomCode: res.room.code,
      gameId: res.room.gameId,
      readyCheckAt: res.room.readyCheckAt,
    });
    respond(ack, { ok: true, ...roomManager.buildPlayerSnapshot(res.room, session.playerId) });
  }

  function handleReturnToLobby(payload, ack) {
    const session = sessionManager.getSessionBySocket(socket.id);
    if (!session?.activeRoomCode) {
      emitError(socket, SERVER_EVENTS.ERROR_RESPONSE, 'NOT_IN_ROOM', 'You are not in an active room.', ack);
      return;
    }

    const res = roomManager.returnToLobby({
      roomCode: session.activeRoomCode,
      playerId: session.playerId,
    });
    if (!res.ok) {
      emitError(socket, SERVER_EVENTS.ERROR_RESPONSE, res.code, res.message, ack);
      return;
    }

    emitSnapshotsToRoom(res.room, SERVER_EVENTS.ROOM_UPDATED);
    respond(ack, { ok: true, ...roomManager.buildPlayerSnapshot(res.room, session.playerId) });
    logger.info(`Room ${res.room.code} returned to lobby by leader`);
  }

  function handleStartGame(payload, ack) {
    const session = sessionManager.getSessionBySocket(socket.id);
    if (!session?.activeRoomCode) {
      emitError(socket, SERVER_EVENTS.ERROR_RESPONSE, 'NOT_IN_ROOM', 'You are not in an active room.', ack);
      return;
    }

    const res = roomManager.startGame({
      roomCode: session.activeRoomCode,
      playerId: session.playerId,
    });
    if (!res.ok) {
      emitError(socket, SERVER_EVENTS.ERROR_RESPONSE, res.code, res.message, ack);
      return;
    }

    emitSnapshotsToRoom(res.room, SERVER_EVENTS.GAME_STARTED);
    if (typeof ctx.scheduleWordDuelRound === 'function') {
      ctx.scheduleWordDuelRound(res.room);
    }
    if (typeof ctx.scheduleQuizBattlePhase === 'function') {
      ctx.scheduleQuizBattlePhase(res.room);
    }
    if (typeof ctx.scheduleDrawGuessPhase === 'function') {
      ctx.scheduleDrawGuessPhase(res.room);
    }
    if (typeof ctx.scheduleWerewolfPhase === 'function') {
      ctx.scheduleWerewolfPhase(res.room);
    }
    botManager?.evaluateRoom(res.room);
    respond(ack, { ok: true, ...roomManager.buildPlayerSnapshot(res.room, session.playerId) });
    logger.info(`Room ${res.room.code} (${res.room.gameId}) started by host`);
  }

  function handleLeaveRoom(payload, ack) {
    const session = sessionManager.getSessionBySocket(socket.id);
    if (!session?.activeRoomCode) {
      respond(ack, { ok: true, left: false });
      return;
    }

    const left = roomManager.leaveRoom({
      roomCode: session.activeRoomCode,
      playerId: session.playerId,
    });
    if (!left.ok) {
      respond(ack, { ok: true, left: false });
      return;
    }

    const { room, roomClosed, leavingPlayer, remainingPlayers } = left;
    socket.leave(room.code);

    if (roomClosed) {
      ctx.voiceRegistry?.clearRoom(room.code);
      for (const p of remainingPlayers) {
        const pSession = sessionManager.getSessionById(p.playerId);
        if (pSession?.socketId && io.sockets.sockets.has(pSession.socketId)) {
          const pSocket = io.sockets.sockets.get(pSession.socketId);
          const closePayload = {
            roomCode: room.code,
            reason: 'opponent_left',
            byName: leavingPlayer.name,
            message: `${leavingPlayer.name} left the game.`,
          };
          pSocket.emit(SERVER_EVENTS.OPPONENT_LEFT, closePayload);
          pSocket.emit(SERVER_EVENTS.PLAYER_LEFT, closePayload);
          pSocket.emit(SERVER_EVENTS.ROOM_CLOSED, closePayload);
          pSocket.leave(room.code);
        }
      }
      logger.info(`Room ${room.code} — ${leavingPlayer.name} left, room closed`);
    } else {
      for (const p of remainingPlayers) {
        const pSession = sessionManager.getSessionById(p.playerId);
        if (pSession?.socketId && io.sockets.sockets.has(pSession.socketId)) {
          const snap = roomManager.buildPlayerSnapshot(room, p.playerId);
          io.to(pSession.socketId).emit(SERVER_EVENTS.PLAYER_LEFT, {
            byName: leavingPlayer.name,
            ...snap,
          });
          io.to(pSession.socketId).emit(SERVER_EVENTS.ROOM_UPDATED, snap);
        }
      }
      logger.info(`Room ${room.code} — ${leavingPlayer.name} left lobby (${remainingPlayers.length} remaining)`);
    }

    respond(ack, { ok: true, left: true, roomCode: room.code });
  }

  socket.on('create-room', safeHandler('create-room', { socket, run: handleCreateRoom }));
  socket.on('create-bot-room', safeHandler('create-bot-room', { socket, run: handleCreateBotRoom }));
  socket.on('create-game', safeHandler('create-game', { socket, run: handleCreateRoom }));
  socket.on('join-room', safeHandler('join-room', { socket, run: handleJoinRoom }));
  socket.on('join-game', safeHandler('join-game', { socket, run: handleJoinRoom }));
  socket.on('player-ready', safeHandler('player-ready', { socket, run: handlePlayerReady }));
  socket.on('select-game', safeHandler('select-game', { socket, run: handleSelectGame }));
  socket.on('ready-check', safeHandler('ready-check', { socket, run: handleReadyCheck }));
  socket.on('return-to-lobby', safeHandler('return-to-lobby', { socket, run: handleReturnToLobby }));
  socket.on('start-game', safeHandler('start-game', { socket, run: handleStartGame }));
  socket.on('leave-room', safeHandler('leave-room', { socket, run: handleLeaveRoom }));
}

module.exports = { registerRoomHandlers };
