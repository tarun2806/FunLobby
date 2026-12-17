const crypto = require('crypto');
const { COLORS, VALUES, SPECIAL, HAND_SIZE } = require('./uno.constants');

function createDeck() {
  const deck = [];
  for (const color of COLORS) {
    for (const value of VALUES) {
      deck.push({ id: `${color}_${value}_a`, color, value });
      if (value !== '0') {
        deck.push({ id: `${color}_${value}_b`, color, value });
      }
    }
  }
  for (const value of SPECIAL) {
    for (let copy = 1; copy <= 4; copy += 1) {
      deck.push({ id: `wild_${value}_${copy}`, color: 'wild', value });
    }
  }
  return deck; // 108 standard UNO cards
}

function shuffle(deck) {
  const copy = deck.map(card => ({ ...card }));
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function isNumberCard(card) {
  return card && card.color !== 'wild' && /^[0-9]$/.test(card.value);
}

function deal(state) {
  let deck = shuffle(createDeck());
  state.drawPile = deck;
  state.discardPile = [];

  for (const player of state.players) {
    player.hand = state.drawPile.splice(0, HAND_SIZE);
    player.declaredUno = false;
  }

  // Pick a clean colored number card as initial discard card
  let starterIndex = state.drawPile.findIndex(isNumberCard);
  if (starterIndex === -1) starterIndex = state.drawPile.length - 1;
  const [starter] = state.drawPile.splice(starterIndex, 1);
  state.drawPile = shuffle(state.drawPile);

  const resolvedColor = starter.color === 'wild' ? COLORS[0] : starter.color;
  state.discardPile.push({ ...starter });
  state.currentColor = resolvedColor;
  state.direction = 1;
  state.currentPlayerIndex = 0;
  state.drawnCardPending = null;
  state.phase = 'playing';
  state.status = 'playing';
  state.roundWinner = null;
  state.roundWinnerName = null;
  state.roundPoints = 0;
  state.lastAction = { type: 'deal', message: 'Round started! Cards dealt.' };
}

function reshuffleIfNeeded(state) {
  if (state.drawPile.length > 0) return;
  if (state.discardPile.length <= 1) return;

  const top = state.discardPile.pop();
  const recycled = state.discardPile.splice(0, state.discardPile.length);
  state.drawPile = shuffle(recycled);
  state.discardPile = [top];
}

function drawCards(state, player, count) {
  const drawn = [];
  for (let i = 0; i < count; i += 1) {
    reshuffleIfNeeded(state);
    if (state.drawPile.length === 0) break;
    const card = state.drawPile.pop();
    player.hand.push(card);
    drawn.push(card);
  }
  if (drawn.length > 0) {
    player.declaredUno = false;
  }
  return drawn;
}

module.exports = { createDeck, shuffle, deal, reshuffleIfNeeded, drawCards };
