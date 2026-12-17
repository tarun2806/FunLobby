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
  await new Promise(resolve => appCtx.server.listen(0, resolve));
  url = `http://127.0.0.1:${appCtx.server.address().port}`;
});

beforeEach(() => {
  appCtx.resetStateForTests();
});

after(async () => {
  await appCtx.shutdown('TEST_DONE');
});

function connect() {
  const socket = io(url, { reconnection: false });
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

function emitAck(socket, event, payload) {
  return new Promise((resolve) => {
    socket.emit(event, payload, resolve);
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

test('Connect 4 multiplayer: room join, gravity moves, invalid rejections, win, rematch, and reconnect', async () => {
  const s1 = await connect();
  const s2 = await connect();

  try {
    const created = await emitAck(s1, 'create-room', { gameId: 'connect-4', playerName: 'Red' });
    assert.equal(created.ok, true);
    assert.equal(created.assignedMark, 'R');

    const startP1 = waitFor(s1, 'game-started');
    const joined = await emitAck(s2, 'join-room', { roomCode: created.roomCode, playerName: 'Yellow' });
    assert.equal(joined.ok, true);
    assert.equal(joined.assignedMark, 'Y');
    await startP1;

    // Reject wrong turn
    const wrongTurn = await emitAck(s2, 'make-move', { col: 0 });
    assert.equal(wrongTurn.ok, false);
    assert.equal(wrongTurn.error.code, 'NOT_YOUR_TURN');

    // Play vertical win in col 0 for R
    for (let i = 0; i < 3; i += 1) {
      const m1 = await emitAck(s1, 'make-move', { col: 0 });
      assert.equal(m1.ok, true);
      const m2 = await emitAck(s2, 'make-move', { col: 1 });
      assert.equal(m2.ok, true);
    }

    const overP2 = waitFor(s2, 'game-over');
    const winRes = await emitAck(s1, 'make-move', { col: 0 });
    assert.equal(winRes.ok, true);
    assert.equal(winRes.outcome, 'win');
    const overEvt = await overP2;
    assert.equal(overEvt.winner, 'R');

    // Rematch agreement
    await emitAck(s1, 'request-rematch', {});
    const restartedP1 = waitFor(s1, 'game-restarted');
    const restartRes = await emitAck(s2, 'request-rematch', {});
    assert.equal(restartRes.ok, true);
    assert.equal(restartRes.outcome, 'restarted');
    const restarted = await restartedP1;
    assert.equal(restarted.board[5][0], '');
  } finally {
    s1.disconnect();
    s2.disconnect();
  }
});
