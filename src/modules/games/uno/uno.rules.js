const { UNO_PENALTY_CARDS } = require('./uno.constants');
const { drawCards } = require('./uno.deck');
const { isWild } = require('./uno.card-validator');
const { getNextPlayerIndex, nextTurn } = require('./uno.turn-manager');
const { calculateRoundPoints, isMatchOver } = require('./uno.scoring');

function finishRound(state, winnerIndex) {
  const winner = state.players[winnerIndex];
  const points = calculateRoundPoints(state, winnerIndex);
  winner.score = (winner.score || 0) + points;

  state.roundWinner = winner.playerId;
  state.roundWinnerName = winner.name;
  state.roundPoints = points;
  state.drawnCardPending = null;

  if (isMatchOver(state)) {
    state.phase = 'match-finished';
    state.matchWinner = winner.playerId;
    state.matchWinnerName = winner.name;
  } else {
    state.phase = 'round-finished';
    state.matchWinner = null;
    state.matchWinnerName = null;
  }
  state.status = 'finished';
  state.lastAction = {
    type: 'round-won',
    playerId: winner.playerId,
    playerName: winner.name,
    points,
    message: `${winner.name} won the round (+${points} pts)!`,
  };
}

function applyPlayCard(state, playerIndex, handIndex, color) {
  const player = state.players[playerIndex];
  const [card] = player.hand.splice(handIndex, 1);
  state.discardPile.push(card);
  state.drawnCardPending = null;

  if (isWild(card)) {
    state.currentColor = color;
  } else {
    state.currentColor = card.color;
  }

  let skips = 0;
  let actionMsg = `${player.name} played ${isWild(card) ? `${card.value.replace('_', ' ')} (${state.currentColor})` : `${card.color} ${card.value}`}`;

  if (card.value === 'reverse') {
    state.direction *= -1;
    if (state.players.length === 2) {
      skips = 1; // In 2-player UNO, Reverse acts like Skip
    }
    actionMsg += ' — direction reversed!';
  } else if (card.value === 'skip') {
    skips = 1;
    const skipped = state.players[getNextPlayerIndex(state, 1)];
    actionMsg += ` — ${skipped.name} skipped!`;
  } else if (card.value === 'draw2') {
    const victim = state.players[getNextPlayerIndex(state, 1)];
    drawCards(state, victim, 2);
    skips = 1;
    actionMsg += ` — ${victim.name} draws 2!`;
  } else if (card.value === 'wild_draw4') {
    const victim = state.players[getNextPlayerIndex(state, 1)];
    drawCards(state, victim, 4);
    skips = 1;
    actionMsg += ` — ${victim.name} draws 4!`;
  }

  // If player drops to 0 cards, round ends immediately (after any Draw 2 / Wild Draw 4 cards are dealt for scoring)
  if (player.hand.length === 0) {
    player.declaredUno = false;
    state.version += 1;
    finishRound(state, playerIndex);
    return { ok: true, outcome: 'round-won', card };
  }

  // Reset UNO flag if they no longer hold 1 card
  if (player.hand.length > 1) {
    player.declaredUno = false;
  }

  nextTurn(state, skips);
  state.version += 1;
  state.lastAction = {
    type: 'play',
    playerId: player.playerId,
    playerName: player.name,
    card: { color: card.color, value: card.value },
    chosenColor: state.currentColor,
    message: actionMsg,
  };

  return { ok: true, outcome: 'played', card };
}

function applyDrawAction(state, playerIndex) {
  const player = state.players[playerIndex];
  const drawn = drawCards(state, player, 1);

  if (drawn.length === 0) {
    nextTurn(state, 0);
    state.version += 1;
    state.lastAction = {
      type: 'draw',
      playerId: player.playerId,
      playerName: player.name,
      message: `${player.name} tried to draw (deck empty) and passed.`,
    };
    return { ok: true, outcome: 'drew-and-passed', count: 0 };
  }

  const card = drawn[0];
  const { canPlayCard } = require('./uno.card-validator');
  const playable = canPlayCard(state, card, player.hand);

  if (playable.ok) {
    state.drawnCardPending = { playerId: player.playerId, cardId: card.id };
    state.version += 1;
    state.lastAction = {
      type: 'draw',
      playerId: player.playerId,
      playerName: player.name,
      message: `${player.name} drew a card.`,
    };
    return { ok: true, outcome: 'drew-playable', count: 1, drawnCard: card };
  }

  nextTurn(state, 0);
  state.version += 1;
  state.lastAction = {
    type: 'draw',
    playerId: player.playerId,
    playerName: player.name,
    message: `${player.name} drew a card and passed.`,
  };
  return { ok: true, outcome: 'drew-and-passed', count: 1, drawnCard: card };
}

function applyPassDrawn(state, player) {
  nextTurn(state, 0);
  state.version += 1;
  state.lastAction = {
    type: 'pass',
    playerId: player.playerId,
    playerName: player.name,
    message: `${player.name} kept the drawn card.`,
  };
  return { ok: true, outcome: 'passed' };
}

function applyDeclareUno(state, player) {
  player.declaredUno = true;
  state.version += 1;
  state.lastAction = {
    type: 'declareUno',
    playerId: player.playerId,
    playerName: player.name,
    message: `${player.name} shouted UNO!`,
  };
  return { ok: true, outcome: 'declared-uno' };
}

function applyCatchUno(state, challenger, targetPlayer) {
  drawCards(state, targetPlayer, UNO_PENALTY_CARDS);
  targetPlayer.declaredUno = false;
  state.version += 1;
  state.lastAction = {
    type: 'catchUno',
    playerId: challenger.playerId,
    targetPlayerId: targetPlayer.playerId,
    message: `${challenger.name} caught ${targetPlayer.name} missing UNO (+${UNO_PENALTY_CARDS} cards)!`,
  };
  return { ok: true, outcome: 'caught-uno', penalty: UNO_PENALTY_CARDS };
}

module.exports = {
  applyPlayCard,
  applyDrawAction,
  applyPassDrawn,
  applyDeclareUno,
  applyCatchUno,
};
