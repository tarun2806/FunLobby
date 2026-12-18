const { test } = require('node:test');
const assert = require('node:assert/strict');

const scEngine = require('../../../src/modules/games/speed-chess/speed-chess.engine');
const scBot = require('../../../src/modules/games/speed-chess/speed-chess.bot');
const unoEngine = require('../../../src/modules/games/uno/uno.engine');
const unoBot = require('../../../src/modules/games/uno/uno.bot');
const bsEngine = require('../../../src/modules/games/battleship/battleship.engine');
const bsBot = require('../../../src/modules/games/battleship/battleship.bot');
const ludoEngine = require('../../../src/modules/games/ludo/ludo.engine');
const ludoBot = require('../../../src/modules/games/ludo/ludo.bot');
const wdEngine = require('../../../src/modules/games/word-duel/word-duel.engine');
const wdBot = require('../../../src/modules/games/word-duel/word-duel.bot');

test('Speed Chess bot: Easy/Medium/Hard return legal moves', () => {
  const players = [
    { playerId: 'h1', name: 'White', mark: 'w' },
    { playerId: 'b1', name: 'BlackBot', mark: 'b', isBot: true },
  ];
  for (const difficulty of ['easy', 'medium', 'hard']) {
    const state = scEngine.createInitialState(players);
    scEngine.applyMove(state, 'h1', { from: { r: 6, c: 4 }, to: { r: 4, c: 4 }, expectedVersion: 0 });
    const move = scBot.chooseAction({
      publicState: scEngine.getPublicState(state, 'b1'),
      difficulty,
      bot: { playerId: 'b1', mark: 'b', botDifficulty: difficulty },
    });
    assert.equal(scEngine.validateMove(state, 'b1', move).ok, true);
  }
});

test('UNO bot: reads only publicState + own hand and chooses legal play or draw', () => {
  const players = [
    { playerId: 'h1', name: 'Human', mark: 'P1' },
    { playerId: 'b1', name: 'Bot1', mark: 'P2', isBot: true },
    { playerId: 'b2', name: 'Bot2', mark: 'P3', isBot: true },
  ];
  const state = unoEngine.createInitialState(players);
  state.currentPlayerIndex = 1;
  state.currentPlayerId = 'b1';

  for (const difficulty of ['easy', 'medium', 'hard']) {
    const pub = unoEngine.getPublicState(state, 'b1');
    const move = unoBot.chooseAction({
      publicState: pub,
      difficulty,
      bot: { playerId: 'b1', botDifficulty: difficulty },
    });
    assert.equal(unoEngine.validateMove(state, 'b1', move).ok, true);
  }
});

test('Battleship bot: places fleet in PLACEMENT and fires untargeted cell in COMBAT without reading enemy fleet', () => {
  const players = [
    { playerId: 'h1', name: 'Human', mark: 'P1' },
    { playerId: 'b1', name: 'Bot', mark: 'P2', isBot: true },
  ];
  const state = bsEngine.createInitialState(players);
  const pubPlace = bsEngine.getPublicState(state, 'b1');
  const placeMove = bsBot.chooseAction({ publicState: pubPlace, difficulty: 'hard', bot: { playerId: 'b1' } });
  assert.equal(bsEngine.validateMove(state, 'b1', placeMove).ok, true);

  // Lock both fleets and test COMBAT
  bsEngine.applyMove(state, 'b1', placeMove);
  const hPlace = bsBot.chooseAction({ publicState: bsEngine.getPublicState(state, 'h1'), difficulty: 'easy', bot: { playerId: 'h1' } });
  bsEngine.applyMove(state, 'h1', hPlace);
  state.currentPlayerId = 'b1';

  for (const difficulty of ['easy', 'medium', 'hard']) {
    const pubCombat = bsEngine.getPublicState(state, 'b1');
    const opp = pubCombat.players.find((p) => p.playerId === 'h1');
    assert.equal(opp.ships.length, 0);
    const fireMove = bsBot.chooseAction({ publicState: pubCombat, difficulty, bot: { playerId: 'b1' } });
    assert.equal(bsEngine.validateMove(state, 'b1', fireMove).ok, true);
  }
});

test('Ludo bot: rolls dice and selects valid token', () => {
  const players = [
    { playerId: 'h1', name: 'Human', mark: 'red' },
    { playerId: 'b1', name: 'Bot', mark: 'yellow', isBot: true },
  ];
  const state = ludoEngine.createInitialState(players, { seedRolls: [6, 3] });
  state.turnIndex = 1;
  state.currentPlayerId = 'b1';
  const rollMove = ludoBot.chooseAction({
    publicState: ludoEngine.getPublicState(state, 'b1'),
    difficulty: 'hard',
    bot: { playerId: 'b1' },
  });
  assert.equal(ludoEngine.validateMove(state, 'b1', rollMove).ok, true);
  ludoEngine.applyMove(state, 'b1', rollMove);

  if (state.phase === 'SELECTING') {
    const tokenMove = ludoBot.chooseAction({
      publicState: ludoEngine.getPublicState(state, 'b1'),
      difficulty: 'hard',
      bot: { playerId: 'b1' },
    });
    assert.equal(ludoEngine.validateMove(state, 'b1', tokenMove).ok, true);
  }
});

test('Word Duel bot: finds valid dictionary path on 4x4 board', () => {
  const players = [
    { playerId: 'h1', name: 'Human', mark: 'P1' },
    { playerId: 'b1', name: 'Bot', mark: 'P2', isBot: true },
  ];
  const state = wdEngine.createInitialState(players);
  for (const difficulty of ['easy', 'medium', 'hard']) {
    const pub = wdEngine.getPublicState(state, 'b1');
    const move = wdBot.chooseAction({
      publicState: pub,
      difficulty,
      bot: { playerId: 'b1', botDifficulty: difficulty },
    });
    if (move) {
      assert.equal(wdEngine.validateMove(state, 'b1', move).ok, true);
    }
  }
});
