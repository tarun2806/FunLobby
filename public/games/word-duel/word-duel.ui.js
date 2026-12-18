import { $, setButtonLabel } from '../../scripts/core/dom.js';
import { launchConfetti, stopConfetti } from '../../scripts/core/confetti.js';
import { State } from '../../scripts/state/store.js';
import { socket, emitWithAck } from '../../scripts/services/socket.service.js';
import { createWd3DController } from './word-duel.3d.js';

const viewEl = $('wd-view');
const wdStage3d = $('wd-3d-stage');
const roomBadge = $('wd-room-badge');
const roundBadge = $('wd-round-badge');
const timerEl = $('wd-timer');
const playersEl = $('wd-players');
const previewPill = $('wd-preview-pill');
const boardWrap = $('wd-board-wrap');
const gridEl = $('wd-grid');
const connectorSvg = $('wd-connector-svg');
const submitBtn = $('wd-submit-btn');
const clearBtn = $('wd-clear-btn');
const wordFeedEl = $('wd-word-feed');
const feedbackEl = $('wd-feedback');
const returnLobbyBtn = $('wd-return-lobby-btn');
const leaveGameBtn = $('wd-leave-game-btn');

const resultOverlay = $('wd-result-overlay');
const resultEmoji = $('wd-result-emoji');
const resultTitle = $('wd-result-title');
const resultSub = $('wd-result-subtitle');
const resultsGrid = $('wd-results-grid');
const restartActions = $('wd-restart-actions');
const playAgainBtn = $('wd-play-again-btn');
const resultLobbyBtn = $('wd-result-lobby-btn');
const declineRestartBtn = $('wd-decline-restart-btn');
const leaveBtn = $('wd-leave-btn');
const restartWaiting = $('wd-restart-waiting');
const cancelRestartBtn = $('wd-cancel-restart-btn');
const disconnectActions = $('wd-disconnect-actions');
const leaveBtnDisc = $('wd-leave-btn-disc');

let leaveCallback = () => {};
let returnToLobbyCallback = () => {};
let activePath = [];
let isDragging = false;
let roundEndTs = 0;
let countdownTimer = null;
let flashTimer = null;
let wd3d = null;
let wdUse3d = false;

async function ensureWd3D() {
  if (!wdStage3d) return;
  if (!wd3d) {
    wd3d = createWd3DController({
      container: wdStage3d,
      onFallback: () => {
        wdUse3d = false;
        wdStage3d.classList.add('hidden');
      },
    });
  }
  if (!wd3d.isReady()) {
    await wd3d.init();
    if (wd3d.isReady()) {
      wdUse3d = true;
      wdStage3d.classList.remove('hidden');
      if (State.gameState?.board) wd3d.syncBoard(State.gameState.board, activePath);
    }
  }
}

export function showWdView(visible) {
  viewEl.classList.toggle('hidden', !visible);
  if (visible) {
    ensureWd3D();
    wd3d?.start();
  } else {
    wd3d?.stop();
    stopCountdown();
    activePath = [];
    isDragging = false;
  }
}

export function setWdFeedback(message = '', isError = false) {
  if (!feedbackEl) return;
  feedbackEl.textContent = message;
  feedbackEl.classList.toggle('error', Boolean(isError));
}

function stopCountdown() {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
}

function updateTimerDisplay() {
  const gs = State.gameState;
  if (!gs || gs.phase !== 'active-round') {
    timerEl.textContent = gs?.phase === 'round-results' ? 'NEXT' : '0';
    timerEl.classList.remove('urgent');
    return;
  }
  const secs = Math.max(0, Math.ceil((roundEndTs - Date.now()) / 1000));
  timerEl.textContent = String(secs);
  timerEl.classList.toggle('urgent', secs <= 10 && secs > 0);
}

function startCountdown(timeLeftMs) {
  stopCountdown();
  roundEndTs = Date.now() + (timeLeftMs || 0);
  updateTimerDisplay();
  countdownTimer = setInterval(updateTimerDisplay, 250);
}

function flashPill(text, cls) {
  if (flashTimer) clearTimeout(flashTimer);
  previewPill.textContent = text;
  previewPill.className = `wd-preview-pill ${cls}`;
  flashTimer = setTimeout(() => {
    if (!isDragging && activePath.length === 0) {
      previewPill.textContent = 'SWIPE OR TAP TILES';
      previewPill.className = 'wd-preview-pill';
    }
  }, 950);
}

