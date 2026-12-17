const { test } = require('node:test');
const assert = require('node:assert/strict');
const ttt = require('../../../src/modules/games/tic-tac-toe/tic-tac-toe.engine');
const { createGameRegistry } = require('../../../src/modules/games/game-registry/game.registry');

const PLAYERS = [
  { playerId: 'p1', name: 'Alice', mark: 'X' },
  { playerId: 'p2', name: 'Bob', mark: 'O' },
];

function playSeq(state, moves) {
  let last = null;
  for (const [playerId, row, col] of moves) {
    last = ttt.applyMove(state, playerId, { row, col });
    assert.equal(last.ok, true, `Expected move (${row},${col}) by ${playerId} to succeed: ${last.message}`);
  }
  return last;
}

test('1. creates an empty 3x3 board and initial state', () => {
  const state = ttt.createInitialState(PLAYERS);
  assert.equal(state.gameId, 'tic-tac-toe');
  assert.equal(state.currentTurn, 'X');
  assert.equal(state.currentPlayerId, 'p1');
  assert.equal(ttt.getGameStatus(state), 'playing');
  assert.equal(state.version, 0);
  assert.deepEqual(state.board, [
    ['', '', ''],
    ['', '', ''],
    ['', '', ''],
  ]);
});

test('2. X wins horizontally', () => {
  const state = ttt.createInitialState(PLAYERS);
  const res = playSeq(state, [
    ['p1', 0, 0], ['p2', 1, 0],
    ['p1', 0, 1], ['p2', 1, 1],
    ['p1', 0, 2],
  ]);
  assert.equal(res.outcome, 'win');
  assert.equal(ttt.getGameStatus(state), 'finished');
  assert.deepEqual(ttt.getResult(state), {
    status: 'finished',
    winner: 'X',
    winnerPlayerId: 'p1',
    winnerName: 'Alice',
    winCells: [[0, 0], [0, 1], [0, 2]],
  });
});

test('3. O wins horizontally', () => {
  const state = ttt.createInitialState(PLAYERS);
  const res = playSeq(state, [
    ['p1', 0, 0], ['p2', 2, 0],
    ['p1', 0, 1], ['p2', 2, 1],
    ['p1', 1, 2], ['p2', 2, 2],
  ]);
  assert.equal(res.outcome, 'win');
  assert.equal(ttt.getResult(state).winner, 'O');
  assert.deepEqual(ttt.getResult(state).winCells, [[2, 0], [2, 1], [2, 2]]);
});

test('4. X wins vertically', () => {
  const state = ttt.createInitialState(PLAYERS);
  const res = playSeq(state, [
    ['p1', 0, 1], ['p2', 0, 0],
    ['p1', 1, 1], ['p2', 1, 0],
    ['p1', 2, 1],
  ]);
  assert.equal(res.outcome, 'win');
  assert.equal(ttt.getResult(state).winner, 'X');
  assert.deepEqual(ttt.getResult(state).winCells, [[0, 1], [1, 1], [2, 1]]);
});

test('5. O wins vertically', () => {
  const state = ttt.createInitialState(PLAYERS);
  const res = playSeq(state, [
    ['p1', 0, 0], ['p2', 0, 2],
    ['p1', 1, 0], ['p2', 1, 2],
    ['p1', 2, 1], ['p2', 2, 2],
  ]);
  assert.equal(res.outcome, 'win');
  assert.equal(ttt.getResult(state).winner, 'O');
  assert.deepEqual(ttt.getResult(state).winCells, [[0, 2], [1, 2], [2, 2]]);
});

test('6. detects both diagonal wins', () => {
  const stateMain = ttt.createInitialState(PLAYERS);
  playSeq(stateMain, [
    ['p1', 0, 0], ['p2', 0, 1],
    ['p1', 1, 1], ['p2', 0, 2],
    ['p1', 2, 2],
  ]);
  assert.equal(ttt.getResult(stateMain).winner, 'X');
  assert.deepEqual(ttt.getResult(stateMain).winCells, [[0, 0], [1, 1], [2, 2]]);

  const stateAnti = ttt.createInitialState(PLAYERS);
  playSeq(stateAnti, [
    ['p1', 0, 0], ['p2', 0, 2],
    ['p1', 0, 1], ['p2', 1, 1],
    ['p1', 2, 2], ['p2', 2, 0],
  ]);
  assert.equal(ttt.getResult(stateAnti).winner, 'O');
  assert.deepEqual(ttt.getResult(stateAnti).winCells, [[0, 2], [1, 1], [2, 0]]);
});

