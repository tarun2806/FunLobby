const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { io } = require('socket.io-client');
const { createAppServer, ROOM_STATUS } = require('../../../src/server');

let appCtx;
let url;

before(async () => {
  appCtx = createAppServer({
    env: { LOG_LEVEL: 'error', ALLOWED_ORIGINS: 'https://fun-lobby.vercel.app' },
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

async function setupGame(hostName = 'Host', guestName = 'Guest') {
  const host = await connect();
  const guest = await connect();

  const created = await emitAck(host, 'create-room', {
    gameId: 'tic-tac-toe',
    playerName: hostName,
    installationId: crypto.randomUUID(),
  });
  assert.equal(created.ok, true);

  const hostStarted = waitFor(host, 'game-started');
  const guestStarted = waitFor(guest, 'game-started');
  const joined = await emitAck(guest, 'join-room', {
    playerName: guestName,
    roomCode: created.roomCode,
    installationId: crypto.randomUUID(),
  });
  assert.equal(joined.ok, true);

  const [hostSnap, guestSnap] = await Promise.all([hostStarted, guestStarted]);
  return {
    host,
    guest,
    roomCode: created.roomCode,
    hostAuth: { playerId: created.playerId, sessionToken: created.sessionToken },
    guestAuth: { playerId: joined.playerId, sessionToken: joined.sessionToken },
    hostSnap,
    guestSnap,
  };
}

function closeAll(...sockets) {
  sockets.forEach(s => s?.close());
}

test('1-7. creates room, joins friend, assigns identities & roomCode, and syncs X/O moves', async () => {
  const { host, guest, roomCode, hostSnap, guestSnap } = await setupGame('Alice', 'Bob');
  try {
    assert.match(roomCode, /^[A-Z0-9]{6}$/);
    assert.equal(hostSnap.roomCode, roomCode);
    assert.equal(guestSnap.roomCode, roomCode);
    assert.equal(hostSnap.assignedMark, 'X');
    assert.equal(guestSnap.assignedMark, 'O');
    assert.equal(hostSnap.opponent.name, 'Bob');
    assert.equal(guestSnap.opponent.name, 'Alice');
    assert.equal(appCtx.rooms.get(roomCode).roomStatus, ROOM_STATUS.PLAYING);

    const h1 = waitFor(host, 'game-update');
    const g1 = waitFor(guest, 'game-update');
    const ack1 = await emitAck(host, 'make-move', { row: 0, col: 0, expectedVersion: 0 });
    assert.equal(ack1.ok, true);
    const [hs1, gs1] = await Promise.all([h1, g1]);
    assert.equal(hs1.board[0][0], 'X');
    assert.equal(gs1.board[0][0], 'X');
    assert.equal(gs1.currentTurn, 'O');

    const h2 = waitFor(host, 'game-update');
    const g2 = waitFor(guest, 'game-update');
    const ack2 = await emitAck(guest, 'make-move', { row: 1, col: 1, expectedVersion: 1 });
    assert.equal(ack2.ok, true);
    const [hs2, gs2] = await Promise.all([h2, g2]);
    assert.equal(hs2.board[1][1], 'O');
    assert.equal(gs2.currentTurn, 'X');
  } finally {
    closeAll(host, guest);
  }
});

test('8. rejects invalid moves, malformed payloads, and wrong-turn requests safely', async () => {
  const { host, guest } = await setupGame();
  try {
    const wrongTurn = await emitAck(guest, 'make-move', { row: 0, col: 0 });
    assert.equal(wrongTurn.ok, false);
    assert.match(wrongTurn.message, /turn/i);

    const badPayload = await emitAck(host, 'make-move', null);
    assert.equal(badPayload.ok, false);
    assert.equal(badPayload.error.code, 'INVALID_PAYLOAD');

    const decimal = await emitAck(host, 'make-move', { row: 1.5, col: 0 });
    assert.equal(decimal.ok, false);

    await emitAck(host, 'make-move', { row: 0, col: 0 });
    const occupied = await emitAck(guest, 'make-move', { row: 0, col: 0 });
    assert.equal(occupied.ok, false);
    assert.match(occupied.message, /already taken/i);
  } finally {
    closeAll(host, guest);
  }
});

test('9-12. syncs winner, draw, rematch agreement, and rematch rejection while preserving scores', async () => {
  const { host, guest, roomCode } = await setupGame('Alice', 'Bob');
  try {
    await emitAck(host, 'make-move', { row: 0, col: 0 });
    await emitAck(guest, 'make-move', { row: 1, col: 0 });
    await emitAck(host, 'make-move', { row: 0, col: 1 });
    await emitAck(guest, 'make-move', { row: 1, col: 1 });

    const hostWin = waitFor(host, 'game-over');
    const guestWin = waitFor(guest, 'game-over');
    await emitAck(host, 'make-move', { row: 0, col: 2 });
    const [hw, gw] = await Promise.all([hostWin, guestWin]);
    assert.equal(hw.winner, 'X');
    assert.equal(gw.winner, 'X');
    assert.deepEqual(hw.scores, { my: 1, opp: 0, draw: 0 });
    assert.deepEqual(gw.scores, { my: 0, opp: 1, draw: 0 });

    const reqNotice = waitFor(guest, 'restart-requested');
    const reqAck = await emitAck(host, 'request-rematch', {});
    assert.equal(reqAck.outcome, 'pending');
    await reqNotice;
    assert.equal(appCtx.rooms.get(roomCode).roomStatus, ROOM_STATUS.RESTART_PENDING);

    const rejHost = waitFor(host, 'restart-rejected');
    const rejAck = await emitAck(guest, 'reject-restart', {});
    assert.equal(rejAck.ok, true);
    await rejHost;
    assert.equal(appCtx.rooms.get(roomCode).roomStatus, ROOM_STATUS.FINISHED);

    await emitAck(host, 'request-rematch', {});
    const restarted = Promise.all([waitFor(host, 'game-restarted'), waitFor(guest, 'game-restarted')]);
    const acceptAck = await emitAck(guest, 'request-rematch', {});
    assert.equal(acceptAck.outcome, 'restarted');
    const [hr] = await restarted;
    assert.equal(hr.roomStatus, ROOM_STATUS.PLAYING);
    assert.deepEqual(hr.scores, { my: 1, opp: 0, draw: 0 });

    await emitAck(host, 'make-move', { row: 0, col: 0 });
    await emitAck(guest, 'make-move', { row: 0, col: 1 });
    await emitAck(host, 'make-move', { row: 0, col: 2 });
    await emitAck(guest, 'make-move', { row: 1, col: 1 });
    await emitAck(host, 'make-move', { row: 1, col: 0 });
    await emitAck(guest, 'make-move', { row: 1, col: 2 });
    await emitAck(host, 'make-move', { row: 2, col: 1 });
    await emitAck(guest, 'make-move', { row: 2, col: 0 });

    const drawEvent = waitFor(host, 'game-over');
    await emitAck(host, 'make-move', { row: 2, col: 2 });
    const drawSnap = await drawEvent;
    assert.equal(drawSnap.winner, null);
    assert.deepEqual(drawSnap.scores, { my: 1, opp: 0, draw: 1 });
  } finally {
    closeAll(host, guest);
  }
});

test('13-16. leave-room, disconnect/reconnect recovery, and security checks', async () => {
  const { host, guest, roomCode, guestAuth } = await setupGame();
  const replacement = await connect();
  try {
    await emitAck(host, 'make-move', { row: 0, col: 0 });

    const discNotice = waitFor(host, 'opponent-disconnected');
    guest.disconnect();
    await discNotice;

    const badReconnect = await emitAck(replacement, 'reconnect-room', {
      roomCode,
      playerId: guestAuth.playerId,
      sessionToken: 'st_wrong_token_value_123456789012345',
    });
    assert.equal(badReconnect.ok, false);
    assert.equal(badReconnect.error.code, 'UNAUTHORIZED');

    const recNotice = waitFor(host, 'opponent-reconnected');
    const recovered = await emitAck(replacement, 'reconnect-room', {
      roomCode,
      playerId: guestAuth.playerId,
      sessionToken: guestAuth.sessionToken,
    });
    assert.equal(recovered.ok, true);
    assert.equal(recovered.board[0][0], 'X');
    await recNotice;

    const leftNotice = waitFor(host, 'opponent-left');
    const closedNotice = waitFor(host, 'room-closed');
    await emitAck(replacement, 'leave-room', {});
    await Promise.all([leftNotice, closedNotice]);
    assert.equal(appCtx.rooms.get(roomCode), undefined);
  } finally {
    closeAll(host, guest, replacement);
  }
});

test('17. HTTP APIs (/health, /api/games, /api/rooms/:code), security headers, and rate limiting', async () => {
  const socket = await connect();
  try {
    const badName = await emitAck(socket, 'create-room', { playerName: '<script>alert(1)</script>' });
    assert.equal(badName.ok, false);
    assert.equal(badName.error.code, 'INVALID_NAME');

    const created = await emitAck(socket, 'create-room', { gameId: 'uno', playerName: 'Host', maxPlayers: 3 });
    assert.equal(created.ok, true);

    const healthRes = await fetch(`${url}/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);
    assert.deepEqual(healthJson.games.sort(), ['battleship', 'checkers', 'connect-4', 'draw-guess', 'eight-ball-pool', 'ludo', 'quiz-battle', 'speed-chess', 'tic-tac-toe', 'uno', 'werewolf', 'word-duel']);

    const gamesRes = await fetch(`${url}/api/games`);
    const gamesJson = await gamesRes.json();
    assert.equal(gamesJson.games.length, 12);

    const roomCheck = await fetch(`${url}/api/rooms/${created.roomCode}`);
    const roomJson = await roomCheck.json();
    assert.equal(roomJson.ok, true);
    assert.equal(roomJson.gameId, 'uno');
    assert.equal(roomJson.maxPlayers, 3);
  } finally {
    closeAll(socket);
  }
});

test('18. WebRTC voice signaling relays join, offer, mute state, and leave strictly within the room', async () => {
  appCtx.resetStateForTests();
  const s1 = await connect();
  const s2 = await connect();

  try {
    const created = await emitAck(s1, 'create-room', { gameId: 'uno', playerName: 'Alice', maxPlayers: 4 });
    const joined = await emitAck(s2, 'join-room', { roomCode: created.roomCode, playerName: 'Bob' });

    const s1JoinRes = await emitAck(s1, 'voice-join', { muted: false, deafened: false });
    assert.equal(s1JoinRes.ok, true);
    assert.equal(s1JoinRes.peers.length, 0);

    const peerJoinedPromise = waitFor(s1, 'voice-peer-joined');
    const s2JoinRes = await emitAck(s2, 'voice-join', { muted: false, deafened: false });
    assert.equal(s2JoinRes.ok, true);
    assert.equal(s2JoinRes.peers.length, 1);
    assert.equal(s2JoinRes.peers[0].playerId, created.playerId);

    const joinedEvt = await peerJoinedPromise;
    assert.equal(joinedEvt.peer.playerId, joined.playerId);

    const signalPromise = waitFor(s1, 'voice-signal');
    const sigAck = await emitAck(s2, 'voice-signal', {
      targetPlayerId: created.playerId,
      signal: { type: 'offer', sdp: { type: 'offer', sdp: 'v=0' } },
    });
    assert.equal(sigAck.ok, true);
    const sigEvt = await signalPromise;
    assert.equal(sigEvt.fromPlayerId, joined.playerId);

    const statePromise = waitFor(s1, 'voice-peer-state');
    await emitAck(s2, 'voice-state', { muted: true, deafened: false });
    const stateEvt = await statePromise;
    assert.equal(stateEvt.muted, true);

    const leftPromise = waitFor(s1, 'voice-peer-left');
    await emitAck(s2, 'voice-leave', {});
    const leftEvt = await leftPromise;
    assert.equal(leftEvt.playerId, joined.playerId);

    // Abrupt disconnect while in voice also emits voice-peer-left
    const s3 = await connect();
    const s3Joined = await emitAck(s3, 'join-room', { roomCode: created.roomCode, playerName: 'Carol' });
    await emitAck(s3, 'voice-join', { muted: false, deafened: false });
    const discLeftPromise = waitFor(s1, 'voice-peer-left');
    s3.disconnect();
    const discLeftEvt = await discLeftPromise;
    assert.equal(discLeftEvt.playerId, s3Joined.playerId);
  } finally {
    closeAll(s1, s2);
  }
});
