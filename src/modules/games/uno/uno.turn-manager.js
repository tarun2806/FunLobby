function currentPlayer(state) {
  return state.players[state.currentPlayerIndex] || null;
}

function getNextPlayerIndex(state, steps = 1) {
  const count = state.players.length;
  let index = state.currentPlayerIndex;
  for (let i = 0; i < steps; i += 1) {
    index = (index + state.direction + count) % count;
  }
  return index;
}

function advance(state, steps = 1) {
  state.currentPlayerIndex = getNextPlayerIndex(state, steps);
  return currentPlayer(state);
}

function nextTurn(state, extraSkips = 0) {
  state.drawnCardPending = null;
  advance(state, 1 + extraSkips);
  state.turnCount += 1;
  return currentPlayer(state);
}

module.exports = { currentPlayer, getNextPlayerIndex, advance, nextTurn };
