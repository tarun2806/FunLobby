import { $, setButtonLabel } from '../../core/dom.js';
import { launchConfetti, stopConfetti } from '../../core/confetti.js';
import { State } from '../../state/store.js';
import { socket, emitWithAck } from '../../services/socket.service.js';

const viewEl = $('ttt-view');
const boardEl = $('board');
const turnMark = $('turn-mark');
const turnText = $('turn-text');
const gameFeedback = $('game-feedback');
const myScoreCard = $('my-score-card');
const oppScoreCard = $('opp-score-card');
const myScoreMark = $('my-score-mark');
const oppScoreMark = $('opp-score-mark');
const myNameDisplay = $('my-name-display');
const oppNameDisplay = $('opp-name-display');
const myScoreEl = $('my-score');
const oppScoreEl = $('opp-score');
const drawScoreEl = $('draw-score');
const roomBadge = $('room-badge');
const resultOverlay = $('result-overlay');
const resultEmoji = $('result-emoji');
const resultTitle = $('result-title');
const resultSub = $('result-subtitle');
const playAgainBtn = $('play-again-btn');
const declineRestartBtn = $('decline-restart-btn');
const leaveBtnResult = $('leave-btn');
const leaveGameBtn = $('leave-game-btn');
const restartActions = $('restart-actions');
const restartWaiting = $('restart-waiting');
const cancelRestartBtn = $('cancel-restart-btn');
const disconnectActions = $('disconnect-actions');
const leaveBtnDisc = $('leave-btn-disc');

let resultTimers = [];
let leaveCallback = () => {};

export function clearTttTimers() {
  resultTimers.forEach(t => clearTimeout(t));
  resultTimers = [];
}

export function showTttView(visible) {
  viewEl.classList.toggle('hidden', !visible);
}

export function setTttFeedback(message = '', isError = false) {
  gameFeedback.textContent = message;
  gameFeedback.classList.toggle('error', Boolean(isError));
}

export function renderTttFull(payload, { isRestart = false } = {}) {
  clearTttTimers();
  if (isRestart) stopConfetti();

  const myMark = State.myMark || 'X';
  const oppMark = myMark === 'X' ? 'O' : 'X';

  myScoreMark.textContent = myMark;
  oppScoreMark.textContent = oppMark;
  myNameDisplay.textContent = State.myName;
  oppNameDisplay.textContent = State.oppName || 'Opponent';
  myScoreEl.textContent = State.scores.my;
  oppScoreEl.textContent = State.scores.opp;
  drawScoreEl.textContent = State.scores.draw;
  roomBadge.textContent = State.roomCode;

  myScoreCard.className = 'score-card mark-' + myMark.toLowerCase();
  oppScoreCard.className = 'score-card score-card-right mark-' + oppMark.toLowerCase();

  hideTttResult();
  renderTttBoard(payload?.lastMove || null);
  updateTttTurnUI();
  setTttFeedback(
    State.opponentConnected ? '' : `${State.oppName || 'Opponent'} is currently disconnected — waiting for reconnection…`,
  );

  if (State.status === 'FINISHED' || State.status === 'RESTART_PENDING') {
    const winner = payload?.winner ?? null;
    const winnerName = payload?.winnerName ?? null;
    resultTimers.push(setTimeout(() => {
      highlightWinners(State.winCells);
      resultTimers.push(setTimeout(() => showTttResult(winner, winnerName), 300));
    }, 80));
  }
}

export function renderTttUpdate(payload) {
  setTttFeedback('');
  renderTttBoard(payload?.lastMove || null);
  updateTttTurnUI();
}

export function renderTttGameOver(payload) {
  clearTttTimers();
  myScoreEl.textContent = State.scores.my;
  oppScoreEl.textContent = State.scores.opp;
  drawScoreEl.textContent = State.scores.draw;
  setTttFeedback('');

  renderTttBoard(payload?.lastMove || null);
  updateTttTurnUI();

  resultTimers.push(setTimeout(() => {
    highlightWinners(State.winCells);
    resultTimers.push(setTimeout(() => showTttResult(payload.winner, payload.winnerName), 420));
  }, 100));
}

export function renderTttBoard(lastMove = null) {
  boardEl.innerHTML = '';
  if (!Array.isArray(State.board) || State.board.length !== 3) return;

  const isMyTurn = socket.connected && !State.pendingMove &&
    State.currentTurn === State.myMark && State.status === 'PLAYING';

  for (let row = 0; row < 3; row += 1) {
    const rowEl = document.createElement('div');
    rowEl.className = 'board-row';
    rowEl.setAttribute('role', 'row');

    for (let col = 0; col < 3; col += 1) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cell';
      cell.dataset.row = String(row);
      cell.dataset.col = String(col);
      cell.setAttribute('role', 'gridcell');

      const mark = State.board[row][col];
      cell.setAttribute('aria-label', `Row ${row + 1}, Column ${col + 1}: ${mark || 'empty'}`);

      if (mark) {
        cell.textContent = mark;
        cell.classList.add(mark.toLowerCase(), 'taken');
        cell.disabled = true;
        if (lastMove && lastMove.row === row && lastMove.col === col) {
          cell.classList.add('pop');
        }
      } else if (isMyTurn) {
        cell.classList.add('hoverable');
        cell.addEventListener('click', handleCellClick);
      } else {
        cell.classList.add('disabled');
        cell.disabled = true;
      }

      rowEl.appendChild(cell);
    }
    boardEl.appendChild(rowEl);
  }
}

