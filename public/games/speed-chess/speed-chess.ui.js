import { $, setButtonLabel } from '../../scripts/core/dom.js';
import { launchConfetti, stopConfetti } from '../../scripts/core/confetti.js';
import { State } from '../../scripts/state/store.js';
import { socket, emitWithAck } from '../../scripts/services/socket.service.js';

const GLYPHS = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
};
const PIECE_NAMES = { k: 'King', q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight', p: 'Pawn' };
const PIECE_VALUES = { q: 9, r: 5, b: 3, n: 3, p: 1 };

const PIECE_PATHS = {
  p: '<path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"/>',
  r: '<path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5l-3 3H14l-3-3zM14 17h17v12.5H14V17zM12 29.5l2-2h17l2 2H12z"/>',
  n: '<path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"/><path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"/><circle cx="15.5" cy="14.5" r="1.2"/>',
  b: '<path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2zM15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/><circle cx="22.5" cy="8" r="2.5"/><path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5"/>',
  q: '<circle cx="6" cy="12" r="2.5"/><circle cx="14" cy="9" r="2.5"/><circle cx="22.5" cy="8" r="2.5"/><circle cx="31" cy="9" r="2.5"/><circle cx="39" cy="12" r="2.5"/><path d="M9 26c8.5-1.5 21-1.5 27 0l2-12-7 11V11l-5.5 13.5-3-15-3 15-5.5-14V25L7 14l2 12z"/><path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/>',
  k: '<path d="M22.5 11.63V6M20 8h5"/><path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"/><path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"/>',
};

function createPieceSvg(color, type) {
  const fill = color === 'w' ? '#fbf3e4' : '#26211e';
  const stroke = color === 'w' ? '#2c1d12' : '#d6c3aa';
  const paths = PIECE_PATHS[type] || '';
  return `<svg viewBox="0 0 45 45" aria-hidden="true"><g fill="${fill}" stroke="${stroke}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${paths}</g></svg>`;
}

const viewEl = $('sc-view');
const boardEl = $('sc-board');
const boardWrapEl = boardEl?.parentElement;
const scStage3d = $('sc-3d-stage');
const topBar = $('sc-bar-top');
const bottomBar = $('sc-bar-bottom');
const topName = $('sc-name-top');
const bottomName = $('sc-name-bottom');
const topClock = $('sc-clock-top');
const bottomClock = $('sc-clock-bottom');
const topCaptured = $('sc-captured-top');
const bottomCaptured = $('sc-captured-bottom');
const roomBadge = $('sc-room-badge');
const timeControlBadge = $('sc-tc-badge');
const statusBanner = $('sc-status-banner');
const historyEl = $('sc-history');
const feedbackEl = $('sc-feedback');
const resignBtn = $('sc-resign-btn');
const returnLobbyBtn = $('sc-return-lobby-btn');
const leaveGameBtn = $('sc-leave-game-btn');

const resultOverlay = $('sc-result-overlay');
const resultEmoji = $('sc-result-emoji');
const resultTitle = $('sc-result-title');
const resultSub = $('sc-result-subtitle');
const restartActions = $('sc-restart-actions');
const playAgainBtn = $('sc-play-again-btn');
const resultLobbyBtn = $('sc-result-lobby-btn');
const declineRestartBtn = $('sc-decline-restart-btn');
const leaveBtn = $('sc-leave-btn');
const restartWaiting = $('sc-restart-waiting');
const cancelRestartBtn = $('sc-cancel-restart-btn');
const disconnectActions = $('sc-disconnect-actions');
const leaveBtnDisc = $('sc-leave-btn-disc');

let leaveCallback = () => {};
let returnToLobbyCallback = () => {};
let selectedSquare = null;
let rafId = null;
let clockSnapshot = null;
let flagSentForVersion = -1;
let resignArmed = false;
let resignTimer = null;

function resetResignConfirm() {
  resignArmed = false;
  if (resignTimer) {
    clearTimeout(resignTimer);
    resignTimer = null;
  }
  if (resignBtn) {
    resignBtn.textContent = 'Resign';
    resignBtn.classList.remove('btn-resign-confirm');
  }
}

function formatClock(ms) {
  const clamped = Math.max(0, ms);
  const totalTenths = Math.ceil(clamped / 100);
  const minutes = Math.floor(totalTenths / 600);
  const seconds = Math.floor((totalTenths % 600) / 10);
  const tenths = totalTenths % 10;
  const minStr = String(minutes).padStart(2, '0');
  const secStr = String(seconds).padStart(2, '0');
  return clamped < 20000 ? `${minStr}:${secStr}.${tenths}` : `${minStr}:${secStr}`;
}

function stopClockLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}

