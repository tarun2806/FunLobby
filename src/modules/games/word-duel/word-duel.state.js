const {
  MAX_ROUNDS,
  ROUND_DURATION_MS,
  REVEAL_DURATION_MS,
} = require('./word-duel.constants');
const { generateBoard } = require('./word-duel.rules');

function normalizePlayers(players) {
  if (!Array.isArray(players) || players.length < 2) {
    throw new Error('Word Duel requires at least 2 players.');
  }
  return players.map((p, index) => ({
    playerId: p.playerId || p.id,
    name: p.name || `Player ${index + 1}`,
    totalScore: 0,
    uniqueWordCount: 0,
    longestWordLength: 0,
    roundWords: {}, // word -> { path, score }
  }));
}

function createInitialState(players, config = {}) {
  const maxRounds = Number.isInteger(config.maxRounds) ? config.maxRounds : MAX_ROUNDS;
  const roundDurationMs = Number.isInteger(config.roundDurationMs) ? config.roundDurationMs : ROUND_DURATION_MS;
  const revealDurationMs = Number.isInteger(config.revealDurationMs) ? config.revealDurationMs : REVEAL_DURATION_MS;
  const now = Date.now();

  return {
    gameId: 'word-duel',
    status: 'playing',
    phase: 'active-round',
    round: 1,
    maxRounds,
    roundDurationMs,
    revealDurationMs,
    roundEndsAt: now + roundDurationMs,
    board: generateBoard(),
    players: normalizePlayers(players),
    roundResults: null,
    winner: null,
    winnerPlayerId: null,
    winnerName: null,
    version: 0,
  };
}

function reset(state, players) {
  const nextPlayers = players ? normalizePlayers(players) : state.players.map(p => ({
    playerId: p.playerId,
    name: p.name,
  }));
  const fresh = createInitialState(nextPlayers, {
    maxRounds: state.maxRounds,
    roundDurationMs: state.roundDurationMs,
    revealDurationMs: state.revealDurationMs,
  });
  fresh.version = (state && Number.isInteger(state.version)) ? state.version + 1 : 0;
  Object.assign(state, fresh);
  return state;
}

module.exports = { createInitialState, normalizePlayers, reset };
