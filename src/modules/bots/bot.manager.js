'use strict';

const { ROOM_STATUS } = require('../../core/constants/room-status');
const { createBotPlayer } = require('./bot.factory');
const { getThinkDelayMs } = require('./bot.difficulty');
const { createBotScheduler } = require('./bot.scheduler');
const { validateBotMatchConfig } = require('./bot.validation');

function createBotManager({
  gameRegistry,
  botRegistry,
  roomManager,
  scheduler = createBotScheduler(),
  fastMode = false,
  onBotMoveResult = null,
  onBotThinking = null,
  logger = console,
} = {}) {
  const inFlightKeys = new Set(); // `${roomCode}:${instanceId}:${version}:${botId}`
  const roomBotMeta = new Map(); // roomCode -> Map<botId, { difficulty, gameId }>

  function cleanupRoom(roomCode) {
    scheduler.cancelRoom(roomCode);
    roomBotMeta.delete(roomCode);
    for (const key of Array.from(inFlightKeys)) {
      if (key.startsWith(`${roomCode}:`)) {
        inFlightKeys.delete(key);
      }
    }
  }

  function removeBotsFromRoom(room) {
    if (!room) return;
    cleanupRoom(room.code);
    room.players = room.players.filter((p) => !p.isBot);
    for (const pid of Object.keys(room.scores?.byPlayerId || {})) {
      if (pid.startsWith('bot_') && !room.players.some((p) => p.playerId === pid)) {
        delete room.scores.byPlayerId[pid];
      }
    }
  }

  function attachBotsToRoom({ room, gameId, difficulty = 'medium', botCount = 1 } = {}) {
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found.' };
    }

    const humanPlayers = room.players.filter((p) => !p.isBot);
    const check = validateBotMatchConfig({
      gameRegistry,
      botRegistry,
      gameId,
      difficulty,
      botCount,
      humanCount: humanPlayers.length,
    });
    if (!check.ok) return check;

    // Remove any existing bots before attaching fresh ones
    removeBotsFromRoom(room);

    const engine = gameRegistry.get(gameId);
    const roles = Array.isArray(engine?.metadata?.roles) ? engine.metadata.roles : [];
    const usedNames = new Set(room.players.map((p) => p.name));
    const metaMap = new Map();
    const addedBots = [];

    for (let i = 0; i < check.botCount; i++) {
      const seatIndex = room.players.length;
      const mark = roles[seatIndex] || `P${seatIndex + 1}`;
      const bot = createBotPlayer({
        difficulty: check.difficulty,
        usedNames,
        mark,
        seatIndex,
      });
      room.players.push(bot);
      room.scores.byPlayerId[bot.playerId] = room.scores.byPlayerId[bot.playerId] || 0;
      metaMap.set(bot.playerId, { difficulty: check.difficulty, gameId });
      addedBots.push(bot);
    }

    roomBotMeta.set(room.code, metaMap);
    return { ok: true, bots: addedBots };
  }

  function getActionableBots(room) {
    if (!room || room.roomStatus !== ROOM_STATUS.PLAYING || !room.gameState || !room.gameId) {
      return [];
    }
    const engine = gameRegistry.get(room.gameId);
    const policy = botRegistry.get(room.gameId);
    if (!engine || !policy || !policy.supported) return [];
    if (engine.getGameStatus(room.gameState) === 'finished') return [];

    const bots = room.players.filter((p) => p.isBot);
    if (bots.length === 0) return [];

    if (typeof policy.getActionableBots === 'function') {
      return policy.getActionableBots({ room, gameState: room.gameState, bots });
    }

    // Default turn-based detection via public gameState
    return bots.filter((bot) => {
      const pub = engine.getPublicState(room.gameState, bot.playerId);
      if (pub.currentPlayerId && pub.currentPlayerId === bot.playerId) return true;
      if (pub.currentTurn !== undefined && pub.currentTurn !== null && pub.currentTurn === bot.mark) return true;
      if (pub.turn !== undefined && pub.turn !== null && pub.turn === bot.mark) return true;
      return false;
    });
  }

  function executeBotTurn({ roomCode, instanceId, gameId, botId, expectedVersion }) {
    const room = roomManager.getRoom(roomCode);
    if (!room || room.instanceId !== instanceId) return;
    if (room.roomStatus !== ROOM_STATUS.PLAYING || room.gameId !== gameId || !room.gameState) return;

    const bot = room.players.find((p) => p.playerId === botId && p.isBot);
    if (!bot) return;

    const engine = gameRegistry.get(gameId);
    const policy = botRegistry.get(gameId);
    if (!engine || !policy || !policy.supported) return;
    if (engine.getGameStatus(room.gameState) === 'finished') return;

    const currentVersion = room.gameState.version ?? 0;
    if (expectedVersion !== undefined && currentVersion !== expectedVersion) return;

    const lockKey = `${roomCode}:${instanceId}:${currentVersion}:${botId}`;
    if (inFlightKeys.has(lockKey)) return;
    inFlightKeys.add(lockKey);

    try {
      // Strictly pass sanitized public state for this bot (never hidden opponent info)
      const publicState = engine.getPublicState(room.gameState, botId);
      const move = policy.chooseAction({
        publicState,
        difficulty: bot.botDifficulty || 'medium',
        bot,
        room: {
          code: room.code,
          gameId: room.gameId,
          gameConfig: room.gameConfig,
        },
        engine,
      });

      if (!move) return;

      const moveResult = roomManager.submitMove({
        roomCode: room.code,
        playerId: bot.playerId,
        move,
      });

      if (!moveResult.ok) {
        logger.warn('Bot move rejected by engine', {
          roomCode: room.code,
          gameId: room.gameId,
          botId: bot.playerId,
          code: moveResult.code,
          message: moveResult.message,
        });
        return;
      }

      if (typeof onBotMoveResult === 'function') {
        onBotMoveResult({ room, bot, move, moveResult });
      }

      // Schedule follow-up bot turns (multi-bot or multi-jump)
      evaluateRoom(room);
    } catch (err) {
      logger.error('Bot execution error', {
        roomCode,
        gameId,
        botId,
        message: err?.message,
      });
    } finally {
      inFlightKeys.delete(lockKey);
    }
  }

  function evaluateRoom(room) {
    if (!room || room.roomStatus !== ROOM_STATUS.PLAYING || !room.gameState) {
      if (room) scheduler.cancelRoom(room.code);
      return;
    }

    const actionable = getActionableBots(room);
    if (actionable.length === 0) return;

    const capturedInstanceId = room.instanceId;
    const capturedGameId = room.gameId;
    const capturedVersion = room.gameState.version ?? 0;

    for (const bot of actionable) {
      const policy = botRegistry.get(capturedGameId);
      const customDelay = typeof policy?.getDelayMs === 'function'
        ? policy.getDelayMs({ bot, publicState: gameRegistry.get(capturedGameId).getPublicState(room.gameState, bot.playerId), fastMode })
        : getThinkDelayMs(bot.botDifficulty, { fastMode });

      if (typeof onBotThinking === 'function') {
        onBotThinking({ room, bot });
      }

      scheduler.schedule(room.code, `turn:${bot.playerId}`, customDelay, () => {
        executeBotTurn({
          roomCode: room.code,
          instanceId: capturedInstanceId,
          gameId: capturedGameId,
          botId: bot.playerId,
          expectedVersion: capturedVersion,
        });
      });
    }
  }

  function autoVoteRestartForBots(room) {
    if (!room) return false;
    const bots = room.players.filter((p) => p.isBot);
    if (bots.length === 0) return false;
    let changed = false;
    for (const bot of bots) {
      if (!room.restartVotes.has(bot.playerId)) {
        room.restartVotes.add(bot.playerId);
        changed = true;
      }
    }
    return changed;
  }

  function shutdown() {
    scheduler.cancelAll();
    inFlightKeys.clear();
    roomBotMeta.clear();
  }

  return {
    attachBotsToRoom,
    removeBotsFromRoom,
    getActionableBots,
    evaluateRoom,
    autoVoteRestartForBots,
    cleanupRoom,
    shutdown,
    scheduler,
  };
}

module.exports = {
  createBotManager,
};