function tickClock() {
  const gs = State.gameState;
  if (!gs || gs.status !== 'playing' || !clockSnapshot) {
    rafId = null;
    return;
  }
  const elapsed = Math.max(0, Date.now() - clockSnapshot.syncedAt);
  const wMs = gs.turn === 'w' ? Math.max(0, clockSnapshot.w - elapsed) : clockSnapshot.w;
  const bMs = gs.turn === 'b' ? Math.max(0, clockSnapshot.b - elapsed) : clockSnapshot.b;

  const myColor = gs.yourColor || 'w';
  const myMs = myColor === 'w' ? wMs : bMs;
  const oppMs = myColor === 'w' ? bMs : wMs;

  bottomClock.textContent = formatClock(myMs);
  topClock.textContent = formatClock(oppMs);
  bottomBar.classList.toggle('low-time', myMs > 0 && myMs < 20000);
  topBar.classList.toggle('low-time', oppMs > 0 && oppMs < 20000);

  const activeMs = gs.turn === 'w' ? wMs : bMs;
  if (activeMs <= 0 && flagSentForVersion !== gs.version && socket.connected) {
    flagSentForVersion = gs.version;
    rafId = null;
    emitWithAck('make-move', { type: 'flag', expectedVersion: gs.version }).then((res) => {
      if (!res?.ok && State.gameState?.status === 'playing' && !viewEl?.classList.contains('hidden')) {
        flagSentForVersion = -1;
        setTimeout(() => {
          if (!rafId && State.gameState?.status === 'playing' && !viewEl?.classList.contains('hidden')) {
            rafId = requestAnimationFrame(tickClock);
          }
        }, 250);
      }
    });
    return;
  }

  rafId = requestAnimationFrame(tickClock);
}

export function showScView(visible) {
  viewEl.classList.toggle('hidden', !visible);
  if (!visible) {
    stopClockLoop();
    selectedSquare = null;
    flagSentForVersion = -1;
    resetResignConfirm();
  }
}

export function setScFeedback(message = '', isError = false) {
  if (!feedbackEl) return;
  feedbackEl.textContent = message;
  feedbackEl.classList.toggle('error', Boolean(isError));
}

