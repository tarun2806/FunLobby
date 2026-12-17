const {
  DEFAULT_MAX_ROUNDS,
  DEFAULT_SELECT_DURATION_MS,
  DEFAULT_DRAW_DURATION_MS,
  DEFAULT_SUMMARY_DURATION_MS,
  PHASES,
} = require('./draw-guess.constants');
const { pickWordChoices } = require('./draw-guess.rules');

function normalizePlayers(players) {
  if (!Array.isArray(players) || players.length < 3) {
    throw new Error('Draw & Guess requires at least 3 players.');
  }
  return players.map((p, index) => ({
    playerId: p.playerId || p.id,
    name: p.name || `Player ${index + 1}`,
    score: 0,
    hasGuessed: false,
    lastDelta: 0,
  }));
}

function createInitialState(players, config = {}) {
  const normalized = normalizePlayers(players);
  const maxRounds = Number.isInteger(config.maxRounds) ? config.maxRounds : DEFAULT_MAX_ROUNDS;
  const durations = {
    selectMs: Number.isInteger(config.selectDurationMs) ? config.selectDurationMs : DEFAULT_SELECT_DURATION_MS,
    drawMs: Number.isInteger(config.drawDurationMs) ? config.drawDurationMs : DEFAULT_DRAW_DURATION_MS,
    summaryMs: Number.isInteger(config.summaryDurationMs) ? config.summaryDurationMs : DEFAULT_SUMMARY_DURATION_MS,
  };
  const customWords = Array.isArray(config.customWords) ? config.customWords : [];
  const now = Date.now();

  return {
    gameId: 'draw-guess',
    status: 'playing',
    phase: PHASES.SELECTING_WORD,
    round: 1,
    maxRounds,
    durations,
    customWords,
    drawerIndex: 0,
    drawerId: normalized[0].playerId,
    secretWord: '',
    wordChoices: pickWordChoices(customWords),
    revealedIndices: [],
    hintsGiven: 0,
    canvasHistory: [],
    feed: [{ type: 'SYSTEM', text: `${normalized[0].name} is choosing a word...` }],
    closeGuessFor: {}, // playerId -> message
    stateEndsAt: now + durations.selectMs,
    players: normalized,
    winner: null,
    winnerPlayerId: null,
    winnerName: null,
    version: 0,
  };
}

function reset(state, players) {
  const nextPlayers = players
    ? normalizePlayers(players)
    : state.players.map(p => ({ playerId: p.playerId, name: p.name }));
  const fresh = createInitialState(nextPlayers, {
    maxRounds: state.maxRounds,
    selectDurationMs: state.durations?.selectMs,
    drawDurationMs: state.durations?.drawMs,
    summaryDurationMs: state.durations?.summaryMs,
    customWords: state.customWords,
  });
  fresh.version = (state && Number.isInteger(state.version)) ? state.version + 1 : 0;
  Object.assign(state, fresh);
  return state;
}

module.exports = {
  normalizePlayers,
  createInitialState,
  reset,
};
