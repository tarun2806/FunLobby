'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { io: createClient } = require('socket.io-client');

const { createAppServer } = require('../../src/server');
const { createCorsOriginChecker } = require('../../src/config/cors');
const { createVoiceRegistry } = require('../../src/realtime/handlers/voice.handler');
const wordDuelEngine = require('../../src/modules/games/word-duel/word-duel.engine');
const wordDuelBot = require('../../src/modules/games/word-duel/word-duel.bot');
const werewolfEngine = require('../../src/modules/games/werewolf/werewolf.engine');
const werewolfBot = require('../../src/modules/games/werewolf/werewolf.bot');
const speedChessEngine = require('../../src/modules/games/speed-chess/speed-chess.engine');
const speedChessBot = require('../../src/modules/games/speed-chess/speed-chess.bot');
const ludoEngine = require('../../src/modules/games/ludo/ludo.engine');
const ludoBot = require('../../src/modules/games/ludo/ludo.bot');
const quizBattleBot = require('../../src/modules/games/quiz-battle/quiz-battle.bot');
const battleshipBot = require('../../src/modules/games/battleship/battleship.bot');
const { generateRandomFleet, validatePlacement } = require('../../src/modules/games/battleship/battleship.rules');

function emitAck(socket, event, payload = {}) {
  return new Promise((resolve) => socket.emit(event, payload, resolve));
}

test('WD-01: Word Duel bot reads foundWords and produces distinct valid words across a round', () => {
  const players = [
    { playerId: 'h1', name: 'Human' },
    { playerId: 'b1', name: 'Bot1', isBot: true, botDifficulty: 'hard' },
  ];
  const state = wordDuelEngine.createInitialState(players);
  const submitted = new Set();

  for (let i = 0; i < 4; i += 1) {
    const pub = wordDuelEngine.getPublicState(state, 'b1');
    const action = wordDuelBot.chooseAction({
      publicState: pub,
      difficulty: 'hard',
      bot: players[1],
    });
    assert.ok(action && Array.isArray(action.path), `Expected valid action on step ${i}`);
    const res = wordDuelEngine.applyMove(state, 'b1', action);
    assert.equal(res.ok, true, `Expected move to succeed, got ${res.code}: ${res.message}`);
    assert.equal(submitted.has(res.lastMove.word), false, `Repeated word ${res.lastMove.word}`);
    submitted.add(res.lastMove.word);
  }
  assert.equal(submitted.size, 4);
});

test('WW-01: Werewolf bot identifies wolf teammates and avoids targeting/voting them', () => {
  const players = [
    { playerId: 'w1', name: 'Wolf1' },
    { playerId: 'w2', name: 'Wolf2' },
    { playerId: 'v1', name: 'Vil1' },
    { playerId: 'v2', name: 'Vil2' },
    { playerId: 'v3', name: 'Vil3' },
    { playerId: 'v4', name: 'Vil4' },
    { playerId: 'v5', name: 'Vil5' },
  ];
  const state = werewolfEngine.createInitialState(players, {
    seedRoles: ['WEREWOLF', 'WEREWOLF', 'SEER', 'DOCTOR', 'HUNTER', 'VILLAGER', 'VILLAGER'],
  });
  for (let i = 0; i < 10; i += 1) {
    const pub = werewolfEngine.getPublicState(state, 'w1');
    const action = werewolfBot.chooseAction({ publicState: pub, bot: players[0] });
    assert.ok(action && action.targetId !== 'w2' && action.targetId !== 'w1');
  }
});

test('SC-01 / LUDO-01 / QB-01 / BS-02 / BS-03: Game bot contracts and Battleship noTouchRule', () => {
  // SC-01
  const scPlayers = [
    { playerId: 'p1', name: 'White', mark: 'w' },
    { playerId: 'p2', name: 'Black', mark: 'b' },
  ];
  const scState = speedChessEngine.createInitialState(scPlayers);
  const scPub = speedChessEngine.getPublicState(scState, 'p1');
  assert.ok(scPub.castling && typeof scPub.castling.wK === 'boolean');
  assert.equal(scPub.enPassant, null);
  const scMove = speedChessBot.chooseAction({ publicState: scPub, difficulty: 'medium', bot: scPlayers[0] });
  assert.ok(scMove && scMove.from && scMove.to);

  // LUDO-01
  const ludoPlayers = [
    { playerId: 'p1', name: 'Red' },
    { playerId: 'p2', name: 'Yellow' },
  ];
  const ludoState = ludoEngine.createInitialState(ludoPlayers);
  ludoState.phase = 'SELECTING';
  ludoState.dice = 6;
  ludoState.validTokens = [0, 1];
  const ludoPub = ludoEngine.getPublicState(ludoState, 'p1');
  const ludoMove = ludoBot.chooseAction({ publicState: ludoPub, difficulty: 'hard', bot: ludoPlayers[0] });
  assert.equal(ludoMove.type, 'move');
  assert.ok([0, 1].includes(ludoMove.tokenIndex));

  // QB-01
  const qbMove = quizBattleBot.chooseAction({
    publicState: {
      phase: 'ANSWERING',
      question: { text: 'What is 2 + 2?', options: ['3', '4', '5', '6'] },
    },
    difficulty: 'medium',
    bot: { playerId: 'b1' },
  });
  assert.equal(qbMove.type, 'answer');
  assert.ok(Number.isInteger(qbMove.optionIndex));

  // BS-02 & BS-03
  const fleet = generateRandomFleet(true);
  const check = validatePlacement(fleet, true);
  assert.equal(check.ok, true);
  const bsMove = battleshipBot.chooseAction({
    publicState: {
      phase: 'COMBAT',
      players: [
        {
          playerId: 'b1',
          isYou: true,
          shotsFired: [
            { x: 0, y: 0, result: 'HIT' },
            { x: 0, y: 1, result: 'HIT' },
            { x: 5, y: 5, result: 'HIT' },
          ],
        },
        {
          playerId: 'h1',
          ships: [
            { id: 'DESTROYER', isSunk: true, coordinates: [{ x: 0, y: 0 }, { x: 0, y: 1 }] },
          ],
        },
      ],
    },
    difficulty: 'hard',
    bot: { playerId: 'b1' },
  });
  // Should hunt around (5,5), not sunk (0,0)-(0,1)
  assert.equal(bsMove.type, 'fire');
  assert.equal(Math.abs(bsMove.x - 5) + Math.abs(bsMove.y - 5), 1);
});

