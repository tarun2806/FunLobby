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
  return new Promise((resolve) => socket.emit(event, payload, resolve));
}

function waitForEvent(socket, event) {
  return new Promise((resolve) => socket.once(event, resolve));
}

function closeAll(...sockets) {
  for (const s of sockets) s.disconnect();
}

test('8-Ball Pool multiplayer: 2 players join, place cue, break shot, and sync state', async () => {
  const s1 = await connect();
  const s2 = await connect();

  try {
    const created = await emitAck(s1, 'create-room', { gameId: 'eight-ball-pool', playerName: 'CueHost' });
    assert.equal(created.ok, true);

    const startP1 = waitForEvent(s1, 'game-started');
    const joined = await emitAck(s2, 'join-room', { roomCode: created.roomCode, playerName: 'CueGuest' });
    assert.equal(joined.ok, true);

    const startSnap = await startP1;
    assert.equal(startSnap.gameId, 'eight-ball-pool');
    assert.equal(startSnap.gameState.balls.length, 16);
    assert.equal(startSnap.gameState.phase, 'BREAK_HAND');

    // Wrong turn rejected
    const badTurn = await emitAck(s2, 'make-move', { type: 'shot', angle: 0, power: 20 });
    assert.equal(badTurn.ok, false);

    // P1 places cue ball slightly off center
    const placeUpdateP2 = waitForEvent(s2, 'game-update');
    const placeRes = await emitAck(s1, 'make-move', { type: 'place-cue', x: 240, y: 270 });
    assert.equal(placeRes.ok, true);
    await placeUpdateP2;

    // P1 takes break shot
    const updateP2 = waitForEvent(s2, 'game-update');
    const shotRes = await emitAck(s1, 'make-move', {
      type: 'shot',
      angle: 0.02,
      power: 24,
      spinX: 0,
      spinY: 0.1,
    });
    assert.equal(shotRes.ok, true);

    const p2Payload = await updateP2;
    assert.equal(p2Payload.gameState.shotCount, 1);
    assert.equal(p2Payload.gameState.lastShot.version, 1);
    assert.equal(p2Payload.gameState.balls.length, 16);

    // Non-host cannot return-to-lobby; host can return both players to WAITING lobby
    const guestBack = await emitAck(s2, 'return-to-lobby', {});
    assert.equal(guestBack.ok, false);

    const p2LobbyPromise = waitForEvent(s2, 'room-updated');
    const hostBack = await emitAck(s1, 'return-to-lobby', {});
    assert.equal(hostBack.ok, true);
    assert.equal(hostBack.roomStatus, 'READY');
    const p2Lobby = await p2LobbyPromise;
    assert.equal(p2Lobby.roomStatus, 'READY');
  } finally {
    closeAll(s1, s2);
  }
});
