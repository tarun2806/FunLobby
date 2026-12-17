const { test } = require('node:test');
const assert = require('node:assert/strict');
const dgEngine = require('../../../src/modules/games/draw-guess');
const { levenshtein, calculateGuesserScore, calculateDrawerScore } = require('../../../src/modules/games/draw-guess/draw-guess.rules');

const PLAYERS = [
  { playerId: 'p1', name: 'Drawer' },
  { playerId: 'p2', name: 'Guesser1' },
  { playerId: 'p3', name: 'Guesser2' },
];

test('1. scoring, Levenshtein close-guess distance, and config boundaries', () => {
  assert.equal(levenshtein('APLE', 'APPLE'), 1);
  assert.equal(calculateGuesserScore(60_000, 80_000), 375);
  assert.equal(calculateGuesserScore(40_000, 80_000), 250);
  assert.equal(calculateGuesserScore(1_000, 80_000), 50);
  assert.equal(calculateDrawerScore(2, 2), 250);
  assert.equal(calculateDrawerScore(1, 2), 75);

  assert.equal(dgEngine.validateConfiguration({ maxPlayers: 2 }).ok, false);
  assert.equal(dgEngine.validateConfiguration({ maxPlayers: 8 }).ok, true);
});

test('2. anti-cheat masks word for guessers, enforces drawer-only strokes, and ends turn when all guess', () => {
  const state = dgEngine.createInitialState(PLAYERS, { maxRounds: 1, selectDurationMs: 5000, drawDurationMs: 80000 });
  assert.equal(state.phase, 'SELECTING_WORD');

  const drawerPub = dgEngine.getPublicState(state, 'p1');
  const guesserPub = dgEngine.getPublicState(state, 'p2');
  assert.equal(drawerPub.wordChoices.length, 3);
  assert.equal(guesserPub.wordChoices.length, 0);

  // Select word -> DRAWING
  const chosen = drawerPub.wordChoices[1];
  assert.equal(dgEngine.applyMove(state, 'p1', { type: 'select-word', word: chosen }).ok, true);
  assert.equal(state.phase, 'DRAWING');

  const drawerDrawPub = dgEngine.getPublicState(state, 'p1');
  const guesserDrawPub = dgEngine.getPublicState(state, 'p2');
  assert.equal(drawerDrawPub.wordDisplay, chosen);
  assert.ok(guesserDrawPub.wordDisplay.includes('_'));
  assert.notEqual(guesserDrawPub.wordDisplay, chosen);

  // Non-drawer cannot draw
  const badStroke = dgEngine.applyMove(state, 'p2', { type: 'canvas', cmd: { type: 'STROKE', points: [[0.1, 0.1]] } });
  assert.equal(badStroke.ok, false);
  assert.equal(badStroke.code, 'NOT_DRAWER');

  // Drawer draws stroke -> stored in canvasHistory
  assert.equal(dgEngine.applyMove(state, 'p1', { type: 'canvas', cmd: { type: 'STROKE', color: '#111827', size: 8, points: [[0.2, 0.2], [0.4, 0.4]] } }).ok, true);
  assert.equal(state.canvasHistory.length, 1);

  // Both guessers guess correctly -> immediate TURN_SUMMARY
  assert.equal(dgEngine.applyMove(state, 'p2', { type: 'guess', text: chosen }).ok, true);
  assert.equal(state.phase, 'DRAWING');
  const lastGuess = dgEngine.applyMove(state, 'p3', { type: 'guess', text: chosen });
  assert.equal(lastGuess.ok, true);
  assert.equal(state.phase, 'TURN_SUMMARY');
  assert.ok(state.players.find(p => p.playerId === 'p1').score >= 250);
});
