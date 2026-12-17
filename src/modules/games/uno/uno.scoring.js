const { CARD_POINTS } = require('./uno.constants');

function calculateHandPoints(hand) {
  if (!Array.isArray(hand)) return 0;
  return hand.reduce((sum, card) => sum + (CARD_POINTS[card.value] || 0), 0);
}

function calculateRoundPoints(state, winnerIndex) {
  let total = 0;
  state.players.forEach((player, index) => {
    if (index === winnerIndex) return;
    total += calculateHandPoints(player.hand);
  });
  return total;
}

function isMatchOver(state) {
  return state.players.some(p => (p.score || 0) >= state.targetScore);
}

module.exports = { calculateHandPoints, calculateRoundPoints, isMatchOver };