test('7. detects draw condition', () => {
  const state = ttt.createInitialState(PLAYERS);
  const res = playSeq(state, [
    ['p1', 0, 0], ['p2', 0, 1], ['p1', 0, 2],
    ['p2', 1, 1], ['p1', 1, 0], ['p2', 1, 2],
    ['p1', 2, 1], ['p2', 2, 0], ['p1', 2, 2],
  ]);
  assert.equal(res.outcome, 'draw');
  assert.equal(ttt.getGameStatus(state), 'finished');
  assert.equal(ttt.getResult(state).winner, null);
  assert.deepEqual(ttt.getResult(state).winCells, []);
});

test('8-11. rejects invalid row, invalid col, decimal, and string coordinates', () => {
  const state = ttt.createInitialState(PLAYERS);

  assert.equal(ttt.validateMove(state, 'p1', { row: -1, col: 0 }).code, 'INVALID_COORDINATES');
  assert.equal(ttt.validateMove(state, 'p1', { row: 3, col: 0 }).code, 'INVALID_COORDINATES');
  assert.equal(ttt.validateMove(state, 'p1', { row: 0, col: -1 }).code, 'INVALID_COORDINATES');
  assert.equal(ttt.validateMove(state, 'p1', { row: 0, col: 3 }).code, 'INVALID_COORDINATES');
  assert.equal(ttt.validateMove(state, 'p1', { row: 1.5, col: 0 }).code, 'INVALID_COORDINATES');
  assert.equal(ttt.validateMove(state, 'p1', { row: '0', col: 0 }).code, 'INVALID_COORDINATES');
  assert.equal(ttt.validateMove(state, 'p1', { row: 0, col: '1' }).code, 'INVALID_COORDINATES');
  assert.equal(ttt.validateMove(state, 'p1', null).code, 'INVALID_PAYLOAD');
});

test('12. rejects move on occupied cell', () => {
  const state = ttt.createInitialState(PLAYERS);
  ttt.applyMove(state, 'p1', { row: 1, col: 1 });
  const occupied = ttt.applyMove(state, 'p2', { row: 1, col: 1 });
  assert.equal(occupied.ok, false);
  assert.equal(occupied.code, 'CELL_OCCUPIED');
});

test('13. rejects move on wrong turn', () => {
  const state = ttt.createInitialState(PLAYERS);
  const wrong = ttt.applyMove(state, 'p2', { row: 0, col: 0 });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.code, 'WRONG_TURN');
});

test('14. rejects move after game finishes', () => {
  const state = ttt.createInitialState(PLAYERS);
  playSeq(state, [
    ['p1', 0, 0], ['p2', 1, 0],
    ['p1', 0, 1], ['p2', 1, 1],
    ['p1', 0, 2],
  ]);
  const postGame = ttt.applyMove(state, 'p2', { row: 2, col: 2 });
  assert.equal(postGame.ok, false);
  assert.equal(postGame.code, 'GAME_FINISHED');
});

test('15. rejects unauthorized player', () => {
  const state = ttt.createInitialState(PLAYERS);
  const outsider = ttt.applyMove(state, 'outsider', { row: 0, col: 0 });
  assert.equal(outsider.ok, false);
  assert.equal(outsider.code, 'UNAUTHORIZED_PLAYER');
});

test('16. guards against stale expectedVersion and increments version on reset', () => {
  const state = ttt.createInitialState(PLAYERS);
  assert.equal(ttt.applyMove(state, 'p1', { row: 0, col: 0, expectedVersion: 0 }).ok, true);
  const stale = ttt.applyMove(state, 'p2', { row: 0, col: 1, expectedVersion: 0 });
  assert.equal(stale.ok, false);
  assert.equal(stale.code, 'STALE_STATE');

  ttt.reset(state, PLAYERS);
  assert.equal(state.version, 2);
  assert.equal(state.status, 'playing');
  assert.equal(state.currentTurn, 'X');
  assert.deepEqual(state.board, [['', '', ''], ['', '', ''], ['', '', '']]);
});

test('17. isolated game registry validates full contract', () => {
  const registry = createGameRegistry();
  registry.register(ttt);
  assert.equal(registry.has('tic-tac-toe'), true);

  assert.throws(() => registry.register({ id: 'bad' }), /invalid metadata|missing required/i);

  registry.register({
    id: 'mock-game',
    metadata: { name: 'Mock Game', minPlayers: 2, maxPlayers: 4 },
    validateConfiguration: () => ({ ok: true, config: {} }),
    createInitialState: () => ({ status: 'playing' }),
    validateMove: () => ({ ok: true }),
    applyMove: () => ({ ok: true }),
    getGameStatus: () => 'playing',
    getResult: () => ({ status: 'playing' }),
    getPublicState: () => ({}),
    reset: s => s,
  });
  assert.equal(registry.has('mock-game'), true);
});
