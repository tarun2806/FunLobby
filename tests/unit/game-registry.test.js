const { test } = require('node:test');
const assert = require('node:assert/strict');

require('../../src/modules/games/tic-tac-toe');
require('../../src/modules/games/uno');
const registry = require('../../src/modules/games/game-registry/game.registry');

test('game registry loads tic-tac-toe and uno independently', () => {
  assert.equal(registry.has('tic-tac-toe'), true);
  assert.equal(registry.has('uno'), true);
  assert.equal(registry.get('tic-tac-toe').metadata.maxPlayers, 2);
  assert.equal(registry.get('uno').metadata.minPlayers, 2);
  assert.equal(registry.get('uno').metadata.maxPlayers, 4);
  assert.notEqual(registry.get('tic-tac-toe'), registry.get('uno'));
});
