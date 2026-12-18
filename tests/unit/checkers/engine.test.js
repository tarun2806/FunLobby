const { test } = require('node:test');
const assert = require('node:assert/strict');
const ckEngine = require('../../../src/modules/games/checkers');

const PLAYERS = [
  { playerId: 'p1', name: 'RedPlayer' },
  { playerId: 'p2', name: 'BlackPlayer' },
];

test('1. initializes 12 red and 12 black pieces on dark squares, Red moves first', () => {
  const state = ckEngine.createInitialState(PLAYERS);
  const pub = ckEngine.getPublicState(state, 'p1');
  assert.equal(pub.counts.redCount, 12);
  assert.equal(pub.counts.blackCount, 12);
  assert.equal(pub.turn, 'red');
});

test('2. enforces forced captures, multi-jump chaining, and king promotion stopping turn', () => {
  const state = ckEngine.createInitialState(PLAYERS);
  // Clear board for deterministic multi-jump test
  state.board = Array.from({ length: 8 }, () => Array(8).fill(null));
  state.board[5][2] = { color: 'red', isKing: false };
  state.board[4][3] = { color: 'black', isKing: false };
  state.board[2][5] = { color: 'black', isKing: false };
  state.board[5][0] = { color: 'red', isKing: false }; // Has slide, but must capture!

  // Non-capturing slide rejected when capture exists
  const badSlide = ckEngine.applyMove(state, 'p1', { from: { r: 5, c: 0 }, to: { r: 4, c: 1 } });
  assert.equal(badSlide.ok, false);
  assert.equal(badSlide.code, 'MUST_CAPTURE');

  // Jump 1: (5,2) -> (3,4) capturing (4,3) -> multi-jump locks turn on Red
  const j1 = ckEngine.applyMove(state, 'p1', { from: { r: 5, c: 2 }, to: { r: 3, c: 4 } });
  assert.equal(j1.ok, true);
  assert.equal(j1.multiJump, true);
  assert.equal(state.turn, 'red');
  assert.deepEqual(state.lockedJumpPos, { r: 3, c: 4 });

  // Jump 2: (3,4) -> (1,6) capturing (2,5) -> no more black pieces -> Red wins!
  const j2 = ckEngine.applyMove(state, 'p1', { from: { r: 3, c: 4 }, to: { r: 1, c: 6 } });
  assert.equal(j2.ok, true);
  assert.equal(j2.outcome, 'win');
  assert.equal(state.winner, 'red');
  assert.equal(state.moveHistory.at(-1).notation, '22x15x8');
});

test('3. crowning on back rank promotes to King and ends turn immediately', () => {
  const state = ckEngine.createInitialState(PLAYERS);
  state.board = Array.from({ length: 8 }, () => Array(8).fill(null));
  state.board[2][1] = { color: 'red', isKing: false };
  state.board[1][2] = { color: 'black', isKing: false };
  state.board[1][4] = { color: 'black', isKing: false }; // Would be jumpable backward if king could continue

  const res = ckEngine.applyMove(state, 'p1', { from: { r: 2, c: 1 }, to: { r: 0, c: 3 } });
  assert.equal(res.ok, true);
  assert.equal(state.board[0][3].isKing, true);
  assert.equal(state.turn, 'black');
  assert.equal(state.lockedJumpPos, null);
});
