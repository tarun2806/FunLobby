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

test('Draw & Guess multiplayer: 3 players start, anti-cheat masks word, stroke syncs, and all-guessed advances turn', async () => {
  const s1 = await connect();
  const s2 = await connect();
  const s3 = await connect();

  try {
    const created = await emitAck(s1, 'create-room', {
      gameId: 'draw-guess',
      playerName: 'Drawer',
      config: { maxPlayers: 4, maxRounds: 1, selectDurationMs: 5000, drawDurationMs: 5000, summaryDurationMs: 100 },
    });
    assert.equal(created.ok, true);

    await emitAck(s2, 'join-room', { roomCode: created.roomCode, playerName: 'Guesser1' });
    // Cannot start with only 2 players
    const tooFew = await emitAck(s1, 'start-game', {});
    assert.equal(tooFew.ok, false);

    await emitAck(s3, 'join-room', { roomCode: created.roomCode, playerName: 'Guesser2' });

    const startP1 = waitFor(s1, 'game-started');
    const startP2 = waitFor(s2, 'game-started');
    const startRes = await emitAck(s1, 'start-game', {});
    assert.equal(startRes.ok, true);
    const p1Snap = await startP1;
    const p2Snap = await startP2;
    assert.equal(p1Snap.gameState.phase, 'SELECTING_WORD');
    assert.equal(p1Snap.gameState.wordChoices.length, 3);
    assert.equal(p2Snap.gameState.wordChoices.length, 0);

    // Drawer selects word
    const word = p1Snap.gameState.wordChoices[0];
    const drawP2 = waitFor(s2, 'game-update');
    await emitAck(s1, 'make-move', { type: 'select-word', word });
    const p2Draw = await drawP2;
    assert.equal(p2Draw.gameState.phase, 'DRAWING');
    assert.ok(p2Draw.gameState.wordDisplay.includes('_'));
    assert.notEqual(p2Draw.gameState.wordDisplay, word);

    // Drawer sends stroke -> synced to Guesser
    const strokeP2 = waitFor(s2, 'game-update');
    await emitAck(s1, 'make-move', {
      type: 'canvas',
      cmd: { type: 'STROKE', color: '#111827', size: 8, points: [[0.1, 0.2], [0.5, 0.6]] },
    });
    const p2Stroke = await strokeP2;
    assert.equal(p2Stroke.gameState.canvasHistory.length, 1);

    // Both guessers guess correctly -> TURN_SUMMARY
    await emitAck(s2, 'make-move', { type: 'guess', text: word });
    const summaryP1 = waitFor(s1, 'game-update');
    await emitAck(s3, 'make-move', { type: 'guess', text: word });
    const p1Summary = await summaryP1;
    assert.equal(p1Summary.gameState.phase, 'TURN_SUMMARY');
  } finally {
    s1.disconnect();
    s2.disconnect();
    s3.disconnect();
  }
});
