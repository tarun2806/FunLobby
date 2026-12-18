import { $, setButtonLabel } from '../../scripts/core/dom.js';
import { launchConfetti, stopConfetti } from '../../scripts/core/confetti.js';
import { State } from '../../scripts/state/store.js';
import { socket, emitWithAck } from '../../scripts/services/socket.service.js';

const ROWS = 6;
const COLS = 7;

const viewEl = $('c4-view');
const boardEl = $('c4-board');
const previewRowEl = $('c4-preview-row');
const turnBadge = $('c4-turn-badge');
const turnText = $('c4-turn-text');
const feedbackEl = $('c4-feedback');
const myScoreCard = $('c4-my-score-card');
const oppScoreCard = $('c4-opp-score-card');
const myScoreMark = $('c4-my-score-mark');
const oppScoreMark = $('c4-opp-score-mark');
const myNameDisplay = $('c4-my-name-display');
const oppNameDisplay = $('c4-opp-name-display');
const myScoreEl = $('c4-my-score');
const oppScoreEl = $('c4-opp-score');
const drawScoreEl = $('c4-draw-score');
const roomBadge = $('c4-room-badge');
const resultOverlay = $('c4-result-overlay');
const resultEmoji = $('c4-result-emoji');
const resultTitle = $('c4-result-title');
const resultSub = $('c4-result-subtitle');
const playAgainBtn = $('c4-play-again-btn');
const declineRestartBtn = $('c4-decline-restart-btn');
const leaveBtnResult = $('c4-leave-btn');
const leaveGameBtn = $('c4-leave-game-btn');
const returnLobbyBtn = $('c4-return-lobby-btn');
const resultLobbyBtn = $('c4-result-lobby-btn');
const restartActions = $('c4-restart-actions');
const restartWaiting = $('c4-restart-waiting');
const cancelRestartBtn = $('c4-cancel-restart-btn');
const disconnectActions = $('c4-disconnect-actions');
const leaveBtnDisc = $('c4-leave-btn-disc');

let resultTimers = [];
let leaveCallback = () => {};
let returnToLobbyCallback = () => {};
let hoveredCol = -1;

function clearTimers() {
  resultTimers.forEach(t => clearTimeout(t));
  resultTimers = [];
}

function getAvailableRow(board, col) {
  if (!Array.isArray(board)) return -1;
  for (let r = ROWS - 1; r >= 0; r -= 1) {
    if (board[r]?.[col] === '') return r;
  }
  return -1;
}

function formatC4Error(res) {
  if (!res) return 'Could not drop disc.';
  if (res.code === 'GAME_NOT_FOUND') return 'Match is no longer active.';
  if (res.code === 'NOT_YOUR_TURN') return 'Wait for your turn.';
  if (res.code === 'COLUMN_FULL') return 'That column is full.';
  if (res.code === 'STALE_STATE') return 'Board updated — try again.';
  return res.message || 'Invalid move.';
}

export function showC4View(visible) {
  viewEl.classList.toggle('hidden', !visible);
  if (!visible) {
    clearTimers();
    stopConfetti();
    hoveredCol = -1;
    setC4Feedback('');
    hideC4Result();
  }
}

export function setC4Feedback(message = '', isError = false) {
  feedbackEl.textContent = message;
  feedbackEl.classList.toggle('error', Boolean(isError));
}

function updateHoverPreview() {
  const isMyTurn = socket.connected && !State.pendingMove &&
    State.currentTurn === State.myMark && State.status === 'PLAYING';
  const markClass = (State.myMark || 'R').toLowerCase();
  const availRow = isMyTurn && hoveredCol >= 0 ? getAvailableRow(State.board, hoveredCol) : -1;

  for (let c = 0; c < COLS; c += 1) {
    const disc = previewRowEl.querySelector(`[data-preview-col="${c}"]`);
    if (disc) {
      const canDrop = isMyTurn && c === hoveredCol && availRow !== -1;
      disc.className = `c4-preview-disc ${markClass}${canDrop ? ' visible' : ''}`;
    }
  }

  boardEl.querySelectorAll('.c4-cell').forEach((cell) => {
    const r = Number(cell.dataset.row);
    const c = Number(cell.dataset.col);
    const inCol = isMyTurn && availRow !== -1 && c === hoveredCol;
    cell.classList.toggle('col-hover', inCol);
    cell.classList.remove('col-hover-target', 'r', 'y');
    if (inCol && r === availRow) {
      cell.classList.add('col-hover-target', markClass);
    }
  });
}

