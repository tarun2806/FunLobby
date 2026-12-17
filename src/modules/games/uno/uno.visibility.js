const { canPlayCard, topCard } = require('./uno.card-validator');
const { currentPlayer } = require('./uno.turn-manager');

function getPublicState(state, playerId) {
  if (!state) return null;

  const viewerIndex = state.players.findIndex(p => p.playerId === playerId);
  const viewer = viewerIndex >= 0 ? state.players[viewerIndex] : null;
  const activePlayer = currentPlayer(state);
  const top = topCard(state);
  const isViewersTurn = Boolean(viewer && activePlayer && activePlayer.playerId === viewer.playerId && state.status === 'playing');

  let playableCardIds = [];
  if (isViewersTurn && viewer) {
    playableCardIds = viewer.hand
      .filter(card => canPlayCard(state, card, viewer.hand).ok)
      .map(card => card.id);
  }

  const canDeclareUno = Boolean(
    viewer &&
    state.status === 'playing' &&
    !viewer.declaredUno &&
    ((viewer.hand.length === 2 && isViewersTurn) || viewer.hand.length === 1),
  );

  const catchablePlayerIds = state.status === 'playing'
    ? state.players
        .filter(p => p.playerId !== playerId && p.hand.length === 1 && !p.declaredUno)
        .map(p => p.playerId)
    : [];

  return {
    gameId: 'uno',
    phase: state.phase,
    status: state.status,
    currentColor: state.currentColor,
    currentPlayerId: activePlayer ? activePlayer.playerId : null,
    direction: state.direction,
    topCard: top ? { id: top.id, color: top.color, value: top.value } : null,
    drawCount: state.drawPile.length,
    discardCount: state.discardPile.length,
    targetScore: state.targetScore,
    turnCount: state.turnCount,
    version: state.version,
    lastAction: state.lastAction ? { ...state.lastAction } : null,
    drawnCardId: (state.drawnCardPending && state.drawnCardPending.playerId === playerId)
      ? state.drawnCardPending.cardId
      : null,
    canPassDrawn: Boolean(state.drawnCardPending && state.drawnCardPending.playerId === playerId),
    canDeclareUno,
    playableCardIds,
    catchablePlayerIds,
    players: state.players.map((p, index) => ({
      seatIndex: index,
      playerId: p.playerId,
      name: p.name,
      cardCount: p.hand.length,
      score: p.score || 0,
      connected: p.connected,
      declaredUno: Boolean(p.declaredUno),
      isCurrent: index === state.currentPlayerIndex && state.status === 'playing',
      isYou: p.playerId === playerId,
      ...(p.playerId === playerId ? { hand: p.hand.map(c => ({ ...c })) } : {}),
    })),
    you: viewer ? {
      playerId: viewer.playerId,
      name: viewer.name,
      declaredUno: Boolean(viewer.declaredUno),
      score: viewer.score || 0,
      cardCount: viewer.hand.length,
    } : null,
    winner: state.roundWinner || null,
    winnerPlayerId: state.roundWinner || null,
    winnerName: state.roundWinnerName || null,
    roundPoints: state.roundPoints || 0,
    matchWinner: state.matchWinner || null,
    matchWinnerName: state.matchWinnerName || null,
    scores: Object.fromEntries(state.players.map(p => [p.playerId, p.score || 0])),
  };
}

module.exports = { getPublicState };
