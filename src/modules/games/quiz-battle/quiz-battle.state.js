const {
  STANDARD_ROUNDS,
  PHASES,
  VOTING_DURATION_MS,
  ROUND_INTRO_DURATION_MS,
  READING_DURATION_MS,
  ANSWERING_DURATION_MS,
  RESULTS_DURATION_MS,
} = require('./quiz-battle.constants');
const { pickVotingCategories } = require('./quiz-battle.questions');

function normalizePlayers(players) {
  if (!Array.isArray(players) || players.length < 2) {
    throw new Error('Quiz Battle requires at least 2 players.');
  }
  return players.map((p, index) => ({
    playerId: p.playerId || p.id,
    name: p.name || `Player ${index + 1}`,
    avatarId: (index % 8) + 1,
    score: 0,
    streak: 0,
    longestStreak: 0,
    correctCount: 0,
    cumulativeResponseMs: 0,
    hasAnswered: false,
    selectedOption: null,
    responseTimeMs: null,
    lastRoundDelta: 0,
    lastAnswerCorrect: null,
    voteCategory: null,
  }));
}

function createInitialState(players, config = {}) {
  const totalRounds = Number.isInteger(config.totalRounds) ? config.totalRounds : STANDARD_ROUNDS;
  const durations = {
    votingMs: Number.isInteger(config.votingDurationMs) ? config.votingDurationMs : VOTING_DURATION_MS,
    introMs: Number.isInteger(config.introDurationMs) ? config.introDurationMs : ROUND_INTRO_DURATION_MS,
    readingMs: Number.isInteger(config.readingDurationMs) ? config.readingDurationMs : READING_DURATION_MS,
    answeringMs: Number.isInteger(config.answeringDurationMs) ? config.answeringDurationMs : ANSWERING_DURATION_MS,
    resultsMs: Number.isInteger(config.resultsDurationMs) ? config.resultsDurationMs : RESULTS_DURATION_MS,
  };
  const now = Date.now();
  const voteCategories = pickVotingCategories();

  return {
    gameId: 'quiz-battle',
    status: 'playing',
    phase: PHASES.VOTING,
    round: 0,
    totalRounds,
    durations,
    voteCategories,
    selectedCategory: null,
    questions: [],
    currentQuestion: null,
    questionUnlockedAt: null,
    stateEndsAt: now + durations.votingMs,
    players: normalizePlayers(players),
    standings: null,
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
    totalRounds: state.totalRounds,
    votingDurationMs: state.durations?.votingMs,
    introDurationMs: state.durations?.introMs,
    readingDurationMs: state.durations?.readingMs,
    answeringDurationMs: state.durations?.answeringMs,
    resultsDurationMs: state.durations?.resultsMs,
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
