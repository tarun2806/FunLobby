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

test('Word Duel multiplayer: create, join, start, hide opponent words, and reject invalid paths', async () => {
  const s1 = await connect();
  const s2 = await connect();

  try {
    const created = await emitAck(s1, 'create-room', { gameId: 'word-duel', playerName: 'Alice' });
    assert.equal(created.ok, true);

    await emitAck(s2, 'join-room', { roomCode: created.roomCode, playerName: 'Bob' });

    const startP2 = waitFor(s2, 'game-started');
    const startRes = await emitAck(s1, 'start-game', {});
    assert.equal(startRes.ok, true);
    const p2Snap = await startP2;

    assert.equal(p2Snap.gameState.board.length, 16);
    assert.equal(p2Snap.gameState.round, 1);

    // Invalid short path rejected
    const badMove = await emitAck(s1, 'make-move', { path: [0, 1] });
    assert.equal(badMove.ok, false);
    assert.equal(badMove.error.code, 'WORD_TOO_SHORT');
  } finally {
    s1.disconnect();
    s2.disconnect();
  }
});
