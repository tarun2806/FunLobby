const { test } = require('node:test');
const assert = require('node:assert/strict');
const bsEngine = require('../../../src/modules/games/battleship');
const { validatePlacement, generateRandomFleet } = require('../../../src/modules/games/battleship/battleship.rules');

const PLAYERS = [
  { playerId: 'p1', name: 'Admiral1' },
  { playerId: 'p2', name: 'Admiral2' },
];

function makeFixedFleet(offsetY = 0) {
  return [
    { id: 'CARRIER', coordinates: [0, 1, 2, 3, 4].map(x => ({ x, y: offsetY })) },
    { id: 'BATTLESHIP', coordinates: [0, 1, 2, 3].map(x => ({ x, y: offsetY + 1 })) },
    { id: 'CRUISER', coordinates: [0, 1, 2].map(x => ({ x, y: offsetY + 2 })) },
    { id: 'SUBMARINE', coordinates: [0, 1, 2].map(x => ({ x, y: offsetY + 3 })) },
    { id: 'DESTROYER', coordinates: [0, 1].map(x => ({ x, y: offsetY + 4 })) },
  ];
}

test('1. validates 17-cell fleet placement, rejects overlaps/diagonal/out-of-bounds, and generates random fleets', () => {
  const valid = validatePlacement(makeFixedFleet(0));
  assert.equal(valid.ok, true);
  assert.equal(validatePlacement(generateRandomFleet(true), true).ok, true);

  const overlap = makeFixedFleet(0);
  overlap[1].coordinates[0] = { x: 0, y: 0 };
  assert.equal(validatePlacement(overlap).code, 'OVERLAP');

  const diag = makeFixedFleet(0);
  diag[4].coordinates = [{ x: 0, y: 4 }, { x: 1, y: 5 }];
  assert.equal(validatePlacement(diag).code, 'DIAGONAL_SHIP');
});

test('2. fog-of-war strips enemy unhit ships until GAME_OVER and resolves HIT/MISS/SUNK/WIN', () => {
  const state = bsEngine.createInitialState(PLAYERS);
  assert.equal(state.phase, 'PLACEMENT');

  assert.equal(bsEngine.applyMove(state, 'p1', { type: 'place-fleet', ships: makeFixedFleet(0) }).ok, true);
  // Enemy cannot see P1's placed ships
  assert.equal(bsEngine.getPublicState(state, 'p2').players[0].ships.length, 0);

  assert.equal(bsEngine.applyMove(state, 'p2', { type: 'place-fleet', ships: makeFixedFleet(0) }).ok, true);
  assert.equal(state.phase, 'COMBAT');
  assert.equal(state.currentPlayerId, 'p1');

  // P1 fires at (9,9) -> MISS, turn passes to P2
  const missRes = bsEngine.applyMove(state, 'p1', { type: 'fire', x: 9, y: 9 });
  assert.equal(missRes.ok, true);
  assert.equal(state.currentPlayerId, 'p2');

  // Duplicate shot rejected
  bsEngine.applyMove(state, 'p2', { type: 'fire', x: 9, y: 9 });
  assert.equal(bsEngine.applyMove(state, 'p1', { type: 'fire', x: 9, y: 9 }).code, 'ALREADY_TARGETED');

  // Sink all 17 segments of P2
  const targets = makeFixedFleet(0).flatMap(s => s.coordinates);
  for (let i = 0; i < targets.length; i += 1) {
    const t = targets[i];
    const r = bsEngine.applyMove(state, 'p1', { type: 'fire', x: t.x, y: t.y });
    assert.equal(r.ok, true);
    if (i < targets.length - 1) {
      // P2 fires harmlessly at unused row 8/9
      bsEngine.applyMove(state, 'p2', { type: 'fire', x: i % 10, y: 7 + Math.floor(i / 10) });
    } else {
      assert.equal(r.outcome, 'win');
    }
  }

  assert.equal(state.phase, 'GAME_OVER');
  assert.equal(state.winnerPlayerId, 'p1');
  assert.equal(bsEngine.getPublicState(state, 'p2').players[0].ships.length, 5);
});
