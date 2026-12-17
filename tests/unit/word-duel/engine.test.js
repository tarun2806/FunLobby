const { test } = require('node:test');
const assert = require('node:assert/strict');
const wordDuel = require('../../../src/modules/games/word-duel');
const { dictionaryTrie, wordCount } = require('../../../src/modules/games/word-duel/word-duel.dictionary');
const { validatePathAndWord, calculateWordScore, countBoardWords } = require('../../../src/modules/games/word-duel/word-duel.rules');

const players = [
  { playerId: 'p1', name: 'Alice' },
  { playerId: 'p2', name: 'Bob' },
];

function makeFixedBoard() {
  const chars = [
    'C', 'A', 'T', 'S',
    'R', 'E', 'D', 'O',
    'N', 'I', 'L', 'P',
    'G', 'M', 'B', 'U',
  ];
  return chars.map((char, index) => ({
    index,
    row: Math.floor(index / 4),
    col: index % 4,
    char,
    points: char === 'D' || char === 'G' ? 2 : (char === 'B' || char === 'C' || char === 'M' || char === 'P' ? 3 : 1),
    bonus: index === 0 ? '2L' : (index === 2 ? '2W' : null),
  }));
}

test('1. generates 4x4 board with at least 4 vowels and 2L/2W bonuses', () => {
  const state = wordDuel.createInitialState(players);
  assert.equal(state.board.length, 16);
  const vowelCount = state.board.filter(t => ['A', 'E', 'I', 'O', 'U'].includes(t.char)).length;
  assert.ok(vowelCount >= 4);
  assert.equal(state.board.filter(t => t.bonus === '2L').length, 1);
  assert.equal(state.board.filter(t => t.bonus === '2W').length, 1);
});

test('2. validates adjacency, no tile reuse, min 3 letters, and dictionary', () => {
  const board = makeFixedBoard();
  // C(0) -> A(1) -> T(2) -> S(3) = CATS
  assert.deepEqual(validatePathAndWord(board, [0, 1, 2, 3]), { ok: true, word: 'CATS' });
  // Too short
  assert.equal(validatePathAndWord(board, [0, 1]).code, 'WORD_TOO_SHORT');
  // Reused tile
  assert.equal(validatePathAndWord(board, [0, 1, 0]).code, 'INVALID_PATH');
  // Non-adjacent C(0) -> S(3)
  assert.equal(validatePathAndWord(board, [0, 3, 2]).code, 'INVALID_PATH');
});

test('3. calculates 2L, 2W, and length bonus scores accurately', () => {
  const board = makeFixedBoard();
  // C(0: 3*2=6) + A(1: 1) + T(2: 1, 2W) = 8 * 2 = 16
  assert.equal(calculateWordScore(board, [0, 1, 2]), 16);
});

test('4. cancels duplicate words across players and awards unique words', () => {
  const state = wordDuel.createInitialState(players, { maxRounds: 1 });
  state.board = makeFixedBoard();

  // Both find CAT (0,1,2) -> cancelled; only p1 finds RED (4,5,6)
  assert.equal(wordDuel.applyMove(state, 'p1', { path: [0, 1, 2] }).ok, true);
  assert.equal(wordDuel.applyMove(state, 'p2', { path: [0, 1, 2] }).ok, true);
  assert.equal(wordDuel.applyMove(state, 'p1', { path: [4, 5, 6] }).ok, true);

  // Duplicate submission by same player rejected
  assert.equal(wordDuel.applyMove(state, 'p1', { path: [4, 5, 6] }).code, 'ALREADY_FOUND');

  wordDuel.resolveRound(state);
  assert.equal(state.status, 'finished');
  assert.equal(state.winnerPlayerId, 'p1');
  const p1Res = state.roundResults.find(r => r.playerId === 'p1');
  const p2Res = state.roundResults.find(r => r.playerId === 'p2');
  assert.equal(p2Res.roundPoints, 0);
  assert.equal(p1Res.roundPoints, 4); // R(1)+E(1)+D(2)
});

test('5. dictionary contains 70k+ words and generated boards have 25+ valid solvable words', () => {
  assert.ok(wordCount > 70000, `Expected >70k words, got ${wordCount}`);
  assert.equal(dictionaryTrie.has('QUARTZ'), true);
  assert.equal(dictionaryTrie.has('PUZZLE'), true);

  const state = wordDuel.createInitialState(players);
  assert.ok(countBoardWords(state.board, 25) >= 25);
});
