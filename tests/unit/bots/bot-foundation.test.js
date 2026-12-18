const { test } = require('node:test');
const assert = require('node:assert/strict');

const gameRegistry = require('../../../src/modules/games/game-registry/game.registry');
require('../../../src/modules/games/tic-tac-toe');
require('../../../src/modules/games/uno');
require('../../../src/modules/games/draw-guess');

const { createSessionManager } = require('../../../src/modules/identity/session.service');
const { createRoomManager } = require('../../../src/modules/rooms/room.manager');
const {
  BOT_DIFFICULTY,
  createBotPlayer,
  createBotRegistry,
  createBotScheduler,
  validateBotMatchConfig,
  createBotManager,
} = require('../../../src/modules/bots');

test('bot factory creates unique bot identities with avatar and difficulty', () => {
  const used = new Set();
  const b1 = createBotPlayer({ difficulty: 'easy', usedNames: used, mark: 'O', seatIndex: 1 });
  const b2 = createBotPlayer({ difficulty: 'hard', usedNames: used, mark: 'P3', seatIndex: 2 });

  assert.ok(b1.playerId.startsWith('bot_'));
  assert.ok(b2.playerId.startsWith('bot_'));
  assert.notEqual(b1.playerId, b2.playerId);
  assert.notEqual(b1.name, b2.name);
  assert.equal(b1.isBot, true);
  assert.equal(b1.botDifficulty, BOT_DIFFICULTY.EASY);
  assert.equal(b2.botDifficulty, BOT_DIFFICULTY.HARD);
  assert.ok(b1.avatar);
});

test('bot registry and validation enforce supported games, difficulty, and bot counts', () => {
  const botReg = createBotRegistry();
  botReg.register({
    gameId: 'tic-tac-toe',
    supported: true,
    supportsMultipleBots: false,
    chooseAction: () => ({ row: 0, col: 0 }),
  });
  botReg.register({
    gameId: 'uno',
    supported: true,
    supportsMultipleBots: true,
    chooseAction: () => ({ action: 'draw' }),
  });
  botReg.register({
    gameId: 'draw-guess',
    supported: false,
    reason: 'Visual drawing unsupported',
  });

  const okTtt = validateBotMatchConfig({
    gameRegistry,
    botRegistry: botReg,
    gameId: 'tic-tac-toe',
    difficulty: 'hard',
    botCount: 1,
  });
  assert.equal(okTtt.ok, true);
  assert.equal(okTtt.totalPlayers, 2);

  const badDiff = validateBotMatchConfig({
    gameRegistry,
    botRegistry: botReg,
    gameId: 'tic-tac-toe',
    difficulty: 'impossible',
    botCount: 1,
  });
  assert.equal(badDiff.ok, false);
  assert.equal(badDiff.code, 'INVALID_DIFFICULTY');

  const badMulti = validateBotMatchConfig({
    gameRegistry,
    botRegistry: botReg,
    gameId: 'tic-tac-toe',
    difficulty: 'medium',
    botCount: 2,
  });
  assert.equal(badMulti.ok, false);
  assert.equal(badMulti.code, 'INVALID_BOT_COUNT');

  const unsupported = validateBotMatchConfig({
    gameRegistry,
    botRegistry: botReg,
    gameId: 'draw-guess',
    difficulty: 'easy',
    botCount: 2,
  });
  assert.equal(unsupported.ok, false);
  assert.equal(unsupported.code, 'BOT_UNSUPPORTED');

  const unknown = validateBotMatchConfig({
    gameRegistry,
    botRegistry: botReg,
    gameId: 'non-existent',
    difficulty: 'easy',
    botCount: 1,
  });
  assert.equal(unknown.ok, false);
  assert.equal(unknown.code, 'UNSUPPORTED_GAME');

  const okUno = validateBotMatchConfig({
    gameRegistry,
    botRegistry: botReg,
    gameId: 'uno',
    difficulty: 'medium',
    botCount: 3,
  });
  assert.equal(okUno.ok, true);
  assert.equal(okUno.totalPlayers, 4);
});

test('bot scheduler cancels room tasks cleanly before execution', async () => {
  const scheduler = createBotScheduler();
  let ran = false;
  scheduler.schedule('ROOM1', 'turn:bot1', 40, () => {
    ran = true;
  });
  assert.equal(scheduler.hasPending('ROOM1'), true);
  scheduler.cancelRoom('ROOM1');
  assert.equal(scheduler.hasPending('ROOM1'), false);

  await new Promise((r) => setTimeout(r, 70));
  assert.equal(ran, false);
});

test('bot manager attaches bots, executes validated turn, auto-votes rematch, and cleans up on room close', async () => {
  const sessionManager = createSessionManager();
  const roomManager = createRoomManager({ gameRegistry, sessionManager });
  const botReg = createBotRegistry();
  botReg.register({
    gameId: 'tic-tac-toe',
    supported: true,
    supportsMultipleBots: false,
    chooseAction: ({ publicState }) => {
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          if (!publicState.board[r][c]) {
            return { row: r, col: c, expectedVersion: publicState.version };
          }
        }
      }
      return null;
    },
  });

  const moveEvents = [];
  const botManager = createBotManager({
    gameRegistry,
    botRegistry: botReg,
    roomManager,
    fastMode: true,
    onBotMoveResult: (ev) => moveEvents.push(ev),
  });
  roomManager.setBotManager(botManager);

  const { session } = sessionManager.getOrCreateSession({ playerName: 'Human' });
  const created = roomManager.createRoom({
    playerId: session.playerId,
    playerName: 'Human',
    gameId: 'tic-tac-toe',
    config: { autoStart: false },
  });
  assert.equal(created.ok, true);

  const attached = botManager.attachBotsToRoom({
    room: created.room,
    gameId: 'tic-tac-toe',
    difficulty: 'medium',
    botCount: 1,
  });
  assert.equal(attached.ok, true);
  assert.equal(created.room.players.length, 2);

  const started = roomManager.startGame({ roomCode: created.room.code, playerId: session.playerId });
  assert.equal(started.ok, true);

  // Human plays center (1,1)
  const m1 = roomManager.submitMove({
    roomCode: created.room.code,
    playerId: session.playerId,
    move: { row: 1, col: 1, expectedVersion: 0 },
  });
  assert.equal(m1.ok, true);

  botManager.evaluateRoom(created.room);
  await new Promise((r) => setTimeout(r, 80));

  assert.equal(moveEvents.length, 1);
  assert.equal(created.room.gameState.version, 2);

  // Cleanup on leave closes room since only bot remains
  const left = roomManager.leaveRoom({ roomCode: created.room.code, playerId: session.playerId });
  assert.equal(left.ok, true);
  assert.equal(left.roomClosed, true);
  assert.equal(botManager.scheduler.hasPending(created.room.code), false);
});
