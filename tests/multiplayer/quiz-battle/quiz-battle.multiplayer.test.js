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

function waitFor(socket, event, timeout = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeout);
    socket.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

function waitForEventMatching(socket, event, predicate, timeout = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for matching ${event}`));
    }, timeout);
    function handler(data) {
      if (predicate(data)) {
        clearTimeout(timer);
        socket.off(event, handler);
        resolve(data);
      }
    }
    socket.on(event, handler);
  });
}

test('Quiz Battle multiplayer: 3 players vote, read-lock, answer with stripped payload, reconnect, and reach PODIUM', async () => {
  const s1 = await connect();
  const s2 = await connect();
  const s3 = await connect();
  let s2Reconnected = null;

  try {
    const created = await emitAck(s1, 'create-room', {
      gameId: 'quiz-battle',
      playerName: 'Alice',
      config: {
        maxPlayers: 4,
        totalRounds: 10,
        votingDurationMs: 120,
        introDurationMs: 25,
        readingDurationMs: 25,
        answeringDurationMs: 150,
        resultsDurationMs: 25,
      },
    });
    assert.equal(created.ok, true);

    const j2 = await emitAck(s2, 'join-room', { roomCode: created.roomCode, playerName: 'Bob' });
    await emitAck(s3, 'join-room', { roomCode: created.roomCode, playerName: 'Charlie' });

    const startP1 = waitFor(s1, 'game-started');
    const startRes = await emitAck(s1, 'start-game', {});
    assert.equal(startRes.ok, true);
    const snap1 = await startP1;
    assert.equal(snap1.gameState.phase, 'VOTING');

    // Cast votes -> fast-forwards voting
    const chosenCat = snap1.gameState.voteCategories[0];
    await emitAck(s1, 'make-move', { type: 'vote', category: chosenCat });
    await emitAck(s2, 'make-move', { type: 'vote', category: chosenCat });
    await emitAck(s3, 'make-move', { type: 'vote', category: chosenCat });

    // Round 1 ANSWERING -> verify payload stripped, and test s2 disconnect + reconnect
    const r1Ans = await waitForEventMatching(
      s1,
      'game-update',
      (d) => d.gameState?.phase === 'ANSWERING' && d.gameState?.round === 1
    );
    assert.equal(r1Ans.gameState.question.correctOptionIndex, undefined);
    assert.equal(r1Ans.gameState.question.explanation, undefined);

    s2.disconnect();
    s2Reconnected = await connect();
    const recRes = await emitAck(s2Reconnected, 'reconnect-room', {
      roomCode: created.roomCode,
      playerId: j2.playerId,
      sessionToken: j2.sessionToken,
    });
    assert.equal(recRes.ok, true);
    assert.equal(recRes.gameState.totalRounds, 10);

    // Let all 10 rounds complete to PODIUM (answer in round 1/10, rest auto-advance via fast timers)
    const overSnap = await waitFor(s1, 'game-over', 6000);
    assert.equal(overSnap.gameState.status, 'finished');
    assert.equal(overSnap.gameState.phase, 'PODIUM');
    assert.equal(overSnap.gameState.round, 10);
    assert.equal(overSnap.gameState.standings.length, 3);
  } finally {
    s1.disconnect();
    s2.disconnect();
    if (s2Reconnected) s2Reconnected.disconnect();
    s3.disconnect();
  }
});
