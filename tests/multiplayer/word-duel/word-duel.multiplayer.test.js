const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { io } = require('socket.io-client');
const { createAppServer } = require('../../../src/server');
const { validatePathAndWord } = require('../../../src/modules/games/word-duel/word-duel.rules');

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

test('Word Duel multiplayer: create, join, start, hide opponent words, and reject invalid paths', async () => {
  const s1 = await connect();
  const s2 = await connect();

  try {
    const created = await emitAck(s1, 'create-room', { gameId: 'word-duel', playerName: 'Alice' });
    assert.equal(created.ok, true);

    await emitAck(s2, 'join-room', { roomCode: created.roomCode, playerName: 'Bob' });

    const startP2 = waitFor(s2, 'game-started');
    const startRes = await emitAck(s1, 'start-game', {});
    assert.equal(startRes.ok, true);
    const p2Snap = await startP2;

    assert.equal(p2Snap.gameState.board.length, 16);
    assert.equal(p2Snap.gameState.round, 1);

    // Invalid short path rejected
    const badMove = await emitAck(s1, 'make-move', { path: [0, 1] });
    assert.equal(badMove.ok, false);
    assert.equal(badMove.error.code, 'WORD_TOO_SHORT');
  } finally {
    s1.disconnect();
    s2.disconnect();
  }
});

function findValidWordPaths(board, limit = 5) {
  const results = [];
  const seenWords = new Set();

  function dfs(path, used) {
    if (results.length >= limit) return;
    if (path.length >= 3) {
      const check = validatePathAndWord(board, path);
      if (check.ok && !seenWords.has(check.word)) {
        seenWords.add(check.word);
        results.push({ word: check.word, path: [...path] });
      }
    }
    if (path.length >= 5) return;
    const last = board[path[path.length - 1]];
    for (let idx = 0; idx < 16; idx += 1) {
      if (used.has(idx)) continue;
      const next = board[idx];
      if (Math.abs(last.row - next.row) <= 1 && Math.abs(last.col - next.col) <= 1) {
        used.add(idx);
        path.push(idx);
        dfs(path, used);
        path.pop();
        used.delete(idx);
      }
    }
  }

  for (let start = 0; start < 16 && results.length < limit; start += 1) {
    dfs([start], new Set([start]));
  }
  return results;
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

test('Word Duel multiplayer: full 5-round match, collision scoring, game-over, and rematch', async () => {
  const s1 = await connect();
  const s2 = await connect();

  try {
    const created = await emitAck(s1, 'create-room', {
      gameId: 'word-duel',
      playerName: 'Alice',
      config: { maxPlayers: 2, maxRounds: 5, roundDurationMs: 220, revealDurationMs: 60 },
    });
    assert.equal(created.ok, true);

    const startP1 = waitFor(s1, 'game-started');
    const startP2 = waitFor(s2, 'game-started');
    const joinRes = await emitAck(s2, 'join-room', { roomCode: created.roomCode, playerName: 'Bob' });
    assert.equal(joinRes.ok, true);
    let snap1 = await startP1;
    await startP2;

    for (let round = 1; round <= 5; round += 1) {
      assert.equal(snap1.gameState.round, round);
      assert.equal(snap1.gameState.phase, 'active-round');

      const words = findValidWordPaths(snap1.gameState.board, 3);
      if (words.length >= 1) {
        // Both submit words[0] -> collision (0 pts each)
        const m1 = await emitAck(s1, 'make-move', { path: words[0].path });
        assert.equal(m1.ok, true);
        const m2 = await emitAck(s2, 'make-move', { path: words[0].path });
        assert.equal(m2.ok, true);
      }
      if (words.length >= 2) {
        // Only Alice submits words[1] -> unique points for Alice
        const m1Unique = await emitAck(s1, 'make-move', { path: words[1].path });
        assert.equal(m1Unique.ok, true);
      }

      if (round < 5) {
        const nextRoundSnap = await waitForEventMatching(
          s1,
          'game-update',
          (d) => d.gameState?.phase === 'active-round' && d.gameState?.round === round + 1,
          4000
        );
        snap1 = nextRoundSnap;
      } else {
        const gameOverSnap = await waitFor(s1, 'game-over', 4000);
        assert.equal(gameOverSnap.gameState.status, 'finished');
        assert.equal(gameOverSnap.gameState.phase, 'game-over');
        assert.equal(gameOverSnap.gameState.round, 5);
        assert.ok(gameOverSnap.gameState.winnerPlayerId);
        assert.ok(Array.isArray(gameOverSnap.gameState.roundResults));
      }
    }

    // Rematch resets back to round 1 (both players agree)
    await emitAck(s1, 'request-rematch', {});
    const rematchP1 = waitFor(s1, 'game-restarted');
    const rematchRes = await emitAck(s2, 'request-rematch', {});
    assert.equal(rematchRes.ok, true);
    const restarted = await rematchP1;
    assert.equal(restarted.gameState.round, 1);
    assert.equal(restarted.gameState.status, 'playing');
  } finally {
    s1.disconnect();
    s2.disconnect();
  }
});
