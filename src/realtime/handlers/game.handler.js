const { SERVER_EVENTS } = require('../socket.events');

function registerGameHandlers({ socket, io, ctx }) {
  const {
    logger,
    sessionManager,
    roomManager,
    botManager,
    rateLimits,
    checkRateLimit,
    emitError,
    emitSnapshotsToRoom,
    respond,
    safeHandler,
  } = ctx;

  function handleMove(payload, ack) {
    if (!checkRateLimit(socket, 'move', rateLimits.movePerSocketLimit, 10_000, SERVER_EVENTS.MOVE_ERROR, ack)) return;

    const session = sessionManager.getSessionBySocket(socket.id);
    if (!session?.activeRoomCode) {
      emitError(socket, SERVER_EVENTS.MOVE_ERROR, 'NOT_IN_ROOM', 'You are not in an active room.', ack);
      return;
    }

    const moveResult = roomManager.submitMove({
      roomCode: session.activeRoomCode,
      playerId: session.playerId,
      move: payload,
    });

    if (!moveResult.ok) {
      emitError(socket, SERVER_EVENTS.MOVE_ERROR, moveResult.code, moveResult.message, ack);
      return;
    }

    const { outcome, gameStatus, room, player, lastMove } = moveResult;

    if (room.gameId === 'quiz-battle' && room.gameState && gameStatus !== 'finished') {
      const gs = room.gameState;
      const allVoted = gs.phase === 'VOTING' && gs.players.every(p => p.voteCategory !== null);
      const allAnswered = gs.phase === 'ANSWERING' && gs.players.every(p => p.hasAnswered);
      if (allVoted || allAnswered) {
        const fastMs = allVoted ? 150 : Math.min(500, gs.durations?.answeringMs || 500);
        gs.stateEndsAt = Math.min(gs.stateEndsAt || Date.now() + fastMs, Date.now() + fastMs);
        if (typeof ctx.scheduleQuizBattlePhase === 'function') {
          ctx.scheduleQuizBattlePhase(room);
        }
      }
    }

    if (room.gameId === 'draw-guess' && room.gameState && gameStatus !== 'finished') {
      if (moveResult.phaseChanged && typeof ctx.scheduleDrawGuessPhase === 'function') {
        ctx.scheduleDrawGuessPhase(room);
      }
    }
    if (room.gameId === 'werewolf' && room.gameState && gameStatus !== 'finished') {
      if (moveResult.phaseChanged && typeof ctx.scheduleWerewolfPhase === 'function') {
        ctx.scheduleWerewolfPhase(room);
      }
    }
    if (room.gameId === 'battleship' && room.gameState && gameStatus !== 'finished') {
      if ((moveResult.phaseChanged || room.gameState.phase === 'COMBAT') && typeof ctx.scheduleBattleshipTurn === 'function') {
        ctx.scheduleBattleshipTurn(room);
      }
    }

    if (gameStatus === 'finished') {
      botManager?.cleanupRoom(room.code);
      emitSnapshotsToRoom(room, SERVER_EVENTS.GAME_OVER, () => ({ lastMove }));
      emitSnapshotsToRoom(room, SERVER_EVENTS.GAME_FINISHED, () => ({ lastMove }));
      logger.info(`Game ${room.code} (${room.gameId}) finished — ${outcome}`);
    } else {
      emitSnapshotsToRoom(room, SERVER_EVENTS.GAME_UPDATE, () => ({ lastMove }));
      botManager?.evaluateRoom(room);
    }

    const callerSnapshot = roomManager.buildPlayerSnapshot(room, player.playerId);
    respond(ack, { ok: true, outcome, ...callerSnapshot });
  }

  function handleRequestRestart(payload, ack) {
    if (!checkRateLimit(socket, 'restart', rateLimits.restartPerSocketLimit, 60_000, SERVER_EVENTS.RESTART_ERROR, ack)) return;

    const session = sessionManager.getSessionBySocket(socket.id);
    if (!session?.activeRoomCode) {
      emitError(socket, SERVER_EVENTS.RESTART_ERROR, 'NOT_IN_ROOM', 'You are not in an active room.', ack);
      return;
    }

    const result = roomManager.requestRestart({
      roomCode: session.activeRoomCode,
      playerId: session.playerId,
    });
    if (!result.ok) {
      emitError(socket, SERVER_EVENTS.RESTART_ERROR, result.code, result.message, ack);
      return;
    }

    const { outcome, room, player } = result;
    if (outcome === 'restarted') {
      for (const other of room.players) {
        if (other.playerId === player.playerId) continue;
        const oppSession = sessionManager.getSessionById(other.playerId);
        if (oppSession?.socketId && io.sockets.sockets.has(oppSession.socketId)) {
          io.to(oppSession.socketId).emit(SERVER_EVENTS.RESTART_ACCEPTED, { byName: player.name });
        }
      }
      emitSnapshotsToRoom(room, SERVER_EVENTS.GAME_RESTARTED);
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
      botManager?.evaluateRoom(room);
      logger.info(`Room ${room.code} (${room.gameId}) restarted`);
    } else {
      for (const other of room.players) {
        if (other.playerId === player.playerId) continue;
        const oppSession = sessionManager.getSessionById(other.playerId);
        if (oppSession?.socketId && io.sockets.sockets.has(oppSession.socketId)) {
          const notice = {
            fromName: player.name,
            fromMark: player.mark,
            roomStatus: room.roomStatus,
            votes: room.restartVotes.size,
            needed: room.players.length,
          };
          io.to(oppSession.socketId).emit(SERVER_EVENTS.RESTART_REQUESTED, notice);
          io.to(oppSession.socketId).emit(SERVER_EVENTS.REMATCH_REQUESTED, notice);
        }
      }
    }

    respond(ack, {
      ok: true,
      outcome,
      ...roomManager.buildPlayerSnapshot(room, player.playerId),
    });
  }

  function handleCancelRestart(payload, ack) {
    if (!checkRateLimit(socket, 'restart', rateLimits.restartPerSocketLimit, 60_000, SERVER_EVENTS.RESTART_ERROR, ack)) return;

    const session = sessionManager.getSessionBySocket(socket.id);
    if (!session?.activeRoomCode) {
      emitError(socket, SERVER_EVENTS.RESTART_ERROR, 'NOT_IN_ROOM', 'You are not in an active room.', ack);
      return;
    }

    const result = roomManager.cancelRestart({
      roomCode: session.activeRoomCode,
      playerId: session.playerId,
    });
    if (!result.ok) {
      emitError(socket, SERVER_EVENTS.RESTART_ERROR, result.code, result.message, ack);
      return;
    }

    emitSnapshotsToRoom(result.room, SERVER_EVENTS.RESTART_CANCELLED, () => ({ byName: result.player.name }));
    respond(ack, { ok: true, ...roomManager.buildPlayerSnapshot(result.room, result.player.playerId) });
  }

  function handleRejectRestart(payload, ack) {
    if (!checkRateLimit(socket, 'restart', rateLimits.restartPerSocketLimit, 60_000, SERVER_EVENTS.RESTART_ERROR, ack)) return;

    const session = sessionManager.getSessionBySocket(socket.id);
    if (!session?.activeRoomCode) {
      emitError(socket, SERVER_EVENTS.RESTART_ERROR, 'NOT_IN_ROOM', 'You are not in an active room.', ack);
      return;
    }

    const result = roomManager.rejectRestart({
      roomCode: session.activeRoomCode,
      playerId: session.playerId,
    });
    if (!result.ok) {
      emitError(socket, SERVER_EVENTS.RESTART_ERROR, result.code, result.message, ack);
      return;
    }

    emitSnapshotsToRoom(result.room, SERVER_EVENTS.RESTART_REJECTED, () => ({ byName: result.player.name }));
    respond(ack, { ok: true, ...roomManager.buildPlayerSnapshot(result.room, result.player.playerId) });
  }

  socket.on('make-move', safeHandler('make-move', { socket, run: handleMove }));
  socket.on('game-action', safeHandler('game-action', { socket, run: handleMove }));
  socket.on('uno:action', safeHandler('uno:action', { socket, run: handleMove }));
  socket.on('request-restart', safeHandler('request-restart', { socket, run: handleRequestRestart }));
  socket.on('request-rematch', safeHandler('request-rematch', { socket, run: handleRequestRestart }));
  socket.on('cancel-restart', safeHandler('cancel-restart', { socket, run: handleCancelRestart }));
  socket.on('cancel-rematch', safeHandler('cancel-rematch', { socket, run: handleCancelRestart }));
  socket.on('reject-restart', safeHandler('reject-restart', { socket, run: handleRejectRestart }));
  socket.on('decline-rematch', safeHandler('decline-rematch', { socket, run: handleRejectRestart }));
}

module.exports = { registerGameHandlers };
