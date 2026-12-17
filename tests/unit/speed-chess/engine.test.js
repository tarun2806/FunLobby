const { test } = require('node:test');
const assert = require('node:assert/strict');
const speedChess = require('../../../src/modules/games/speed-chess');

const players = [
  { playerId: 'w1', name: 'White', mark: 'w' },
  { playerId: 'b1', name: 'Black', mark: 'b' },
];

test('1. initializes 8x8 board, White starts, clocks configured', () => {
  const state = speedChess.createInitialState(players, { timeControl: '3+2' });
  assert.equal(state.board.length, 8);
  assert.equal(state.turn, 'w');
  assert.equal(state.clocks.w, 180_000);
  assert.equal(state.incrementMs, 2_000);
});

test('2. enforces legal moves, turn order, and Fool\'s Mate checkmate', () => {
  const state = speedChess.createInitialState(players);

  // Black cannot move first
  assert.equal(speedChess.applyMove(state, 'b1', { from: { r: 1, c: 4 }, to: { r: 3, c: 4 } }).code, 'NOT_YOUR_TURN');

  // 1. f3 e5 2. g4 Qh4#
  assert.equal(speedChess.applyMove(state, 'w1', { from: { r: 6, c: 5 }, to: { r: 5, c: 5 } }).ok, true);
  assert.equal(speedChess.applyMove(state, 'b1', { from: { r: 1, c: 4 }, to: { r: 3, c: 4 } }).ok, true);
  assert.equal(speedChess.applyMove(state, 'w1', { from: { r: 6, c: 6 }, to: { r: 4, c: 6 } }).ok, true);
  const mate = speedChess.applyMove(state, 'b1', { from: { r: 0, c: 3 }, to: { r: 4, c: 7 } });

  assert.equal(mate.ok, true);
  assert.equal(mate.outcome, 'win');
  assert.equal(state.status, 'finished');
  assert.equal(state.winner, 'b');
  assert.equal(state.history[3].san, 'Qh4#');
});

test('3. supports resignation and rematch reset', () => {
  const state = speedChess.createInitialState(players);
  const res = speedChess.applyMove(state, 'w1', { type: 'resign' });
  assert.equal(res.ok, true);
  assert.equal(res.outcome, 'win');
  assert.equal(state.winner, 'b');

  speedChess.reset(state);
  assert.equal(state.status, 'playing');
  assert.equal(state.turn, 'w');
  assert.equal(state.history.length, 0);
});
