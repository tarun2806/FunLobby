const metadata = require('./quiz-battle.metadata');
const {
  MIN_PLAYERS,
  MAX_PLAYERS,
  STANDARD_ROUNDS,
  EXTENDED_ROUNDS,
  PHASES,
  GRACE_BUFFER_MS,
} = require('./quiz-battle.constants');
const { createInitialState, reset } = require('./quiz-battle.state');
const { selectQuestionsForMatch } = require('./quiz-battle.questions');
const { getRoundMultiplier, calculateRoundScore, sortStandings } = require('./quiz-battle.rules');
const { isPlainObject } = require('../../../core/validation/payloads');

function validateConfiguration(config = {}) {
  if (config !== undefined && !isPlainObject(config)) {
    return { ok: false, code: 'INVALID_CONFIG', message: 'Invalid game configuration.' };
  }
  const maxPlayers = config?.maxPlayers !== undefined ? config.maxPlayers : MAX_PLAYERS;
  if (!Number.isInteger(maxPlayers) || maxPlayers < MIN_PLAYERS || maxPlayers > MAX_PLAYERS) {
    return { ok: false, code: 'INVALID_CONFIG', message: `Quiz Battle supports ${MIN_PLAYERS} to ${MAX_PLAYERS} players.` };
  }
  const totalRounds = config?.totalRounds !== undefined ? config.totalRounds : STANDARD_ROUNDS;
  if (!Number.isInteger(totalRounds) || (totalRounds !== STANDARD_ROUNDS && totalRounds !== EXTENDED_ROUNDS)) {
    return { ok: false, code: 'INVALID_CONFIG', message: `Quiz Battle supports ${STANDARD_ROUNDS} or ${EXTENDED_ROUNDS} rounds.` };
  }
  const normalized = { maxPlayers, totalRounds };
  for (const key of ['votingDurationMs', 'introDurationMs', 'readingDurationMs', 'answeringDurationMs', 'resultsDurationMs']) {
    if (config?.[key] !== undefined) {
      if (!Number.isInteger(config[key]) || config[key] < 20 || config[key] > 120_000) {
        return { ok: false, code: 'INVALID_CONFIG', message: `Invalid ${key}.` };
      }
      normalized[key] = config[key];
    }
  }
  return { ok: true, config: normalized };
}

function validateMove(state, playerId, move) {
  if (!state || state.status !== 'playing') {
    return { ok: false, code: 'GAME_FINISHED', message: 'Match has already finished.' };
  }
  if (!isPlainObject(move)) {
    return { ok: false, code: 'INVALID_MOVE', message: 'Invalid action payload.' };
  }
  const player = state.players.find(p => p.playerId === playerId);
  if (!player) {
    return { ok: false, code: 'UNAUTHORIZED', message: 'You are not a player in this match.' };
  }

  if (move.type === 'vote') {
    if (state.phase !== PHASES.VOTING) {
      return { ok: false, code: 'PHASE_MISMATCH', message: 'Category voting is closed.' };
    }
    if (typeof move.category !== 'string' || !state.voteCategories.includes(move.category)) {
      return { ok: false, code: 'INVALID_CATEGORY', message: 'Select one of the offered categories.' };
    }
    return { ok: true, action: 'vote', category: move.category, player };
  }

  if (move.type === 'answer') {
    if (state.phase !== PHASES.ANSWERING) {
      return { ok: false, code: 'ANSWERING_LOCKED', message: 'Answers are currently locked.' };
    }
    const now = Date.now();
    if (now > (state.stateEndsAt + GRACE_BUFFER_MS)) {
      return { ok: false, code: 'TIME_EXPIRED', message: 'Time expired for this round.' };
    }
    if (player.hasAnswered) {
      return { ok: false, code: 'ALREADY_ANSWERED', message: 'Answer already locked in for this round.' };
    }
    if (!Number.isInteger(move.optionIndex) || move.optionIndex < 0 || move.optionIndex > 3) {
      return { ok: false, code: 'INVALID_OPTION', message: 'Invalid answer option.' };
    }
    return { ok: true, action: 'answer', optionIndex: move.optionIndex, player, now };
  }

  return { ok: false, code: 'INVALID_MOVE', message: 'Unknown Quiz Battle action.' };
}

