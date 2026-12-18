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

test('Checkers multiplayer: 2 players start, wrong-turn rejected, Red moves, Black replies', async () => {
  const s1 = await connect();
  const s2 = await connect();

  try {
    const created = await emitAck(s1, 'create-room', {
      gameId: 'checkers',
      playerName: 'RedHost',
    });
    assert.equal(created.ok, true);

    const startP1 = waitFor(s1, 'game-started');
    await emitAck(s2, 'join-room', { roomCode: created.roomCode, playerName: 'BlackGuest' });
    const startSnap = await startP1;
    assert.equal(startSnap.gameState.turn, 'red');

    // Black cannot move first
    const badMove = await emitAck(s2, 'make-move', { from: { r: 2, c: 1 }, to: { r: 3, c: 0 } });
    assert.equal(badMove.ok, false);
    assert.equal(badMove.error.code, 'NOT_YOUR_TURN');

    // Red moves (5,0) -> (4,1)
    const updP2 = waitFor(s2, 'game-update');
    const m1 = await emitAck(s1, 'make-move', { from: { r: 5, c: 0 }, to: { r: 4, c: 1 } });
    assert.equal(m1.ok, true);
    const snap2 = await updP2;
    assert.equal(snap2.gameState.turn, 'black');
    assert.equal(snap2.gameState.moveHistory.length, 1);

    // Black moves (2,1) -> (3,0)
    const m2 = await emitAck(s2, 'make-move', { from: { r: 2, c: 1 }, to: { r: 3, c: 0 } });
    assert.equal(m2.ok, true);
    assert.equal(m2.gameState.turn, 'red');
  } finally {
    s1.disconnect();
    s2.disconnect();
  }
});
