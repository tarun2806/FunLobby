const metadata = require('./draw-guess.metadata');
const { MIN_PLAYERS, MAX_PLAYERS, DEFAULT_MAX_ROUNDS, PHASES } = require('./draw-guess.constants');
const { createInitialState, reset } = require('./draw-guess.state');
const {
  levenshtein,
  getMaskedWord,
  pickWordChoices,
  revealOneHintLetter,
  calculateGuesserScore,
  calculateDrawerScore,
} = require('./draw-guess.rules');
const { isPlainObject } = require('../../../core/validation/payloads');

function validateConfiguration(config = {}) {
  if (config !== undefined && !isPlainObject(config)) {
    return { ok: false, code: 'INVALID_CONFIG', message: 'Invalid game configuration.' };
  }
  const maxPlayers = config?.maxPlayers !== undefined ? config.maxPlayers : MAX_PLAYERS;
  if (!Number.isInteger(maxPlayers) || maxPlayers < MIN_PLAYERS || maxPlayers > MAX_PLAYERS) {
    return { ok: false, code: 'INVALID_CONFIG', message: `Draw & Guess supports ${MIN_PLAYERS} to ${MAX_PLAYERS} players.` };
  }
  const maxRounds = config?.maxRounds !== undefined ? config.maxRounds : DEFAULT_MAX_ROUNDS;
  if (!Number.isInteger(maxRounds) || maxRounds < 1 || maxRounds > 8) {
    return { ok: false, code: 'INVALID_CONFIG', message: 'maxRounds must be between 1 and 8.' };
  }
  const normalized = { maxPlayers, maxRounds };
  for (const key of ['selectDurationMs', 'drawDurationMs', 'summaryDurationMs']) {
    if (config?.[key] !== undefined) {
      if (!Number.isInteger(config[key]) || config[key] < 20 || config[key] > 180_000) {
        return { ok: false, code: 'INVALID_CONFIG', message: `Invalid ${key}.` };
      }
      normalized[key] = config[key];
    }
  }
  if (Array.isArray(config?.customWords)) {
    normalized.customWords = config.customWords
      .map(w => String(w || '').trim())
      .filter(w => w.length >= 3 && w.length <= 24)
      .slice(0, 50);
  }
  return { ok: true, config: normalized };
}

function pushFeed(state, entry) {
  state.feed.push(entry);
  if (state.feed.length > 40) state.feed.shift();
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

  if (move.type === 'select-word') {
    if (state.phase !== PHASES.SELECTING_WORD) {
      return { ok: false, code: 'PHASE_MISMATCH', message: 'Not selecting a word right now.' };
    }
    if (playerId !== state.drawerId) {
      return { ok: false, code: 'NOT_DRAWER', message: 'Only the current drawer can select the word.' };
    }
    const word = typeof move.word === 'string' ? move.word.trim().toUpperCase() : '';
    if (!state.wordChoices.includes(word)) {
      return { ok: false, code: 'INVALID_WORD', message: 'Choose one of the offered words.' };
    }
    return { ok: true, action: 'select-word', word, player };
  }

  if (move.type === 'canvas') {
    if (state.phase !== PHASES.DRAWING) {
      return { ok: false, code: 'PHASE_MISMATCH', message: 'Canvas is only active during DRAWING phase.' };
    }
    if (playerId !== state.drawerId) {
      return { ok: false, code: 'NOT_DRAWER', message: 'Only the drawer can draw.' };
    }
    if (!isPlainObject(move.cmd) || !['STROKE', 'CLEAR', 'UNDO'].includes(move.cmd.type)) {
      return { ok: false, code: 'INVALID_CANVAS_CMD', message: 'Invalid canvas command.' };
    }
    return { ok: true, action: 'canvas', cmd: move.cmd, player };
  }

  if (move.type === 'guess') {
    if (state.phase !== PHASES.DRAWING) {
      return { ok: false, code: 'PHASE_MISMATCH', message: 'Guessing is closed right now.' };
    }
    if (playerId === state.drawerId) {
      return { ok: false, code: 'DRAWER_CANNOT_GUESS', message: 'The drawer cannot guess.' };
    }
    if (player.hasGuessed) {
      return { ok: false, code: 'ALREADY_GUESSED', message: 'You already guessed the word.' };
    }
    const text = typeof move.text === 'string' ? move.text.trim().slice(0, 64) : '';
    if (!text) {
      return { ok: false, code: 'EMPTY_GUESS', message: 'Enter a guess.' };
    }
    return { ok: true, action: 'guess', text, player };
  }

  return { ok: false, code: 'INVALID_MOVE', message: 'Unknown Draw & Guess action.' };
}

