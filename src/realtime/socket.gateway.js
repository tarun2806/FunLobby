const { Server } = require('socket.io');
const { isPlainObject } = require('../core/validation/payloads');
const { SERVER_EVENTS } = require('./socket.events');
const { registerRoomHandlers } = require('./handlers/room.handler');
const { registerPlayerHandlers } = require('./handlers/player.handler');
const { registerGameHandlers } = require('./handlers/game.handler');
const { createVoiceRegistry, registerVoiceHandlers } = require('./handlers/voice.handler');

function createSocketGateway({
  server,
  config,
  logger,
  gameRegistry,
  sessionManager,
  roomManager,
  rateLimiter,
  rateLimits,
  reconnectGraceOverride,
  pingIntervalOverride,
  pingTimeoutOverride,
}) {
  const corsOrigin = config.allowedOrigins.length ? config.allowedOrigins : false;
  const voiceRegistry = createVoiceRegistry();

  const io = new Server(server, {
    cors: {
      origin: corsOrigin,
      methods: ['GET', 'POST'],
      credentials: false,
    },
    maxHttpBufferSize: config.maxSocketBufferBytes,
    pingInterval: pingIntervalOverride ?? config.pingIntervalMs,
    pingTimeout: pingTimeoutOverride ?? config.pingTimeoutMs,
  });

  function respond(ack, payload) {
    if (typeof ack === 'function') {
      try {
        ack(payload);
      } catch (err) {
        logger.warn('Ack callback error', { message: err?.message });
      }
    }
  }

  function getClientIp(socket) {
    if (config.trustProxy) {
      const forwarded = socket.handshake.headers['x-forwarded-for'];
      if (typeof forwarded === 'string' && forwarded.trim()) {
        return forwarded.split(',')[0].trim();
      }
    }
    return socket.handshake.address || 'unknown';
  }

  function emitError(socket, eventName, code, message, ack) {
    const errPayload = { code, message };
    if (eventName) socket.emit(eventName, errPayload);
    if (eventName !== SERVER_EVENTS.ERROR_RESPONSE) {
      socket.emit(SERVER_EVENTS.ERROR_RESPONSE, { event: eventName, ...errPayload });
    }
    respond(ack, { ok: false, error: errPayload, message });
  }

  function checkRateLimit(socket, bucket, limit, windowMs, errorEvent, ack) {
    const result = rateLimiter.allow(`${bucket}:${socket.id}`, limit, windowMs);
    if (!result.ok) {
      emitError(socket, errorEvent, 'RATE_LIMITED', 'Too many requests. Please wait and try again.', ack);
      return false;
    }
    return true;
  }

  function checkIpRateLimit(socket, bucket, limit, windowMs, errorEvent, ack) {
    const ip = getClientIp(socket);
    const result = rateLimiter.allow(`${bucket}:ip:${ip}`, limit, windowMs);
    if (!result.ok) {
      emitError(socket, errorEvent, 'RATE_LIMITED', 'Too many requests from your network. Please wait and try again.', ack);
      return false;
    }
    return true;
  }

  function emitSnapshotsToRoom(room, eventName, extraBuilder) {
    for (const player of room.players) {
      const session = sessionManager.getSessionById(player.playerId);
      if (!session?.socketId) continue;
      const targetSocket = io.sockets.sockets.get(session.socketId);
      if (!targetSocket) continue;
      const snapshot = roomManager.buildPlayerSnapshot(room, player.playerId);
      const extra = typeof extraBuilder === 'function' ? extraBuilder(player, snapshot) : (extraBuilder || {});
      targetSocket.emit(eventName, { ...snapshot, ...extra });
    }
  }

  function scheduleWordDuelRound(room) {
    if (!room || room.gameId !== 'word-duel' || !room.gameState) return;
    if (room.wordDuelTimer) {
      clearTimeout(room.wordDuelTimer);
      room.wordDuelTimer = null;
    }
    const engine = gameRegistry.get('word-duel');
    if (!engine) return;

    const delay = Math.max(50, (room.gameState.roundEndsAt || Date.now()) - Date.now());
    const timer = setTimeout(() => {
      if (room.roomStatus !== roomManager.ROOM_STATUS.PLAYING || room.gameId !== 'word-duel') return;
      if (!room.gameState || room.gameState.phase !== 'active-round') return;

      engine.resolveRound(room.gameState);
      if (room.gameState.status === 'finished') {
        room.roomStatus = roomManager.ROOM_STATUS.FINISHED;
        if (room.gameState.winnerPlayerId) {
          room.scores.byPlayerId[room.gameState.winnerPlayerId] =
            (room.scores.byPlayerId[room.gameState.winnerPlayerId] || 0) + 1;
        }
        emitSnapshotsToRoom(room, SERVER_EVENTS.GAME_OVER);
        emitSnapshotsToRoom(room, SERVER_EVENTS.GAME_FINISHED);
        return;
      }

      emitSnapshotsToRoom(room, SERVER_EVENTS.GAME_UPDATE);
      const revealTimer = setTimeout(() => {
        if (room.roomStatus !== roomManager.ROOM_STATUS.PLAYING || room.gameId !== 'word-duel') return;
        if (!room.gameState || room.gameState.phase !== 'round-results') return;
        engine.startNextRound(room.gameState);
        emitSnapshotsToRoom(room, SERVER_EVENTS.GAME_UPDATE);
        scheduleWordDuelRound(room);
      }, room.gameState.revealDurationMs || 7000);
      if (typeof revealTimer.unref === 'function') revealTimer.unref();
      room.wordDuelTimer = revealTimer;
    }, delay);
    if (typeof timer.unref === 'function') timer.unref();
    room.wordDuelTimer = timer;
  }

  function scheduleQuizBattlePhase(room) {
    if (!room || room.gameId !== 'quiz-battle' || !room.gameState) return;
    if (room.quizBattleTimer) {
      clearTimeout(room.quizBattleTimer);
      room.quizBattleTimer = null;
    }
    const engine = gameRegistry.get('quiz-battle');
    if (!engine) return;

    const delay = Math.max(20, (room.gameState.stateEndsAt || Date.now()) - Date.now());
    const timer = setTimeout(() => {
      if (room.roomStatus !== roomManager.ROOM_STATUS.PLAYING || room.gameId !== 'quiz-battle') return;
      if (!room.gameState || room.gameState.status === 'finished') return;

      engine.advancePhase(room.gameState);
      if (room.gameState.status === 'finished') {
        room.roomStatus = roomManager.ROOM_STATUS.FINISHED;
        if (room.gameState.winnerPlayerId) {
          room.scores.byPlayerId[room.gameState.winnerPlayerId] =
            (room.scores.byPlayerId[room.gameState.winnerPlayerId] || 0) + 1;
        }
        emitSnapshotsToRoom(room, SERVER_EVENTS.GAME_OVER);
        emitSnapshotsToRoom(room, SERVER_EVENTS.GAME_FINISHED);
        return;
      }

      emitSnapshotsToRoom(room, SERVER_EVENTS.GAME_UPDATE);
      scheduleQuizBattlePhase(room);
    }, delay);
    if (typeof timer.unref === 'function') timer.unref();
    room.quizBattleTimer = timer;
  }

  function scheduleDrawGuessPhase(room) {
    if (!room || room.gameId !== 'draw-guess' || !room.gameState) return;
    if (room.drawGuessTimer) {
      clearTimeout(room.drawGuessTimer);
      room.drawGuessTimer = null;
    }
    const engine = gameRegistry.get('draw-guess');
    if (!engine) return;

    const gs = room.gameState;
    const now = Date.now();
    const totalDelay = Math.max(20, (gs.stateEndsAt || now) - now);
    let nextWake = totalDelay;
    let isHintWake = false;

    if (gs.phase === 'DRAWING' && gs.hintsGiven < 2) {
      const targetRem = gs.hintsGiven === 0 ? gs.durations.drawMs * 0.5 : gs.durations.drawMs * 0.25;
      const hintDelay = Math.max(20, totalDelay - targetRem);
      if (hintDelay < totalDelay) {
        nextWake = hintDelay;
        isHintWake = true;
      }
    }

    const timer = setTimeout(() => {
      if (room.roomStatus !== roomManager.ROOM_STATUS.PLAYING || room.gameId !== 'draw-guess') return;
      if (!room.gameState || room.gameState.status === 'finished') return;

      if (isHintWake && room.gameState.phase === 'DRAWING') {
        if (engine.maybeTriggerProgressiveHint(room.gameState)) {
          emitSnapshotsToRoom(room, SERVER_EVENTS.GAME_UPDATE);
        }
        scheduleDrawGuessPhase(room);
        return;
      }

      engine.advancePhase(room.gameState);
      if (room.gameState.status === 'finished') {
        room.roomStatus = roomManager.ROOM_STATUS.FINISHED;
        if (room.gameState.winnerPlayerId) {
          room.scores.byPlayerId[room.gameState.winnerPlayerId] =
            (room.scores.byPlayerId[room.gameState.winnerPlayerId] || 0) + 1;
        }
        emitSnapshotsToRoom(room, SERVER_EVENTS.GAME_OVER);
        emitSnapshotsToRoom(room, SERVER_EVENTS.GAME_FINISHED);
        return;
      }

      emitSnapshotsToRoom(room, SERVER_EVENTS.GAME_UPDATE);
      scheduleDrawGuessPhase(room);
    }, nextWake);
    if (typeof timer.unref === 'function') timer.unref();
    room.drawGuessTimer = timer;
  }

  function scheduleWerewolfPhase(room) {
    if (!room || room.gameId !== 'werewolf' || !room.gameState) return;
    if (room.werewolfTimer) {
      clearTimeout(room.werewolfTimer);
      room.werewolfTimer = null;
    }
    const engine = gameRegistry.get('werewolf');
    if (!engine) return;

    const delay = Math.max(20, (room.gameState.stateEndsAt || Date.now()) - Date.now());
    const timer = setTimeout(() => {
      if (room.roomStatus !== roomManager.ROOM_STATUS.PLAYING || room.gameId !== 'werewolf') return;
      if (!room.gameState || room.gameState.status === 'finished') return;

      engine.advancePhase(room.gameState);
      if (room.gameState.status === 'finished') {
        room.roomStatus = roomManager.ROOM_STATUS.FINISHED;
        if (room.gameState.winnerPlayerId) {
          room.scores.byPlayerId[room.gameState.winnerPlayerId] =
            (room.scores.byPlayerId[room.gameState.winnerPlayerId] || 0) + 1;
        }
        emitSnapshotsToRoom(room, SERVER_EVENTS.GAME_OVER);
        emitSnapshotsToRoom(room, SERVER_EVENTS.GAME_FINISHED);
        return;
      }

      emitSnapshotsToRoom(room, SERVER_EVENTS.GAME_UPDATE);
      scheduleWerewolfPhase(room);
    }, delay);
    if (typeof timer.unref === 'function') timer.unref();
    room.werewolfTimer = timer;
  }

  function scheduleBattleshipTurn(room) {
    if (!room || room.gameId !== 'battleship' || !room.gameState) return;
    if (room.battleshipTimer) {
      clearTimeout(room.battleshipTimer);
      room.battleshipTimer = null;
    }
    if (room.gameState.phase !== 'COMBAT' || !room.gameState.stateEndsAt) return;
    const engine = gameRegistry.get('battleship');
    if (!engine) return;

    const delay = Math.max(20, room.gameState.stateEndsAt - Date.now());
    const timer = setTimeout(() => {
      if (room.roomStatus !== roomManager.ROOM_STATUS.PLAYING || room.gameId !== 'battleship') return;
      if (!room.gameState || room.gameState.status === 'finished' || room.gameState.phase !== 'COMBAT') return;

      engine.advancePhase(room.gameState);
      if (room.gameState.status === 'finished') {
        room.roomStatus = roomManager.ROOM_STATUS.FINISHED;
        if (room.gameState.winnerPlayerId) {
          room.scores.byPlayerId[room.gameState.winnerPlayerId] =
            (room.scores.byPlayerId[room.gameState.winnerPlayerId] || 0) + 1;
        }
        emitSnapshotsToRoom(room, SERVER_EVENTS.GAME_OVER);
        emitSnapshotsToRoom(room, SERVER_EVENTS.GAME_FINISHED);
        return;
      }

      emitSnapshotsToRoom(room, SERVER_EVENTS.GAME_UPDATE);
      scheduleBattleshipTurn(room);
    }, delay);
    if (typeof timer.unref === 'function') timer.unref();
    room.battleshipTimer = timer;
  }

  function safeHandler(handlerName, fn) {
    return (rawPayload, maybeAck) => {
      const ack = typeof rawPayload === 'function' ? rawPayload : maybeAck;
      const payload = typeof rawPayload === 'function' || rawPayload === undefined ? {} : rawPayload;

      const flood = rateLimiter.allow(`flood:${fn.socket.id}`, rateLimits.socketFloodLimit, rateLimits.socketFloodWindowMs);
      if (!flood.ok) {
        respond(ack, { ok: false, error: { code: 'RATE_LIMITED', message: 'Slow down! Too many events.' } });
        return;
      }

      if (!isPlainObject(payload)) {
        const message = 'Malformed request payload.';
        respond(ack, { ok: false, error: { code: 'INVALID_PAYLOAD', message }, message });
        return;
      }

      try {
        fn.run(payload, ack);
      } catch (err) {
        logger.error(`Unhandled error in ${handlerName}`, { message: err?.message, socketId: fn.socket.id });
        const message = 'Unexpected server error. Please try again.';
        respond(ack, { ok: false, error: { code: 'INTERNAL_ERROR', message }, message });
      }
    };
  }

  io.on('connection', (socket) => {
    logger.info(`Connected: ${socket.id}`);

    socket.on('error', (err) => {
      logger.warn(`Socket error on ${socket.id}`, { message: err?.message });
    });

    const ctx = {
      config,
      logger,
      gameRegistry,
      sessionManager,
      roomManager,
      rateLimits,
      checkRateLimit,
      checkIpRateLimit,
      emitError,
      emitSnapshotsToRoom,
      scheduleWordDuelRound,
      scheduleQuizBattlePhase,
      scheduleDrawGuessPhase,
      scheduleWerewolfPhase,
      scheduleBattleshipTurn,
      respond,
      safeHandler,
      reconnectGraceOverride,
    };

    registerRoomHandlers({ socket, io, ctx });
    registerPlayerHandlers({ socket, io, ctx });
    registerGameHandlers({ socket, io, ctx });
    registerVoiceHandlers({ socket, io, ctx, voiceRegistry });
  });

  return io;
}

module.exports = { createSocketGateway };
