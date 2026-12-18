const { test } = require('node:test');
const assert = require('node:assert/strict');
const gameRegistry = require('../../../src/modules/games/game-registry/game.registry');
require('../../../src/modules/games/tic-tac-toe');
require('../../../src/modules/games/uno');
const { createSessionManager } = require('../../../src/modules/identity/session.service');
const { createRoomManager } = require('../../../src/modules/rooms/room.manager');
const { ROOM_STATUS } = require('../../../src/core/constants/room-status');

function setup({ waitingRoomTtlMs = 5000, reconnectGraceMs = 5000 } = {}) {
  const sessionManager = createSessionManager();
  const roomManager = createRoomManager({
    gameRegistry,
    sessionManager,
    waitingRoomTtlMs,
    reconnectGraceMs,
  });
  return { sessionManager, roomManager };
}

function newPlayer(sessionManager, name, socketId = 'sock_' + Math.random()) {
  const { session, sessionToken } = sessionManager.createSession({ playerName: name });
  sessionManager.bindSocket(session.playerId, socketId);
  return { playerId: session.playerId, sessionToken, name, socketId };
}

test('1-2. creates room with unique 6-char uppercase code and WAITING state', () => {
  const { sessionManager, roomManager } = setup();
  try {
    const codes = new Set();
    for (let i = 0; i < 25; i += 1) {
      const p = newPlayer(sessionManager, `Host${i}`);
      const res = roomManager.createRoom({ playerId: p.playerId, playerName: p.name });
      assert.equal(res.ok, true);
      assert.match(res.room.code, /^[A-Z0-9]{6}$/);
      assert.equal(res.room.roomStatus, ROOM_STATUS.WAITING);
      assert.equal(codes.has(res.room.code), false);
      codes.add(res.room.code);
    }
  } finally {
    roomManager.clearAll();
  }
});

test('3-6. joins valid room, rejects invalid, full, and started rooms', () => {
  const { sessionManager, roomManager } = setup();
  try {
    const p1 = newPlayer(sessionManager, 'Host');
    const p2 = newPlayer(sessionManager, 'Guest');
    const p3 = newPlayer(sessionManager, 'Third');

    assert.equal(roomManager.joinRoom({ roomCode: '!!', playerId: p2.playerId, playerName: p2.name }).code, 'INVALID_ROOM_CODE');
    assert.equal(roomManager.joinRoom({ roomCode: 'ZZZZZZ', playerId: p2.playerId, playerName: p2.name }).code, 'ROOM_NOT_FOUND');

    const { room } = roomManager.createRoom({ playerId: p1.playerId, playerName: p1.name });
    const joined = roomManager.joinRoom({ roomCode: room.code.toLowerCase(), playerId: p2.playerId, playerName: p2.name });
    assert.equal(joined.ok, true);
    assert.equal(joined.room.roomStatus, ROOM_STATUS.PLAYING);
    assert.equal(joined.host.mark, 'X');
    assert.equal(joined.guest.mark, 'O');

    const thirdJoin = roomManager.joinRoom({ roomCode: room.code, playerId: p3.playerId, playerName: p3.name });
    assert.equal(thirdJoin.ok, false);
    assert.equal(thirdJoin.code, 'GAME_ALREADY_STARTED');
  } finally {
    roomManager.clearAll();
  }
});

test('7-8. prevents duplicate join and simultaneous join race', () => {
  const { sessionManager, roomManager } = setup();
  try {
    const p1 = newPlayer(sessionManager, 'Host');
    const p2 = newPlayer(sessionManager, 'GuestA');
    const p3 = newPlayer(sessionManager, 'GuestB');

    const { room } = roomManager.createRoom({ playerId: p1.playerId, playerName: p1.name });
    assert.equal(roomManager.joinRoom({ roomCode: room.code, playerId: p1.playerId, playerName: p1.name }).code, 'DUPLICATE_JOIN');

    const [r2, r3] = [
      roomManager.joinRoom({ roomCode: room.code, playerId: p2.playerId, playerName: p2.name }),
      roomManager.joinRoom({ roomCode: room.code, playerId: p3.playerId, playerName: p3.name }),
    ];
    assert.equal([r2.ok, r3.ok].filter(Boolean).length, 1);
    assert.equal(room.players.length, 2);
  } finally {
    roomManager.clearAll();
  }
});