export function renderC4Board(lastMove = null) {
  previewRowEl.innerHTML = '';
  boardEl.innerHTML = '';
  boardEl.classList.remove('has-winner');
  if (!Array.isArray(State.board) || State.board.length !== ROWS) return;

  const isMyTurn = socket.connected && !State.pendingMove &&
    State.currentTurn === State.myMark && State.status === 'PLAYING';

  for (let c = 0; c < COLS; c += 1) {
    const pCell = document.createElement('div');
    pCell.className = 'c4-preview-cell';
    const pDisc = document.createElement('div');
    pDisc.className = 'c4-preview-disc';
    pDisc.dataset.previewCol = String(c);
    pCell.appendChild(pDisc);
    if (isMyTurn && getAvailableRow(State.board, c) !== -1) {
      pCell.style.cursor = 'pointer';
      pCell.addEventListener('mouseenter', () => { hoveredCol = c; updateHoverPreview(); });
      pCell.addEventListener('mouseleave', () => { hoveredCol = -1; updateHoverPreview(); });
      pCell.addEventListener('click', () => handleDrop(c));
    }
    previewRowEl.appendChild(pCell);
  }

  const activeEl = document.activeElement;
  const focusedPos = activeEl && boardEl.contains(activeEl) && activeEl.classList.contains('c4-cell')
    ? { row: activeEl.dataset.row, col: activeEl.dataset.col }
    : null;

  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'c4-cell';
      cell.dataset.row = String(r);
      cell.dataset.col = String(c);

      const mark = State.board[r][c];
      const colOpen = getAvailableRow(State.board, c) !== -1;
      cell.setAttribute('aria-label', `Column ${c + 1}, Row ${r + 1}: ${mark === 'R' ? 'Red' : mark === 'Y' ? 'Yellow' : 'empty'}`);

      if (mark) {
        const disc = document.createElement('span');
        disc.className = `c4-disc ${mark.toLowerCase()}`;
        if (lastMove && lastMove.row === r && lastMove.col === c) {
          disc.classList.add('drop');
          disc.style.setProperty('--drop-from', `${-(r + 1) * 115}%`);
          disc.style.setProperty('--drop-duration', `${(0.18 + r * 0.04).toFixed(2)}s`);
        }
        cell.appendChild(disc);
        if (isMyTurn && colOpen) {
          cell.setAttribute('aria-disabled', 'true');
          cell.addEventListener('mouseenter', () => { hoveredCol = c; updateHoverPreview(); });
          cell.addEventListener('mouseleave', () => { hoveredCol = -1; updateHoverPreview(); });
          cell.addEventListener('click', () => handleDrop(c));
        } else {
          cell.disabled = true;
        }
      } else if (isMyTurn && colOpen) {
        cell.addEventListener('mouseenter', () => { hoveredCol = c; updateHoverPreview(); });
        cell.addEventListener('mouseleave', () => { hoveredCol = -1; updateHoverPreview(); });
        cell.addEventListener('focus', () => { hoveredCol = c; updateHoverPreview(); });
        cell.addEventListener('blur', () => { hoveredCol = -1; updateHoverPreview(); });
        cell.addEventListener('click', () => handleDrop(c));
      } else {
        cell.disabled = true;
      }

      boardEl.appendChild(cell);
    }
  }

  updateHoverPreview();
  if (focusedPos) {
    const nextFocus = boardEl.querySelector(`.c4-cell[data-row="${focusedPos.row}"][data-col="${focusedPos.col}"]`);
    if (nextFocus && !nextFocus.disabled) {
      nextFocus.focus({ preventScroll: true });
    }
  }
}

export function updateC4TurnUI() {
  if (State.status === 'FINISHED' || State.status === 'RESTART_PENDING') {
    myScoreCard.classList.remove('active-turn');
    oppScoreCard.classList.remove('active-turn');
    turnText.textContent = 'Round complete';
    return;
  }

  const isMyTurn = State.currentTurn === State.myMark;
  const turnClass = (State.currentTurn || 'R').toLowerCase();
  turnBadge.className = `c4-disc-badge ${turnClass}`;
  turnText.textContent = isMyTurn ? 'Your turn' : `${State.oppName || 'Opponent'}'s turn`;

  myScoreCard.classList.toggle('active-turn', isMyTurn);
  oppScoreCard.classList.toggle('active-turn', !isMyTurn);
}