export function renderSc() {
  const gs = State.gameState;
  if (!gs) return;

  if (gs.version === 0) {
    flagSentForVersion = -1;
  }
  if (gs.status !== 'playing') {
    resetResignConfirm();
  }

  roomBadge.textContent = State.roomCode;
  timeControlBadge.textContent = gs.timeControl || '3+0';
  if (returnLobbyBtn) returnLobbyBtn.classList.toggle('hidden', !State.isHost);
  if (resultLobbyBtn) resultLobbyBtn.classList.toggle('hidden', !State.isHost);
  if (resignBtn) resignBtn.disabled = gs.status !== 'playing';

  const myColor = gs.yourColor || 'w';
  const oppColor = myColor === 'w' ? 'b' : 'w';
  const isMyTurn = gs.status === 'playing' && gs.turn === myColor;

  bottomName.textContent = `${State.myName} (${myColor === 'w' ? 'White' : 'Black'})`;
  topName.textContent = `${State.oppName || 'Opponent'} (${oppColor === 'w' ? 'White' : 'Black'})`;
  bottomBar.classList.toggle('active', isMyTurn);
  topBar.classList.toggle('active', gs.status === 'playing' && !isMyTurn);

  const order = { q: 1, r: 2, b: 3, n: 4, p: 5 };
  const sortCap = (a, b) => order[a] - order[b];
  const myCapList = [...(gs.captured?.[myColor] || [])].sort(sortCap);
  const oppCapList = [...(gs.captured?.[oppColor] || [])].sort(sortCap);
  const myPts = myCapList.reduce((sum, t) => sum + (PIECE_VALUES[t] || 0), 0);
  const oppPts = oppCapList.reduce((sum, t) => sum + (PIECE_VALUES[t] || 0), 0);
  const diff = myPts - oppPts;
  bottomCaptured.textContent = `${myCapList.map(t => GLYPHS[oppColor][t]).join('')}${diff > 0 ? ` +${diff}` : ''}`;
  topCaptured.textContent = `${oppCapList.map(t => GLYPHS[myColor][t]).join('')}${diff < 0 ? ` +${-diff}` : ''}`;

  const serverElapsed = Math.max(0, (gs.serverNow || Date.now()) - (gs.lastTurnStartedAt || gs.serverNow || Date.now()));
  const baseW = gs.turn === 'w' && gs.status === 'playing' ? Math.max(0, gs.clocks.w - serverElapsed) : gs.clocks.w;
  const baseB = gs.turn === 'b' && gs.status === 'playing' ? Math.max(0, gs.clocks.b - serverElapsed) : gs.clocks.b;
  clockSnapshot = { w: baseW, b: baseB, syncedAt: Date.now() };
  bottomClock.textContent = formatClock(myColor === 'w' ? baseW : baseB);
  topClock.textContent = formatClock(oppColor === 'w' ? baseW : baseB);

  stopClockLoop();
  statusBanner.classList.remove('is-check', 'is-your-turn', 'is-finished');
  if (gs.status === 'playing') {
    rafId = requestAnimationFrame(tickClock);
    if (gs.inCheck) {
      statusBanner.classList.add('is-check');
      statusBanner.textContent = `⚠️ ${gs.turn === 'w' ? 'White' : 'Black'} is in CHECK!`;
    } else if (isMyTurn) {
      statusBanner.classList.add('is-your-turn');
      statusBanner.textContent = 'Your turn — make a move!';
    } else {
      statusBanner.textContent = `${State.oppName || 'Opponent'}'s turn…`;
    }
  } else {
    statusBanner.classList.add('is-finished');
    statusBanner.textContent = gs.winReason || 'Match Complete';
  }

  renderScBoard(gs, myColor);
  renderScHistory(gs);

  if (gs.status === 'finished') {
    showScResult(gs);
  } else {
    hideScResult();
  }
}

