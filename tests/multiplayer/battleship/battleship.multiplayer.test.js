const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { io } = require('socket.io-client');
const { createAppServer } = require('../../../src/server');
const { generateRandomFleet } = require('../../../src/modules/games/battleship/battleship.rules');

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

test('Battleship multiplayer: secret placement, fog-of-war, and combat turn sync', async () => {
  const s1 = await connect();
  const s2 = await connect();

  try {
    const created = await emitAck(s1, 'create-room', {
      gameId: 'battleship',
      playerName: 'Admiral1',
    });
    assert.equal(created.ok, true);

    const startP1 = waitFor(s1, 'game-started');
    await emitAck(s2, 'join-room', { roomCode: created.roomCode, playerName: 'Admiral2' });
    const startSnap = await startP1;
    assert.equal(startSnap.gameState.phase, 'PLACEMENT');

    const p1Place = await emitAck(s1, 'make-move', { type: 'place-fleet', ships: generateRandomFleet() });
    assert.equal(p1Place.ok, true);

    const combatWait = waitFor(s1, 'game-update');
    const p2Place = await emitAck(s2, 'make-move', { type: 'place-fleet', ships: generateRandomFleet() });
    assert.equal(p2Place.ok, true);
    const combatSnap = await combatWait;
    assert.equal(combatSnap.gameState.phase, 'COMBAT');
    // Fog of war: P1 sees own 5 ships, 0 enemy unhit ships
    assert.equal(combatSnap.gameState.players[0].ships.length, 5);
    assert.equal(combatSnap.gameState.players[1].ships.length, 0);

    // P2 cannot fire on P1's turn
    const badShot = await emitAck(s2, 'make-move', { type: 'fire', x: 0, y: 0 });
    assert.equal(badShot.ok, false);
    assert.equal(badShot.error.code, 'NOT_YOUR_TURN');

    // P1 fires at (0,0) -> P2 receives update
    const shotWait = waitFor(s2, 'game-update');
    const shotRes = await emitAck(s1, 'make-move', { type: 'fire', x: 0, y: 0 });
    assert.equal(shotRes.ok, true);
    const afterShot = await shotWait;
    assert.equal(afterShot.gameState.players[0].shotsFired.length, 1);
  } finally {
    s1.disconnect();
    s2.disconnect();
  }
});