test('9-10. cancels waiting room, leaves active room cleanly, and supports multi-player UNO ready/start', () => {
  const { sessionManager, roomManager } = setup();
  try {
    const p1 = newPlayer(sessionManager, 'Host');
    const { room: waitingRoom } = roomManager.createRoom({ playerId: p1.playerId, playerName: p1.name });
    const cancelRes = roomManager.leaveRoom({ roomCode: waitingRoom.code, playerId: p1.playerId });
    assert.equal(cancelRes.ok, true);
    assert.equal(waitingRoom.roomStatus, ROOM_STATUS.CLOSED);
    assert.equal(roomManager.getRoom(waitingRoom.code), null);

    // UNO 3-player lobby flow (WAITING -> READY -> startGame -> PLAYING)
    const p2 = newPlayer(sessionManager, 'Bob');
    const p3 = newPlayer(sessionManager, 'Carol');
    const unoCreated = roomManager.createRoom({
      playerId: p1.playerId,
      playerName: p1.name,
      gameId: 'uno',
      config: { maxPlayers: 3 },
    });
    const unoRoom = unoCreated.room;
    assert.equal(unoRoom.roomStatus, ROOM_STATUS.WAITING);

    roomManager.joinRoom({ roomCode: unoRoom.code, playerId: p2.playerId, playerName: p2.name });
    assert.equal(unoRoom.roomStatus, ROOM_STATUS.READY);
    assert.equal(roomManager.startGame({ roomCode: unoRoom.code, playerId: p2.playerId }).code, 'NOT_HOST');

    // Unready prevents start
    roomManager.toggleReady({ roomCode: unoRoom.code, playerId: p2.playerId, ready: false });
    assert.equal(unoRoom.roomStatus, ROOM_STATUS.WAITING);
    assert.equal(roomManager.startGame({ roomCode: unoRoom.code, playerId: p1.playerId }).code, 'PLAYERS_NOT_READY');

    roomManager.toggleReady({ roomCode: unoRoom.code, playerId: p2.playerId, ready: true });
    roomManager.joinRoom({ roomCode: unoRoom.code, playerId: p3.playerId, playerName: p3.name });
    assert.equal(roomManager.startGame({ roomCode: unoRoom.code, playerId: p1.playerId }).ok, true);
    assert.equal(unoRoom.roomStatus, ROOM_STATUS.PLAYING);
  } finally {
    roomManager.clearAll();
  }
});

test('11-12. disconnect preserves room and reconnect cancels grace timer', async () => {
  const { sessionManager, roomManager } = setup({ reconnectGraceMs: 80 });
  try {
    const p1 = newPlayer(sessionManager, 'Host');
    const p2 = newPlayer(sessionManager, 'Guest');
    const { room } = roomManager.createRoom({ playerId: p1.playerId, playerName: p1.name });
    roomManager.joinRoom({ roomCode: room.code, playerId: p2.playerId, playerName: p2.name });

    let expiredCalled = false;
    roomManager.handleDisconnect({
      roomCode: room.code,
      playerId: p2.playerId,
      onGraceExpired: () => { expiredCalled = true; },
    });
    assert.equal(room.players[1].connected, false);

    const rec = roomManager.reconnectPlayer({ roomCode: room.code, playerId: p2.playerId });
    assert.equal(rec.ok, true);
    assert.equal(room.players[1].connected, true);

    await new Promise(r => setTimeout(r, 120));
    assert.equal(expiredCalled, false);
    assert.equal(room.roomStatus, ROOM_STATUS.PLAYING);
  } finally {
    roomManager.clearAll();
  }
});

