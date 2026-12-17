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

test('Speed Chess multiplayer: Fools Mate checkmate and rematch', async () => {
  const s1 = await connect();
  const s2 = await connect();

  try {
    const created = await emitAck(s1, 'create-room', {
      gameId: 'speed-chess',
      playerName: 'White',
      config: { timeControl: '3+0' },
    });
    const startP1 = waitFor(s1, 'game-started');
    await emitAck(s2, 'join-room', { roomCode: created.roomCode, playerName: 'Black' });
    await startP1;

    // 1. f3 e5 2. g4 Qh4#
    assert.equal((await emitAck(s1, 'make-move', { from: { r: 6, c: 5 }, to: { r: 5, c: 5 } })).ok, true);
    assert.equal((await emitAck(s2, 'make-move', { from: { r: 1, c: 4 }, to: { r: 3, c: 4 } })).ok, true);
    assert.equal((await emitAck(s1, 'make-move', { from: { r: 6, c: 6 }, to: { r: 4, c: 6 } })).ok, true);

    const overP1 = waitFor(s1, 'game-over');
    const mateRes = await emitAck(s2, 'make-move', { from: { r: 0, c: 3 }, to: { r: 4, c: 7 } });
    assert.equal(mateRes.ok, true);
    const over = await overP1;
    assert.equal(over.winner, 'b');
    assert.match(over.gameState.winReason, /Checkmate/i);

    // Rematch resets board (both players agree)
    await emitAck(s1, 'request-rematch', {});
    const rematchP1 = waitFor(s1, 'game-restarted');
    const rematchRes = await emitAck(s2, 'request-rematch', {});
    assert.equal(rematchRes.ok, true);
    const restarted = await rematchP1;
    assert.equal(restarted.gameState.turn, 'w');
    assert.equal(restarted.gameState.history.length, 0);
  } finally {
    s1.disconnect();
    s2.disconnect();
  }
});

test('Speed Chess multiplayer: castling (O-O) and en passant', async () => {
  const s1 = await connect();
  const s2 = await connect();

  try {
    const created = await emitAck(s1, 'create-room', {
      gameId: 'speed-chess',
      playerName: 'White',
      config: { timeControl: '5+0' },
    });
    const startP1 = waitFor(s1, 'game-started');
    await emitAck(s2, 'join-room', { roomCode: created.roomCode, playerName: 'Black' });
    await startP1;

    // 1. e4 a6 2. Nf3 b6 3. Bc4 c6 4. O-O
    assert.equal((await emitAck(s1, 'make-move', { from: { r: 6, c: 4 }, to: { r: 4, c: 4 } })).ok, true);
    assert.equal((await emitAck(s2, 'make-move', { from: { r: 1, c: 0 }, to: { r: 2, c: 0 } })).ok, true);
    assert.equal((await emitAck(s1, 'make-move', { from: { r: 7, c: 6 }, to: { r: 5, c: 5 } })).ok, true);
    assert.equal((await emitAck(s2, 'make-move', { from: { r: 1, c: 1 }, to: { r: 2, c: 1 } })).ok, true);
    assert.equal((await emitAck(s1, 'make-move', { from: { r: 7, c: 5 }, to: { r: 4, c: 2 } })).ok, true);
    assert.equal((await emitAck(s2, 'make-move', { from: { r: 1, c: 2 }, to: { r: 2, c: 2 } })).ok, true);

    const castleUpd = waitFor(s2, 'game-update');
    assert.equal((await emitAck(s1, 'make-move', { from: { r: 7, c: 4 }, to: { r: 7, c: 6 } })).ok, true);
    const castleSnap = await castleUpd;
    assert.equal(castleSnap.gameState.history.at(-1).san, 'O-O');
    assert.equal(castleSnap.gameState.board[7][5]?.type, 'r');

    // En passant setup: 4... h6 5. e5 d5 6. exd6
    assert.equal((await emitAck(s2, 'make-move', { from: { r: 1, c: 7 }, to: { r: 2, c: 7 } })).ok, true);
    assert.equal((await emitAck(s1, 'make-move', { from: { r: 4, c: 4 }, to: { r: 3, c: 4 } })).ok, true);
    assert.equal((await emitAck(s2, 'make-move', { from: { r: 1, c: 3 }, to: { r: 3, c: 3 } })).ok, true);

    const epUpd = waitFor(s2, 'game-update');
    assert.equal((await emitAck(s1, 'make-move', { from: { r: 3, c: 4 }, to: { r: 2, c: 3 } })).ok, true);
    const epSnap = await epUpd;
    assert.equal(epSnap.gameState.board[3][3], null);
    assert.equal(epSnap.gameState.board[2][3]?.color, 'w');
  } finally {
    s1.disconnect();
    s2.disconnect();
  }
});

test('Speed Chess multiplayer: flag-fall timeout and disconnect/reconnection recovery', async () => {
  const s1 = await connect();
  const s2 = await connect();
  let s1Reconnected = null;

  try {
    const created = await emitAck(s1, 'create-room', {
      gameId: 'speed-chess',
      playerName: 'White',
      config: { timeControl: '1+0', baseMs: 120 },
    });
    const startP1 = waitFor(s1, 'game-started');
    const joined = await emitAck(s2, 'join-room', { roomCode: created.roomCode, playerName: 'Black' });
    await startP1;

    // Make 1. e4 quickly, then disconnect White and reconnect
    assert.equal((await emitAck(s1, 'make-move', { from: { r: 6, c: 4 }, to: { r: 4, c: 4 } })).ok, true);

    const discNotice = waitFor(s2, 'player-disconnected');
    s1.disconnect();
    await discNotice;

    s1Reconnected = await connect();
    const recRes = await emitAck(s1Reconnected, 'reconnect-room', {
      roomCode: created.roomCode,
      playerId: created.playerId,
      sessionToken: created.sessionToken,
    });
    assert.equal(recRes.ok, true);
    assert.equal(recRes.gameState.history.length, 1);
    assert.equal(recRes.gameState.turn, 'b');

    // Wait for Black's 120ms clock to expire, then claim flag
    await new Promise((r) => setTimeout(r, 150));
    const overP1 = waitFor(s1Reconnected, 'game-over');
    const flagRes = await emitAck(s1Reconnected, 'make-move', { type: 'flag' });
    assert.equal(flagRes.ok, true);
    const over = await overP1;
    assert.equal(over.winner, 'w');
    assert.match(over.gameState.winReason, /Flag Fall/i);
    assert.ok(joined.ok);
  } finally {
    s1.disconnect();
    s2.disconnect();
    if (s1Reconnected) s1Reconnected.disconnect();
  }
});
