import { State } from '../../scripts/state/store.js';
import { emitWithAck } from '../../scripts/services/socket.service.js';
import { launchConfetti, stopConfetti } from '../../scripts/core/confetti.js';
import { $ } from '../../scripts/core/dom.js';

const dgView = $('dg-view');
const dgCanvas = $('dg-canvas');
const dgCtx = dgCanvas ? dgCanvas.getContext('2d') : null;
const dgRoundPill = $('dg-round-pill');
const dgWordDisplay = $('dg-word-display');
const dgTimerPill = $('dg-timer-pill');
const dgLeaderboard = $('dg-leaderboard');
const dgFeed = $('dg-feed');
const dgCloseToast = $('dg-close-toast');
const dgGuessForm = $('dg-guess-form');
const dgGuessInput = $('dg-guess-input');
const dgToolbar = $('dg-toolbar');
const dgColorsEl = $('dg-colors');
const dgSizeSelect = $('dg-size-select');
const dgUndoBtn = $('dg-undo-btn');
const dgClearBtn = $('dg-clear-btn');
const dgWordModal = $('dg-word-modal');
const dgWordModalTitle = $('dg-word-modal-title');
const dgWordChoicesEl = $('dg-word-choices');
const dgFeedback = $('dg-feedback');
const dgRoomBadge = $('dg-room-badge');
const dgReturnLobbyBtn = $('dg-return-lobby-btn');
const dgLeaveGameBtn = $('dg-leave-game-btn');

const dgResultOverlay = $('dg-result-overlay');
const dgResultEmoji = $('dg-result-emoji');
const dgResultTitle = $('dg-result-title');
const dgResultSubtitle = $('dg-result-subtitle');
const dgRestartActions = $('dg-restart-actions');
const dgPlayAgainBtn = $('dg-play-again-btn');
const dgResultLobbyBtn = $('dg-result-lobby-btn');
const dgDeclineRestartBtn = $('dg-decline-restart-btn');
const dgRestartWaiting = $('dg-restart-waiting');
const dgCancelRestartBtn = $('dg-cancel-restart-btn');
const dgDisconnectActions = $('dg-disconnect-actions');
const dgLeaveBtn = $('dg-leave-btn');
const dgLeaveBtnDisc = $('dg-leave-btn-disc');

const PALETTE = [
  '#111827', '#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4',
  '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#78350f', '#ffffff',
];

let activeColor = '#111827';
let activeSize = 6;
let isDrawing = false;
let currentStroke = null;
let dgTimerInterval = null;
let lastWinVersion = -1;
let windowListenersAttached = false;

const handleWindowEnd = async () => {
  if (!isDrawing || !currentStroke) return;
  isDrawing = false;
  const cmd = currentStroke;
  currentStroke = null;
  await emitWithAck('make-move', { type: 'canvas', cmd });
};

const handleWindowResize = () => {
  if (dgView && !dgView.classList.contains('hidden')) resizeCanvas();
};

function attachDgWindowListeners() {
  if (windowListenersAttached) return;
  window.addEventListener('mouseup', handleWindowEnd);
  window.addEventListener('touchend', handleWindowEnd);
  window.addEventListener('resize', handleWindowResize);
  windowListenersAttached = true;
}

function detachDgWindowListeners() {
  if (!windowListenersAttached) return;
  window.removeEventListener('mouseup', handleWindowEnd);
  window.removeEventListener('touchend', handleWindowEnd);
  window.removeEventListener('resize', handleWindowResize);
  windowListenersAttached = false;
}

export function showDgView(visible) {
  if (!dgView) return;
  dgView.classList.toggle('hidden', !visible);
  if (visible) {
    attachDgWindowListeners();
    resizeCanvas();
  } else {
    detachDgWindowListeners();
    isDrawing = false;
    currentStroke = null;
    if (dgTimerInterval) {
      clearInterval(dgTimerInterval);
      dgTimerInterval = null;
    }
  }
}

