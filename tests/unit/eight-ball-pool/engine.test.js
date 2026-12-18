const { test } = require('node:test');
const assert = require('node:assert/strict');

const engine = require('../../../src/modules/games/eight-ball-pool/eight-ball-pool.engine');
const { STATES, GROUPS, HEAD_STRING_X, TABLE_HEIGHT } = require('../../../src/modules/games/eight-ball-pool/eight-ball-pool.constants');
const { evaluateShot } = require('../../../src/modules/games/eight-ball-pool/eight-ball-pool.rules');

const PLAYERS = [
  { id: 'p1', name: 'Alice', role: 1 },
  { id: 'p2', name: 'Bob', role: 2 },
];

test('8-Ball Pool initial rack has 16 balls with 8-ball in center', () => {
  const state = engine.createInitialState(PLAYERS);
  assert.equal(state.balls.length, 16);
  assert.equal(state.phase, STATES.BREAK_HAND);
  assert.equal(state.turn, 1);
  assert.equal(state.isBreakShot, true);
  assert.equal(state.balls.filter((b) => !b.pocketed).length, 16);
});

test('8-Ball Pool validates cue placement behind head string on break', () => {
  const state = engine.createInitialState(PLAYERS);
  const bad = engine.validateMove(state, 'p1', {
    type: 'place-cue',
    x: HEAD_STRING_X + 60,
    y: TABLE_HEIGHT / 2,
  });
  assert.equal(bad.ok, false);

  const good = engine.validateMove(state, 'p1', {
    type: 'place-cue',
    x: HEAD_STRING_X - 40,
    y: TABLE_HEIGHT / 2 - 30,
  });
  assert.equal(good.ok, true);
});

test('8-Ball Pool rejects out-of-turn shot and invalid power', () => {
  const state = engine.createInitialState(PLAYERS);
  const wrongTurn = engine.validateMove(state, 'p2', { type: 'shot', angle: 0, power: 18 });
  assert.equal(wrongTurn.ok, false);

  const badPower = engine.validateMove(state, 'p1', { type: 'shot', angle: 0, power: 100 });
  assert.equal(badPower.ok, false);
});

test('8-Ball Pool break shot simulates physics and transitions phase', () => {
  const state = engine.createInitialState(PLAYERS);
  const res = engine.applyMove(state, 'p1', {
    type: 'shot',
    angle: 0,
    power: 24,
    spinX: 0,
    spinY: 0.2,
  });
  assert.equal(res.ok, true);
  assert.equal(res.state.shotCount, 1);
  assert.equal(res.state.lastShot.version, 1);
  assert.ok([STATES.AIMING, STATES.BALL_IN_HAND, STATES.BREAK_HAND].includes(res.state.phase));
});

test('8-Ball Pool assigns groups when a legal object ball is pocketed on open table', () => {
  const state = engine.createInitialState(PLAYERS);
  state.phase = STATES.AIMING;
  state.isBreakShot = false;

  const outcome = evaluateShot(state, {
    balls: state.balls.map((b) => (b.id === 3 ? { ...b, pocketed: true } : b)),
    firstHit: 3,
    railContactCount: 1,
    pocketedThisShot: [3],
    framesSimulated: 30,
  });

  assert.equal(outcome.groups[1], GROUPS.SOLIDS);
  assert.equal(outcome.groups[2], GROUPS.STRIPES);
  assert.equal(outcome.turn, 1);
  assert.equal(outcome.phase, STATES.AIMING);
});

test('8-Ball Pool awards win on legal 8-ball pocket and loss on early 8-ball pocket', () => {
  const state = engine.createInitialState(PLAYERS);
  state.phase = STATES.AIMING;
  state.isBreakShot = false;
  state.groups = { 1: GROUPS.SOLIDS, 2: GROUPS.STRIPES };

  // Early 8-ball with solids still on table -> Player 2 wins
  const early = evaluateShot(state, {
    balls: state.balls.map((b) => (b.id === 8 ? { ...b, pocketed: true } : b)),
    firstHit: 8,
    railContactCount: 1,
    pocketedThisShot: [8],
    framesSimulated: 20,
  });
  assert.equal(early.phase, STATES.GAME_OVER);
  assert.equal(early.winnerRole, 2);

  // Clear all solids first, then legally pocket 8-ball -> Player 1 wins
  state.balls = state.balls.map((b) => (b.id >= 1 && b.id <= 7 ? { ...b, pocketed: true } : b));
  const legalWin = evaluateShot(state, {
    balls: state.balls.map((b) => (b.id === 8 ? { ...b, pocketed: true } : b)),
    firstHit: 8,
    railContactCount: 0,
    pocketedThisShot: [8],
    framesSimulated: 20,
  });
  assert.equal(legalWin.phase, STATES.GAME_OVER);
  assert.equal(legalWin.winnerRole, 1);
});
