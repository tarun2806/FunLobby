import { $, setButtonLabel } from '../../scripts/core/dom.js';
import { launchConfetti, stopConfetti } from '../../scripts/core/confetti.js';
import { State } from '../../scripts/state/store.js';
import { socket, emitWithAck } from '../../scripts/services/socket.service.js';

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
const tttReturnLobbyBtn = $('ttt-return-lobby-btn');
const tttResultLobbyBtn = $('ttt-result-lobby-btn');
const winLineEl = $('ttt-win-line');
const historyEl = $('ttt-session-history');

let resultTimers = [];
let leaveCallback = () => {};
let returnToLobbyCallback = () => {};
let sessionHistory = [];

export function clearTttTimers() {
  resultTimers.forEach(t => clearTimeout(t));
  resultTimers = [];
}

function formatTttError(res) {
  if (!res) return 'Could not place mark.';
  if (res.code === 'GAME_NOT_FOUND') return 'Match is no longer active.';
  if (res.code === 'NOT_YOUR_TURN') return 'Wait for your turn.';
  if (res.code === 'CELL_OCCUPIED') return 'That square is already taken.';
  if (res.code === 'STALE_STATE') return 'Board updated — try again.';
  return res.message || 'Invalid move.';
}

export function showTttView(visible) {
  viewEl.classList.toggle('hidden', !visible);
  if (!visible) {
    clearTttTimers();
    stopConfetti();
    setTttFeedback('');
    hideTttResult();
    clearWinLine();
  }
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

  if (tttReturnLobbyBtn) tttReturnLobbyBtn.classList.toggle('hidden', !State.isHost);
  if (tttResultLobbyBtn) tttResultLobbyBtn.classList.toggle('hidden', !State.isHost);

  hideTttResult();
  clearWinLine();
  if (!isRestart && State.scores.my === 0 && State.scores.opp === 0 && State.scores.draw === 0) {
    sessionHistory = [];
    renderSessionHistory();
  }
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
    recordSessionRound(payload.winner);
    resultTimers.push(setTimeout(() => showTttResult(payload.winner, payload.winnerName), 420));
  }, 100));
}

function createMarkSvg(mark, isGhost = false) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('ttt-mark-svg');
  if (isGhost) svg.classList.add('is-ghost');

  if (mark === 'X') {
    const l1 = document.createElementNS(ns, 'line');
    l1.setAttribute('x1', '16'); l1.setAttribute('y1', '16');
    l1.setAttribute('x2', '48'); l1.setAttribute('y2', '48');
    l1.classList.add('ttt-stroke', 'ttt-stroke-x1');
    const l2 = document.createElementNS(ns, 'line');
    l2.setAttribute('x1', '48'); l2.setAttribute('y1', '16');
    l2.setAttribute('x2', '16'); l2.setAttribute('y2', '48');
    l2.classList.add('ttt-stroke', 'ttt-stroke-x2');
    svg.append(l1, l2);
  } else {
    const c = document.createElementNS(ns, 'circle');
    c.setAttribute('cx', '32'); c.setAttribute('cy', '32');
    c.setAttribute('r', '18');
    c.classList.add('ttt-stroke', 'ttt-stroke-o');
    svg.append(c);
  }
  return svg;
}

export function renderTttBoard(lastMove = null) {
  const activeEl = document.activeElement;
  const focusedPos = activeEl && boardEl.contains(activeEl) && activeEl.classList.contains('cell')
    ? { row: activeEl.dataset.row, col: activeEl.dataset.col }
    : null;

  boardEl.innerHTML = '';
  if (!Array.isArray(State.board) || State.board.length !== 3) return;

  const isMyTurn = socket.connected && !State.pendingMove &&
    State.currentTurn === State.myMark && State.status === 'PLAYING';
  const myGhostMark = State.myMark === 'O' ? 'O' : 'X';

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
        const srMark = document.createElement('span');
        srMark.className = 'visually-hidden';
        srMark.textContent = mark;
        cell.append(srMark, createMarkSvg(mark, false));
        cell.classList.add(mark.toLowerCase(), 'taken');
        cell.disabled = true;
        if (lastMove && lastMove.row === row && lastMove.col === col) {
          cell.classList.add('pop');
        }
      } else if (isMyTurn) {
        cell.classList.add('hoverable', `ghost-${myGhostMark.toLowerCase()}`);
        cell.append(createMarkSvg(myGhostMark, true));
        cell.addEventListener('click', handleCellClick);
      } else {
        cell.classList.add('disabled');
        cell.disabled = true;
      }

      rowEl.appendChild(cell);
    }
    boardEl.appendChild(rowEl);
  }

  if (focusedPos) {
    const nextFocus = boardEl.querySelector(`.cell[data-row="${focusedPos.row}"][data-col="${focusedPos.col}"]`);
    if (nextFocus && !nextFocus.disabled) {
      nextFocus.focus({ preventScroll: true });
    }
  }
}