function applyMove(state, playerId, move) {
  const check = validateMove(state, playerId, move);
  if (!check.ok) return check;

  const { player, action } = check;
  if (action === 'vote') {
    player.voteCategory = check.category;
    state.version += 1;
    const allVoted = state.players.every(p => p.voteCategory !== null);
    return { ok: true, outcome: 'continue', state, allVoted };
  }

  player.hasAnswered = true;
  player.selectedOption = check.optionIndex;
  player.responseTimeMs = Math.max(0, check.now - (state.questionUnlockedAt || check.now));
  state.version += 1;

  const allAnswered = state.players.every(p => p.hasAnswered);
  return { ok: true, outcome: 'continue', state, allAnswered };
}

function resolveWinningCategory(state) {
  const counts = new Map();
  state.voteCategories.forEach(c => counts.set(c, 0));
  state.players.forEach((p) => {
    if (p.voteCategory && counts.has(p.voteCategory)) {
      counts.set(p.voteCategory, counts.get(p.voteCategory) + 1);
    }
  });
  let maxVotes = -1;
  let leaders = [];
  for (const [cat, count] of counts.entries()) {
    if (count > maxVotes) {
      maxVotes = count;
      leaders = [cat];
    } else if (count === maxVotes) {
      leaders.push(cat);
    }
  }
  return leaders[Math.floor(Math.random() * leaders.length)];
}

function resolveRoundScores(state) {
  const q = state.currentQuestion;
  const durationMs = state.durations.answeringMs;

  state.players.forEach((p) => {
    const isCorrect = p.hasAnswered && p.selectedOption === q.correctOptionIndex;
    if (isCorrect) {
      p.streak += 1;
      if (p.streak > p.longestStreak) p.longestStreak = p.streak;
      p.correctCount += 1;
      p.cumulativeResponseMs += (p.responseTimeMs || 0);
      const remainingMs = Math.max(0, durationMs - (p.responseTimeMs || 0));
      const pts = calculateRoundScore({
        isCorrect: true,
        remainingMs,
        answeringDurationMs: durationMs,
        streakAfterAnswer: p.streak,
        round: state.round,
        totalRounds: state.totalRounds,
      });
      p.score += pts;
      p.lastRoundDelta = pts;
      p.lastAnswerCorrect = true;
    } else {
      p.streak = 0;
      p.lastRoundDelta = 0;
      p.lastAnswerCorrect = false;
    }
  });
}

function advancePhase(state) {
  if (!state || state.status === 'finished') return state;
  const now = Date.now();

  if (state.phase === PHASES.VOTING) {
    state.selectedCategory = resolveWinningCategory(state);
    state.questions = selectQuestionsForMatch(state.selectedCategory, state.totalRounds);
    state.round = 1;
    state.currentQuestion = state.questions[0];
    state.phase = PHASES.ROUND_INTRO;
    state.stateEndsAt = now + state.durations.introMs;
    state.version += 1;
    return state;
  }

  if (state.phase === PHASES.ROUND_INTRO) {
    state.phase = PHASES.READING;
    state.stateEndsAt = now + state.durations.readingMs;
    state.version += 1;
    return state;
  }

  if (state.phase === PHASES.READING) {
    state.phase = PHASES.ANSWERING;
    state.questionUnlockedAt = now;
    state.stateEndsAt = now + state.durations.answeringMs;
    state.version += 1;
    return state;
  }

  if (state.phase === PHASES.ANSWERING) {
    resolveRoundScores(state);
    state.phase = PHASES.RESULTS;
    state.stateEndsAt = now + state.durations.resultsMs;
    state.version += 1;
    return state;
  }

  if (state.phase === PHASES.RESULTS) {
    if (state.round < state.totalRounds) {
      state.round += 1;
      state.currentQuestion = state.questions[state.round - 1];
      state.players.forEach((p) => {
        p.hasAnswered = false;
        p.selectedOption = null;
        p.responseTimeMs = null;
        p.lastRoundDelta = 0;
        p.lastAnswerCorrect = null;
      });
      state.phase = PHASES.ROUND_INTRO;
      state.stateEndsAt = now + state.durations.introMs;
      state.version += 1;
      return state;
    }

    const standings = sortStandings(state.players).map((p, idx) => ({
      rank: idx + 1,
      playerId: p.playerId,
      name: p.name,
      avatarId: p.avatarId,
      score: p.score,
      correctCount: p.correctCount,
      longestStreak: p.longestStreak,
      accuracyPct: Math.round((p.correctCount / Math.max(1, state.totalRounds)) * 100),
      avgResponseMs: p.correctCount > 0 ? Math.round(p.cumulativeResponseMs / p.correctCount) : 0,
    }));
    const winner = standings[0];
    state.standings = standings;
    state.status = 'finished';
    state.phase = PHASES.PODIUM;
    state.stateEndsAt = now;
    state.winner = winner.playerId;
    state.winnerPlayerId = winner.playerId;
    state.winnerName = winner.name;
    state.version += 1;
    return state;
  }

  return state;
}

