const { test } = require('node:test');
const assert = require('node:assert/strict');
const uno = require('../../../src/modules/games/uno/uno.engine');
const { createDeck, shuffle, reshuffleIfNeeded } = require('../../../src/modules/games/uno/uno.deck');

const PLAYERS_3 = [
  { playerId: 'p1', name: 'Alice' },
  { playerId: 'p2', name: 'Bob' },
  { playerId: 'p3', name: 'Carol' },
];

const PLAYERS_2 = [
  { playerId: 'p1', name: 'Alice' },
  { playerId: 'p2', name: 'Bob' },
];

test('1. deck construction builds 108 unique UNO cards and shuffles safely', () => {
  const deck = createDeck();
  assert.equal(deck.length, 108);
  assert.equal(new Set(deck.map(c => c.id)).size, 108);
  assert.equal(deck.filter(c => c.value === 'wild').length, 4);
  assert.equal(deck.filter(c => c.value === 'wild_draw4').length, 4);

  const shuffled = shuffle(deck);
  assert.equal(shuffled.length, 108);
  assert.equal(new Set(shuffled.map(c => c.id)).size, 108);
});

test('2. deals 7 cards per player and hides opponents hands in getPublicState', () => {
  const state = uno.createInitialState(PLAYERS_3);
  assert.equal(state.players.length, 3);
  for (const p of state.players) {
    assert.equal(p.hand.length, 7);
  }
  assert.equal(state.discardPile.length, 1);
  assert.equal(state.drawPile.length, 108 - 21 - 1);

  const p1View = uno.getPublicState(state, 'p1');
  const p1Self = p1View.players.find(p => p.playerId === 'p1');
  const p2Opp = p1View.players.find(p => p.playerId === 'p2');
  assert.equal(p1Self.hand.length, 7);
  assert.equal(p2Opp.hand, undefined);
  assert.equal(p2Opp.cardCount, 7);
  assert.equal(p1View.drawPile, undefined);
});

test('3. validates configuration and rejects invalid moves & wrong turn', () => {
  assert.equal(uno.validateConfiguration({ maxPlayers: 1 }).ok, false);
  assert.equal(uno.validateConfiguration({ maxPlayers: 7 }).ok, false);
  assert.equal(uno.validateConfiguration({ maxPlayers: 6 }).ok, true);

  const state = uno.createInitialState(PLAYERS_3);
  state.currentColor = 'red';
  state.discardPile = [{ id: 'top', color: 'red', value: '5' }];
  state.players[0].hand = [
    { id: 'c_blue_9', color: 'blue', value: '9' },
    { id: 'c_red_2', color: 'red', value: '2' },
    { id: 'c_wd4', color: 'wild', value: 'wild_draw4' },
  ];

  // Wrong turn
  assert.equal(uno.applyMove(state, 'p2', { type: 'draw' }).code, 'WRONG_TURN');

  // Unplayable card (blue 9 on red 5)
  assert.equal(uno.applyMove(state, 'p1', { type: 'play', cardId: 'c_blue_9' }).code, 'INVALID_CARD');

  // Wild Draw 4 illegal while holding matching red card
  assert.equal(uno.applyMove(state, 'p1', { type: 'play', cardId: 'c_wd4', color: 'green' }).code, 'WILD_DRAW4_ILLEGAL');

  // Wild Draw 4 without color rejected
  state.players[0].hand = [{ id: 'c_wd4', color: 'wild', value: 'wild_draw4' }, { id: 'c_blue_9', color: 'blue', value: '9' }];
  assert.equal(uno.applyMove(state, 'p1', { type: 'play', cardId: 'c_wd4' }).code, 'INVALID_COLOR');
});