function renderScBoard(gs, myColor) {
  boardEl.innerHTML = '';
  const files = 'abcdefgh';
  const rows = myColor === 'b' ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const cols = myColor === 'b' ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const legalForSelected = selectedSquare
    ? (gs.legalMoves || []).filter(m => m.from.r === selectedSquare.r && m.from.c === selectedSquare.c)
    : [];

  for (const r of rows) {
    for (const c of cols) {
      const sq = document.createElement('button');
      sq.type = 'button';
      const isLight = (r + c) % 2 === 0;
      sq.className = `sc-square ${isLight ? 'light' : 'dark'}`;
      sq.dataset.r = String(r);
      sq.dataset.c = String(c);

      const piece = gs.board?.[r]?.[c];
      const legalMove = legalForSelected.find(m => m.to.r === r && m.to.c === c);
      const isSelected = Boolean(selectedSquare && selectedSquare.r === r && selectedSquare.c === c);
      const pieceLabel = piece ? `${piece.color === 'w' ? 'White' : 'Black'} ${PIECE_NAMES[piece.type] || 'Piece'}` : 'empty';
      const moveSuffix = legalMove ? (legalMove.capture ? ', legal capture' : ', legal move') : '';
      sq.setAttribute('aria-label', `${files[c]}${8 - r}, ${pieceLabel}${moveSuffix}`);
      sq.setAttribute('aria-selected', isSelected ? 'true' : 'false');

      if (c === cols[0]) {
        const rk = document.createElement('span');
        rk.className = 'sc-coord-rank';
        rk.textContent = String(8 - r);
        sq.appendChild(rk);
      }
      if (r === rows[rows.length - 1]) {
        const fl = document.createElement('span');
        fl.className = 'sc-coord-file';
        fl.textContent = files[c];
        sq.appendChild(fl);
      }

      if (gs.lastMove &&
        ((gs.lastMove.from.r === r && gs.lastMove.from.c === c) ||
          (gs.lastMove.to.r === r && gs.lastMove.to.c === c))) {
        sq.classList.add('last-move');
      }

      if (isSelected) {
        sq.classList.add('selected');
      }

      if (piece) {
        if (piece.type === 'k' && piece.color === gs.turn && gs.inCheck) {
          sq.classList.add('in-check');
        }
        const pEl = document.createElement('span');
        pEl.className = `sc-piece ${piece.color}`;
        pEl.innerHTML = createPieceSvg(piece.color, piece.type);
        sq.appendChild(pEl);
      }

      if (legalMove) {
        const dot = document.createElement('span');
        dot.className = legalMove.capture ? 'sc-legal-capture' : 'sc-legal-dot';
        sq.appendChild(dot);
      }

      sq.addEventListener('click', () => handleSquareClick(r, c));
      sq.addEventListener('keydown', (e) => {
        const dir = myColor === 'b' ? -1 : 1;
        let dr = 0;
        let dc = 0;
        if (e.key === 'ArrowUp') dr = -dir;
        else if (e.key === 'ArrowDown') dr = dir;
        else if (e.key === 'ArrowLeft') dc = -dir;
        else if (e.key === 'ArrowRight') dc = dir;
        else if (e.key === 'Escape' && selectedSquare) {
          selectedSquare = null;
          renderScBoard(gs, myColor);
          boardEl.querySelector(`.sc-square[data-r="${r}"][data-c="${c}"]`)?.focus();
          return;
        } else {
          return;
        }
        e.preventDefault();
        const nr = Math.max(0, Math.min(7, r + dr));
        const nc = Math.max(0, Math.min(7, c + dc));
        boardEl.querySelector(`.sc-square[data-r="${nr}"][data-c="${nc}"]`)?.focus();
      });
      boardEl.appendChild(sq);
    }
  }

  if (gs.inCheck && gs.status === 'playing') {
    const isMyTurnNow = gs.turn === (gs.yourColor || 'w');
    setScFeedback(isMyTurnNow ? 'Check! Protect your King.' : 'Check! Opponent is in check.', isMyTurnNow);
  }
  if (historyEl) {
    historyEl.scrollTop = historyEl.scrollHeight;
  }
}

async function handleSquareClick(r, c) {
  const gs = State.gameState;
  if (!gs || gs.status !== 'playing' || gs.turn !== gs.yourColor || State.pendingMove || !socket.connected) return;

  const legalMove = selectedSquare
    ? (gs.legalMoves || []).find(m => m.from.r === selectedSquare.r && m.from.c === selectedSquare.c && m.to.r === r && m.to.c === c)
    : null;

  if (legalMove) {
    const from = { ...selectedSquare };
    selectedSquare = null;
    State.pendingMove = true;
    const res = await emitWithAck('make-move', {
      from,
      to: { r, c },
      expectedVersion: State.version,
    });
    State.pendingMove = false;
    if (!res.ok) {
      setScFeedback(res.message || 'Illegal move.', true);
      renderSc();
    }
    return;
  }

  const piece = gs.board?.[r]?.[c];
  if (piece && piece.color === gs.yourColor) {
    selectedSquare = { r, c };
  } else {
    selectedSquare = null;
  }
  renderScBoard(gs, gs.yourColor);
}

function renderScHistory(gs) {
  historyEl.innerHTML = '';
  const hist = gs.history || [];
  if (hist.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'sc-history-empty';
    empty.style.cssText = 'padding:18px 12px;text-align:center;color:var(--text-muted);font-size:0.84rem;';
    empty.textContent = 'White to move — select a piece to start the clock.';
    historyEl.appendChild(empty);
    return;
  }
  for (let i = 0; i < hist.length; i += 2) {
    const row = document.createElement('div');
    row.className = 'sc-move-row';
    const numSpan = document.createElement('span');
    numSpan.className = 'sc-move-num';
    numSpan.textContent = `${hist[i].moveNumber}.`;
    const wSpan = document.createElement('span');
    wSpan.textContent = hist[i].san || '';
    const bSpan = document.createElement('span');
    bSpan.textContent = hist[i + 1]?.san || '';
    row.append(numSpan, wSpan, bSpan);
    historyEl.appendChild(row);
  }
  historyEl.scrollTop = historyEl.scrollHeight;
}

