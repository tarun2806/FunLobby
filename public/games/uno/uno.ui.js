import { $, setButtonLabel } from '../../scripts/core/dom.js';
import { launchConfetti, stopConfetti } from '../../scripts/core/confetti.js';
import { State } from '../../scripts/state/store.js';
import { socket, emitWithAck } from '../../scripts/services/socket.service.js';

const viewEl = $('uno-view');
const roomBadge = $('uno-room-badge');
const turnBanner = $('uno-turn-banner');
const opponentsEl = $('uno-opponents');
const unoTable = $('uno-table');
const colorPill = $('uno-color-pill');
const directionEl = $('uno-direction');
const playersPill = $('uno-players-pill');
const targetPill = $('uno-target-pill');
const drawBtn = $('uno-draw-btn');
const drawCountEl = $('uno-draw-count');
const discardPileEl = $('uno-discard-pile');
const directionRingEl = $('uno-direction-ring');
const actionFeedEl = $('uno-action-feed');
const unoErrorEl = $('uno-error');
const myNameEl = $('uno-my-name');
const myCardsEl = $('uno-my-cards');
const myScoreEl = $('uno-my-score');
const handHintEl = $('uno-hand-hint');
const handEl = $('uno-hand');
const passBtn = $('uno-pass-btn');
const declareBtn = $('uno-declare-btn');
const leaveGameBtn = $('uno-leave-game-btn');
const unoReturnLobbyBtn = $('uno-return-lobby-btn');
const unoResultLobbyBtn = $('uno-result-lobby-btn');

const colorModal = $('uno-color-modal');
const colorCancelBtn = $('uno-color-cancel');

const resultOverlay = $('uno-result-overlay');
const resultEmoji = $('uno-result-emoji');
const resultTitle = $('uno-result-title');
const resultSub = $('uno-result-subtitle');
const scoreboardBody = $('uno-scoreboard-body');
const restartActions = $('uno-restart-actions');
const playAgainBtn = $('uno-play-again-btn');
const declineRestartBtn = $('uno-decline-restart-btn');
const leaveBtn = $('uno-leave-btn');
const restartWaiting = $('uno-restart-waiting');
const restartWaitText = $('uno-restart-wait-text');
const cancelRestartBtn = $('uno-cancel-restart-btn');
const disconnectActions = $('uno-disconnect-actions');
const leaveBtnDisc = $('uno-leave-btn-disc');

let pendingWildCardId = null;
let leaveCallback = () => {};
let returnToLobbyCallback = () => {};
let lastTopCardId = null;
let lastDirection = null;
let seenHandCardIds = new Set();

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return String(name || 'P').slice(0, 2).toUpperCase();
}

function formatCardLabel(value) {
  switch (value) {
    case 'skip': return '⊘';
    case 'reverse': return '⇄';
    case 'draw2': return '+2';
    case 'wild': return 'W';
    case 'wild_draw4': return '+4';
    default: return String(value);
  }
}

function createCardElement(card, { interactive = false, playable = false } = {}) {
  const el = document.createElement(interactive ? 'button' : 'div');
  if (interactive) el.type = 'button';
  const isDraw4 = card.value === 'wild_draw4';
  el.className = `uno-card ${card.color}${isDraw4 ? ' is-draw4' : ''}${playable ? ' playable' : ''}`;
  const label = formatCardLabel(card.value);
  el.setAttribute('aria-label', `${card.color} ${card.value.replace('_', ' ')}`);

  const oval = document.createElement('span');
  oval.className = 'uno-card-oval';
  oval.setAttribute('aria-hidden', 'true');

  const corner = document.createElement('span');
  corner.className = 'uno-card-corner';
  corner.textContent = label;

  const center = document.createElement('span');
  center.className = `uno-card-center${(label === '6' || label === '9') ? ' is-underlined' : ''}`;
  if (isDraw4) {
    const quad = document.createElement('span');
    quad.className = 'uno-wild-quad-cards';
    quad.setAttribute('aria-hidden', 'true');
    ['red', 'blue', 'yellow', 'green'].forEach((c) => {
      const mini = document.createElement('span');
      mini.className = `uno-wild-mini ${c}`;
      quad.appendChild(mini);
    });
    center.appendChild(quad);
  } else {
    center.textContent = label;
  }

  const cornerBr = document.createElement('span');
  cornerBr.className = 'uno-card-corner-br';
  cornerBr.setAttribute('aria-hidden', 'true');
  cornerBr.textContent = label;

  el.append(oval, corner, center, cornerBr);
  return el;
}