test('13-14. grace expiration closes room and old cleanup timer never deletes reused room', async () => {
  const { sessionManager, roomManager } = setup({ reconnectGraceMs: 60 });
  try {
    const p1 = newPlayer(sessionManager, 'Host');
    const p2 = newPlayer(sessionManager, 'Guest');
    const { room } = roomManager.createRoom({ playerId: p1.playerId, playerName: p1.name });
    const code = room.code;
    roomManager.joinRoom({ roomCode: code, playerId: p2.playerId, playerName: p2.name });

    let expiredEvent = null;
    roomManager.handleDisconnect({
      roomCode: code,
      playerId: p2.playerId,
      graceMs: 60,
      onGraceExpired: (info) => { expiredEvent = info; },
    });

    await new Promise(r => setTimeout(r, 100));
    assert.ok(expiredEvent);
    assert.equal(expiredEvent.room.roomStatus, ROOM_STATUS.CLOSED);
    assert.equal(roomManager.getRoom(code), null);

    const p3 = newPlayer(sessionManager, 'NewHost');
    const p4 = newPlayer(sessionManager, 'NewGuest');
    const { room: room2 } = roomManager.createRoom({ playerId: p3.playerId, playerName: p3.name });
    roomManager.joinRoom({ roomCode: room2.code, playerId: p4.playerId, playerName: p4.name });

    roomManager.handleDisconnect({ roomCode: room2.code, playerId: p4.playerId, graceMs: 50 });
    await new Promise(r => setTimeout(r, 10));
    roomManager.reconnectPlayer({ roomCode: room2.code, playerId: p4.playerId });
    await new Promise(r => setTimeout(r, 70));

    assert.equal(roomManager.getRoom(room2.code)?.instanceId, room2.instanceId);
    assert.equal(room2.roomStatus, ROOM_STATUS.PLAYING);
  } finally {
    roomManager.clearAll();
  }
});

test('15. waiting room TTL expiration cleans up abandoned room', async () => {
  const { sessionManager, roomManager } = setup({ waitingRoomTtlMs: 60 });
  try {
    const p1 = newPlayer(sessionManager, 'Host');
    let expiredCode = null;
    const { room } = roomManager.createRoom({
      playerId: p1.playerId,
      playerName: p1.name,
      onExpire: (r) => { expiredCode = r.code; },
    });

    await new Promise(r => setTimeout(r, 100));
    assert.equal(expiredCode, room.code);
    assert.equal(room.roomStatus, ROOM_STATUS.CLOSED);
    assert.equal(roomManager.getRoom(room.code), null);
  } finally {
    roomManager.clearAll();
  }
});

test('16-17. rejects unauthorized room actions and never leaks session tokens', () => {
  const { sessionManager, roomManager } = setup();
  try {
    const p1 = newPlayer(sessionManager, 'Host');
    const p2 = newPlayer(sessionManager, 'Guest');
    const outsider = newPlayer(sessionManager, 'Outsider');

    const { room } = roomManager.createRoom({ playerId: p1.playerId, playerName: p1.name });
    roomManager.joinRoom({ roomCode: room.code, playerId: p2.playerId, playerName: p2.name });

    assert.equal(roomManager.submitMove({ roomCode: room.code, playerId: outsider.playerId, move: { row: 0, col: 0 } }).code, 'NOT_IN_ROOM');
    assert.equal(roomManager.leaveRoom({ roomCode: room.code, playerId: outsider.playerId }).ok, false);

    const snap = roomManager.buildPlayerSnapshot(room, p1.playerId);
    assert.equal(snap.sessionToken, undefined);
    assert.equal(JSON.stringify(snap).includes(p1.sessionToken), false);
    assert.equal(JSON.stringify(snap).includes(p2.sessionToken), false);

    assert.ok(sessionManager.authenticate({ playerId: p1.playerId, sessionToken: p1.sessionToken }));
    assert.equal(sessionManager.authenticate({ playerId: p1.playerId, sessionToken: p2.sessionToken }), null);
  } finally {
    roomManager.clearAll();
  }
});