function showScResult(gs) {
  stopClockLoop();
  const iWon = gs.winnerPlayerId === State.playerId;
  if (!gs.winner) {
    resultEmoji.textContent = '🤝';
    resultTitle.textContent = 'Match Drawn';
  } else if (iWon) {
    resultEmoji.textContent = '👑';
    resultTitle.textContent = 'You Win!';
    launchConfetti('#10b981');
  } else {
    resultEmoji.textContent = '♟️';
    resultTitle.textContent = `${gs.winnerName || 'Opponent'} Wins!`;
  }
  resultSub.textContent = gs.winReason || 'Match complete.';
  syncScRestartOverlay();
  resultOverlay.classList.remove('hidden');
}

export function syncScRestartOverlay(customMsg = null) {
  restartActions.style.display = '';
  disconnectActions.classList.add('hidden');
  playAgainBtn.disabled = false;
  declineRestartBtn.disabled = false;

  if (State.restartPending) {
    if (State.iAskedRestart) {
      restartActions.style.display = 'none';
      restartWaiting.classList.remove('hidden');
    } else {
      restartWaiting.classList.add('hidden');
      setButtonLabel(playAgainBtn, 'Accept Rematch');
      declineRestartBtn.classList.remove('hidden');
      resultSub.textContent = `${State.restartRequestedBy || 'Opponent'} wants a rematch!`;
    }
  } else {
    restartWaiting.classList.add('hidden');
    setButtonLabel(playAgainBtn, 'Play Again');
    declineRestartBtn.classList.add('hidden');
    if (customMsg) resultSub.textContent = customMsg;
  }
}

export function hideScResult() {
  resultOverlay.classList.add('hidden');
  disconnectActions.classList.add('hidden');
}

export function showScClosedOverlay(title, subtitle) {
  stopClockLoop();
  stopConfetti();
  resultEmoji.textContent = '🚪';
  resultTitle.textContent = title;
  resultSub.textContent = subtitle;
  restartActions.style.display = 'none';
  restartWaiting.classList.add('hidden');
  disconnectActions.classList.remove('hidden');
  resultOverlay.classList.remove('hidden');
}

export function initScUI({ onLeave, onReturnToLobby = () => {} }) {
  leaveCallback = onLeave;
  returnToLobbyCallback = onReturnToLobby;

  returnLobbyBtn?.addEventListener('click', () => returnToLobbyCallback(returnLobbyBtn));
  resultLobbyBtn?.addEventListener('click', () => returnToLobbyCallback(resultLobbyBtn));

  resignBtn?.addEventListener('click', async () => {
    if (!socket.connected || State.gameState?.status !== 'playing') return;
    if (!resignArmed) {
      resignArmed = true;
      resignBtn.textContent = 'Confirm Resign?';
      resignBtn.classList.add('btn-resign-confirm');
      resignTimer = setTimeout(resetResignConfirm, 3000);
      return;
    }
    resetResignConfirm();
    await emitWithAck('make-move', { type: 'resign', expectedVersion: State.version });
  });

  playAgainBtn.addEventListener('click', async () => {
    if (State.iAskedRestart || !socket.connected) return;
    playAgainBtn.disabled = true;
    declineRestartBtn.disabled = true;
    const res = await emitWithAck('request-rematch', {});
    if (!res.ok) {
      playAgainBtn.disabled = false;
      declineRestartBtn.disabled = false;
      setScFeedback(res.message || 'Could not request rematch.', true);
    } else if (res.outcome === 'pending') {
      State.status = 'RESTART_PENDING';
      State.restartPending = true;
      State.iAskedRestart = true;
      syncScRestartOverlay();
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