function startDrawingPhase(state, chosenWord) {
  const now = Date.now();
  state.secretWord = chosenWord;
  state.wordChoices = [];
  state.revealedIndices = [];
  state.hintsGiven = 0;
  state.canvasHistory = [];
  state.closeGuessFor = {};
  state.phase = PHASES.DRAWING;
  state.stateEndsAt = now + state.durations.drawMs;
  pushFeed(state, { type: 'SYSTEM', text: `Drawing started! Word length: ${chosenWord.length} letters.` });
  state.version += 1;
}

function enterTurnSummary(state) {
  const now = Date.now();
  const guessers = state.players.filter(p => p.playerId !== state.drawerId);
  const correctCount = guessers.filter(p => p.hasGuessed).length;
  const drawer = state.players.find(p => p.playerId === state.drawerId);
  if (drawer) {
    const drawerPts = calculateDrawerScore(correctCount, guessers.length);
    drawer.score += drawerPts;
    drawer.lastDelta = drawerPts;
  }
  state.phase = PHASES.TURN_SUMMARY;
  state.stateEndsAt = now + state.durations.summaryMs;
  pushFeed(state, { type: 'REVEAL', text: `The word was ${state.secretWord}!` });
  state.version += 1;
}

function applyMove(state, playerId, move) {
  const check = validateMove(state, playerId, move);
  if (!check.ok) return check;

  const { action, player } = check;

  if (action === 'select-word') {
    startDrawingPhase(state, check.word);
    return { ok: true, outcome: 'continue', state, phaseChanged: true };
  }

  if (action === 'canvas') {
    const { cmd } = check;
    if (cmd.type === 'CLEAR') {
      state.canvasHistory = [];
    } else if (cmd.type === 'UNDO') {
      state.canvasHistory.pop();
    } else {
      const sanitized = {
        type: 'STROKE',
        color: typeof cmd.color === 'string' ? cmd.color.slice(0, 16) : '#111827',
        size: Number.isFinite(cmd.size) ? Math.max(2, Math.min(32, cmd.size)) : 6,
        points: Array.isArray(cmd.points)
          ? cmd.points.slice(0, 500).map(pt => [
            Math.max(0, Math.min(1, Number(pt[0]) || 0)),
            Math.max(0, Math.min(1, Number(pt[1]) || 0)),
          ])
          : [],
      };
      state.canvasHistory.push(sanitized);
      if (state.canvasHistory.length > 300) state.canvasHistory.shift();
    }
    state.version += 1;
    return { ok: true, outcome: 'continue', state };
  }

  // action === 'guess'
  const upper = check.text.toUpperCase();
  if (upper === state.secretWord) {
    player.hasGuessed = true;
    const remainingMs = Math.max(0, (state.stateEndsAt || Date.now()) - Date.now());
    const earned = calculateGuesserScore(remainingMs, state.durations.drawMs);
    player.score += earned;
    player.lastDelta = earned;
    delete state.closeGuessFor[player.playerId];
    pushFeed(state, { type: 'CORRECT', text: `${player.name} guessed the word! (+${earned})` });

    const allGuessed = state.players
      .filter(p => p.playerId !== state.drawerId)
      .every(p => p.hasGuessed);

    if (allGuessed) {
      enterTurnSummary(state);
      return { ok: true, outcome: 'continue', state, phaseChanged: true };
    }
    state.version += 1;
    return { ok: true, outcome: 'continue', state };
  }

  if (state.secretWord.length >= 4 && levenshtein(upper, state.secretWord) === 1) {
    state.closeGuessFor[player.playerId] = `"${check.text}" is very close!`;
  } else {
    delete state.closeGuessFor[player.playerId];
  }
  pushFeed(state, { type: 'MESSAGE', sender: player.name, text: check.text });
  state.version += 1;
  return { ok: true, outcome: 'continue', state };
}

