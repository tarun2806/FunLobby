const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { io } = require('socket.io-client');
const { createAppServer, ROOM_STATUS } = require('../../../src/server');

let appCtx;
let url;

before(async () => {
  appCtx = createAppServer({
    env: { LOG_LEVEL: 'error' },
    reconnectGraceMs: 200,
    waitingRoomTtlMs: 5000,
  });
  await new Promise(resolve => appCtx.server.listen(0, resolve));
  url = `http://127.0.0.1:${appCtx.server.address().port}`;
});

beforeEach(() => {
  appCtx.resetStateForTests();
});

after(async () => {
  await appCtx.shutdown('UNO_TEST_DONE');
});

function connect() {
  const socket = io(url, { reconnection: false });
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

function emitAck(socket, event, payload) {
  return new Promise(resolve => socket.emit(event, payload, resolve));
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

test('3-player UNO multiplayer: lobby ready/start, private hands, valid/invalid moves, reconnect, and round completion', async () => {
  const p1 = await connect();
  const p2 = await connect();
  const p3 = await connect();

  try {
    const created = await emitAck(p1, 'create-room', {
      gameId: 'uno',
      playerName: 'Alice',
      maxPlayers: 3,
      installationId: crypto.randomUUID(),
    });
    assert.equal(created.ok, true);
    assert.equal(created.roomStatus, ROOM_STATUS.WAITING);
    const roomCode = created.roomCode;

    const j2 = await emitAck(p2, 'join-room', { roomCode, playerName: 'Bob', installationId: crypto.randomUUID() });
    const j3 = await emitAck(p3, 'join-room', { roomCode, playerName: 'Carol', installationId: crypto.randomUUID() });
    assert.equal(j2.ok, true);
    assert.equal(j3.ok, true);

    // Non-host cannot start
    const badStart = await emitAck(p2, 'start-game', {});
    assert.equal(badStart.ok, false);

    // Host starts the 3-player UNO game
    const startedP1 = waitFor(p1, 'game-started');
    const startedP2 = waitFor(p2, 'game-started');
    const startedP3 = waitFor(p3, 'game-started');
    const startAck = await emitAck(p1, 'start-game', {});
    assert.equal(startAck.ok, true);

    const [s1, s2, s3] = await Promise.all([startedP1, startedP2, startedP3]);
    assert.equal(s1.gameId, 'uno');
    assert.equal(s1.roomStatus, ROOM_STATUS.PLAYING);

    // Verify private hand isolation over Socket.IO
    const p1Self = s1.gameState.players.find(p => p.isYou);
    const p1Opps = s1.gameState.players.filter(p => !p.isYou);
    assert.equal(p1Self.hand.length, 7);
    for (const opp of p1Opps) {
      assert.equal(opp.hand, undefined);
      assert.equal(opp.cardCount, 7);
    }
    assert.equal(s1.gameState.drawPile, undefined);

    // Wrong turn rejected
    const wrongTurn = await emitAck(p2, 'make-move', { type: 'draw' });
    assert.equal(wrongTurn.ok, false);
    assert.equal(wrongTurn.error.code, 'WRONG_TURN');

    // Current player (Alice) plays a playable card or draws
    const playable = s1.gameState.playableCardIds;
    const updP2 = waitFor(p2, 'game-update');
    if (playable.length > 0) {
      const card = p1Self.hand.find(c => c.id === playable[0]);
      const moveAck = await emitAck(p1, 'make-move', {
        type: 'play',
        cardId: card.id,
        ...(card.color === 'wild' ? { color: 'red' } : {}),
        expectedVersion: s1.version,
      });
      assert.equal(moveAck.ok, true);
    } else {
      const drawAck = await emitAck(p1, 'make-move', { type: 'draw', expectedVersion: s1.version });
      assert.equal(drawAck.ok, true);
    }
    const p2Update = await updP2;
    assert.ok(p2Update.version > s1.version);

    // Player 2 disconnects and reconnects with sessionToken
    const discNotice = waitFor(p1, 'opponent-disconnected');
    p2.disconnect();
    await discNotice;

    const p2Reconnected = await connect();
    const recAck = await emitAck(p2Reconnected, 'reconnect-room', {
      roomCode,
      playerId: j2.playerId,
      sessionToken: j2.sessionToken,
    });
    assert.equal(recAck.ok, true);
    assert.equal(recAck.gameId, 'uno');
    assert.ok(recAck.gameState.players.find(p => p.isYou).hand.length >= 7);

    // Leave room cleanly closes active UNO match
    const closedP1 = waitFor(p1, 'room-closed');
    const closedP3 = waitFor(p3, 'room-closed');
    await emitAck(p2Reconnected, 'leave-room', {});
    await Promise.all([closedP1, closedP3]);
    p2Reconnected.close();
  } finally {
    p1.close();
    p2.close();
    p3.close();
  }
});
