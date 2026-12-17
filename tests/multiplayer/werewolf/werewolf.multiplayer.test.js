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

test('Werewolf multiplayer: 5 players start, roles hidden, night resolves to day, and day vote lynches wolf', async () => {
  const sockets = await Promise.all([connect(), connect(), connect(), connect(), connect()]);
  const [s1, s2, s3, s4, s5] = sockets;

  try {
    const created = await emitAck(s1, 'create-room', {
      gameId: 'werewolf',
      playerName: 'P1',
      config: {
        maxPlayers: 5,
        autoStart: false,
        seedRoles: ['WEREWOLF', 'SEER', 'DOCTOR', 'VILLAGER', 'VILLAGER'],
        nightDurationMs: 5000,
        dayDurationMs: 5000,
        voteDurationMs: 5000,
      },
    });
    assert.equal(created.ok, true);

    const joins = await Promise.all([
      emitAck(s2, 'join-room', { roomCode: created.roomCode, playerName: 'P2' }),
      emitAck(s3, 'join-room', { roomCode: created.roomCode, playerName: 'P3' }),
      emitAck(s4, 'join-room', { roomCode: created.roomCode, playerName: 'P4' }),
      emitAck(s5, 'join-room', { roomCode: created.roomCode, playerName: 'P5' }),
    ]);
    assert.ok(joins.every(j => j.ok));

    const startP4 = waitFor(s4, 'game-started');
    const startRes = await emitAck(s1, 'start-game', {});
    assert.equal(startRes.ok, true);
    const p4Snap = await startP4;
    assert.equal(p4Snap.gameState.phase, 'NIGHT');
    // Villager cannot see Wolf role
    assert.equal(p4Snap.gameState.players[0].role, 'UNKNOWN');

    const ids = p4Snap.gameState.players.map(p => p.playerId);
    // Night actions: Wolf targets P4, Doctor heals P4, Seer inspects P1
    await emitAck(s1, 'make-move', { type: 'night-action', targetId: ids[3] });
    await emitAck(s3, 'make-move', { type: 'night-action', targetId: ids[3] });
    const dayWait = waitFor(s1, 'game-update');
    await emitAck(s2, 'make-move', { type: 'night-action', targetId: ids[0] });
    const daySnap = await dayWait;
    assert.equal(daySnap.gameState.phase, 'DAY');

    // Host proceeds to Voting -> Town votes out P1 (Werewolf)
    await emitAck(s1, 'make-move', { type: 'skip-day' });
    const overP1 = waitFor(s1, 'game-over');
    await emitAck(s2, 'make-move', { type: 'day-vote', targetId: ids[0] });
    await emitAck(s3, 'make-move', { type: 'day-vote', targetId: ids[0] });
    await emitAck(s4, 'make-move', { type: 'day-vote', targetId: ids[0] });
    await emitAck(s5, 'make-move', { type: 'day-vote', targetId: ids[0] });
    await emitAck(s1, 'make-move', { type: 'day-vote', targetId: ids[3] });
    const overSnap = await overP1;
    assert.equal(overSnap.gameState.winningFaction, 'TOWN');
  } finally {
    sockets.forEach(s => s.disconnect());
  }
});