function updateSelectionVisuals() {
  const gs = State.gameState;
  const board = gs?.board || [];
  gridEl.querySelectorAll('.wd-tile').forEach((el, idx) => {
    el.classList.toggle('active', activePath.includes(idx));
  });

  const word = activePath.map(i => board[i]?.char || '').join('');
  previewPill.textContent = word || 'SWIPE OR TAP TILES';
  previewPill.className = `wd-preview-pill${word.length >= 3 ? ' valid' : ''}`;
  if (submitBtn) submitBtn.disabled = word.length < 3 || gs?.phase !== 'active-round';
  if (clearBtn) clearBtn.disabled = activePath.length === 0;

  const wrapRect = boardWrap.getBoundingClientRect();
  if (!wrapRect.width) {
    connectorSvg.innerHTML = '';
    return;
  }
  const points = activePath.map((idx) => {
    const r = gridEl.children[idx]?.getBoundingClientRect();
    if (!r) return null;
    return `${r.left - wrapRect.left + r.width / 2},${r.top - wrapRect.top + r.height / 2}`;
  }).filter(Boolean);

  connectorSvg.innerHTML = points.length > 1
    ? `<polyline points="${points.join(' ')}" fill="none" stroke="#38bdf8" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" opacity="0.65"/>`
    : '';
}

function canExtendPath(idx) {
  const board = State.gameState?.board || [];
  if (!board[idx] || activePath.includes(idx)) return false;
  if (activePath.length === 0) return true;
  const prev = board[activePath[activePath.length - 1]];
  const curr = board[idx];
  return Math.abs(prev.row - curr.row) <= 1 && Math.abs(prev.col - curr.col) <= 1;
}

async function submitCurrentWord() {
  const gs = State.gameState;
  if (!gs || gs.phase !== 'active-round' || activePath.length < 3 || !socket.connected) {
    activePath = [];
    updateSelectionVisuals();
    return;
  }

  const pathToSubmit = [...activePath];
  activePath = [];
  updateSelectionVisuals();

  const res = await emitWithAck('make-move', { path: pathToSubmit });
  if (!res.ok) {
    flashPill(res.message || 'Invalid word', 'error');
    return;
  }
  const submitted = res.lastMove;
  if (submitted?.word) {
    flashPill(`${submitted.word} +${submitted.score}`, 'valid');
  }
}

export function renderWd() {
  const gs = State.gameState;
  if (!gs) return;

  roomBadge.textContent = State.roomCode;
  roundBadge.textContent = `Round ${gs.round} / ${gs.maxRounds}`;
  if (returnLobbyBtn) returnLobbyBtn.classList.toggle('hidden', !State.isHost);
  if (resultLobbyBtn) resultLobbyBtn.classList.toggle('hidden', !State.isHost);
  if (wdUse3d && wd3d?.isReady() && gs.board) wd3d.syncBoard(gs.board, activePath);

  if (gs.phase === 'active-round') {
    startCountdown(gs.timeLeftMs);
  } else {
    stopCountdown();
    updateTimerDisplay();
  }

  // Players strip
  playersEl.innerHTML = '';
  for (const p of (gs.players || [])) {
    const card = document.createElement('div');
    card.className = `wd-player-card${p.isYou ? ' is-you' : ''}`;
    if (p.playerId) card.dataset.playerId = p.playerId;

    const head = document.createElement('div');
    head.className = 'wd-player-head';
    head.innerHTML = `<span>${p.name}${p.isYou ? ' (You)' : ''}</span><span>${p.totalScore} pts</span>`;

    const meta = document.createElement('div');
    meta.className = 'wd-player-meta';
    meta.textContent = `${p.wordCount} ${p.wordCount === 1 ? 'word' : 'words'} this round`;

    card.append(head, meta);
    playersEl.appendChild(card);
  }

  // Board tiles (re-render only when board changes or grid empty)
  const boardSig = (gs.board || []).map(t => `${t.char}:${t.bonus || ''}`).join('|');
  if (gridEl.dataset.boardSig !== boardSig) {
    gridEl.dataset.boardSig = boardSig;
    gridEl.innerHTML = '';
    activePath = [];
    (gs.board || []).forEach((tile, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wd-tile';
      btn.dataset.idx = String(idx);
      btn.setAttribute('aria-label', `${tile.char}, ${tile.points} points${tile.bonus ? `, ${tile.bonus}` : ''}`);
      btn.innerHTML = `
        ${tile.bonus ? `<span class="wd-tile-bonus b-${tile.bonus}">${tile.bonus}</span>` : ''}
        <span>${tile.char}</span>
        <span class="wd-tile-pts">${tile.points}</span>
      `;
      btn.addEventListener('click', () => {
        if (gs.phase !== 'active-round' || isDragging) return;
        if (activePath.length >= 2 && activePath[activePath.length - 2] === idx) {
          activePath.pop();
          updateSelectionVisuals();
          return;
        }
        if (canExtendPath(idx)) {
          activePath.push(idx);
          updateSelectionVisuals();
        }
      });
      gridEl.appendChild(btn);
    });
    updateSelectionVisuals();
  }

  // Found words feed for current player
  const you = (gs.players || []).find(p => p.isYou);
  wordFeedEl.innerHTML = '';
  for (const w of (you?.foundWords || [])) {
    const chip = document.createElement('span');
    chip.className = 'wd-word-chip';
    chip.textContent = `${w.word} (+${w.score})`;
    wordFeedEl.appendChild(chip);
  }

  // Round results or Game Over overlay
  if (gs.phase === 'round-results' || gs.status === 'finished') {
    showWdResults(gs);
  } else {
    hideWdResult();
  }
}

