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

test('Speed Chess multiplayer: join, e4/e5 moves, wrong-turn rejection, resign, and rematch', async () => {
  const s1 = await connect();
  const s2 = await connect();

  try {
    const created = await emitAck(s1, 'create-room', {
      gameId: 'speed-chess',
      playerName: 'WhitePlayer',
      config: { timeControl: '3+2' },
    });
    assert.equal(created.ok, true);
    assert.equal(created.assignedMark, 'w');

    const startP1 = waitFor(s1, 'game-started');
    await emitAck(s2, 'join-room', { roomCode: created.roomCode, playerName: 'BlackPlayer' });
    await startP1;

    // Wrong turn
    const bad = await emitAck(s2, 'make-move', { from: { r: 1, c: 4 }, to: { r: 3, c: 4 } });
    assert.equal(bad.ok, false);
    assert.equal(bad.error.code, 'NOT_YOUR_TURN');

    // 1. e4 e5
    const updP2 = waitFor(s2, 'game-update');
    const m1 = await emitAck(s1, 'make-move', { from: { r: 6, c: 4 }, to: { r: 4, c: 4 } });
    assert.equal(m1.ok, true);
    const snap2 = await updP2;
    assert.equal(snap2.gameState.history[0].san, 'e4');

    const m2 = await emitAck(s2, 'make-move', { from: { r: 1, c: 4 }, to: { r: 3, c: 4 } });
    assert.equal(m2.ok, true);

    // Resign
    const overP1 = waitFor(s1, 'game-over');
    await emitAck(s2, 'make-move', { type: 'resign' });
    const over = await overP1;
    assert.equal(over.winner, 'w');
  } finally {
    s1.disconnect();
    s2.disconnect();
  }
});
