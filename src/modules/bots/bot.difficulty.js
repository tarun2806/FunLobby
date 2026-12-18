'use strict';

const BOT_DIFFICULTY = Object.freeze({
  EASY: 'easy',
  MEDIUM: 'medium',
  HARD: 'hard',
});

const DIFFICULTY_LIST = Object.freeze([
  BOT_DIFFICULTY.EASY,
  BOT_DIFFICULTY.MEDIUM,
  BOT_DIFFICULTY.HARD,
]);

const DIFFICULTY_META = Object.freeze({
  [BOT_DIFFICULTY.EASY]: {
    id: BOT_DIFFICULTY.EASY,
    label: 'Easy',
    minDelayMs: 420,
    maxDelayMs: 820,
  },
  [BOT_DIFFICULTY.MEDIUM]: {
    id: BOT_DIFFICULTY.MEDIUM,
    label: 'Medium',
    minDelayMs: 480,
    maxDelayMs: 950,
  },
  [BOT_DIFFICULTY.HARD]: {
    id: BOT_DIFFICULTY.HARD,
    label: 'Hard',
    minDelayMs: 520,
    maxDelayMs: 1050,
  },
});

function isValidDifficulty(difficulty) {
  return DIFFICULTY_LIST.includes(difficulty);
}

function normalizeDifficulty(difficulty, fallback = BOT_DIFFICULTY.MEDIUM) {
  if (typeof difficulty !== 'string') return fallback;
  const norm = difficulty.trim().toLowerCase();
  return isValidDifficulty(norm) ? norm : fallback;
}

function getThinkDelayMs(difficulty, { fastMode = false } = {}) {
  if (fastMode) return 35;
  const meta = DIFFICULTY_META[normalizeDifficulty(difficulty)];
  return Math.round(meta.minDelayMs + Math.random() * (meta.maxDelayMs - meta.minDelayMs));
}

module.exports = {
  BOT_DIFFICULTY,
  DIFFICULTY_LIST,
  DIFFICULTY_META,
  isValidDifficulty,
  normalizeDifficulty,
  getThinkDelayMs,
};