function showWdResults(gs) {
  const isOver = gs.status === 'finished';
  const iWon = isOver && gs.winnerPlayerId === State.playerId;

  resultEmoji.textContent = isOver ? (iWon ? '🏆' : '🎉') : '⚔️';
  resultTitle.textContent = isOver
    ? (iWon ? 'You Won Word Duel!' : `${gs.winnerName || 'Player'} Wins!`)
    : `Round ${gs.round} Duel Breakdown`;
  resultSub.textContent = isOver
    ? 'Final standings across all rounds (duplicate words cancelled).'
    : 'Duplicate words crossed out — next round starting shortly…';

  if (iWon) launchConfetti('#22d3ee');

  resultsGrid.innerHTML = '';
  for (const r of (gs.roundResults || [])) {
    const col = document.createElement('div');
    col.className = 'wd-res-col';
    const header = document.createElement('strong');
    header.textContent = `${r.name} (+${r.roundPoints} · ${r.totalScore} pts)`;
    col.appendChild(header);

    if (!r.words?.length) {
      const empty = document.createElement('div');
      empty.style.color = 'var(--text-muted)';
      empty.textContent = 'No words';
      col.appendChild(empty);
    } else {
      for (const w of r.words) {
        const row = document.createElement('div');
        row.className = `wd-res-word ${w.isDuplicate ? 'dup' : 'uniq'}`;
        row.innerHTML = `<span>${w.word}</span><span>${w.isDuplicate ? '0' : `+${w.awarded}`}</span>`;
        col.appendChild(row);
      }
    }
    resultsGrid.appendChild(col);
  }

  if (isOver) {
    syncWdRestartOverlay();
  } else {
    restartActions.style.display = 'none';
    restartWaiting.classList.add('hidden');
    disconnectActions.classList.add('hidden');
  }
  resultOverlay.classList.remove('hidden');
}

export function syncWdRestartOverlay(customMsg = null) {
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
      resultSub.textContent = `${State.restartRequestedBy || 'A player'} wants a rematch!`;
    }
  } else {
    restartWaiting.classList.add('hidden');
    setButtonLabel(playAgainBtn, 'Play Again');
    declineRestartBtn.classList.add('hidden');
    if (customMsg) resultSub.textContent = customMsg;
  }
}

export function hideWdResult() {
  resultOverlay.classList.add('hidden');
  disconnectActions.classList.add('hidden');
}

export function showWdClosedOverlay(title, subtitle) {
  stopCountdown();
  stopConfetti();
  resultEmoji.textContent = '🚪';
  resultTitle.textContent = title;
  resultSub.textContent = subtitle;
  resultsGrid.innerHTML = '';
  restartActions.style.display = 'none';
  restartWaiting.classList.add('hidden');
  disconnectActions.classList.remove('hidden');
  resultOverlay.classList.remove('hidden');
}

function getTileAtPoint(x, y) {
  const tiles = gridEl.querySelectorAll('.wd-tile');
  for (const tile of tiles) {
    const rect = tile.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    if (Math.hypot(x - cx, y - cy) <= rect.width * 0.42) {
      return Number(tile.dataset.idx);
    }
  }
  return null;
}

export function initWdUI({ onLeave, onReturnToLobby = () => {} }) {
  leaveCallback = onLeave;
  returnToLobbyCallback = onReturnToLobby;

  if (returnLobbyBtn) {
    returnLobbyBtn.addEventListener('click', () => returnToLobbyCallback(returnLobbyBtn));
  }
  if (resultLobbyBtn) {
    resultLobbyBtn.addEventListener('click', () => returnToLobbyCallback(resultLobbyBtn));
  }

  submitBtn?.addEventListener('click', () => submitCurrentWord());
  clearBtn?.addEventListener('click', () => {
    activePath = [];
    updateSelectionVisuals();
  });

  boardWrap.addEventListener('pointerdown', (e) => {
    if (State.gameState?.phase !== 'active-round') return;
    const idx = getTileAtPoint(e.clientX, e.clientY);
    if (idx === null) return;
    isDragging = true;
    activePath = [idx];
    updateSelectionVisuals();
  });

  window.addEventListener('pointermove', (e) => {
    if (!isDragging || State.gameState?.phase !== 'active-round') return;
    const idx = getTileAtPoint(e.clientX, e.clientY);
    if (idx === null) return;
    if (activePath.length >= 2 && activePath[activePath.length - 2] === idx) {
      activePath.pop();
      updateSelectionVisuals();
      return;
    }
    if (canExtendPath(idx)) {
      activePath.push(idx);
      updateSelectionVisuals();
    }
  });

  window.addEventListener('pointerup', () => {
    if (!isDragging) return;
    isDragging = false;
    if (activePath.length >= 3) {
      submitCurrentWord();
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
      setWdFeedback(res.message || 'Could not request rematch.', true);
    } else if (res.outcome === 'pending') {
      State.status = 'RESTART_PENDING';
      State.restartPending = true;
      State.iAskedRestart = true;
      syncWdRestartOverlay();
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