function getGameStatus(state) {
  return state ? state.status : 'unknown';
}

function getResult(state) {
  if (!state) return null;
  return {
    status: state.status,
    phase: state.phase,
    winner: state.winner || null,
    winnerPlayerId: state.winnerPlayerId || null,
    winnerName: state.winnerName || null,
  };
}

function getPublicState(state, playerId) {
  if (!state) return null;
  const now = Date.now();
  const showAnswer = state.phase === PHASES.RESULTS || state.phase === PHASES.PODIUM;
  const showQuestion = state.phase === PHASES.READING || state.phase === PHASES.ANSWERING || showAnswer;

  let question = null;
  if (showQuestion && state.currentQuestion) {
    question = {
      id: state.currentQuestion.id,
      category: state.currentQuestion.category,
      difficulty: state.currentQuestion.difficulty,
      text: state.currentQuestion.text,
      options: state.currentQuestion.options,
      ...(showAnswer ? {
        correctOptionIndex: state.currentQuestion.correctOptionIndex,
        explanation: state.currentQuestion.explanation,
      } : {}),
    };
  }

  const voteCounts = {};
  if (state.phase === PHASES.VOTING) {
    state.voteCategories.forEach((c) => { voteCounts[c] = 0; });
    state.players.forEach((p) => {
      if (p.voteCategory && voteCounts[p.voteCategory] !== undefined) {
        voteCounts[p.voteCategory] += 1;
      }
    });
  }

  return {
    gameId: 'quiz-battle',
    status: state.status,
    phase: state.phase,
    round: state.round,
    totalRounds: state.totalRounds,
    roundMultiplier: state.round > 0 ? getRoundMultiplier(state.round, state.totalRounds) : 1.0,
    stateEndsAt: state.stateEndsAt,
    timeLeftMs: Math.max(0, (state.stateEndsAt || now) - now),
    phaseDurationMs: state.phase === PHASES.ANSWERING ? state.durations.answeringMs : undefined,
    voteCategories: state.voteCategories,
    voteCounts,
    selectedCategory: state.selectedCategory,
    question,
    players: state.players.map(p => ({
      playerId: p.playerId,
      name: p.name,
      avatarId: p.avatarId,
      score: p.score,
      streak: p.streak,
      longestStreak: p.longestStreak,
      correctCount: p.correctCount,
      hasAnswered: p.hasAnswered,
      lastRoundDelta: p.lastRoundDelta,
      lastAnswerCorrect: showAnswer ? p.lastAnswerCorrect : null,
      selectedOption: (p.playerId === playerId || showAnswer) ? p.selectedOption : null,
      voteCategory: p.playerId === playerId ? p.voteCategory : null,
      isYou: p.playerId === playerId,
    })),
    standings: state.standings,
    version: state.version,
    ...getResult(state),
  };
}

module.exports = {
  id: metadata.id,
  metadata,
  validateConfiguration,
  createInitialState,
  validateMove,
  applyMove,
  advancePhase,
  getGameStatus,
  getResult,
  getPublicState,
  reset,
};