function highlightWinners(winCells) {
  if (!Array.isArray(winCells) || !winCells.length) return;
  boardEl.classList.add('has-winner');
  winCells.forEach(([r, c]) => {
    const disc = boardEl.querySelector(`.c4-cell[data-row="${r}"][data-col="${c}"] .c4-disc`);
    disc?.classList.add('win');
  });
}

export function renderC4Full(payload, { isRestart = false } = {}) {
  clearTimers();
  if (isRestart) stopConfetti();

  const myMark = State.myMark || 'R';
  const oppMark = myMark === 'R' ? 'Y' : 'R';

  myScoreMark.className = `c4-disc-badge ${myMark.toLowerCase()}`;
  oppScoreMark.className = `c4-disc-badge ${oppMark.toLowerCase()}`;
  myNameDisplay.textContent = State.myName;
  oppNameDisplay.textContent = State.oppName || 'Opponent';
  myScoreEl.textContent = State.scores.my;
  oppScoreEl.textContent = State.scores.opp;
  drawScoreEl.textContent = State.scores.draw;
  roomBadge.textContent = State.roomCode;

  myScoreCard.className = `score-card c4-score-card mark-${myMark.toLowerCase()}`;
  oppScoreCard.className = `score-card score-card-right c4-score-card mark-${oppMark.toLowerCase()}`;

  if (returnLobbyBtn) returnLobbyBtn.classList.toggle('hidden', !State.isHost);
  if (resultLobbyBtn) resultLobbyBtn.classList.toggle('hidden', !State.isHost);

  hideC4Result();
  renderC4Board(payload?.lastMove || null);
  updateC4TurnUI();
  setC4Feedback(
    State.opponentConnected ? '' : `${State.oppName || 'Opponent'} is currently disconnected — waiting for reconnection…`,
  );

  if (State.status === 'FINISHED' || State.status === 'RESTART_PENDING') {
    const winner = payload?.winner ?? null;
    const winnerName = payload?.winnerName ?? null;
    resultTimers.push(setTimeout(() => {
      highlightWinners(State.winCells);
      resultTimers.push(setTimeout(() => showC4Result(winner, winnerName), 300));
    }, 80));
  }
}

export function renderC4Update(payload) {
  setC4Feedback('');
  renderC4Board(payload?.lastMove || null);
  updateC4TurnUI();
}

export function renderC4GameOver(payload) {
  clearTimers();
  myScoreEl.textContent = State.scores.my;
  oppScoreEl.textContent = State.scores.opp;
  drawScoreEl.textContent = State.scores.draw;
  setC4Feedback('');

  renderC4Board(payload?.lastMove || null);
  updateC4TurnUI();

  resultTimers.push(setTimeout(() => {
    highlightWinners(State.winCells);
    resultTimers.push(setTimeout(() => showC4Result(payload.winner, payload.winnerName), 420));
  }, 100));
}

export function syncC4RestartOverlay(customMessage = null) {
  restartActions.style.display = '';
  disconnectActions.classList.add('hidden');
  playAgainBtn.disabled = false;
  declineRestartBtn.disabled = false;

  if (State.restartPending) {
    if (State.iAskedRestart) {
      restartActions.style.display = 'none';
      restartWaiting.classList.remove('hidden');
      cancelRestartBtn.focus();
    } else {
      restartWaiting.classList.add('hidden');
      setButtonLabel(playAgainBtn, 'Accept Rematch');
      declineRestartBtn.classList.remove('hidden');
      resultSub.textContent = `${State.restartRequestedBy || 'Opponent'} wants to play again — accept or decline!`;
    }
  } else {
    restartWaiting.classList.add('hidden');
    setButtonLabel(playAgainBtn, 'Play Again');
    declineRestartBtn.classList.add('hidden');
    resultSub.textContent = customMessage || State.resultSubtitle;
  }
}

function showC4Result(winner, winnerName) {
  if (!winner) {
    resultEmoji.textContent = '🤝';
    resultTitle.textContent = "It's a Draw!";
    resultSub.textContent = 'All 42 slots filled — play again?';
  } else if (winner === State.myMark) {
    resultEmoji.textContent = '🎉';
    resultTitle.textContent = 'You Win!';
    resultSub.textContent = `Tactical victory, ${State.myName}!`;
    launchConfetti(State.myMark === 'R' ? '#ef4444' : '#facc15');
  } else {
    resultEmoji.textContent = '😔';
    resultTitle.textContent = `${winnerName || 'Opponent'} Wins!`;
    resultSub.textContent = 'Better luck next round!';
  }

  State.resultSubtitle = resultSub.textContent;
  syncC4RestartOverlay();
  resultOverlay.classList.remove('hidden');
}

