const { test } = require('node:test');
const assert = require('node:assert/strict');
const quizEngine = require('../../../src/modules/games/quiz-battle');
const { getStreakMultiplier, getRoundMultiplier, calculateRoundScore, sortStandings } = require('../../../src/modules/games/quiz-battle/quiz-battle.rules');
const { QUESTION_BANK } = require('../../../src/modules/games/quiz-battle/quiz-battle.questions');

const PLAYERS = [
  { playerId: 'p1', name: 'Alice' },
  { playerId: 'p2', name: 'Bob' },
  { playerId: 'p3', name: 'Charlie' },
];

test('1. question bank has 60+ curated questions across 6 categories', () => {
  assert.ok(QUESTION_BANK.length >= 60);
  for (const q of QUESTION_BANK) {
    assert.equal(q.options.length, 4);
    assert.ok(q.correctOptionIndex >= 0 && q.correctOptionIndex <= 3);
  }
});

test('2. scoring formula applies base points, linear speed bonus, streak and round multipliers', () => {
  assert.equal(getStreakMultiplier(0), 1.0);
  assert.equal(getStreakMultiplier(2), 1.2);
  assert.equal(getStreakMultiplier(3), 1.5);
  assert.equal(getStreakMultiplier(4), 1.8);
  assert.equal(getStreakMultiplier(6), 2.0);

  assert.equal(getRoundMultiplier(1, 10), 1.0);
  assert.equal(getRoundMultiplier(9, 10), 1.5);
  assert.equal(getRoundMultiplier(10, 10), 2.0);

  // Instant answer (12000ms remaining) at 3 streak in round 10 -> floor((500+500) * 1.5 * 2.0) = 3000
  const score = calculateRoundScore({
    isCorrect: true,
    remainingMs: 12000,
    answeringDurationMs: 12000,
    streakAfterAnswer: 3,
    round: 10,
    totalRounds: 10,
  });
  assert.equal(score, 3000);
  assert.equal(calculateRoundScore({ isCorrect: false, remainingMs: 12000, answeringDurationMs: 12000, streakAfterAnswer: 0, round: 1, totalRounds: 10 }), 0);
});

test('3. anti-cheat strips correctOptionIndex & explanation in READING/ANSWERING and reveals in RESULTS', () => {
  const state = quizEngine.createInitialState(PLAYERS, { totalRounds: 10 });
  assert.equal(state.phase, 'VOTING');

  // Vote & advance to ROUND_INTRO -> READING -> ANSWERING
  assert.equal(quizEngine.applyMove(state, 'p1', { type: 'vote', category: state.voteCategories[0] }).ok, true);
  quizEngine.advancePhase(state); // ROUND_INTRO
  assert.equal(state.phase, 'ROUND_INTRO');

  quizEngine.advancePhase(state); // READING
  assert.equal(state.phase, 'READING');
  const readingPub = quizEngine.getPublicState(state, 'p1');
  assert.equal(readingPub.question.correctOptionIndex, undefined);
  assert.equal(readingPub.question.explanation, undefined);
  // Locked during READING
  assert.equal(quizEngine.validateMove(state, 'p1', { type: 'answer', optionIndex: 0 }).code, 'ANSWERING_LOCKED');

  quizEngine.advancePhase(state); // ANSWERING
  assert.equal(state.phase, 'ANSWERING');
  const ansPub = quizEngine.getPublicState(state, 'p1');
  assert.equal(ansPub.question.correctOptionIndex, undefined);

  // Submit answer & verify idempotency
  const correctIdx = state.currentQuestion.correctOptionIndex;
  assert.equal(quizEngine.applyMove(state, 'p1', { type: 'answer', optionIndex: correctIdx }).ok, true);
  assert.equal(quizEngine.applyMove(state, 'p1', { type: 'answer', optionIndex: (correctIdx + 1) % 4 }).code, 'ALREADY_ANSWERED');

  quizEngine.advancePhase(state); // RESULTS
  assert.equal(state.phase, 'RESULTS');
  const resPub = quizEngine.getPublicState(state, 'p1');
  assert.equal(resPub.question.correctOptionIndex, correctIdx);
  assert.ok(resPub.question.explanation);
  assert.ok(resPub.players.find(p => p.playerId === 'p1').score > 0);
  assert.equal(resPub.players.find(p => p.playerId === 'p2').score, 0);
});

test('4. tie-breaker sorts by score, correctCount, longestStreak, cumulativeResponseMs', () => {
  const sorted = sortStandings([
    { playerId: 'a', score: 1000, correctCount: 2, longestStreak: 2, cumulativeResponseMs: 3000 },
    { playerId: 'b', score: 1000, correctCount: 2, longestStreak: 2, cumulativeResponseMs: 1500 },
    { playerId: 'c', score: 1000, correctCount: 3, longestStreak: 1, cumulativeResponseMs: 5000 },
  ]);
  assert.deepEqual(sorted.map(p => p.playerId), ['c', 'b', 'a']);
});

test('5. question bank has unique IDs/prompts, balanced categories, and config rejects non-preset totalRounds', () => {
  const ids = new Set();
  const texts = new Set();
  const counts = {};
  for (const q of QUESTION_BANK) {
    assert.equal(ids.has(q.id), false, `Duplicate question id: ${q.id}`);
    assert.equal(texts.has(q.text), false, `Duplicate question text: ${q.text}`);
    ids.add(q.id);
    texts.add(q.text);
    counts[q.category] = (counts[q.category] || 0) + 1;
  }
  assert.equal(Object.keys(counts).length, 6);
  for (const [cat, count] of Object.entries(counts)) {
    assert.ok(count >= 10, `Category ${cat} should have at least 10 questions`);
  }

  assert.equal(quizEngine.validateConfiguration({ totalRounds: 10 }).ok, true);
  assert.equal(quizEngine.validateConfiguration({ totalRounds: 15 }).ok, true);
  assert.equal(quizEngine.validateConfiguration({ totalRounds: 7 }).ok, false);
});
