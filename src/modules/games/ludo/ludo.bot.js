'use strict';

const { BOT_DIFFICULTY } = require('../../bots/bot.difficulty');
const { SAFE_INDICES } = require('./ludo.constants');
const { getGlobalTrackIndex } = require('./ludo.rules');

function getActionableBots({ gameState, bots }) {
  if (!gameState || gameState.status !== 'playing') return [];
  const current = gameState.players[gameState.turnIndex];
  if (!current) return [];
  return bots.filter((b) => b.playerId === current.playerId);
}

function chooseAction({ publicState, difficulty, bot }) {
  if (publicState.phase === 'ROLLING') {
    return { type: 'roll' };
  }

  if (publicState.phase !== 'SELECTING') return null;
  const validTokens = publicState.validTokens || [];
  if (validTokens.length === 0) return null;

  if (difficulty === BOT_DIFFICULTY.EASY || validTokens.length === 1) {
    return {
      type: 'move',
      tokenIndex: validTokens[Math.floor(Math.random() * validTokens.length)],
    };
  }

  const me = (publicState.players || []).find((p) => p.playerId === bot.playerId);
  const dice = publicState.dice ?? publicState.diceValue ?? 1;
  if (!me) return { type: 'move', tokenIndex: validTokens[0] };

  let bestToken = validTokens[0];
  let bestScore = -Infinity;

  for (const idx of validTokens) {
    const curStep = me.tokens[idx];
    const nextStep = curStep === -1 ? 0 : curStep + dice;
    let score = 0;

    if (nextStep === 56) score += 130;
    else if (nextStep >= 51) score += 75;
    else if (curStep === -1 && nextStep === 0) score += 70;

    if (nextStep >= 0 && nextStep <= 50) {
      const gPos = getGlobalTrackIndex(me.startOffset, nextStep);
      const isSafe = SAFE_INDICES.has(gPos);
      if (isSafe) score += 45;

      for (const opp of publicState.players || []) {
        if (opp.playerId === bot.playerId) continue;
        let oppAtPos = 0;
        for (const oStep of opp.tokens || []) {
          if (oStep >= 0 && oStep <= 50 && getGlobalTrackIndex(opp.startOffset, oStep) === gPos) {
            oppAtPos += 1;
          }
        }
        if (oppAtPos === 1 && !isSafe) {
          score += 105;
        }
      }
    }

    if (difficulty === BOT_DIFFICULTY.HARD) {
      score += nextStep * 0.6;
      if (curStep >= 0 && curStep <= 50) {
        const curG = getGlobalTrackIndex(me.startOffset, curStep);
        if (SAFE_INDICES.has(curG)) score -= 12;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestToken = idx;
    }
  }

  return { type: 'move', tokenIndex: bestToken };
}

module.exports = {
  gameId: 'ludo',
  supported: true,
  supportsMultipleBots: true,
  getActionableBots,
  chooseAction,
};
