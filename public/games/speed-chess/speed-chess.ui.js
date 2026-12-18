import { $, setButtonLabel } from '../../scripts/core/dom.js';
import { launchConfetti, stopConfetti } from '../../scripts/core/confetti.js';
import { State } from '../../scripts/state/store.js';
import { socket, emitWithAck } from '../../scripts/services/socket.service.js';
import { createSc3DController } from './speed-chess.3d.js';

const GLYPHS = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
};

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
let sc3d = null;
let use3d = false;
let scEpoch = 0;

export function disposeSc3D() {
  scEpoch += 1;
  if (sc3d) {
    sc3d.dispose();
    sc3d = null;
  }
  use3d = false;
  scStage3d?.classList.add('hidden');
  boardWrapEl?.classList.remove('has-3d');
}

async function ensureSc3D(myEpoch) {
  if (!scStage3d) return;
  if (!sc3d) {
    sc3d = createSc3DController({
      container: scStage3d,
      onSquareSelect: (r, c) => handleSquareClick(r, c),
      onFallback: () => {
        use3d = false;
        scStage3d.classList.add('hidden');
        boardWrapEl?.classList.remove('has-3d');
      },
    });
  }
  const ctrl = sc3d;
  if (!ctrl.isReady()) {
    await ctrl.init();
    if (myEpoch !== scEpoch || ctrl !== sc3d) {
      ctrl.dispose();
      return;
    }
    if (ctrl.isReady()) {
      use3d = true;
      scStage3d.classList.remove('hidden');
      boardWrapEl?.classList.add('has-3d');
      renderSc();
    }
  } else if (myEpoch === scEpoch) {
    use3d = true;
    scStage3d.classList.remove('hidden');
    boardWrapEl?.classList.add('has-3d');
    ctrl.start();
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
    emitWithAck('make-move', { type: 'flag', expectedVersion: gs.version });
    rafId = null;
    return;
  }

  rafId = requestAnimationFrame(tickClock);
}

export function showScView(visible) {
  const wasHidden = viewEl.classList.contains('hidden');
  viewEl.classList.toggle('hidden', !visible);
  if (visible) {
    if (wasHidden || !sc3d) {
      const myEpoch = ++scEpoch;
      ensureSc3D(myEpoch);
    } else if (sc3d.isReady()) {
      use3d = true;
      scStage3d?.classList.remove('hidden');
      boardWrapEl?.classList.add('has-3d');
      sc3d.start();
    }
  } else {
    scEpoch += 1;
    sc3d?.stop();
    stopClockLoop();
    selectedSquare = null;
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
  bottomCaptured.textContent = [...(gs.captured?.[myColor] || [])].sort(sortCap).map(t => GLYPHS[oppColor][t]).join('');
  topCaptured.textContent = [...(gs.captured?.[oppColor] || [])].sort(sortCap).map(t => GLYPHS[myColor][t]).join('');

  const serverElapsed = Math.max(0, (gs.serverNow || Date.now()) - (gs.lastTurnStartedAt || gs.serverNow || Date.now()));
  const baseW = gs.turn === 'w' && gs.status === 'playing' ? Math.max(0, gs.clocks.w - serverElapsed) : gs.clocks.w;
  const baseB = gs.turn === 'b' && gs.status === 'playing' ? Math.max(0, gs.clocks.b - serverElapsed) : gs.clocks.b;
  clockSnapshot = { w: baseW, b: baseB, syncedAt: Date.now() };
  bottomClock.textContent = formatClock(myColor === 'w' ? baseW : baseB);
  topClock.textContent = formatClock(oppColor === 'w' ? baseW : baseB);

  stopClockLoop();
  if (gs.status === 'playing') {
    rafId = requestAnimationFrame(tickClock);
    statusBanner.textContent = gs.inCheck
      ? `⚠️ ${gs.turn === 'w' ? 'White' : 'Black'} is in CHECK!`
      : (isMyTurn ? 'Your turn — make a move!' : `${State.oppName || 'Opponent'}'s turn…`);
  } else {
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
      sq.setAttribute('aria-label', `${files[c]}${8 - r}`);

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

      if (selectedSquare && selectedSquare.r === r && selectedSquare.c === c) {
        sq.classList.add('selected');
      }

      const piece = gs.board?.[r]?.[c];
      if (piece) {
        if (piece.type === 'k' && piece.color === gs.turn && gs.inCheck) {
          sq.classList.add('in-check');
        }
        const pEl = document.createElement('span');
        pEl.className = `sc-piece ${piece.color}`;
        pEl.textContent = GLYPHS[piece.color][piece.type];
        sq.appendChild(pEl);
      }

      const legalMove = legalForSelected.find(m => m.to.r === r && m.to.c === c);
      if (legalMove) {
        const dot = document.createElement('span');
        dot.className = legalMove.capture ? 'sc-legal-capture' : 'sc-legal-dot';
        sq.appendChild(dot);
      }

      sq.addEventListener('click', () => handleSquareClick(r, c));
      boardEl.appendChild(sq);
    }
  }

  if (use3d && sc3d?.isReady()) {
    let inCheckKing = null;
    if (gs.inCheck) {
      for (let rr = 0; rr < 8; rr++) {
        for (let cc = 0; cc < 8; cc++) {
          const pc = gs.board?.[rr]?.[cc];
          if (pc && pc.type === 'k' && pc.color === gs.turn) {
            inCheckKing = { r: rr, c: cc };
          }
        }
      }
    }
    if (gs.inCheck && gs.status === 'playing') {
      setScFeedback(isMyTurn ? 'Check! Protect your King.' : 'Check! Opponent is in check.', isMyTurn);
    }
    if (historyEl) {
      historyEl.scrollTop = historyEl.scrollHeight;
    }
    sc3d.syncBoard(gs.board, {
      perspective: myColor,
      selectedSquare,
      legalTargets: legalForSelected.map((m) => m.to),
      lastMove: gs.lastMove || null,
      inCheckKing,
    });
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
  for (let i = 0; i < hist.length; i += 2) {
    const row = document.createElement('div');
    row.className = 'sc-move-row';
    row.innerHTML = `<span class="sc-move-num">${hist[i].moveNumber}.</span><span>${hist[i].san}</span><span>${hist[i + 1]?.san || ''}</span>`;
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