test('18. party lobby leader can switch game and send ready-check to seated players', () => {
  const { roomManager, sessionManager } = setup();
  const s1 = newPlayer(sessionManager, 'Leader');
  const s2 = newPlayer(sessionManager, 'Guest');

  const created = roomManager.createRoom({
    playerId: s1.playerId,
    playerName: 'Leader',
    gameId: 'uno',
    config: { maxPlayers: 4, autoStart: false },
  });
  assert.equal(created.ok, true);
  roomManager.joinRoom({ roomCode: created.room.code, playerId: s2.playerId, playerName: 'Guest' });

  const switched = roomManager.selectGame({
    roomCode: created.room.code,
    playerId: s1.playerId,
    gameId: 'tic-tac-toe',
  });
  assert.equal(switched.ok, true);
  assert.equal(switched.room.gameId, 'tic-tac-toe');
  assert.equal(switched.room.maxPlayers, 2);
  assert.equal(switched.room.players[1].ready, false);

  roomManager.toggleReady({ roomCode: created.room.code, playerId: s2.playerId, ready: true });
  assert.equal(roomManager.buildPlayerSnapshot(switched.room, s1.playerId).canStart, true);

  const check = roomManager.requestReadyCheck({ roomCode: created.room.code, playerId: s1.playerId });
  assert.equal(check.ok, true);
  assert.equal(check.room.players[1].ready, false);
  roomManager.clearAll();
});

test('19. returnToLobby re-arms waiting room TTL expiration timer', async () => {
  const { roomManager, sessionManager } = setup({ waitingRoomTtlMs: 80 });
  let expiredCode = null;
  const s1 = newPlayer(sessionManager, 'Host');
  const s2 = newPlayer(sessionManager, 'Guest');

  const created = roomManager.createRoom({
    playerId: s1.playerId,
    playerName: 'Host',
    gameId: 'tic-tac-toe',
    onExpire(r) { expiredCode = r.code; },
  });
  roomManager.joinRoom({ roomCode: created.room.code, playerId: s2.playerId, playerName: 'Guest' });
  assert.equal(created.room.roomStatus, ROOM_STATUS.PLAYING);

  const ret = roomManager.returnToLobby({ roomCode: created.room.code, playerId: s1.playerId });
  assert.equal(ret.ok, true);
  assert.equal(ret.room.roomStatus, ROOM_STATUS.READY);

  await new Promise(resolve => setTimeout(resolve, 130));
  assert.equal(expiredCode, created.room.code);
  assert.equal(roomManager.getRoom(created.room.code), null);
  roomManager.clearAll();
});

test('20. game-neutral party room requires game selection before start and validates autoStart as boolean', () => {
  const { sessionManager, roomManager } = setup();
  const h = sessionManager.getOrCreateSession({ playerName: 'Leader' });
  const g = sessionManager.getOrCreateSession({ playerName: 'Guest' });

  // Non-boolean autoStart rejected
  const badCfg = roomManager.createRoom({
    playerId: h.session.playerId,
    playerName: 'Leader',
    gameId: null,
    config: { isPartyRoom: true, autoStart: 'yes' },
  });
  assert.equal(badCfg.ok, false);
  assert.equal(badCfg.code, 'INVALID_CONFIG');

  // Neutral party room created without gameId
  const created = roomManager.createRoom({
    playerId: h.session.playerId,
    playerName: 'Leader',
    gameId: null,
    config: { isPartyRoom: true, autoStart: false, maxPlayers: 8 },
  });
  assert.equal(created.ok, true);
  assert.equal(created.room.gameId, null);
  assert.equal(created.room.isPartyRoom, true);
  assert.equal(created.room.maxPlayers, 8);

  roomManager.joinRoom({ roomCode: created.room.code, playerId: g.session.playerId, playerName: 'Guest' });

  // Cannot start until a game is selected
  const noGameStart = roomManager.startGame({ roomCode: created.room.code, playerId: h.session.playerId });
  assert.equal(noGameStart.ok, false);
  assert.equal(noGameStart.code, 'NO_GAME_SELECTED');

  // Select game & start
  const sel = roomManager.selectGame({ roomCode: created.room.code, playerId: h.session.playerId, gameId: 'tic-tac-toe' });
  assert.equal(sel.ok, true);
  roomManager.toggleReady({ roomCode: created.room.code, playerId: g.session.playerId, ready: true });
  const started = roomManager.startGame({ roomCode: created.room.code, playerId: h.session.playerId });
  assert.equal(started.ok, true);
  roomManager.clearAll();
});

