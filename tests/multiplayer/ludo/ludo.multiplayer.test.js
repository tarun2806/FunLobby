const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { io } = require('socket.io-client');
const { createAppServer } = require('../../../src/server');

let appCtx;
let url;

before(async () => {
  appCtx = createAppServer({
    env: { LOG_LEVEL: 'error' },
    reconnectGraceMs: 2000,
    waitingRoomTtlMs: 5000,
  });
  await new Promise((resolve) => {
    appCtx.server.listen(0, '127.0.0.1', () => {
      const addr = appCtx.server.address();
      url = `http://127.0.0.1:${addr.port}`;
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
  return new Promise((resolve) => {
    socket.emit(event, payload, (res) => resolve(res));
  });
}

function waitFor(socket, event, timeout = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeout);
    socket.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

test('Ludo multiplayer: 2 players create room, roll 6 to deploy, wrong-turn rejected, and sync state', async () => {
  const s1 = await connect();
  const s2 = await connect();

  try {
    const created = await emitAck(s1, 'create-room', {
      gameId: 'ludo',
      playerName: 'RedHost',
      config: { maxPlayers: 2, seedRolls: [6, 3, 2] },
    });
    assert.equal(created.ok, true);

    const startP1 = waitFor(s1, 'game-started');
    await emitAck(s2, 'join-room', { roomCode: created.roomCode, playerName: 'YellowGuest' });
    const startSnap = await startP1;
    assert.equal(startSnap.gameState.phase, 'ROLLING');

    // Guest cannot roll on Red's turn
    const badRoll = await emitAck(s2, 'make-move', { type: 'roll' });
    assert.equal(badRoll.ok, false);
    assert.equal(badRoll.error.code, 'NOT_YOUR_TURN');

    // Red rolls 6 -> SELECTING
    const rollUpd = waitFor(s2, 'game-update');
    const rollRes = await emitAck(s1, 'make-move', { type: 'roll' });
    assert.equal(rollRes.ok, true);
    const snapAfterRoll = await rollUpd;
    assert.equal(snapAfterRoll.gameState.dice, 6);
    assert.equal(snapAfterRoll.gameState.phase, 'SELECTING');

    // Red deploys token 0 -> bonus roll (stays Red's turn)
    const moveUpd = waitFor(s2, 'game-update');
    const moveRes = await emitAck(s1, 'make-move', { type: 'move', tokenIndex: 0 });
    assert.equal(moveRes.ok, true);
    const snapAfterMove = await moveUpd;
    assert.equal(snapAfterMove.gameState.players[0].tokens[0], 0);
    assert.equal(snapAfterMove.gameState.phase, 'ROLLING');
  } finally {
    s1.disconnect();
    s2.disconnect();
  }
});
