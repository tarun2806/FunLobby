const http = require('http');

const { loadConfig } = require('./config/environment');
const { createLogger } = require('./core/logging/logger');
const rateLimiter = require('./core/rate-limit/rate-limiter');
const { ROOM_STATUS } = require('./core/constants/room-status');

const gameRegistry = require('./modules/games/game-registry/game.registry');
require('./modules/games/tic-tac-toe');
require('./modules/games/uno');
require('./modules/games/connect-4');
require('./modules/games/word-duel');
require('./modules/games/speed-chess');
require('./modules/games/quiz-battle');
require('./modules/games/ludo');
require('./modules/games/draw-guess');
require('./modules/games/werewolf');
require('./modules/games/battleship');
require('./modules/games/checkers');
require('./modules/games/eight-ball-pool');

const { createSessionManager } = require('./modules/identity/session.service');
const { createRoomManager } = require('./modules/rooms/room.manager');
const { createLobbyService } = require('./modules/lobby/lobby.service');
const { createInvitationService } = require('./modules/invitations/invitation.service');
const { createBotManager } = require('./modules/bots');
const { createDefaultBotRegistry } = require('./modules/bots/bot.policies');
const { createExpressApp } = require('./app/app');
const { createSocketGateway } = require('./realtime/socket.gateway');

function createAppServer(overrides = {}) {
  const config = loadConfig({ ...process.env, ...overrides.env });
  const logger = overrides.logger || createLogger(config.logLevel);
  const sessionManager = createSessionManager();
  const roomManager = createRoomManager({
    gameRegistry,
    sessionManager,
    waitingRoomTtlMs: overrides.waitingRoomTtlMs ?? config.waitingRoomTtlMs,
    reconnectGraceMs: overrides.reconnectGraceMs ?? config.reconnectGraceMs,
  });
  const botRegistry = overrides.botRegistry || createDefaultBotRegistry();
  const lobbyService = createLobbyService({ gameRegistry, roomManager, botRegistry });
  const invitationService = createInvitationService({ roomManager });

  const rateLimits = {
    socketFloodLimit: overrides.socketFloodLimit ?? 120,
    socketFloodWindowMs: 10_000,
    createPerSocketLimit: overrides.createPerSocketLimit ?? 10,
    createPerIpLimit: overrides.createPerIpLimit ?? 200,
    joinPerSocketLimit: overrides.joinPerSocketLimit ?? 15,
    joinPerIpLimit: overrides.joinPerIpLimit ?? 200,
    movePerSocketLimit: overrides.movePerSocketLimit ?? 40,
    reconnectPerSocketLimit: overrides.reconnectPerSocketLimit ?? 15,
    restartPerSocketLimit: overrides.restartPerSocketLimit ?? 20,
  };

  const app = createExpressApp({
    config,
    logger,
    lobbyService,
    roomManager,
    invitationService,
  });

  const server = http.createServer(app);
  let io = null;
  const botManager = createBotManager({
    gameRegistry,
    botRegistry,
    roomManager,
    fastMode: Boolean(overrides.fastBotMode),
    logger,
    onBotThinking: (payload) => io?.handleBotThinking?.(payload),
    onBotMoveResult: (payload) => io?.handleBotMoveResult?.(payload),
  });
  roomManager.setBotManager(botManager);

  io = createSocketGateway({
    server,
    config,
    logger,
    gameRegistry,
    sessionManager,
    roomManager,
    botManager,
    botRegistry,
    rateLimiter,
    rateLimits,
    reconnectGraceOverride: overrides.reconnectGraceMs,
    pingIntervalOverride: overrides.pingIntervalMs,
    pingTimeoutOverride: overrides.pingTimeoutMs,
  });

  function resetStateForTests() {
    roomManager.clearAll();
    sessionManager.clearAll();
    rateLimiter.reset();
  }

  async function shutdown(signal = 'SIGTERM') {
    logger.info(`Shutting down gracefully (${signal})...`);
    roomManager.clearAll();
    sessionManager.clearAll();
    await new Promise((resolve) => {
      io.close(() => resolve());
    });
    if (server.listening) {
      await new Promise((resolve) => {
        server.close(() => resolve());
      });
    }
  }

  return {
    app,
    server,
    io,
    config,
    logger,
    rooms: roomManager.rooms,
    roomManager,
    sessionManager,
    lobbyService,
    invitationService,
    gameRegistry,
    rateLimiter,
    resetStateForTests,
    shutdown,
  };
}

module.exports = { createAppServer, ROOM_STATUS };