export function setDgFeedback(message, isError = false) {
  if (!dgFeedback) return;
  dgFeedback.textContent = message || '';
  dgFeedback.classList.toggle('error', Boolean(isError));
}

function resizeCanvas() {
  if (!dgCanvas || !dgCanvas.parentElement) return;
  const rect = dgCanvas.parentElement.getBoundingClientRect();
  if (rect.width > 0) {
    dgCanvas.width = rect.width;
    dgCanvas.height = rect.width * (9 / 16);
    if (State.gameState && State.gameId === 'draw-guess') {
      redrawCanvas(State.gameState.canvasHistory || []);
    }
  }
}

function renderStroke(cmd) {
  if (!dgCtx || !dgCanvas || !cmd || cmd.type !== 'STROKE' || !cmd.points?.length) return;
  const { width, height } = dgCanvas;
  dgCtx.strokeStyle = cmd.color || '#111827';
  dgCtx.lineWidth = ((cmd.size || 6) / 1000) * width;
  dgCtx.lineCap = 'round';
  dgCtx.lineJoin = 'round';
  dgCtx.beginPath();
  cmd.points.forEach(([nx, ny], idx) => {
    const x = nx * width;
    const y = ny * height;
    if (idx === 0) dgCtx.moveTo(x, y);
    else dgCtx.lineTo(x, y);
  });
  dgCtx.stroke();
}

function redrawCanvas(history = []) {
  if (!dgCtx || !dgCanvas) return;
  dgCtx.fillStyle = '#ffffff';
  dgCtx.fillRect(0, 0, dgCanvas.width, dgCanvas.height);
  for (const cmd of history) {
    renderStroke(cmd);
  }
}

function getNormCoords(e) {
  const rect = dgCanvas.getBoundingClientRect();
  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  const clientY = e.touches ? e.touches[0].clientY : e.clientY;
  return [
    Number(Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)).toFixed(4)),
    Number(Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)).toFixed(4)),
  ];
}

function startCountdown(gs) {
  if (dgTimerInterval) {
    clearInterval(dgTimerInterval);
    dgTimerInterval = null;
  }
  const endsAt = Date.now() + (gs.timeLeftMs || 0);
  const tick = () => {
    const rem = Math.max(0, endsAt - Date.now());
    const secs = Math.ceil(rem / 1000);
    if (dgTimerPill) {
      dgTimerPill.textContent = `${secs}s`;
      dgTimerPill.classList.toggle('urgent', gs.phase === 'DRAWING' && secs <= 15);
    }
    if (rem <= 0 && dgTimerInterval) {
      clearInterval(dgTimerInterval);
      dgTimerInterval = null;
    }
  };
  tick();
  dgTimerInterval = setInterval(tick, 200);
}

