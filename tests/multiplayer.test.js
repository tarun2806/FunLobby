const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { io } = require('socket.io-client');
const { server, io: ioServer, rooms } = require('../server.js');

let url;

before(async () => {
  await new Promise(resolve => server.listen(0, resolve));
  url = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  ioServer.close();
  await new Promise(resolve => server.close(resolve));
});

function connect() {
  const socket = io(url);
  return new Promise(resolve => socket.once('connect', () => resolve(socket)));
}

function waitFor(socket, event, timeout = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeout);
    socket.once(event, data => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

function playerId() {
  return crypto.randomUUID();
}

async function createRoom(host, id) {
  const created = waitFor(host, 'room-created');
  host.emit('create-game', { playerName: 'Host', playerId: id });
  return (await created).roomCode;
}

async function setupGame() {
  const host = await connect();
  const guest = await connect();
  const hostId = playerId();
  const guestId = playerId();
  const roomCode = await createRoom(host, hostId);

  const hostStarted = waitFor(host, 'game-started');
  const guestStarted = waitFor(guest, 'game-started');
  guest.emit('join-game', { playerName: 'Guest', roomCode, playerId: guestId });
  await Promise.all([hostStarted, guestStarted]);

  return { host, guest, roomCode, hostId, guestId };
}

async function playMove(player, row, col, event = 'game-update') {
  const response = waitFor(player, event);
  player.emit('make-move', { row, col });
  return response;
}

function closeAll(...sockets) {
  sockets.forEach(socket => socket?.close());
  rooms.clear();
}

test('creates a room, joins a second player, and syncs moves', async () => {
  const { host, guest, roomCode } = await setupGame();
  try {
    assert.match(roomCode, /^[A-Z0-9]{6}$/);
    assert.equal(rooms.get(roomCode).status, 'playing');

    const hostUpdate = waitFor(host, 'game-update');
    const guestUpdate = waitFor(guest, 'game-update');
    host.emit('make-move', { row: 0, col: 0 });
    const [hostState, guestState] = await Promise.all([hostUpdate, guestUpdate]);

    assert.equal(hostState.board[0][0], 'X');
    assert.equal(guestState.board[0][0], 'X');
    assert.equal(guestState.currentTurn, 'O');
  } finally {
    closeAll(host, guest);
  }
});

test('rejects invalid joins and invalid moves', async () => {
  const badJoiner = await connect();
  try {
    const joinError = waitFor(badJoiner, 'join-error');
    badJoiner.emit('join-game', { playerName: 'Bad', roomCode: '!!!!!!', playerId: playerId() });
    assert.match((await joinError).message, /not found/i);
  } finally {
    badJoiner.close();
  }

  const { host, guest, roomCode } = await setupGame();
  try {
    const wrongTurn = waitFor(guest, 'move-error');
    guest.emit('make-move', { row: 0, col: 0 });
    assert.match((await wrongTurn).message, /turn/i);

    const badCoords = waitFor(host, 'move-error');
    host.emit('make-move', { row: 1.5, col: 0 });
    assert.match((await badCoords).message, /Invalid move/i);

    await playMove(host, 0, 0);

    const occupied = waitFor(guest, 'move-error');
    guest.emit('make-move', { row: 0, col: 0 });
    assert.match((await occupied).message, /Invalid move/i);

    assert.equal(rooms.get(roomCode).board[0][0], 'X');
  } finally {
    closeAll(host, guest);
  }
});

test('leave-room closes the room and notifies the opponent', async () => {
  const { host, guest, roomCode } = await setupGame();
  try {
    const disconnected = waitFor(host, 'opponent-disconnected');
    guest.emit('leave-room');
    await disconnected;
    assert.equal(rooms.get(roomCode), undefined);
  } finally {
    closeAll(host, guest);
  }
});

test('player can rejoin after disconnect and continue the game', async () => {
  const { host, guest, roomCode, guestId } = await setupGame();
  const guestReplacement = await connect();
  try {
    await playMove(host, 0, 0);

    const disconnected = waitFor(host, 'opponent-disconnected');
    guest.disconnect();
    await disconnected;

    const gameState = waitFor(guestReplacement, 'game-state');
    const reconnected = waitFor(host, 'opponent-reconnected');
    guestReplacement.emit('rejoin-room', { roomCode, mark: 'O', playerId: guestId });
    const [state, reconnectNotice] = await Promise.all([gameState, reconnected]);

    assert.equal(state.status, 'playing');
    assert.equal(state.currentTurn, 'O');
    assert.equal(state.board[0][0], 'X');
    assert.equal(reconnectNotice.state.yourMark, 'X');

    const hostUpdate = waitFor(host, 'game-update');
    guestReplacement.emit('make-move', { row: 0, col: 1 });
    const update = await hostUpdate;
    assert.equal(update.board[0][1], 'O');
  } finally {
    closeAll(host, guest, guestReplacement);
  }
});

test('restart requires both players and can be cancelled', async () => {
  const { host, guest, roomCode } = await setupGame();
  try {
    await playMove(host, 0, 0);
    await playMove(guest, 1, 0);
    await playMove(host, 0, 1);
    await playMove(guest, 1, 1);

    const gameOver = waitFor(host, 'game-over');
    host.emit('make-move', { row: 0, col: 2 });
    const result = await gameOver;
    assert.equal(result.winner, 'X');
    assert.equal(rooms.get(roomCode).status, 'finished');

    const restartRequested = waitFor(guest, 'restart-requested');
    host.emit('request-restart');
    await restartRequested;
    assert.equal(rooms.get(roomCode).restartState, 'pending');

    const cancelled = Promise.all([
      waitFor(host, 'restart-cancelled'),
      waitFor(guest, 'restart-cancelled'),
    ]);
    host.emit('cancel-restart');
    await cancelled;
    assert.equal(rooms.get(roomCode).restartState, 'none');

    const requestedAgain = waitFor(guest, 'restart-requested');
    host.emit('request-restart');
    await requestedAgain;

    const restarted = Promise.all([
      waitFor(host, 'game-restarted'),
      waitFor(guest, 'game-restarted'),
    ]);
    guest.emit('request-restart');
    await restarted;

    const room = rooms.get(roomCode);
    assert.equal(room.status, 'playing');
    assert.equal(room.currentTurn, 'X');
    assert.ok(room.board.every(row => row.every(cell => cell === '')));
  } finally {
    closeAll(host, guest);
  }
});

test('rejects a second socket using an existing player id', async () => {
  const host = await connect();
  const hostId = playerId();
  const imposter = await connect();
  try {
    const roomCode = await createRoom(host, hostId);
    const joinError = waitFor(imposter, 'join-error');
    imposter.emit('join-game', { playerName: 'Imposter', roomCode, playerId: hostId });
    assert.match((await joinError).message, /already in this room/i);
  } finally {
    closeAll(host, imposter);
  }
});