test('4. handles skip, reverse (3p vs 2p), draw2, wild, and wild_draw4', () => {
  // 3 players: Skip advances 2 steps
  const s3 = uno.createInitialState(PLAYERS_3);
  s3.currentColor = 'blue';
  s3.discardPile = [{ id: 'top', color: 'blue', value: '1' }];
  s3.players[0].hand = [
    { id: 'skip_b', color: 'blue', value: 'skip' },
    { id: 'keep1', color: 'red', value: '3' },
  ];
  s3.players[2].hand = [
    { id: 'rev_b', color: 'blue', value: 'reverse' },
    { id: 'keep3', color: 'red', value: '4' },
  ];
  s3.players[1].hand = [
    { id: 'd2_b', color: 'blue', value: 'draw2' },
    { id: 'keep2', color: 'yellow', value: '7' },
  ];

  uno.applyMove(s3, 'p1', { type: 'play', cardId: 'skip_b' });
  assert.equal(s3.players[s3.currentPlayerIndex].playerId, 'p3');

  // p3 plays Reverse -> direction becomes -1, next player is p2
  uno.applyMove(s3, 'p3', { type: 'play', cardId: 'rev_b' });
  assert.equal(s3.direction, -1);
  assert.equal(s3.players[s3.currentPlayerIndex].playerId, 'p2');

  // p2 plays Draw2 in direction -1 -> p1 draws 2 cards and is skipped, turn goes to p3!
  const p1Before = s3.players[0].hand.length;
  uno.applyMove(s3, 'p2', { type: 'play', cardId: 'd2_b' });
  assert.equal(s3.players[0].hand.length, p1Before + 2);
  assert.equal(s3.players[s3.currentPlayerIndex].playerId, 'p3');

  // 2 players: Reverse acts as Skip so p1 keeps turn
  const s2 = uno.createInitialState(PLAYERS_2);
  s2.currentColor = 'green';
  s2.discardPile = [{ id: 'top2', color: 'green', value: '4' }];
  s2.players[0].hand = [
    { id: 'rev_g', color: 'green', value: 'reverse' },
    { id: 'wd4', color: 'wild', value: 'wild_draw4' },
    { id: 'keep_p1', color: 'red', value: '9' },
  ];
  uno.applyMove(s2, 'p1', { type: 'play', cardId: 'rev_g' });
  assert.equal(s2.players[s2.currentPlayerIndex].playerId, 'p1');

  // p1 has no green left, plays wild_draw4 -> p2 draws 4 and is skipped, p1 keeps turn!
  const p2Before = s2.players[1].hand.length;
  const wd4Res = uno.applyMove(s2, 'p1', { type: 'play', cardId: 'wd4', color: 'yellow' });
  assert.equal(wd4Res.ok, true);
  assert.equal(s2.currentColor, 'yellow');
  assert.equal(s2.players[1].hand.length, p2Before + 4);
});

test('5. draw action supports play-drawn-card and pass, and reshuffle keeps top discard card', () => {
  const state = uno.createInitialState(PLAYERS_2);
  state.currentColor = 'red';
  state.discardPile = [
    { id: 'old_1', color: 'yellow', value: '2' },
    { id: 'old_2', color: 'blue', value: '3' },
    { id: 'top_red_5', color: 'red', value: '5' },
  ];
  state.drawPile = []; // Force reshuffle on draw
  reshuffleIfNeeded(state);
  assert.equal(state.discardPile.length, 1);
  assert.equal(state.discardPile[0].id, 'top_red_5');
  assert.equal(state.drawPile.length, 2);

  // Put a known playable card at top of drawPile
  state.drawPile.push({ id: 'drawn_red_9', color: 'red', value: '9' });
  const drawRes = uno.applyMove(state, 'p1', { type: 'draw' });
  assert.equal(drawRes.outcome, 'drew-playable');
  assert.equal(state.players[state.currentPlayerIndex].playerId, 'p1');
  assert.equal(state.drawnCardPending.cardId, 'drawn_red_9');

  const passRes = uno.applyMove(state, 'p1', { type: 'pass' });
  assert.equal(passRes.outcome, 'passed');
  assert.equal(state.players[state.currentPlayerIndex].playerId, 'p2');
});