export function renderDg() {
  const gs = State.gameState;
  if (!gs || !dgView) return;

  if (dgRoomBadge) dgRoomBadge.textContent = State.roomCode || '------';
  if (dgReturnLobbyBtn) dgReturnLobbyBtn.classList.toggle('hidden', !State.isHost);
  if (dgRoundPill) dgRoundPill.textContent = `Round ${gs.round}/${gs.maxRounds}`;
  if (dgWordDisplay) dgWordDisplay.textContent = gs.wordDisplay || '—';

  startCountdown(gs);

  // Leaderboard
  if (dgLeaderboard) {
    dgLeaderboard.innerHTML = '';
    gs.players.forEach((p, idx) => {
      const row = document.createElement('div');
      row.className = `dg-player-row${p.hasGuessed ? ' guessed' : ''}${p.isDrawer ? ' drawer' : ''}`;
      const left = document.createElement('span');
      left.textContent = `${idx + 1}. ${p.isDrawer ? '✏️ ' : ''}${p.isYou ? `${p.name} (You)` : p.name}`;
      const right = document.createElement('strong');
      right.textContent = `${p.score}`;
      row.append(left, right);
      dgLeaderboard.appendChild(row);
    });
  }

  // Word choice modal
  if (dgWordModal && dgWordChoicesEl) {
    if (gs.phase === 'SELECTING_WORD') {
      dgWordModal.classList.remove('hidden');
      dgWordChoicesEl.innerHTML = '';
      if (gs.isDrawer) {
        if (dgWordModalTitle) dgWordModalTitle.textContent = 'Choose a word to draw';
        (gs.wordChoices || []).forEach((w) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn btn-primary';
          btn.textContent = w;
          btn.addEventListener('click', async () => {
            await emitWithAck('make-move', { type: 'select-word', word: w });
          });
          dgWordChoicesEl.appendChild(btn);
        });
      } else {
        const drawer = gs.players.find(p => p.isDrawer);
        if (dgWordModalTitle) dgWordModalTitle.textContent = `${drawer?.name || 'Drawer'} is choosing a word…`;
      }
    } else {
      dgWordModal.classList.add('hidden');
    }
  }

  // Toolbar & guess input visibility
  if (dgToolbar) dgToolbar.classList.toggle('hidden', !(gs.isDrawer && gs.phase === 'DRAWING'));
  if (dgGuessInput) {
    dgGuessInput.disabled = gs.isDrawer || gs.phase !== 'DRAWING';
    dgGuessInput.placeholder = gs.isDrawer ? 'You are drawing!' : 'Type your guess…';
  }

  // Close guess toast
  if (dgCloseToast) {
    dgCloseToast.classList.toggle('hidden', !gs.closeGuessToast);
    dgCloseToast.textContent = gs.closeGuessToast || '';
  }

  // Feed
  if (dgFeed) {
    dgFeed.innerHTML = '';
    (gs.feed || []).forEach((item) => {
      const div = document.createElement('div');
      div.className = `dg-feed-item ${String(item.type || '').toLowerCase()}`;
      div.textContent = item.sender ? `${item.sender}: ${item.text}` : item.text;
      dgFeed.appendChild(div);
    });
    dgFeed.scrollTop = dgFeed.scrollHeight;
  }

  if (!isDrawing) {
    redrawCanvas(gs.canvasHistory || []);
  }

  // Result overlay
  if (gs.status === 'finished' || gs.phase === 'GAME_OVER') {
    const me = gs.players.find(p => p.isYou);
    const won = me && gs.winnerPlayerId === me.playerId;
    if (dgResultEmoji) dgResultEmoji.textContent = won ? '🏆' : '🎨';
    if (dgResultTitle) dgResultTitle.textContent = won ? 'Sketch Champion!' : `${gs.winnerName || 'Winner'} Wins!`;
    if (dgResultSubtitle) dgResultSubtitle.textContent = 'Final Pictionary Standings';
    if (dgResultOverlay) dgResultOverlay.classList.remove('hidden');
    if (won && lastWinVersion !== gs.version) {
      lastWinVersion = gs.version;
      launchConfetti();
    }
    syncDgRestartOverlay();
  } else if (dgResultOverlay) {
    dgResultOverlay.classList.add('hidden');
  }
}

export function syncDgRestartOverlay(customMsg) {
  if (!dgRestartActions || !dgRestartWaiting || !dgDisconnectActions) return;
  dgDisconnectActions.classList.add('hidden');
  if (State.iAskedRestart) {
    dgRestartActions.classList.add('hidden');
    dgRestartWaiting.classList.remove('hidden');
    return;
  }
  dgRestartWaiting.classList.add('hidden');
  dgRestartActions.classList.remove('hidden');
  if (dgResultLobbyBtn) dgResultLobbyBtn.classList.toggle('hidden', !State.isHost);
  if (dgDeclineRestartBtn) dgDeclineRestartBtn.classList.toggle('hidden', !State.restartPending);
  if (customMsg && dgResultSubtitle) dgResultSubtitle.textContent = customMsg;
}

