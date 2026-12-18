'use strict';

const { BOT_DIFFICULTY } = require('../../bots/bot.difficulty');
const { PHASES } = require('./quiz-battle.constants');

function getActionableBots({ gameState, bots }) {
  if (!gameState || gameState.status !== 'playing') return [];
  if (gameState.phase === PHASES.VOTING) {
    return bots.filter((b) => {
      const p = gameState.players.find((pl) => pl.playerId === b.playerId);
      return p && p.voteCategory === null;
    });
  }
  if (gameState.phase === PHASES.ANSWERING) {
    return bots.filter((b) => {
      const p = gameState.players.find((pl) => pl.playerId === b.playerId);
      return p && !p.hasAnswered;
    });
  }
  return [];
}

function getDelayMs({ bot, publicState, fastMode }) {
  if (fastMode) return 35;
  if (publicState?.phase === PHASES.VOTING) {
    return 600 + Math.random() * 1200;
  }
  if (bot.botDifficulty === BOT_DIFFICULTY.HARD) return 1400 + Math.random() * 2000;
  if (bot.botDifficulty === BOT_DIFFICULTY.MEDIUM) return 2200 + Math.random() * 3000;
  return 3400 + Math.random() * 3600;
}

function scoreOptionHeuristic(prompt, optionText) {
  const pLower = String(prompt || '').toLowerCase();
  const oLower = String(optionText || '').toLowerCase();
  let score = 0;

  // Token overlap heuristic between prompt and option
  const words = pLower.split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
  for (const w of words) {
    if (oLower.includes(w)) score += 2;
  }
  // Avoid extreme qualifiers slightly less likely in trivia
  if (/\b(never|always|none of the above)\b/.test(oLower)) score -= 1;
  return score;
}

function chooseAction({ publicState, difficulty }) {
  if (publicState.phase === PHASES.VOTING) {
    const cats = publicState.voteCategories || [];
    if (cats.length === 0) return null;
    return {
      type: 'vote',
      category: cats[Math.floor(Math.random() * cats.length)],
    };
  }

  if (publicState.phase !== PHASES.ANSWERING || !publicState.question) return null;
  const options = publicState.question.options || [];
  if (options.length !== 4) return null;

  // Never accesses correctOptionIndex (stripped from publicState during ANSWERING)
  if (difficulty === BOT_DIFFICULTY.EASY) {
    return { type: 'answer', optionIndex: Math.floor(Math.random() * 4) };
  }

  const qText = publicState.question.text || publicState.question.prompt || '';
  const scored = options.map((opt, idx) => ({
    idx,
    score: scoreOptionHeuristic(qText, opt) + (difficulty === BOT_DIFFICULTY.HARD ? Math.random() * 0.5 : Math.random() * 1.8),
  }));
  scored.sort((a, b) => b.score - a.score);
  return { type: 'answer', optionIndex: scored[0].idx };
}

module.exports = {
  gameId: 'quiz-battle',
  supported: true,
  supportsMultipleBots: true,
  getActionableBots,
  getDelayMs,
  chooseAction,
};
