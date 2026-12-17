const { SAFE_INDICES } = require('./ludo.constants');

function getGlobalTrackIndex(startOffset, step) {
  if (step < 0 || step > 50) return -1;
  return (startOffset + step) % 52;
}

function getValidTokenIndices(player, dice) {
  const valid = [];
  player.tokens.forEach((step, idx) => {
    if (step === -1 && dice === 6) {
      valid.push(idx);
    } else if (step >= 0 && step + dice <= 56) {
      valid.push(idx);
    }
  });
  return valid;
}

function applyTokenMove(state, player, tokenIndex, dice) {
  const oldStep = player.tokens[tokenIndex];
  const newStep = oldStep === -1 ? 0 : oldStep + dice;
  player.tokens[tokenIndex] = newStep;

  let bonusTurn = dice === 6;
  let captured = null;

  if (oldStep === -1) {
    state.lastEvent = `${player.name} deployed a token!`;
  } else if (newStep === 56) {
    state.lastEvent = `${player.name} brought a token HOME! (+Bonus Roll)`;
    bonusTurn = true;
  } else {
    state.lastEvent = `${player.name} moved ${dice} spaces.`;
  }

  // Check capture on main track
  const globalIdx = getGlobalTrackIndex(player.startOffset, newStep);
  if (globalIdx !== -1 && !SAFE_INDICES.has(globalIdx)) {
    for (const opp of state.players) {
      if (opp.playerId === player.playerId) continue;
      const matching = [];
      opp.tokens.forEach((s, i) => {
        if (getGlobalTrackIndex(opp.startOffset, s) === globalIdx) {
          matching.push(i);
        }
      });
      // Single opponent token gets captured; 2+ stacked tokens of same color are safe
      if (matching.length === 1) {
        opp.tokens[matching[0]] = -1;
        captured = { playerId: opp.playerId, name: opp.name, tokenIndex: matching[0] };
        state.lastEvent = `⚔️ ${player.name} captured ${opp.name}! (+Bonus Roll)`;
        bonusTurn = true;
      }
    }
  }

  const won = player.tokens.every(s => s === 56);
  return { oldStep, newStep, bonusTurn, captured, won };
}

module.exports = {
  getGlobalTrackIndex,
  getValidTokenIndices,
  applyTokenMove,
};
