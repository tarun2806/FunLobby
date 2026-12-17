const { test } = require('node:test');
const assert = require('node:assert/strict');
const wwEngine = require('../../../src/modules/games/werewolf');
const { ROLE_DISTRIBUTION } = require('../../../src/modules/games/werewolf/werewolf.constants');

const PLAYERS_5 = [
  { playerId: 'p1', name: 'Wolf' },
  { playerId: 'p2', name: 'Seer' },
  { playerId: 'p3', name: 'Doctor' },
  { playerId: 'p4', name: 'Villager1' },
  { playerId: 'p5', name: 'Villager2' },
];

test('1. role distribution matrix matches 5-12 players accurately', () => {
  for (let n = 5; n <= 12; n += 1) {
    assert.equal(ROLE_DISTRIBUTION[n].length, n);
  }
  assert.equal(wwEngine.validateConfiguration({ maxPlayers: 4 }).ok, false);
  assert.equal(wwEngine.validateConfiguration({ maxPlayers: 12 }).ok, true);
});

test('2. night priority queue: doctor heal saves wolf target, seer inspects privately, hidden roles stripped', () => {
  const state = wwEngine.createInitialState(PLAYERS_5, {
    seedRoles: ['WEREWOLF', 'SEER', 'DOCTOR', 'VILLAGER', 'VILLAGER'],
  });
  assert.equal(state.phase, 'NIGHT');

  // Villager cannot see Wolf or Seer roles
  const vPub = wwEngine.getPublicState(state, 'p4');
  assert.equal(vPub.players.find(p => p.playerId === 'p1').role, 'UNKNOWN');
  assert.equal(vPub.players.find(p => p.playerId === 'p2').role, 'UNKNOWN');

  // Wolf targets p4, Doctor heals p4, Seer inspects p1 -> resolves to DAY with 0 deaths
  assert.equal(wwEngine.applyMove(state, 'p1', { type: 'night-action', targetId: 'p4' }).ok, true);
  assert.equal(wwEngine.applyMove(state, 'p3', { type: 'night-action', targetId: 'p4' }).ok, true);
  assert.equal(wwEngine.applyMove(state, 'p2', { type: 'night-action', targetId: 'p1' }).ok, true);

  assert.equal(state.phase, 'DAY');
  assert.equal(state.players.every(p => p.isAlive), true);
  const seerPub = wwEngine.getPublicState(state, 'p2');
  assert.equal(seerPub.seerResult.isWerewolf, true);
  assert.equal(wwEngine.getPublicState(state, 'p4').seerResult, null);
});

test('3. day vote execution eliminates werewolf and Town wins; Jester lynch triggers Jester win', () => {
  const state = wwEngine.createInitialState(PLAYERS_5, {
    seedRoles: ['WEREWOLF', 'SEER', 'DOCTOR', 'VILLAGER', 'VILLAGER'],
  });
  // Skip to DAY -> VOTING
  wwEngine.advancePhase(state); // DAY
  wwEngine.advancePhase(state); // VOTING
  assert.equal(state.phase, 'VOTING');

  // All 4 town vote p1 (Werewolf), p1 votes p4
  wwEngine.applyMove(state, 'p2', { type: 'day-vote', targetId: 'p1' });
  wwEngine.applyMove(state, 'p3', { type: 'day-vote', targetId: 'p1' });
  wwEngine.applyMove(state, 'p4', { type: 'day-vote', targetId: 'p1' });
  wwEngine.applyMove(state, 'p5', { type: 'day-vote', targetId: 'p1' });
  const last = wwEngine.applyMove(state, 'p1', { type: 'day-vote', targetId: 'p4' });

  assert.equal(last.outcome, 'win');
  assert.equal(state.phase, 'GAME_OVER');
  assert.equal(state.winningFaction, 'TOWN');

  // Jester win check
  const jState = wwEngine.createInitialState(PLAYERS_5, {
    seedRoles: ['WEREWOLF', 'SEER', 'DOCTOR', 'JESTER', 'VILLAGER'],
  });
  wwEngine.advancePhase(jState); // DAY
  wwEngine.advancePhase(jState); // VOTING
  ['p1', 'p2', 'p3', 'p5'].forEach(id => wwEngine.applyMove(jState, id, { type: 'day-vote', targetId: 'p4' }));
  wwEngine.applyMove(jState, 'p4', { type: 'day-vote', targetId: 'SKIP' });
  assert.equal(jState.phase, 'GAME_OVER');
  assert.equal(jState.winningFaction, 'NEUTRAL');
});