export function hideC4Result() {
  resultOverlay.classList.add('hidden');
  disconnectActions.classList.add('hidden');
}

export function showC4ClosedOverlay(title, subtitle) {
  clearTimers();
  stopConfetti();
  resultEmoji.textContent = '🚪';
  resultTitle.textContent = title;
  resultSub.textContent = subtitle;
  State.resultSubtitle = subtitle;
  restartActions.style.display = 'none';
  restartWaiting.classList.add('hidden');
  disconnectActions.classList.remove('hidden');
  resultOverlay.classList.remove('hidden');
  setC4Feedback('');
}

export function resetC4Controls() {
  clearTimers();
  hideC4Result();
  setC4Feedback('');
  declineRestartBtn.classList.add('hidden');
  setButtonLabel(playAgainBtn, 'Play Again');
  playAgainBtn.disabled = false;
  declineRestartBtn.disabled = false;
  restartWaiting.classList.add('hidden');
  disconnectActions.classList.add('hidden');
}

async function handleDrop(col) {
  if (!socket.connected || State.pendingMove || State.status !== 'PLAYING') return;
  if (State.currentTurn !== State.myMark) return;

  State.pendingMove = true;
  setC4Feedback('');
  hoveredCol = -1;
  renderC4Board();

  const res = await emitWithAck('make-move', {
    col,
    expectedVersion: State.version,
  });

  if (!res.ok) {
    State.pendingMove = false;
    renderC4Board();
    updateC4TurnUI();
    setC4Feedback(formatC4Error(res), true);
  }
}

export function initC4UI({ onLeave, onReturnToLobby = () => {} }) {
  leaveCallback = onLeave;
  returnToLobbyCallback = onReturnToLobby;

  if (returnLobbyBtn) {
    returnLobbyBtn.addEventListener('click', () => returnToLobbyCallback(returnLobbyBtn));
  }
  if (resultLobbyBtn) {
    resultLobbyBtn.addEventListener('click', () => returnToLobbyCallback(resultLobbyBtn));
  }

  boardEl.addEventListener('keydown', (e) => {
    const target = e.target.closest('.c4-cell');
    if (!target) return;
    const row = Number(target.dataset.row);
    const col = Number(target.dataset.col);
    let nextRow = row;
    let nextCol = col;
    if (e.key === 'ArrowRight') nextCol = (col + 1) % COLS;
    else if (e.key === 'ArrowLeft') nextCol = (col + COLS - 1) % COLS;
    else if (e.key === 'ArrowDown') nextRow = (row + 1) % ROWS;
    else if (e.key === 'ArrowUp') nextRow = (row + ROWS - 1) % ROWS;
    else return;
    e.preventDefault();
    hoveredCol = nextCol;
    updateHoverPreview();
    boardEl.querySelector(`.c4-cell[data-row="${nextRow}"][data-col="${nextCol}"]`)?.focus();
  });

  playAgainBtn.addEventListener('click', async () => {
    if (State.iAskedRestart || !socket.connected) return;
    playAgainBtn.disabled = true;
    declineRestartBtn.disabled = true;
    setButtonLabel(playAgainBtn, State.restartPending ? 'Accepting…' : 'Requesting…');

    const res = await emitWithAck('request-rematch', {});
    if (!res.ok) {
      playAgainBtn.disabled = false;
      declineRestartBtn.disabled = false;
      setButtonLabel(playAgainBtn, State.restartPending ? 'Accept Rematch' : 'Play Again');
      setC4Feedback(res.message || 'Could not request rematch.', true);
      return;
    }

    if (res.outcome === 'pending') {
      State.status = 'RESTART_PENDING';
      State.restartPending = true;
      State.iAskedRestart = true;
      syncC4RestartOverlay();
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

  leaveBtnResult.addEventListener('click', () => leaveCallback(leaveBtnResult));
  leaveBtnDisc.addEventListener('click', () => leaveCallback(leaveBtnDisc));
  leaveGameBtn.addEventListener('click', () => leaveCallback(leaveGameBtn));
}
