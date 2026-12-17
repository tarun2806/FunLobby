const metadata = require('./word-duel.metadata');
const { MIN_PLAYERS, MAX_PLAYERS } = require('./word-duel.constants');
const { createInitialState, reset } = require('./word-duel.state');
const { generateBoard, validatePathAndWord, calculateWordScore } = require('./word-duel.rules');
const { isPlainObject } = require('../../../core/validation/payloads');

function validateConfiguration(config = {}) {
  if (config !== undefined && !isPlainObject(config)) {
    return { ok: false, code: 'INVALID_CONFIG', message: 'Invalid game configuration.' };
  }
  const maxPlayers = config?.maxPlayers !== undefined ? config.maxPlayers : MAX_PLAYERS;
  if (!Number.isInteger(maxPlayers) || maxPlayers < MIN_PLAYERS || maxPlayers > MAX_PLAYERS) {
    return { ok: false, code: 'INVALID_CONFIG', message: `Word Duel supports ${MIN_PLAYERS} to ${MAX_PLAYERS} players.` };
  }
  const normalized = { maxPlayers };
  if (config?.maxRounds !== undefined) {
    if (!Number.isInteger(config.maxRounds) || config.maxRounds < 1 || config.maxRounds > 10) {
      return { ok: false, code: 'INVALID_CONFIG', message: 'maxRounds must be between 1 and 10.' };
    }
    normalized.maxRounds = config.maxRounds;
  }
  if (config?.roundDurationMs !== undefined) {
    if (!Number.isInteger(config.roundDurationMs) || config.roundDurationMs < 50 || config.roundDurationMs > 300000) {
      return { ok: false, code: 'INVALID_CONFIG', message: 'Invalid roundDurationMs.' };
    }
    normalized.roundDurationMs = config.roundDurationMs;
  }
  if (config?.revealDurationMs !== undefined) {
    if (!Number.isInteger(config.revealDurationMs) || config.revealDurationMs < 20 || config.revealDurationMs > 60000) {
      return { ok: false, code: 'INVALID_CONFIG', message: 'Invalid revealDurationMs.' };
    }
    normalized.revealDurationMs = config.revealDurationMs;
  }
  return { ok: true, config: normalized };
}

function validateMove(state, playerId, move) {
  if (!state || state.status !== 'playing' || state.phase !== 'active-round') {
    return { ok: false, code: 'ROUND_INACTIVE', message: 'Round is not accepting words right now.' };
  }
  if (!isPlainObject(move)) {
    return { ok: false, code: 'INVALID_MOVE', message: 'Invalid word submission.' };
  }
  const player = state.players.find(p => p.playerId === playerId);
  if (!player) {
    return { ok: false, code: 'UNAUTHORIZED', message: 'You are not a player in this game.' };
  }

  const check = validatePathAndWord(state.board, move.path);
  if (!check.ok) return check;

  if (player.roundWords[check.word]) {
    return { ok: false, code: 'ALREADY_FOUND', message: `"${check.word}" already found.` };
  }

  return { ok: true, word: check.word, path: move.path, player };
}

function applyMove(state, playerId, move) {
  const check = validateMove(state, playerId, move);
  if (!check.ok) return check;

  const { word, path, player } = check;
  const score = calculateWordScore(state.board, path);
  player.roundWords[word] = { path: [...path], score };
  state.version += 1;

  return {
    ok: true,
    outcome: 'continue',
    state,
    lastMove: { playerId, playerName: player.name, word, score },
  };
}

function resolveRound(state) {
  if (!state || state.phase !== 'active-round') return state;

  const wordCounts = new Map();
  state.players.forEach((p) => {
    Object.keys(p.roundWords).forEach((w) => {
      wordCounts.set(w, (wordCounts.get(w) || 0) + 1);
    });
  });

  const results = state.players.map((p) => {
    let roundPoints = 0;
    const words = [];
    Object.entries(p.roundWords).forEach(([word, data]) => {
      const isDuplicate = wordCounts.get(word) > 1;
      const awarded = isDuplicate ? 0 : data.score;
      roundPoints += awarded;
      if (!isDuplicate) {
        p.uniqueWordCount += 1;
        if (word.length > p.longestWordLength) p.longestWordLength = word.length;
      }
      words.push({ word, points: data.score, awarded, isDuplicate });
    });
    p.totalScore += roundPoints;
    return {
      playerId: p.playerId,
      name: p.name,
      roundPoints,
      totalScore: p.totalScore,
      words,
    };
  });

  state.roundResults = results;
  state.version += 1;

  if (state.round >= state.maxRounds) {
    const standings = [...state.players].sort((a, b) => {
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
      if (b.uniqueWordCount !== a.uniqueWordCount) return b.uniqueWordCount - a.uniqueWordCount;
      return b.longestWordLength - a.longestWordLength;
    });
    const winner = standings[0];
    state.status = 'finished';
    state.phase = 'game-over';
    state.winner = winner.playerId;
    state.winnerPlayerId = winner.playerId;
    state.winnerName = winner.name;
  } else {
    state.phase = 'round-results';
  }

  return state;
}

function startNextRound(state) {
  if (!state || state.status === 'finished') return state;
  state.round += 1;
  state.phase = 'active-round';
  state.board = generateBoard();
  state.roundResults = null;
  state.roundEndsAt = Date.now() + state.roundDurationMs;
  state.players.forEach((p) => {
    p.roundWords = {};
  });
  state.version += 1;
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
  return {
    gameId: 'word-duel',
    status: state.status,
    phase: state.phase,
    round: state.round,
    maxRounds: state.maxRounds,
    timeLeftMs: Math.max(0, (state.roundEndsAt || now) - now),
    board: state.board.map(t => ({ ...t })),
    players: state.players.map(p => ({
      playerId: p.playerId,
      name: p.name,
      isYou: p.playerId === playerId,
      totalScore: p.totalScore,
      wordCount: Object.keys(p.roundWords).length,
      uniqueWordCount: p.uniqueWordCount,
      longestWordLength: p.longestWordLength,
      foundWords: p.playerId === playerId
        ? Object.entries(p.roundWords).map(([word, d]) => ({ word, score: d.score }))
        : undefined,
    })),
    roundResults: state.roundResults,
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
  resolveRound,
  startNextRound,
  getGameStatus,
  getResult,
  getPublicState,
  reset,
};
