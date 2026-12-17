const { COLORS } = require('./uno.constants');

function isWild(card) {
  return Boolean(card && card.color === 'wild');
}

function hasMatchingColorCard(hand, currentColor) {
  return Array.isArray(hand) && hand.some(c => c.color === currentColor);
}

function topCard(state) {
  return state.discardPile[state.discardPile.length - 1] || null;
}

function canPlayCard(state, card, playerHand) {
  if (!card) return { ok: false, code: 'INVALID_CARD', message: 'Card not found.' };
  const top = topCard(state);
  if (!top) return { ok: false, code: 'INVALID_STATE', message: 'Discard pile is empty.' };

  if (state.drawnCardPending && state.drawnCardPending.cardId !== card.id) {
    return {
      ok: false,
      code: 'DRAWN_CARD_PENDING',
      message: 'Play the drawn card or pass your turn.',
    };
  }

  if (card.value === 'wild_draw4') {
    if (hasMatchingColorCard(playerHand, state.currentColor)) {
      return {
        ok: false,
        code: 'WILD_DRAW4_ILLEGAL',
        message: 'Wild Draw 4 can only be played when you have no cards matching the active color.',
      };
    }
    return { ok: true };
  }

  if (card.value === 'wild') {
    return { ok: true };
  }

  if (card.color === state.currentColor || card.value === top.value) {
    return { ok: true };
  }

  return { ok: false, code: 'INVALID_CARD', message: 'Card must match the active color or value.' };
}

function isValidWildColor(color) {
  return typeof color === 'string' && COLORS.includes(color);
}

module.exports = {
  isWild,
  hasMatchingColorCard,
  topCard,
  canPlayCard,
  isValidWildColor,
};