function advancePhase(state) {
  if (!state || state.status === 'finished') return state;
  const now = Date.now();

  if (state.phase === PHASES.SELECTING_WORD) {
    const autoWord = state.wordChoices[1] || state.wordChoices[0] || 'APPLE';
    startDrawingPhase(state, autoWord);
    return state;
  }

  if (state.phase === PHASES.DRAWING) {
    enterTurnSummary(state);
    return state;
  }

  if (state.phase === PHASES.TURN_SUMMARY) {
    state.drawerIndex += 1;
    if (state.drawerIndex >= state.players.length) {
      state.drawerIndex = 0;
      state.round += 1;
    }

    if (state.round > state.maxRounds) {
      const sorted = [...state.players].sort((a, b) => b.score - a.score);
      const winner = sorted[0];
      state.status = 'finished';
      state.phase = PHASES.GAME_OVER;
      state.stateEndsAt = now;
      state.winner = winner.playerId;
      state.winnerPlayerId = winner.playerId;
      state.winnerName = winner.name;
      state.version += 1;
      return state;
    }

    state.players.forEach((p) => {
      p.hasGuessed = false;
      p.lastDelta = 0;
    });
    state.drawerId = state.players[state.drawerIndex].playerId;
    state.secretWord = '';
    state.wordChoices = pickWordChoices(state.customWords);
    state.revealedIndices = [];
    state.hintsGiven = 0;
    state.canvasHistory = [];
    state.closeGuessFor = {};
    state.phase = PHASES.SELECTING_WORD;
    state.stateEndsAt = now + state.durations.selectMs;
    pushFeed(state, { type: 'SYSTEM', text: `${state.players[state.drawerIndex].name} is choosing a word...` });
    state.version += 1;
    return state;
  }

  return state;
}

function maybeTriggerProgressiveHint(state) {
  if (!state || state.phase !== PHASES.DRAWING) return false;
  const remaining = Math.max(0, (state.stateEndsAt || Date.now()) - Date.now());
  const half = state.durations.drawMs * 0.5;
  const quarter = state.durations.drawMs * 0.25;
  let changed = false;
  if (state.hintsGiven === 0 && remaining <= half) {
    if (revealOneHintLetter(state.secretWord, state.revealedIndices)) changed = true;
    state.hintsGiven = 1;
  } else if (state.hintsGiven === 1 && remaining <= quarter) {
    if (revealOneHintLetter(state.secretWord, state.revealedIndices)) changed = true;
    state.hintsGiven = 2;
  }
  if (changed) state.version += 1;
  return changed;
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
  const isDrawer = playerId === state.drawerId;
  const showWord = isDrawer || state.phase === PHASES.TURN_SUMMARY || state.phase === PHASES.GAME_OVER;

  return {
    gameId: 'draw-guess',
    status: state.status,
    phase: state.phase,
    round: state.round,
    maxRounds: state.maxRounds,
    drawerId: state.drawerId,
    isDrawer,
    timeLeftMs: Math.max(0, (state.stateEndsAt || now) - now),
    wordDisplay: showWord ? state.secretWord : getMaskedWord(state.secretWord, state.revealedIndices),
    wordChoices: (isDrawer && state.phase === PHASES.SELECTING_WORD) ? [...state.wordChoices] : [],
    canvasHistory: state.canvasHistory,
    feed: state.feed,
    closeGuessToast: state.closeGuessFor?.[playerId] || null,
    players: [...state.players]
      .sort((a, b) => b.score - a.score)
      .map(p => ({
        playerId: p.playerId,
        name: p.name,
        score: p.score,
        hasGuessed: p.hasGuessed,
        lastDelta: p.lastDelta,
        isDrawer: p.playerId === state.drawerId,
        isYou: p.playerId === playerId,
      })),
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
  maybeTriggerProgressiveHint,
  getGameStatus,
  getResult,
  getPublicState,
  reset,
};
