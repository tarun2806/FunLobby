const { test } = require('node:test');
const assert = require('node:assert/strict');
const ludoEngine = require('../../../src/modules/games/ludo');

const PLAYERS_2 = [
  { playerId: 'p1', name: 'RedPlayer' },
  { playerId: 'p2', name: 'YellowPlayer' },
];

test('1. 2-player Ludo assigns opposite corners (Red 0, Yellow 26) and starts in ROLLING phase', () => {
  const state = ludoEngine.createInitialState(PLAYERS_2);
  assert.equal(state.phase, 'ROLLING');
  assert.equal(state.players[0].startOffset, 0);
  assert.equal(state.players[1].startOffset, 26);
  assert.deepEqual(state.players[0].tokens, [-1, -1, -1, -1]);
});

test('2. rolling non-6 with all tokens in yard auto-advances turn; rolling 6 allows deploy + bonus roll', () => {
  const state = ludoEngine.createInitialState(PLAYERS_2, { seedRolls: [4, 6, 3] });
  // P1 rolls 4 -> no valid moves -> advances to P2
  const r1 = ludoEngine.applyMove(state, 'p1', { type: 'roll' });
  assert.equal(r1.ok, true);
  assert.equal(state.currentPlayerId, 'p2');
  assert.equal(state.phase, 'ROLLING');

  // P2 rolls 6 -> SELECTING
  const r2 = ludoEngine.applyMove(state, 'p2', { type: 'roll' });
  assert.equal(r2.ok, true);
  assert.equal(state.phase, 'SELECTING');
  assert.deepEqual(state.validTokens, [0, 1, 2, 3]);

  // P2 deploys token 0 -> bonus roll stays on P2 in ROLLING
  const m1 = ludoEngine.applyMove(state, 'p2', { type: 'move', tokenIndex: 0 });
  assert.equal(m1.ok, true);
  assert.equal(state.players[1].tokens[0], 0);
  assert.equal(state.currentPlayerId, 'p2');
  assert.equal(state.phase, 'ROLLING');
});

test('3. three consecutive 6s forfeits turn immediately', () => {
  const state = ludoEngine.createInitialState(PLAYERS_2, { seedRolls: [6, 6, 6] });
  ludoEngine.applyMove(state, 'p1', { type: 'roll' });
  ludoEngine.applyMove(state, 'p1', { type: 'move', tokenIndex: 0 });
  ludoEngine.applyMove(state, 'p1', { type: 'roll' });
  ludoEngine.applyMove(state, 'p1', { type: 'move', tokenIndex: 0 });

  // 3rd six -> forfeited & passes to p2
  const third = ludoEngine.applyMove(state, 'p1', { type: 'roll' });
  assert.equal(third.ok, true);
  assert.equal(third.lastMove.forfeited, true);
  assert.equal(state.currentPlayerId, 'p2');
  assert.equal(state.consecutiveSixes, 0);
});

test('4. captures single opponent on non-safe square, respects safe zones & stacked doubles', () => {
  const state = ludoEngine.createInitialState(PLAYERS_2, { seedRolls: [2, 2] });
  // Place p1 at step 0 (global 0), p2 at step 28 (global (26+28)%52 = 2)
  state.players[0].tokens[0] = 0;
  state.players[1].tokens[0] = 28;
  // P1 rolls 2 -> lands on global 2 -> captures P2!
  ludoEngine.applyMove(state, 'p1', { type: 'roll' });
  const capRes = ludoEngine.applyMove(state, 'p1', { type: 'move', tokenIndex: 0 });
  assert.equal(capRes.lastMove.captured.playerId, 'p2');
  assert.equal(state.players[1].tokens[0], -1);
  assert.equal(state.currentPlayerId, 'p1'); // Bonus roll!

  // Safe stacking: 2 opponent tokens at global 4 (step 30 for p2) cannot be captured
  state.players[1].tokens[0] = 30;
  state.players[1].tokens[1] = 30;
  ludoEngine.applyMove(state, 'p1', { type: 'roll' });
  const stackRes = ludoEngine.applyMove(state, 'p1', { type: 'move', tokenIndex: 0 });
  assert.equal(stackRes.lastMove.captured, null);
  assert.equal(state.players[1].tokens[0], 30);
});

test('5. exact roll required to reach 56 and all 4 tokens at 56 wins', () => {
  const state = ludoEngine.createInitialState(PLAYERS_2, { seedRolls: [4, 2] });
  state.players[0].tokens = [56, 56, 56, 54];
  // Roll 4 -> 54 + 4 = 58 > 56 -> invalid, passes turn
  ludoEngine.applyMove(state, 'p1', { type: 'roll' });
  assert.equal(state.currentPlayerId, 'p2');

  // Force turn back to p1 and roll 2 -> wins!
  state.turnIndex = 0;
  state.currentPlayerId = 'p1';
  ludoEngine.applyMove(state, 'p1', { type: 'roll' });
  const winRes = ludoEngine.applyMove(state, 'p1', { type: 'move', tokenIndex: 3 });
  assert.equal(winRes.outcome, 'win');
  assert.equal(state.status, 'finished');
  assert.equal(state.winnerPlayerId, 'p1');
});

test('6. 3-player landing captures single unprotected opponent token while leaving stacked opponent block safe', () => {
  const state = ludoEngine.createInitialState([
    { playerId: 'p1', name: 'Red' },
    { playerId: 'p2', name: 'Green' },
    { playerId: 'p3', name: 'Yellow' },
  ], { seedRolls: [2] });

  // Target square: global index 2 (Red step 2, Green step 41 -> (13+41)%52 = 2, Yellow step 28 -> (26+28)%52 = 2)
  state.players[0].tokens[0] = 0;
  state.players[1].tokens[0] = 41; // Green: 1 unprotected token
  state.players[2].tokens[0] = 28; // Yellow: 2 stacked tokens (safe block)
  state.players[2].tokens[1] = 28;

  ludoEngine.applyMove(state, 'p1', { type: 'roll' });
  const res = ludoEngine.applyMove(state, 'p1', { type: 'move', tokenIndex: 0 });
  assert.equal(res.ok, true);
  assert.equal(state.players[1].tokens[0], -1); // Green captured
  assert.equal(state.players[2].tokens[0], 28); // Yellow safe block untouched
  assert.equal(state.players[2].tokens[1], 28);
});