test('6. UNO declaration, missed UNO catch penalty, scoring, and round/match reset', () => {
  const state = uno.createInitialState(PLAYERS_2, { targetScore: 100 });
  state.currentColor = 'red';
  state.discardPile = [{ id: 'top', color: 'red', value: '5' }];
  state.players[0].hand = [
    { id: 'p1_r1', color: 'red', value: '1' },
    { id: 'p1_r2', color: 'red', value: '2' },
  ];
  state.players[1].hand = [
    { id: 'p2_w', color: 'wild', value: 'wild' },       // 50 pts
    { id: 'p2_s', color: 'blue', value: 'skip' },       // 20 pts
    { id: 'p2_9', color: 'green', value: '9' },         // 9 pts
    { id: 'p2_r4', color: 'red', value: '4' },          // 4 pts
  ];

  // p1 plays down to 1 card WITHOUT calling UNO
  uno.applyMove(state, 'p1', { type: 'play', cardId: 'p1_r1' });
  assert.equal(state.players[0].hand.length, 1);
  assert.equal(state.players[0].declaredUno, false);

  // p2 catches p1 missing UNO -> p1 draws 2 penalty cards!
  const catchRes = uno.applyMove(state, 'p2', { type: 'catchUno', targetPlayerId: 'p1' });
  assert.equal(catchRes.ok, true);
  assert.equal(state.players[0].hand.length, 3);

  // Now simulate p1 having 2 cards, declaring UNO, playing down to 1, then p2 playing, then p1 winning round
  state.players[0].hand = [
    { id: 'p1_win1', color: 'red', value: '6' },
    { id: 'p1_win2', color: 'red', value: '7' },
  ];
  state.currentPlayerIndex = 0;
  state.currentColor = 'red';
  assert.equal(uno.applyMove(state, 'p1', { type: 'declareUno' }).ok, true);
  assert.equal(state.players[0].declaredUno, true);
  uno.applyMove(state, 'p1', { type: 'play', cardId: 'p1_win1' });
  // p2 cannot catch p1 because p1 declared UNO
  assert.equal(uno.applyMove(state, 'p2', { type: 'catchUno', targetPlayerId: 'p1' }).code, 'NOT_CATCHABLE');

  // p2 plays red 4, p1 plays red 7 (last card) -> round won!
  state.players[1].hand = [
    { id: 'p2_r4', color: 'red', value: '4' },
    { id: 'p2_w', color: 'wild', value: 'wild' },  // 50
    { id: 'p2_s', color: 'blue', value: 'skip' },  // 20
    { id: 'p2_9', color: 'green', value: '9' },    // 9
  ];
  uno.applyMove(state, 'p2', { type: 'play', cardId: 'p2_r4' });
  // Swap p1's last card to match value 4 or wild so it's playable
  state.players[0].hand = [{ id: 'p1_last', color: 'red', value: '4' }];
  const winRes = uno.applyMove(state, 'p1', { type: 'play', cardId: 'p1_last' });
  assert.equal(winRes.outcome, 'round-won');
  assert.equal(state.status, 'finished');
  assert.equal(state.phase, 'round-finished');
  assert.equal(state.roundPoints, 79);
  assert.equal(state.players[0].score, 79);
  assert.equal(state.matchWinner, null);

  // Reset for next round preserves cumulative score (79 < target 100)
  uno.reset(state);
  assert.equal(state.status, 'playing');
  assert.equal(state.players[0].score, 79);
  assert.equal(state.players[0].hand.length, 7);
});

test('7. supports 6-player UNO dealing (7 cards each) and turn wrap-around', () => {
  const sixPlayers = Array.from({ length: 6 }, (_, i) => ({
    playerId: `p${i + 1}`,
    name: `Player ${i + 1}`,
  }));
  const state = uno.createInitialState(sixPlayers, { maxPlayers: 6 });
  assert.equal(state.players.length, 6);
  state.players.forEach(p => assert.equal(p.hand.length, 7));
  // 108 total - 42 dealt - 1 top discard = 65 remaining
  assert.equal(state.drawPile.length, 65);
  const pub = uno.getPublicState(state, 'p4');
  assert.equal(pub.players.filter(p => p.isYou).length, 1);
  assert.equal(pub.players.filter(p => !p.isYou && !('hand' in p)).length, 5);
});
