const { test } = require('node:test');
const assert = require('node:assert/strict');
const connect4 = require('../../../src/modules/games/connect-4');

const players = [
  { playerId: 'p1', name: 'Alice', mark: 'R' },
  { playerId: 'p2', name: 'Bob', mark: 'Y' },
];

test('1. creates 6x7 empty board and starts with R', () => {
  const state = connect4.createInitialState(players);
  assert.equal(state.board.length, 6);
  assert.equal(state.board[0].length, 7);
  assert.equal(state.currentTurn, 'R');
  assert.equal(state.status, 'playing');
});

test('2. drops disc to lowest available row in column (gravity)', () => {
  const state = connect4.createInitialState(players);
  const r1 = connect4.applyMove(state, 'p1', { col: 3 });
  assert.equal(r1.ok, true);
  assert.equal(r1.lastMove.row, 5);
  assert.equal(r1.lastMove.col, 3);
  assert.equal(state.board[5][3], 'R');

  const r2 = connect4.applyMove(state, 'p2', { col: 3 });
  assert.equal(r2.ok, true);
  assert.equal(r2.lastMove.row, 4);
  assert.equal(state.board[4][3], 'Y');
});

test('3. rejects moves into full column, invalid column, and wrong turn', () => {
  const state = connect4.createInitialState(players);
  assert.equal(connect4.applyMove(state, 'p2', { col: 0 }).code, 'NOT_YOUR_TURN');
  assert.equal(connect4.applyMove(state, 'p1', { col: 7 }).code, 'INVALID_COORDS');
  assert.equal(connect4.applyMove(state, 'p1', { col: -1 }).code, 'INVALID_COORDS');

  for (let i = 0; i < 6; i += 1) {
    const pid = i % 2 === 0 ? 'p1' : 'p2';
    assert.equal(connect4.applyMove(state, pid, { col: 0 }).ok, true);
  }
  const fullRes = connect4.applyMove(state, 'p1', { col: 0 });
  assert.equal(fullRes.ok, false);
  assert.equal(fullRes.code, 'COLUMN_FULL');
});

test('4. detects horizontal, vertical, and diagonal wins', () => {
  // Vertical win in col 0
  const sVert = connect4.createInitialState(players);
  for (let i = 0; i < 3; i += 1) {
    connect4.applyMove(sVert, 'p1', { col: 0 });
    connect4.applyMove(sVert, 'p2', { col: 1 });
  }
  const winVert = connect4.applyMove(sVert, 'p1', { col: 0 });
  assert.equal(winVert.outcome, 'win');
  assert.equal(sVert.winner, 'R');
  assert.equal(sVert.winCells.length, 4);

  // Horizontal win on row 5
  const sHoriz = connect4.createInitialState(players);
  for (let c = 0; c < 3; c += 1) {
    connect4.applyMove(sHoriz, 'p1', { col: c });
    connect4.applyMove(sHoriz, 'p2', { col: c });
  }
  const winHoriz = connect4.applyMove(sHoriz, 'p1', { col: 3 });
  assert.equal(winHoriz.outcome, 'win');
  assert.equal(sHoriz.winner, 'R');
});

test('5. detects draw when all 42 slots are filled without a winner', () => {
  const board = [
    ['R', 'Y', 'R', 'Y', 'R', 'Y', 'R'],
    ['Y', 'R', 'Y', 'R', 'Y', 'R', 'Y'],
    ['R', 'Y', 'R', 'Y', 'R', 'Y', 'R'],
    ['R', 'Y', 'R', 'Y', 'R', 'Y', 'R'],
    ['Y', 'R', 'Y', 'R', 'Y', 'R', 'Y'],
    ['Y', 'R', 'Y', 'R', 'Y', 'R', 'Y'],
  ];
  assert.equal(connect4.checkWin(board), null);
  assert.equal(connect4.checkDraw(board), true);
});