export function showUnoView(visible) {
  viewEl.classList.toggle('hidden', !visible);
  if (!visible) {
    pendingWildCardId = null;
    lastTopCardId = null;
    lastDirection = null;
    seenHandCardIds = new Set();
    colorModal?.classList.add('hidden');
  }
}

export function setUnoError(message = '') {
  unoErrorEl.textContent = message;
}

export function renderUno() {
  const gs = State.gameState;
  if (!gs) return;

  roomBadge.textContent = State.roomCode;
  if (unoReturnLobbyBtn) unoReturnLobbyBtn.classList.toggle('hidden', !State.isHost);
  if (unoResultLobbyBtn) unoResultLobbyBtn.classList.toggle('hidden', !State.isHost);
  const activePlayer = gs.players.find(p => p.playerId === gs.currentPlayerId);
  const isMyTurn = activePlayer?.isYou && gs.status === 'playing';

  turnBanner.textContent = gs.status === 'finished'
    ? 'Round Finished'
    : (isMyTurn ? 'Your Turn' : `${activePlayer?.name || 'Player'}'s Turn`);
  turnBanner.className = `badge-pill${isMyTurn ? ' ready' : ''}`;

  if (unoTable) {
    unoTable.dataset.color = gs.currentColor || 'red';
  }
  colorPill.textContent = (gs.currentColor || 'red').toUpperCase();
  colorPill.className = `uno-color-pill ${gs.currentColor || 'red'}`;
  directionEl.textContent = gs.direction === 1 ? '↻ Clockwise' : '↺ Counter-clockwise';
  if (directionRingEl) {
    directionRingEl.classList.toggle('ccw', gs.direction !== 1);
    directionRingEl.dataset.color = gs.currentColor || 'red';
  }
  if (lastDirection !== null && lastDirection !== gs.direction && directionEl.animate && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    directionEl.animate([
      { transform: 'scale(0.88) rotate(-18deg)' },
      { transform: 'scale(1.06) rotate(6deg)' },
      { transform: 'scale(1) rotate(0deg)' },
    ], { duration: 360, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' });
  }
  lastDirection = gs.direction;
  if (playersPill) playersPill.textContent = `${gs.players.length} Players`;
  targetPill.textContent = `Target: ${gs.targetScore || 500}`;
  drawCountEl.textContent = `Draw (${gs.drawCount ?? 0})`;
  drawBtn.disabled = !isMyTurn || gs.canPassDrawn || State.pendingMove;

  discardPileEl.innerHTML = '';
  if (gs.topCard) {
    const topEl = createCardElement(gs.topCard);
    if (lastTopCardId && lastTopCardId !== gs.topCard.id) {
      topEl.classList.add('uno-discard-pop');
    }
    lastTopCardId = gs.topCard.id;
    discardPileEl.appendChild(topEl);
  }

  actionFeedEl.textContent = gs.lastAction?.message || '';
  setUnoError('');

  // Render opponents in clockwise order relative to local player
  opponentsEl.innerHTML = '';
  const myIdx = gs.players.findIndex(p => p.isYou);
  const opponents = myIdx >= 0
    ? [...gs.players.slice(myIdx + 1), ...gs.players.slice(0, myIdx)].filter(p => !p.isYou)
    : gs.players.filter(p => !p.isYou);
  const posMap = opponents.length === 1
    ? ['top']
    : opponents.length === 2
      ? ['left', 'right']
      : opponents.length === 3
        ? ['left', 'top', 'right']
        : null;

  let topRowEl = null;
  if (!posMap) {
    topRowEl = document.createElement('div');
    topRowEl.className = 'uno-top-multi';
    opponentsEl.appendChild(topRowEl);
  }

  opponents.forEach((p, idx) => {
    const seat = document.createElement('div');
    seat.className = `uno-seat${p.isCurrent ? ' active-turn' : ''}`;
    if (p.playerId) seat.dataset.playerId = p.playerId;
    if (posMap) {
      seat.dataset.pos = posMap[idx] || 'top';
    } else if (idx === 0) {
      seat.dataset.pos = 'left';
    } else if (idx === opponents.length - 1) {
      seat.dataset.pos = 'right';
    } else {
      seat.dataset.pos = 'top-item';
    }

    const head = document.createElement('div');
    head.className = 'uno-seat-head';

    const identity = document.createElement('div');
    identity.className = 'uno-seat-identity';

    const avatar = document.createElement('span');
    avatar.className = 'uno-seat-avatar';
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = getInitials(p.name);

    const nameEl = document.createElement('span');
    nameEl.className = 'uno-seat-name';
    nameEl.textContent = p.name;

    identity.append(avatar, nameEl);
    head.appendChild(identity);

    if (p.declaredUno) {
      const unoBadge = document.createElement('span');
      unoBadge.className = 'badge-pill uno';
      unoBadge.textContent = 'UNO!';
      head.appendChild(unoBadge);
    } else if (!p.connected) {
      const offBadge = document.createElement('span');
      offBadge.className = 'badge-pill';
      offBadge.textContent = 'Offline';
      head.appendChild(offBadge);
    }

    const meta = document.createElement('div');
    meta.className = 'uno-seat-meta';
    const fanCount = Math.min(7, p.cardCount);
    const mid = (fanCount - 1) / 2;
    const cardVisuals = Array.from({ length: fanCount }, (_, cIdx) => {
      const deg = (cIdx - mid) * 7;
      return `<span class="uno-mini-card" style="--mini-rot:${deg}deg"></span>`;
    }).join('');
    meta.innerHTML = `<span class="uno-mini-stack" aria-hidden="true">${cardVisuals}</span><span>${p.cardCount} ${p.cardCount === 1 ? 'card' : 'cards'}</span><span>${p.score} pts</span>`;

    seat.append(head, meta);

    if (gs.catchablePlayerIds?.includes(p.playerId)) {
      const catchBtn = document.createElement('button');
      catchBtn.type = 'button';
      catchBtn.className = 'btn btn-ghost-sm';
      catchBtn.textContent = `Catch ${p.name} (+2)`;
      catchBtn.addEventListener('click', () => sendUnoMove({ type: 'catchUno', targetPlayerId: p.playerId }));
      seat.appendChild(catchBtn);
    }

    if (topRowEl && seat.dataset.pos === 'top-item') {
      topRowEl.appendChild(seat);
    } else {
      opponentsEl.appendChild(seat);
    }
  });

  // Render your hand & controls
  const you = gs.players.find(p => p.isYou);
  const hand = you?.hand || [];
  const playableSet = new Set(gs.playableCardIds || []);
  myNameEl.textContent = `${you?.name || State.myName} (You)`;
  if (myCardsEl) myCardsEl.textContent = `${hand.length} ${hand.length === 1 ? 'card' : 'cards'}`;
  myScoreEl.textContent = `${you?.score || 0} pts`;
  if (handHintEl) {
    if (gs.status === 'finished') {
      handHintEl.textContent = 'Round complete';
    } else if (!isMyTurn) {
      handHintEl.textContent = `Waiting for ${activePlayer?.name || 'opponent'}…`;
    } else if (gs.canPassDrawn) {
      handHintEl.textContent = 'Play drawn card or Pass Turn';
    } else if (playableSet.size > 0) {
      handHintEl.textContent = 'Select a highlighted card or Draw';
    } else {
      handHintEl.textContent = 'No playable cards — Draw from deck';
    }
  }

  passBtn.classList.toggle('hidden', !gs.canPassDrawn);
  passBtn.disabled = !isMyTurn || State.pendingMove;

  declareBtn.disabled = !gs.canDeclareUno || State.pendingMove;

  handEl.innerHTML = '';
  const nextSeen = new Set();
  const midIdx = (hand.length - 1) / 2;
  hand.forEach((card, idx) => {
    const canPlay = isMyTurn && playableSet.has(card.id) && !State.pendingMove;
    const cardBtn = createCardElement(card, { interactive: true, playable: canPlay });
    cardBtn.disabled = !canPlay;
    cardBtn.dataset.cardId = card.id;
    const angle = Math.max(-14, Math.min(14, (idx - midIdx) * 2.4));
    const lift = Math.abs(idx - midIdx) * 1.4;
    cardBtn.style.setProperty('--fan-angle', `${angle}deg`);
    cardBtn.style.setProperty('--fan-drop', `${lift}px`);
    nextSeen.add(card.id);
    if (!seenHandCardIds.has(card.id)) {
      cardBtn.classList.add('uno-card-deal');
      cardBtn.style.animationDelay = `${Math.min(idx, 8) * 35}ms`;
    }
    cardBtn.addEventListener('click', () => onCardClicked(card));
    handEl.appendChild(cardBtn);
  });
  seenHandCardIds = nextSeen;

  // Round / Match finish overlay
  if (gs.status === 'finished') {
    showUnoResult(gs);
  } else {
    hideUnoResult();
  }
}

function onCardClicked(card) {
  if (card.color === 'wild') {
    pendingWildCardId = card.id;
    colorModal.classList.remove('hidden');
    colorModal.querySelector('.uno-color-choice')?.focus();
    return;
  }
  sendUnoMove({ type: 'play', cardId: card.id });
}

async function sendUnoMove(move) {
  if (!socket.connected || State.pendingMove) return;
  State.pendingMove = true;
  setUnoError('');

  const res = await emitWithAck('make-move', {
    ...move,
    expectedVersion: State.version,
  });

  State.pendingMove = false;
  if (!res.ok) {
    setUnoError(res.message || 'Invalid action.');
    renderUno();
  }
}

function showUnoResult(gs) {
  const isMatchWin = gs.phase === 'match-finished';
  const winnerName = gs.matchWinnerName || gs.winnerName || 'Winner';
  const iWon = (gs.matchWinner || gs.winner) === State.playerId;

  resultEmoji.textContent = isMatchWin ? '👑' : (iWon ? '🎉' : '🃏');
  resultTitle.textContent = isMatchWin
    ? (iWon ? 'You Won the Match!' : `${winnerName} Wins the Match!`)
    : (iWon ? 'You Won the Round!' : `${winnerName} Won the Round!`);

  resultSub.textContent = `+${gs.roundPoints || 0} points awarded to ${gs.winnerName || 'winner'}.`;
  State.resultSubtitle = resultSub.textContent;

  if (iWon) launchConfetti('#facc15');

  scoreboardBody.innerHTML = '';
  const sorted = [...gs.players].sort((a, b) => b.score - a.score);
  for (const p of sorted) {
    const tr = document.createElement('tr');
    const tdName = document.createElement('td');
    tdName.textContent = `${p.name}${p.isYou ? ' (You)' : ''}`;
    const tdScore = document.createElement('td');
    tdScore.textContent = `${p.score} pts`;
    tr.append(tdName, tdScore);
    scoreboardBody.appendChild(tr);
  }

  syncUnoRestartOverlay(isMatchWin);
  resultOverlay.classList.remove('hidden');
}

export function syncUnoRestartOverlay(isMatchWin = false, customMsg = null) {
  restartActions.style.display = '';
  disconnectActions.classList.add('hidden');
  playAgainBtn.disabled = false;
  declineRestartBtn.disabled = false;

  const defaultLabel = isMatchWin ? 'New Match' : 'Next Round';

  if (State.restartPending) {
    if (State.iAskedRestart) {
      restartActions.style.display = 'none';
      restartWaiting.classList.remove('hidden');
      restartWaitText.textContent = '⌛ Waiting for all players to agree…';
    } else {
      restartWaiting.classList.add('hidden');
      setButtonLabel(playAgainBtn, `Accept ${defaultLabel}`);
      declineRestartBtn.classList.remove('hidden');
      resultSub.textContent = `${State.restartRequestedBy || 'A player'} wants to continue — accept or decline!`;
    }
  } else {
    restartWaiting.classList.add('hidden');
    setButtonLabel(playAgainBtn, defaultLabel);
    declineRestartBtn.classList.add('hidden');
    if (customMsg) resultSub.textContent = customMsg;
  }
}

export function hideUnoResult() {
  resultOverlay.classList.add('hidden');
  disconnectActions.classList.add('hidden');
  colorModal.classList.add('hidden');
  pendingWildCardId = null;
}

export function showUnoClosedOverlay(title, subtitle) {
  stopConfetti();
  resultEmoji.textContent = '🚪';
  resultTitle.textContent = title;
  resultSub.textContent = subtitle;
  restartActions.style.display = 'none';
  restartWaiting.classList.add('hidden');
  disconnectActions.classList.remove('hidden');
  resultOverlay.classList.remove('hidden');
}

export function initUnoUI({ onLeave, onReturnToLobby = () => {} }) {
  leaveCallback = onLeave;
  returnToLobbyCallback = onReturnToLobby;

  if (unoReturnLobbyBtn) {
    unoReturnLobbyBtn.addEventListener('click', () => returnToLobbyCallback(unoReturnLobbyBtn));
  }
  if (unoResultLobbyBtn) {
    unoResultLobbyBtn.addEventListener('click', () => returnToLobbyCallback(unoResultLobbyBtn));
  }

  drawBtn.addEventListener('click', () => sendUnoMove({ type: 'draw' }));
  passBtn.addEventListener('click', () => sendUnoMove({ type: 'pass' }));
  declareBtn.addEventListener('click', () => sendUnoMove({ type: 'declareUno' }));

  colorModal.querySelectorAll('.uno-color-choice').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cardId = pendingWildCardId;
      const color = btn.dataset.color;
      pendingWildCardId = null;
      colorModal.classList.add('hidden');
      if (cardId) sendUnoMove({ type: 'play', cardId, color });
    });
  });

  colorCancelBtn.addEventListener('click', () => {
    pendingWildCardId = null;
    colorModal.classList.add('hidden');
  });

  colorModal.addEventListener('click', (e) => {
    if (e.target === colorModal) {
      pendingWildCardId = null;
      colorModal.classList.add('hidden');
    }
  });

  colorModal.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      pendingWildCardId = null;
      colorModal.classList.add('hidden');
    }
  });

  playAgainBtn.addEventListener('click', async () => {
    if (State.iAskedRestart || !socket.connected) return;
    playAgainBtn.disabled = true;
    declineRestartBtn.disabled = true;
    const res = await emitWithAck('request-rematch', {});
    if (!res.ok) {
      playAgainBtn.disabled = false;
      declineRestartBtn.disabled = false;
      setUnoError(res.message || 'Could not request next round.');
      return;
    }
    if (res.outcome === 'pending') {
      State.restartPending = true;
      State.iAskedRestart = true;
      syncUnoRestartOverlay(State.gameState?.phase === 'match-finished');
    }
  });

  cancelRestartBtn.addEventListener('click', async () => {
    if (!socket.connected) return;
    cancelRestartBtn.disabled = true;
    await emitWithAck('cancel-restart', {});
    cancelRestartBtn.disabled = false;
  });

  declineRestartBtn.addEventListener('click', async () => {
    if (!socket.connected) return;
    declineRestartBtn.disabled = true;
    playAgainBtn.disabled = true;
    await emitWithAck('reject-restart', {});
  });

  leaveBtn.addEventListener('click', () => leaveCallback(leaveBtn));
  leaveBtnDisc.addEventListener('click', () => leaveCallback(leaveBtnDisc));
  leaveGameBtn.addEventListener('click', () => leaveCallback(leaveGameBtn));
}
