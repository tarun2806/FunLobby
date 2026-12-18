const { test } = require('node:test');
const assert = require('node:assert/strict');

const qbEngine = require('../../../src/modules/games/quiz-battle/quiz-battle.engine');
const qbBot = require('../../../src/modules/games/quiz-battle/quiz-battle.bot');
const wwEngine = require('../../../src/modules/games/werewolf/werewolf.engine');
const wwBot = require('../../../src/modules/games/werewolf/werewolf.bot');
const poolEngine = require('../../../src/modules/games/eight-ball-pool/eight-ball-pool.engine');
const poolBot = require('../../../src/modules/games/eight-ball-pool/eight-ball-pool.bot');

test('Quiz Battle bot: votes category and answers without reading correctOptionIndex', () => {
  const players = [
    { playerId: 'h1', name: 'Human', mark: 'P1' },
    { playerId: 'b1', name: 'Bot1', mark: 'P2', isBot: true },
  ];
  const state = qbEngine.createInitialState(players);
  const pubVote = qbEngine.getPublicState(state, 'b1');
  const voteMove = qbBot.chooseAction({ publicState: pubVote, difficulty: 'hard', bot: { playerId: 'b1' } });
  assert.equal(qbEngine.validateMove(state, 'b1', voteMove).ok, true);

  // Move to ANSWERING phase
  qbEngine.applyMove(state, 'h1', { type: 'vote', category: state.voteCategories[0] });
  qbEngine.applyMove(state, 'b1', voteMove);
  qbEngine.advancePhase(state); // VOTING -> ROUND_INTRO
  qbEngine.advancePhase(state); // ROUND_INTRO -> READING
  qbEngine.advancePhase(state); // READING -> ANSWERING

  const pubAns = qbEngine.getPublicState(state, 'b1');
  assert.equal(pubAns.question.correctOptionIndex, undefined);

  for (const difficulty of ['easy', 'medium', 'hard']) {
    const ansMove = qbBot.chooseAction({ publicState: pubAns, difficulty, bot: { playerId: 'b1' } });
    assert.equal(qbEngine.validateMove(state, 'b1', ansMove).ok, true);
  }
});

test('Werewolf bot: acts strictly from role-scoped publicState in NIGHT and VOTING', () => {
  const players = [
    { playerId: 'h1', name: 'Human', mark: 'P1' },
    { playerId: 'b1', name: 'Bot1', mark: 'P2', isBot: true },
    { playerId: 'b2', name: 'Bot2', mark: 'P3', isBot: true },
    { playerId: 'b3', name: 'Bot3', mark: 'P4', isBot: true },
    { playerId: 'b4', name: 'Bot4', mark: 'P5', isBot: true },
  ];
  const state = wwEngine.createInitialState(players);

  // Check NIGHT actions for bots with night roles
  const actionable = wwBot.getActionableBots({ gameState: state, bots: players.slice(1) });
  for (const bot of actionable) {
    const pub = wwEngine.getPublicState(state, bot.playerId);
    const move = wwBot.chooseAction({ publicState: pub, difficulty: 'medium', bot });
    assert.ok(move);
    assert.equal(wwEngine.validateMove(state, bot.playerId, move).ok, true);
  }

  // Advance to VOTING
  state.phase = 'VOTING';
  const pubVote = wwEngine.getPublicState(state, 'b1');
  const voteMove = wwBot.chooseAction({ publicState: pubVote, difficulty: 'hard', bot: { playerId: 'b1' } });
  assert.equal(wwEngine.validateMove(state, 'b1', voteMove).ok, true);
});

test('8-Ball Pool bot: produces valid break and aiming shots across Easy/Medium/Hard', () => {
  const players = [
    { playerId: 'h1', name: 'Human', role: 1 },
    { playerId: 'b1', name: 'PoolBot', role: 2, isBot: true },
  ];
  const state = poolEngine.createInitialState(players);
  state.turn = 2;

  for (const difficulty of ['easy', 'medium', 'hard']) {
    const pub = poolEngine.getPublicState(state, 'b1');
    const move = poolBot.chooseAction({ publicState: pub, difficulty, bot: { playerId: 'b1', mark: 2 } });
    assert.equal(poolEngine.validateMove(state, 'b1', move).ok, true);
  }
});
