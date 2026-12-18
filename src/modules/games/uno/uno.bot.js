'use strict';

const { BOT_DIFFICULTY } = require('../../bots/bot.difficulty');
const { isWild } = require('./uno.card-validator');

const WILD_COLORS = ['red', 'blue', 'green', 'yellow'];

const CARD_POINTS = {
  wild: 50,
  wild_draw4: 50,
  skip: 20,
  reverse: 20,
  draw2: 20,
};

function cardValue(card) {
  if (CARD_POINTS[card.value]) return CARD_POINTS[card.value];
  const n = Number(card.value);
  return Number.isFinite(n) ? n : 10;
}

function pickBestWildColor(hand) {
  const counts = { red: 0, blue: 0, green: 0, yellow: 0 };
  for (const c of hand) {
    if (counts[c.color] !== undefined) counts[c.color] += 1;
  }
  let best = 'red';
  let bestCount = -1;
  for (const color of WILD_COLORS) {
    if (counts[color] > bestCount) {
      bestCount = counts[color];
      best = color;
    }
  }
  return best;
}

function getActionableBots({ gameState, bots }) {
  if (!gameState || gameState.status !== 'playing' || gameState.phase !== 'playing') return [];
  const current = gameState.players[gameState.currentPlayerIndex];
  if (!current) return [];
  return bots.filter((b) => b.playerId === current.playerId);
}

function chooseAction({ publicState, difficulty, bot }) {
  const mePublic = (publicState.players || []).find((p) => p.playerId === bot.playerId || p.isYou);
  const hand = mePublic?.hand || [];
  if (hand.length === 0) return null;

  const playableSet = new Set(publicState.playableCardIds || []);

  // Handle drawn-card-pending state
  if (publicState.canPassDrawn && publicState.drawnCardId) {
    const drawn = hand.find((c) => c.id === publicState.drawnCardId);
    if (drawn && playableSet.has(drawn.id)) {
      return {
        type: 'play',
        cardId: drawn.id,
        ...(isWild(drawn) ? { color: pickBestWildColor(hand) } : {}),
        expectedVersion: publicState.version,
      };
    }
    return { type: 'pass', expectedVersion: publicState.version };
  }

  const playable = hand.filter((c) => playableSet.has(c.id));

  if (
    playable.length > 0 &&
    hand.length === 2 &&
    publicState.canDeclareUno &&
    difficulty !== BOT_DIFFICULTY.EASY
  ) {
    return { type: 'declareUno', expectedVersion: publicState.version };
  }

  if (playable.length === 0) {
    return { type: 'draw', expectedVersion: publicState.version };
  }

  let chosen = playable[0];
  if (difficulty === BOT_DIFFICULTY.EASY) {
    chosen = playable[Math.floor(Math.random() * playable.length)];
  } else {
    const others = (publicState.players || []).filter((p) => p.playerId !== bot.playerId);
    const minOppCards = others.length ? Math.min(...others.map((p) => p.cardCount ?? 7)) : 7;

    const scored = playable.map((card) => {
      let score = cardValue(card);
      if (isWild(card) && difficulty === BOT_DIFFICULTY.HARD) {
        score -= 22;
      }
      if (minOppCards <= 2 && (card.value === 'draw2' || card.value === 'skip' || card.value === 'wild_draw4')) {
        score += 45;
      }
      return { card, score };
    });
    scored.sort((a, b) => b.score - a.score);
    chosen = scored[0].card;
  }

  return {
    type: 'play',
    cardId: chosen.id,
    ...(isWild(chosen) ? { color: pickBestWildColor(hand) } : {}),
    expectedVersion: publicState.version,
  };
}

module.exports = {
  gameId: 'uno',
  supported: true,
  supportsMultipleBots: true,
  getActionableBots,
  chooseAction,
};
