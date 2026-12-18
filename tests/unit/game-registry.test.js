const { test } = require('node:test');
const assert = require('node:assert/strict');

require('../../src/modules/games/tic-tac-toe');
require('../../src/modules/games/uno');
require('../../src/modules/games/connect-4');
require('../../src/modules/games/word-duel');
require('../../src/modules/games/speed-chess');
require('../../src/modules/games/quiz-battle');
require('../../src/modules/games/ludo');
require('../../src/modules/games/draw-guess');
require('../../src/modules/games/werewolf');
require('../../src/modules/games/battleship');
require('../../src/modules/games/checkers');
require('../../src/modules/games/eight-ball-pool');
const registry = require('../../src/modules/games/game-registry/game.registry');

test('game registry loads all 12 games independently and satisfies contract', () => {
  const expected = [
    { id: 'tic-tac-toe', min: 2, max: 2 },
    { id: 'uno', min: 2, max: 6 },
    { id: 'connect-4', min: 2, max: 2 },
    { id: 'word-duel', min: 2, max: 4 },
    { id: 'speed-chess', min: 2, max: 2 },
    { id: 'quiz-battle', min: 2, max: 8 },
    { id: 'ludo', min: 2, max: 4 },
    { id: 'draw-guess', min: 3, max: 8 },
    { id: 'werewolf', min: 5, max: 12 },
    { id: 'battleship', min: 2, max: 2 },
    { id: 'checkers', min: 2, max: 2 },
    { id: 'eight-ball-pool', min: 2, max: 2 },
  ];

  for (const spec of expected) {
    assert.equal(registry.has(spec.id), true, `Missing game: ${spec.id}`);
    const mod = registry.get(spec.id);
    assert.equal(mod.metadata.minPlayers, spec.min);
    assert.equal(mod.metadata.maxPlayers, spec.max);
    assert.equal(typeof mod.validateConfiguration, 'function');
    assert.equal(typeof mod.createInitialState, 'function');
    assert.equal(typeof mod.validateMove, 'function');
    assert.equal(typeof mod.applyMove, 'function');
    assert.equal(typeof mod.getPublicState, 'function');
    assert.equal(typeof mod.reset, 'function');
  }

  assert.equal(registry.list().length, expected.length);
});

test('game registry rejects invalid metadata', () => {
  const isolated = registry.createGameRegistry();
  assert.throws(() => {
    isolated.register({
      id: 'broken',
      metadata: { id: 'broken', name: 'Broken', minPlayers: 5, maxPlayers: 2 },
      validateConfiguration: () => ({ ok: true }),
      createInitialState: () => ({}),
      validateMove: () => ({ ok: true }),
      applyMove: () => ({ ok: true }),
      getGameStatus: () => 'playing',
      getResult: () => ({}),
      getPublicState: () => ({}),
      reset: () => ({}),
    });
  }, /invalid metadata/i);
});