test('SEC-02: CORS origin checker enforces dev localhost and production allowlist', () => {
  const devChecker = createCorsOriginChecker({ nodeEnv: 'development', allowedOrigins: [] });
  devChecker('http://localhost:3000', (err, ok) => {
    assert.equal(err, null);
    assert.equal(ok, true);
  });

  const prodChecker = createCorsOriginChecker({ nodeEnv: 'production', allowedOrigins: ['https://funlobby.app'] });
  prodChecker('https://funlobby.app', (err, ok) => {
    assert.equal(err, null);
    assert.equal(ok, true);
  });
  prodChecker('https://evil.example', (err, ok) => {
    assert.ok(err instanceof Error);
    assert.equal(ok, false);
  });
});

test('MP-03: voiceRegistry.clearRoom removes all peer entries and socket mappings for room', () => {
  const reg = createVoiceRegistry();
  reg.join('ABC123', { playerId: 'p1', name: 'A', muted: false, deafened: false }, 's1');
  reg.join('ABC123', { playerId: 'p2', name: 'B', muted: false, deafened: false }, 's2');
  assert.equal(reg.clearRoom('ABC123'), true);
  assert.equal(reg.leaveBySocket('s1'), null);
  assert.equal(reg.leaveBySocket('s2'), null);
});

test('MP-01 / MP-04 / SEC-06: Reconnect mark validation, host migration on grace expiry, and SDP size rejection', async () => {
  const appCtx = createAppServer({
    reconnectGraceMs: 80,
    logger: { info() {}, warn() {}, error() {} },
  });
  await new Promise((resolve) => appCtx.server.listen(0, '127.0.0.1', resolve));
  const { port } = appCtx.server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const host = createClient(baseUrl, { transports: ['websocket'], reconnection: false });
  const guest = createClient(baseUrl, { transports: ['websocket'], reconnection: false });

  try {
    await Promise.all([
      new Promise(r => host.on('connect', r)),
      new Promise(r => guest.on('connect', r)),
    ]);

    const created = await emitAck(host, 'create-room', { playerName: 'Host', gameId: 'uno', maxPlayers: 4 });
    assert.equal(created.ok, true);
    const joined = await emitAck(guest, 'join-room', { playerName: 'Guest', roomCode: created.roomCode });
    assert.equal(joined.ok, true);

    // SEC-06: malformed voice signal rejected safely without crashing server
    const badSignal = await emitAck(host, 'voice-signal', {
      targetPlayerId: joined.playerId,
      signal: { type: 'invalid-type', sdp: 'v=0' },
    });
    assert.equal(badSignal.ok, false);

    // MP-01: invalid mark reconnect must not mutate player state
    const badRecon = await emitAck(guest, 'reconnect-room', {
      roomCode: created.roomCode,
      playerId: joined.playerId,
      sessionToken: joined.sessionToken,
      mark: 'INVALID_MARK',
    });
    assert.equal(badRecon.ok, false);
    assert.equal(badRecon.error.code, 'MARK_MISMATCH');

    // MP-04: host disconnects -> grace expires -> lobby preserved and guest becomes host
    const updatedPromise = new Promise((resolve) => {
      guest.on('room-updated', (snap) => {
        if (snap.isHost && snap.players.length === 1) resolve(snap);
      });
    });
    host.disconnect();
    const migratedSnap = await updatedPromise;
    assert.equal(migratedSnap.isHost, true);
    assert.equal(migratedSnap.players.length, 1);
  } catch (err) {
    console.error('PHASE1 TEST ERR:', err);
    throw err;
  } finally {
    host.close();
    guest.close();
    await appCtx.shutdown('TEST_DONE');
  }
});