test('21. returnToLobby and cleanupRoom clear all game phase timers', () => {
  const { sessionManager, roomManager } = setup();
  try {
    const p1 = newPlayer(sessionManager, 'Host');
    const p2 = newPlayer(sessionManager, 'Guest');
    const { room } = roomManager.createRoom({
      playerId: p1.playerId,
      playerName: p1.name,
      gameId: 'uno',
      config: { maxPlayers: 4 },
    });
    roomManager.joinRoom({ roomCode: room.code, playerId: p2.playerId, playerName: p2.name });
    roomManager.startGame({ roomCode: room.code, playerId: p1.playerId });

    let fired = 0;
    const keys = ['wordDuelTimer', 'quizBattleTimer', 'drawGuessTimer', 'werewolfTimer', 'battleshipTimer'];
    for (const k of keys) {
      room[k] = setTimeout(() => { fired += 1; }, 10_000);
    }

    const ret = roomManager.returnToLobby({ roomCode: room.code, playerId: p1.playerId });
    assert.equal(ret.ok, true);
    for (const k of keys) {
      assert.equal(room[k], null);
    }
    assert.equal(fired, 0);
  } finally {
    roomManager.clearAll();
  }
});

test('22. party lobby promotes next connected human when host leaves', () => {
  const { sessionManager, roomManager } = setup();
  try {
    const p1 = newPlayer(sessionManager, 'Leader', '🚀');
    const p2 = newPlayer(sessionManager, 'Guest2');
    const { room } = roomManager.createRoom({
      playerId: p1.playerId,
      playerName: p1.name,
      avatar: '🚀',
      gameId: null,
      config: { isPartyRoom: true, autoStart: false, maxPlayers: 12 },
    });
    roomManager.joinRoom({ roomCode: room.code, playerId: p2.playerId, playerName: p2.name, avatar: '🎮' });
    assert.equal(room.players[0].avatar, '🚀');
    assert.equal(room.players[1].avatar, '🎮');

    const res = roomManager.leaveRoom({ roomCode: room.code, playerId: p1.playerId });
    assert.equal(res.ok, true);
    assert.equal(res.roomClosed, false);
    assert.equal(room.hostPlayerId, p2.playerId);
    assert.equal(room.players.length, 1);
  } finally {
    roomManager.clearAll();
  }
});

test('23. sessionManager.pruneStaleSessions removes expired unbound sessions only', () => {
  const { sessionManager } = setup();
  const s1 = sessionManager.createSession({ playerName: 'Stale' }).session;
  const s2 = sessionManager.createSession({ playerName: 'Active' }).session;
  s1.lastSeenAt = Date.now() - 100_000;
  s2.lastSeenAt = Date.now() - 100_000;
  s2.activeRoomCode = 'ABCDEF';

  const removed = sessionManager.pruneStaleSessions(50_000);
  assert.equal(removed, 1);
  assert.equal(sessionManager.getSessionById(s1.playerId), null);
  assert.ok(sessionManager.getSessionById(s2.playerId));
});
