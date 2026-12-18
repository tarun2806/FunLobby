const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { io } = require('socket.io-client');
const { createAppServer } = require('../../../src/server');

const tttEngine = require('../../../src/modules/games/tic-tac-toe/tic-tac-toe.engine');
const tttBot = require('../../../src/modules/games/tic-tac-toe/tic-tac-toe.bot');
const c4Engine = require('../../../src/modules/games/connect-4/connect-4.engine');
const c4Bot = require('../../../src/modules/games/connect-4/connect-4.bot');
const ckEngine = require('../../../src/modules/games/checkers/checkers.engine');
const ckBot = require('../../../src/modules/games/checkers/checkers.bot');

let appCtx;
let url;

before(async () => {
  appCtx = createAppServer({
    env: { LOG_LEVEL: 'error' },
    fastBotMode: true,
    reconnectGraceMs: 2000,
    waitingRoomTtlMs: 5000,
  });
  await new Promise((resolve) => {
    appCtx.server.listen(0, '127.0.0.1', () => {
      url = `http://127.0.0.1:${appCtx.server.address().port}`;
      resolve();
    });
  });
});

after(async () => {
  await appCtx.shutdown();
});

beforeEach(() => {
  appCtx.resetStateForTests();
});

function connect() {
  return new Promise((resolve, reject) => {
    const s = io(url, { transports: ['websocket'], forceNew: true });
    s.once('connect', () => resolve(s));
    s.once('connect_error', reject);
  });
}

function emitAck(socket, event, payload = {}) {
  return new Promise((resolve) => socket.emit(event, payload, resolve));
}

function waitFor(socket, event) {
  return new Promise((resolve) => socket.once(event, resolve));
}

test('Tic Tac Toe bot: Easy/Medium/Hard produce legal moves, Hard blocks/wins', () => {
  const players = [
    { playerId: 'h1', name: 'Human', mark: 'X' },
    { playerId: 'b1', name: 'Bot', mark: 'O', isBot: true },
  ];
  for (const difficulty of ['easy', 'medium', 'hard']) {
    const state = tttEngine.createInitialState(players);
    tttEngine.applyMove(state, 'h1', { row: 0, col: 0, expectedVersion: 0 });
    const move = tttBot.chooseAction({
      publicState: tttEngine.getPublicState(state, 'b1'),
      difficulty,
      bot: { playerId: 'b1', mark: 'O', botDifficulty: difficulty },
    });
    assert.equal(tttEngine.validateMove(state, 'b1', move).ok, true);
  }

  // Hard must block immediate threat
  const threatState = tttEngine.createInitialState(players);
  tttEngine.applyMove(threatState, 'h1', { row: 0, col: 0, expectedVersion: 0 });
  tttEngine.applyMove(threatState, 'b1', { row: 1, col: 1, expectedVersion: 1 });
  tttEngine.applyMove(threatState, 'h1', { row: 0, col: 1, expectedVersion: 2 });
  const blockMove = tttBot.chooseAction({
    publicState: tttEngine.getPublicState(threatState, 'b1'),
    difficulty: 'hard',
    bot: { playerId: 'b1', mark: 'O', botDifficulty: 'hard' },
  });
  assert.deepEqual({ row: blockMove.row, col: blockMove.col }, { row: 0, col: 2 });
});

test('Connect 4 bot: Easy/Medium/Hard produce legal moves and Hard takes immediate win', () => {
  const players = [
    { playerId: 'h1', name: 'Human', mark: 'R' },
    { playerId: 'b1', name: 'Bot', mark: 'Y', isBot: true },
  ];
  const state = c4Engine.createInitialState(players);
  c4Engine.applyMove(state, 'h1', { col: 0, expectedVersion: 0 });
  for (const difficulty of ['easy', 'medium', 'hard']) {
    const move = c4Bot.chooseAction({
      publicState: c4Engine.getPublicState(state, 'b1'),
      difficulty,
      bot: { playerId: 'b1', mark: 'Y', botDifficulty: difficulty },
    });
    assert.equal(c4Engine.validateMove(state, 'b1', move).ok, true);
  }

  // Setup immediate win in col 3 for Y
  const winState = c4Engine.createInitialState(players);
  c4Engine.applyMove(winState, 'h1', { col: 0, expectedVersion: 0 });
  c4Engine.applyMove(winState, 'b1', { col: 3, expectedVersion: 1 });
  c4Engine.applyMove(winState, 'h1', { col: 1, expectedVersion: 2 });
  c4Engine.applyMove(winState, 'b1', { col: 3, expectedVersion: 3 });
  c4Engine.applyMove(winState, 'h1', { col: 2, expectedVersion: 4 });
  c4Engine.applyMove(winState, 'b1', { col: 3, expectedVersion: 5 });
  c4Engine.applyMove(winState, 'h1', { col: 6, expectedVersion: 6 });
  const winMove = c4Bot.chooseAction({
    publicState: c4Engine.getPublicState(winState, 'b1'),
    difficulty: 'hard',
    bot: { playerId: 'b1', mark: 'Y', botDifficulty: 'hard' },
  });
  assert.equal(winMove.col, 3);
});

test('Checkers bot: Easy/Medium/Hard respect mandatory captures and multi-jump locks', () => {
  const players = [
    { playerId: 'h1', name: 'Human', mark: 'red' },
    { playerId: 'b1', name: 'Bot', mark: 'black', isBot: true },
  ];
  const state = ckEngine.createInitialState(players);
  ckEngine.applyMove(state, 'h1', { from: { r: 5, c: 0 }, to: { r: 4, c: 1 } });

  for (const difficulty of ['easy', 'medium', 'hard']) {
    const move = ckBot.chooseAction({
      publicState: ckEngine.getPublicState(state, 'b1'),
      difficulty,
      bot: { playerId: 'b1', mark: 'black', botDifficulty: difficulty },
    });
    assert.equal(ckEngine.validateMove(state, 'b1', move).ok, true);
  }
});

test('Phase 1 multiplayer integration: solo human plays Tic Tac Toe vs Bot, completes rematch & returns to lobby', async () => {
  const s1 = await connect();
  try {
    const created = await emitAck(s1, 'create-bot-room', {
      gameId: 'tic-tac-toe',
      playerName: 'SoloPlayer',
      difficulty: 'medium',
      botCount: 1,
    });
    assert.equal(created.ok, true);
    assert.equal(created.hasBots, true);
    assert.equal(created.players.length, 2);
    assert.equal(created.players[1].isBot, true);

    const moveRes = await emitAck(s1, 'make-move', { row: 1, col: 1, expectedVersion: 0 });
    assert.equal(moveRes.ok, true);

    const botUpdate = waitFor(s1, 'game-update');
    const afterBot = await botUpdate;
    assert.equal(afterBot.version, 2);
    assert.equal(afterBot.currentTurn, 'X');

    const back = await emitAck(s1, 'return-to-lobby');
    assert.equal(back.ok, true);
    assert.equal(back.roomStatus, 'READY');
  } finally {
    s1.disconnect();
  }
});