export function updateTttTurnUI() {
  if (State.status === 'FINISHED' || State.status === 'RESTART_PENDING') {
    myScoreCard.classList.remove('active-turn');
    oppScoreCard.classList.remove('active-turn');
    turnText.textContent = 'Round complete';
    return;
  }

  const isMyTurn = State.currentTurn === State.myMark;
  turnMark.textContent = State.currentTurn;
  turnMark.className = 'turn-mark ' + State.currentTurn.toLowerCase();
  turnText.textContent = isMyTurn ? 'Your turn' : `${State.oppName || 'Opponent'}'s turn`;

  myScoreCard.classList.toggle('active-turn', isMyTurn);
  oppScoreCard.classList.toggle('active-turn', !isMyTurn);
}

function highlightWinners(winCells) {
  const cells = boardEl.querySelectorAll('.cell');
  (winCells || []).forEach(([r, c]) => {
    cells[r * 3 + c]?.classList.add('winner');
  });
}

export function syncTttRestartOverlay(customMessage = null) {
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

function showTttResult(winner, winnerName) {
  if (!winner) {
    resultEmoji.textContent = '🤝';
    resultTitle.textContent = "It's a Draw!";
    resultSub.textContent = 'Great battle — play again?';
  } else if (winner === State.myMark) {
    resultEmoji.textContent = '🎉';
    resultTitle.textContent = 'You Win!';
    resultSub.textContent = `Brilliant game, ${State.myName}!`;
    launchConfetti(State.myMark === 'X' ? '#38bdf8' : '#f472b6');
  } else {
    resultEmoji.textContent = '😔';
    resultTitle.textContent = `${winnerName || 'Opponent'} Wins!`;
    resultSub.textContent = 'Better luck next round!';
  }

  State.resultSubtitle = resultSub.textContent;
  syncTttRestartOverlay();
  resultOverlay.classList.remove('hidden');

  if (State.restartPending && State.iAskedRestart) cancelRestartBtn.focus();
  else playAgainBtn.focus();
}

export function hideTttResult() {
  resultOverlay.classList.add('hidden');
  disconnectActions.classList.add('hidden');
}

export function showTttClosedOverlay(title, subtitle) {
  clearTttTimers();
  stopConfetti();
  resultEmoji.textContent = '🚪';
  resultTitle.textContent = title;
  resultSub.textContent = subtitle;
  State.resultSubtitle = subtitle;
  restartActions.style.display = 'none';
  restartWaiting.classList.add('hidden');
  disconnectActions.classList.remove('hidden');
  resultOverlay.classList.remove('hidden');
  setTttFeedback('');
  leaveBtnDisc.focus();
}

export function resetTttControls() {
  clearTttTimers();
  hideTttResult();
  setTttFeedback('');
  restartActions.style.display = '';
  declineRestartBtn.classList.add('hidden');
  setButtonLabel(playAgainBtn, 'Play Again');
  playAgainBtn.disabled = false;
  declineRestartBtn.disabled = false;
  restartWaiting.classList.add('hidden');
  disconnectActions.classList.add('hidden');
}

async function handleCellClick(e) {
  if (!socket.connected || State.pendingMove || State.status !== 'PLAYING') return;
  if (State.currentTurn !== State.myMark) return;

  const row = Number(e.currentTarget.dataset.row);
  const col = Number(e.currentTarget.dataset.col);

  State.pendingMove = true;
  setTttFeedback('');
  renderTttBoard();

  const res = await emitWithAck('make-move', {
    row,
    col,
    expectedVersion: State.version,
  });

  if (!res.ok) {
    State.pendingMove = false;
    renderTttBoard();
    updateTttTurnUI();
    if (res.message) setTttFeedback(res.message, true);
  }
}

export function initTttUI({ onLeave }) {
  leaveCallback = onLeave;

  boardEl.addEventListener('keydown', (e) => {
    const target = e.target.closest('.cell');
    if (!target) return;
    const row = Number(target.dataset.row);
    const col = Number(target.dataset.col);
    let nextRow = row;
    let nextCol = col;
    if (e.key === 'ArrowRight') nextCol = (col + 1) % 3;
    else if (e.key === 'ArrowLeft') nextCol = (col + 2) % 3;
    else if (e.key === 'ArrowDown') nextRow = (row + 1) % 3;
    else if (e.key === 'ArrowUp') nextRow = (row + 2) % 3;
    else return;
    e.preventDefault();
    boardEl.querySelector(`.cell[data-row="${nextRow}"][data-col="${nextCol}"]`)?.focus();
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
      setTttFeedback(res.message || 'Could not request rematch.', true);
      return;
    }

    if (res.outcome === 'pending') {
      State.status = 'RESTART_PENDING';
      State.restartPending = true;
      State.iAskedRestart = true;
      syncTttRestartOverlay();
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