export function updateTttTurnUI() {
  const turnIndicator = $('turn-indicator');
  if (State.status === 'FINISHED' || State.status === 'RESTART_PENDING') {
    myScoreCard.classList.remove('active-turn');
    oppScoreCard.classList.remove('active-turn');
    turnIndicator?.classList.remove('is-my-turn');
    turnText.textContent = 'Round complete';
    return;
  }

  const isMyTurn = State.currentTurn === State.myMark;
  turnMark.textContent = State.currentTurn;
  turnMark.className = 'turn-mark ' + State.currentTurn.toLowerCase();
  turnText.textContent = isMyTurn ? 'Your turn' : `${State.oppName || 'Opponent'}'s turn`;
  turnIndicator?.classList.toggle('is-my-turn', isMyTurn);

  myScoreCard.classList.toggle('active-turn', isMyTurn);
  oppScoreCard.classList.toggle('active-turn', !isMyTurn);
}

function clearWinLine() {
  if (!winLineEl) return;
  winLineEl.classList.remove('animate');
  winLineEl.setAttribute('x1', '0');
  winLineEl.setAttribute('y1', '0');
  winLineEl.setAttribute('x2', '0');
  winLineEl.setAttribute('y2', '0');
  winLineEl.style.opacity = '0';
}

function recordSessionRound(winner) {
  if (winner === State.myMark) sessionHistory.push('win');
  else if (winner) sessionHistory.push('loss');
  else sessionHistory.push('draw');
  renderSessionHistory();
}

function renderSessionHistory() {
  if (!historyEl) return;
  historyEl.innerHTML = '';
  sessionHistory.slice(-6).forEach((outcome, idx) => {
    const pill = document.createElement('span');
    pill.className = `ttt-history-pill ${outcome}`;
    pill.textContent = `R${idx + 1}: ${outcome === 'win' ? 'W' : outcome === 'loss' ? 'L' : 'D'}`;
    historyEl.appendChild(pill);
  });
}

function highlightWinners(winCells) {
  const cells = boardEl.querySelectorAll('.cell');
  const list = winCells || [];
  list.forEach(([r, c]) => {
    cells[r * 3 + c]?.classList.add('winner');
  });

  if (winLineEl && list.length === 3) {
    const [r1, c1] = list[0];
    const [r3, c3] = list[2];
    const coord = (idx) => 50 + idx * 100;
    const winnerMark = State.board?.[r1]?.[c1];
    winLineEl.style.color = winnerMark === 'O' ? '#f472b6' : '#38bdf8';
    winLineEl.style.stroke = 'currentColor';
    winLineEl.setAttribute('x1', String(coord(c1)));
    winLineEl.setAttribute('y1', String(coord(r1)));
    winLineEl.setAttribute('x2', String(coord(c3)));
    winLineEl.setAttribute('y2', String(coord(r3)));
    winLineEl.style.opacity = '1';
    winLineEl.classList.remove('animate');
    void winLineEl.getBoundingClientRect();
    winLineEl.classList.add('animate');
  }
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
  clearWinLine();
  sessionHistory = [];
  renderSessionHistory();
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

async function submitTttMove(row, col) {
  if (!socket.connected || State.pendingMove || State.status !== 'PLAYING') return;
  if (State.currentTurn !== State.myMark) return;
  if (State.board?.[row]?.[col]) return;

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
    setTttFeedback(formatTttError(res), true);
  }
}

async function handleCellClick(e) {
  const row = Number(e.currentTarget.dataset.row);
  const col = Number(e.currentTarget.dataset.col);
  await submitTttMove(row, col);
}

export function initTttUI({ onLeave, onReturnToLobby = () => {} }) {
  leaveCallback = onLeave;
  returnToLobbyCallback = onReturnToLobby;

  if (tttReturnLobbyBtn) {
    tttReturnLobbyBtn.addEventListener('click', () => returnToLobbyCallback(tttReturnLobbyBtn));
  }
  if (tttResultLobbyBtn) {
    tttResultLobbyBtn.addEventListener('click', () => returnToLobbyCallback(tttResultLobbyBtn));
  }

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