export function showDgClosedOverlay(title, msg) {
  if (!dgResultOverlay) return;
  if (dgResultEmoji) dgResultEmoji.textContent = '🚪';
  if (dgResultTitle) dgResultTitle.textContent = title || 'Room Closed';
  if (dgResultSubtitle) dgResultSubtitle.textContent = msg || 'A player left the match.';
  if (dgRestartActions) dgRestartActions.classList.add('hidden');
  if (dgRestartWaiting) dgRestartWaiting.classList.add('hidden');
  if (dgDisconnectActions) dgDisconnectActions.classList.remove('hidden');
  dgResultOverlay.classList.remove('hidden');
}

export function initDgUI({ onLeave, onReturnToLobby }) {
  if (dgColorsEl) {
    dgColorsEl.innerHTML = '';
    PALETTE.forEach((hex) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `dg-swatch${hex === activeColor ? ' active' : ''}`;
      btn.style.background = hex;
      btn.setAttribute('aria-label', `Color ${hex}`);
      btn.addEventListener('click', () => {
        activeColor = hex;
        dgColorsEl.querySelectorAll('.dg-swatch').forEach(s => s.classList.remove('active'));
        btn.classList.add('active');
      });
      dgColorsEl.appendChild(btn);
    });
  }

  dgSizeSelect?.addEventListener('change', () => {
    activeSize = Number(dgSizeSelect.value) || 6;
  });

  dgUndoBtn?.addEventListener('click', async () => {
    await emitWithAck('make-move', { type: 'canvas', cmd: { type: 'UNDO' } });
  });

  dgClearBtn?.addEventListener('click', async () => {
    await emitWithAck('make-move', { type: 'canvas', cmd: { type: 'CLEAR' } });
  });

  const canDrawNow = () => {
    const gs = State.gameState;
    return Boolean(gs && State.gameId === 'draw-guess' && gs.isDrawer && gs.phase === 'DRAWING');
  };

  const onStart = (e) => {
    if (!canDrawNow()) return;
    isDrawing = true;
    currentStroke = { type: 'STROKE', color: activeColor, size: activeSize, points: [getNormCoords(e)] };
  };

  const onMove = (e) => {
    if (!isDrawing || !canDrawNow()) return;
    currentStroke.points.push(getNormCoords(e));
    renderStroke(currentStroke);
  };

  dgCanvas?.addEventListener('mousedown', onStart);
  dgCanvas?.addEventListener('mousemove', onMove);
  dgCanvas?.addEventListener('touchstart', onStart, { passive: true });
  dgCanvas?.addEventListener('touchmove', onMove, { passive: true });

  dgGuessForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = dgGuessInput?.value.trim();
    if (!text) return;
    dgGuessInput.value = '';
    const res = await emitWithAck('make-move', { type: 'guess', text });
    if (!res?.ok) setDgFeedback(res?.error?.message || 'Could not send guess.', true);
    else setDgFeedback('');
  });

  dgPlayAgainBtn?.addEventListener('click', async () => {
    State.iAskedRestart = true;
    syncDgRestartOverlay();
    await emitWithAck('request-rematch', {});
  });
  dgCancelRestartBtn?.addEventListener('click', async () => {
    State.iAskedRestart = false;
    syncDgRestartOverlay();
    await emitWithAck('cancel-rematch', {});
  });
  dgDeclineRestartBtn?.addEventListener('click', async () => {
    await emitWithAck('decline-rematch', {});
  });
  dgReturnLobbyBtn?.addEventListener('click', onReturnToLobby);
  dgResultLobbyBtn?.addEventListener('click', onReturnToLobby);
  dgLeaveGameBtn?.addEventListener('click', () => { stopConfetti(); onLeave(); });
  dgLeaveBtn?.addEventListener('click', () => { stopConfetti(); onLeave(); });
  dgLeaveBtnDisc?.addEventListener('click', () => { stopConfetti(); onLeave(); });
}
