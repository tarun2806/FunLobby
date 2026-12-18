import { State } from '../../scripts/state/store.js';
import { emitWithAck } from '../../scripts/services/socket.service.js';
import { launchConfetti, stopConfetti } from '../../scripts/core/confetti.js';
import { $ } from '../../scripts/core/dom.js';

const ckView = $('ck-view');
const ckBoard = $('ck-board');
const ckTurnDot = $('ck-turn-dot');
const ckTurnLabel = $('ck-turn-label');
const ckAlertWrap = $('ck-alert-wrap');
const ckRedCard = $('ck-red-card');
const ckBlackCard = $('ck-black-card');
const ckRedCount = $('ck-red-count');
const ckRedKings = $('ck-red-kings');
const ckBlackCount = $('ck-black-count');
const ckBlackKings = $('ck-black-kings');
const ckHistory = $('ck-history');
const ckFeedback = $('ck-feedback');
const ckRoomBadge = $('ck-room-badge');
const ckReturnLobbyBtn = $('ck-return-lobby-btn');
const ckLeaveGameBtn = $('ck-leave-game-btn');

const ckResultOverlay = $('ck-result-overlay');
const ckResultEmoji = $('ck-result-emoji');
const ckResultTitle = $('ck-result-title');
const ckResultSubtitle = $('ck-result-subtitle');
const ckRestartActions = $('ck-restart-actions');
const ckPlayAgainBtn = $('ck-play-again-btn');
const ckResultLobbyBtn = $('ck-result-lobby-btn');
const ckDeclineRestartBtn = $('ck-decline-restart-btn');
const ckRestartWaiting = $('ck-restart-waiting');
const ckCancelRestartBtn = $('ck-cancel-restart-btn');
const ckDisconnectActions = $('ck-disconnect-actions');
const ckLeaveBtn = $('ck-leave-btn');
const ckLeaveBtnDisc = $('ck-leave-btn-disc');

let selectedPos = null;
let lastWinVersion = -1;

export function showCkView(visible) {
  if (!ckView) return;
  ckView.classList.toggle('hidden', !visible);
  if (!visible) {
    selectedPos = null;
    lastWinVersion = -1;
    stopConfetti();
    setCkFeedback('');
  }
}

function formatCkError(res, fallback = 'Illegal move.') {
  if (!res) return fallback;
  if (typeof res.message === 'string' && res.message) return res.message;
  if (typeof res.error === 'string' && res.error) return res.error;
  if (typeof res.error?.message === 'string' && res.error.message) return res.error.message;
  return fallback;
}

async function handleCkSquareClick(r, c) {
  const gs = State.gameState;
  if (!gs) return;
  const me = gs.players.find(p => p.isYou) || gs.players[0];
  const isMyTurn = gs.status === 'playing' && me && gs.turn === me.mark;
  if (!isMyTurn) return;

  const legalMoves = gs.legalMoves || [];
  if (selectedPos) {
    const chosen = legalMoves.find(
      m => m.fromR === selectedPos.r && m.fromC === selectedPos.c && m.toR === r && m.toC === c
    );
    if (chosen) {
      selectedPos = null;
      const res = await emitWithAck('make-move', {
        from: { r: chosen.fromR, c: chosen.fromC },
        to: { r: chosen.toR, c: chosen.toC },
      });
      if (!res?.ok) setCkFeedback(formatCkError(res, 'Illegal move.'), true);
      else setCkFeedback('');
      return;
    }
  }
  const piece = gs.board?.[r]?.[c];
  if (!gs.lockedJumpPos && piece && piece.color === me.mark) {
    if (legalMoves.some(m => m.fromR === r && m.fromC === c)) {
      selectedPos = { r, c };
      renderCk();
    }
  }
}

export function setCkFeedback(message, isError = false) {
  if (!ckFeedback) return;
  ckFeedback.textContent = message || '';
  ckFeedback.classList.toggle('error', Boolean(isError));
}

function toSquareNumber(r, c) {
  return r * 4 + Math.floor(c / 2) + 1;
}

export function renderCk() {
  const gs = State.gameState;
  if (!gs || !ckView) return;

  if (ckRoomBadge) ckRoomBadge.textContent = State.roomCode || '------';
  if (ckReturnLobbyBtn) ckReturnLobbyBtn.classList.toggle('hidden', !State.isHost);

  const me = gs.players.find(p => p.isYou) || gs.players[0];
  const isMyTurn = gs.status === 'playing' && me && gs.turn === me.mark;

  if (gs.lockedJumpPos) {
    selectedPos = { ...gs.lockedJumpPos };
  } else if (!isMyTurn) {
    selectedPos = null;
  }

  if (ckTurnDot) ckTurnDot.className = `ck-turn-dot ${gs.turn}`;
  if (ckTurnLabel) {
    ckTurnLabel.textContent = isMyTurn
      ? `Your Turn (${me.mark === 'red' ? 'Red' : 'Black'})`
      : `${gs.turn === 'red' ? 'Red' : 'Black'}'s Turn`;
  }

  if (ckAlertWrap) {
    ckAlertWrap.innerHTML = '';
    if (gs.lockedJumpPos) {
      ckAlertWrap.innerHTML = '<span class="ck-alert-pill multijump">Multi-Jump: Continue Jumping!</span>';
    } else if (gs.mustCapture) {
      ckAlertWrap.innerHTML = '<span class="ck-alert-pill capture">Mandatory Capture Required</span>';
    }
  }

  const redPlayer = (gs.players || []).find(p => p.mark === 'red');
  const blackPlayer = (gs.players || []).find(p => p.mark === 'black');
  const redTitleEl = ckRedCard?.firstElementChild;
  const blackTitleEl = ckBlackCard?.firstElementChild;
  if (redTitleEl && redPlayer) {
    redTitleEl.textContent = `RED · ${redPlayer.isYou ? `${redPlayer.name} (You)` : redPlayer.name}`;
  }
  if (blackTitleEl && blackPlayer) {
    blackTitleEl.textContent = `BLACK · ${blackPlayer.isYou ? `${blackPlayer.name} (You)` : blackPlayer.name}`;
  }
  if (ckRedCount) ckRedCount.textContent = String(gs.counts?.redCount ?? 0);
  if (ckRedKings) ckRedKings.textContent = `${gs.counts?.redKings ?? 0} Kings`;
  if (ckBlackCount) ckBlackCount.textContent = String(gs.counts?.blackCount ?? 0);
  if (ckBlackKings) ckBlackKings.textContent = `${gs.counts?.blackKings ?? 0} Kings`;
  if (ckRedCard) ckRedCard.classList.toggle('active', gs.turn === 'red' && gs.status === 'playing');
  if (ckBlackCard) ckBlackCard.classList.toggle('active', gs.turn === 'black' && gs.status === 'playing');

  const legalMoves = isMyTurn ? (gs.legalMoves || []) : [];
  const activeTargets = selectedPos
    ? legalMoves.filter(m => m.fromR === selectedPos.r && m.fromC === selectedPos.c)
    : [];

  const flipBoard = me?.mark === 'black';
  const rowOrder = flipBoard ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const colOrder = flipBoard ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  if (ckBoard) {
    ckBoard.innerHTML = '';
    for (const r of rowOrder) {
      for (const c of colOrder) {
        const dark = (r + c) % 2 === 1;
        const sq = document.createElement(dark ? 'button' : 'div');
        if (dark) sq.type = 'button';
        sq.className = `ck-sq ${dark ? 'dark' : 'light'}`;
        sq.dataset.r = String(r);
        sq.dataset.c = String(c);

        if (dark) {
          const sqNum = toSquareNumber(r, c);
          const num = document.createElement('span');
          num.className = 'ck-sq-num';
          num.textContent = String(sqNum);
          sq.appendChild(num);

          const targetMove = activeTargets.find(m => m.toR === r && m.toC === c);
          if (targetMove) {
            sq.classList.add('valid-target');
            const dot = document.createElement('div');
            dot.className = `ck-move-dot${targetMove.isJump ? ' jump' : ''}`;
            sq.appendChild(dot);
          }

          const piece = gs.board[r]?.[c];
          const isSelected = Boolean(selectedPos && selectedPos.r === r && selectedPos.c === c);
          if (piece) {
            const pEl = document.createElement('div');
            pEl.className = `ck-piece ${piece.color}`;
            const canMove = legalMoves.some(m => m.fromR === r && m.fromC === c);
            if (canMove) {
              pEl.classList.add('movable');
              if (gs.mustCapture) pEl.classList.add('forced');
            }
            if (isSelected) {
              pEl.classList.add('selected');
            }
            if (piece.isKing) {
              pEl.innerHTML = '<svg class="ck-crown" viewBox="0 0 24 24" aria-label="King"><path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5zm14 3c0 .6-.4 1-1 1H6c-.6 0-1-.4-1-1v-1h14v1z"/></svg>';
            }
            sq.appendChild(pEl);
          }

          const pieceDesc = piece ? `${piece.color} ${piece.isKing ? 'king' : 'piece'}` : 'empty';
          const targetDesc = targetMove ? (targetMove.isJump ? ', valid capture' : ', valid move') : '';
          sq.setAttribute('aria-label', `Square ${sqNum}, ${pieceDesc}${targetDesc}`);
          sq.setAttribute('aria-selected', isSelected ? 'true' : 'false');

          sq.addEventListener('click', () => handleCkSquareClick(r, c));
          sq.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && selectedPos && !gs.lockedJumpPos) {
              selectedPos = null;
              renderCk();
              ckBoard.querySelector(`.ck-sq[data-r="${r}"][data-c="${c}"]`)?.focus();
              return;
            }
            const dir = flipBoard ? -1 : 1;
            let dr = 0;
            let dc = 0;
            if (e.key === 'ArrowUp') dr = -dir;
            else if (e.key === 'ArrowDown') dr = dir;
            else if (e.key === 'ArrowLeft') dc = -dir;
            else if (e.key === 'ArrowRight') dc = dir;
            else return;
            e.preventDefault();
            const nr = Math.max(0, Math.min(7, r + dr));
            const nc = Math.max(0, Math.min(7, c + dc));
            const target = ckBoard.querySelector(`.ck-sq.dark[data-r="${nr}"][data-c="${nc}"]`)
              || ckBoard.querySelector(`.ck-sq.dark[data-r="${nr}"]`);
            target?.focus();
          });
        }
        ckBoard.appendChild(sq);
      }
    }
  }

  if (ckHistory) {
    if (!gs.moveHistory || gs.moveHistory.length === 0) {
      ckHistory.innerHTML = '<div style="color: var(--text-muted); font-style: italic;">No moves yet. Red plays first.</div>';
    } else {
      ckHistory.innerHTML = '';
      gs.moveHistory.forEach((entry) => {
        const row = document.createElement('div');
        row.style.display = 'flex';
        row.style.justifyContent = 'space-between';
        const left = document.createElement('span');
        left.textContent = `#${entry.turnNum} · ${entry.player.toUpperCase()}`;
        const right = document.createElement('strong');
        right.textContent = entry.notation;
        row.append(left, right);
        ckHistory.appendChild(row);
      });
      ckHistory.scrollTop = ckHistory.scrollHeight;
    }
  }

  if (gs.status === 'finished') {
    const won = gs.winner && me && gs.winner === me.mark;
    if (ckResultEmoji) ckResultEmoji.textContent = gs.winner ? (won ? '👑' : '♟️') : '🤝';
    if (ckResultTitle) ckResultTitle.textContent = gs.winner ? (won ? 'You Win!' : `${gs.winnerName} Wins!`) : 'Draw Match';
    if (ckResultSubtitle) ckResultSubtitle.textContent = gs.winReason || 'Match complete.';
    if (ckResultOverlay) ckResultOverlay.classList.remove('hidden');
    if (won && lastWinVersion !== gs.version) {
      lastWinVersion = gs.version;
      launchConfetti();
    }
    syncCkRestartOverlay();
  } else if (ckResultOverlay) {
    ckResultOverlay.classList.add('hidden');
  }
}

export function syncCkRestartOverlay(customMsg) {
  if (!ckRestartActions || !ckRestartWaiting || !ckDisconnectActions) return;
  ckDisconnectActions.classList.add('hidden');
  if (State.iAskedRestart) {
    ckRestartActions.classList.add('hidden');
    ckRestartWaiting.classList.remove('hidden');
    return;
  }
  ckRestartWaiting.classList.add('hidden');
  ckRestartActions.classList.remove('hidden');
  if (ckResultLobbyBtn) ckResultLobbyBtn.classList.toggle('hidden', !State.isHost);
  if (ckDeclineRestartBtn) ckDeclineRestartBtn.classList.toggle('hidden', !State.restartPending);
  if (customMsg && ckResultSubtitle) ckResultSubtitle.textContent = customMsg;
}

export function showCkClosedOverlay(title, msg) {
  if (!ckResultOverlay) return;
  if (ckResultEmoji) ckResultEmoji.textContent = '🚪';
  if (ckResultTitle) ckResultTitle.textContent = title || 'Room Closed';
  if (ckResultSubtitle) ckResultSubtitle.textContent = msg || 'Opponent left the match.';
  if (ckRestartActions) ckRestartActions.classList.add('hidden');
  if (ckRestartWaiting) ckRestartWaiting.classList.add('hidden');
  if (ckDisconnectActions) ckDisconnectActions.classList.remove('hidden');
  ckResultOverlay.classList.remove('hidden');
}

export function initCkUI({ onLeave, onReturnToLobby }) {
  ckPlayAgainBtn?.addEventListener('click', async () => {
    selectedPos = null;
    State.iAskedRestart = true;
    syncCkRestartOverlay();
    await emitWithAck('request-rematch', {});
  });
  ckCancelRestartBtn?.addEventListener('click', async () => {
    State.iAskedRestart = false;
    syncCkRestartOverlay();
    await emitWithAck('cancel-restart', {});
  });
  ckDeclineRestartBtn?.addEventListener('click', async () => {
    await emitWithAck('reject-restart', {});
  });
  ckReturnLobbyBtn?.addEventListener('click', () => { selectedPos = null; onReturnToLobby(); });
  ckResultLobbyBtn?.addEventListener('click', () => { selectedPos = null; onReturnToLobby(); });
  ckLeaveGameBtn?.addEventListener('click', () => { selectedPos = null; stopConfetti(); onLeave(); });
  ckLeaveBtn?.addEventListener('click', () => { selectedPos = null; stopConfetti(); onLeave(); });
  ckLeaveBtnDisc?.addEventListener('click', () => { selectedPos = null; stopConfetti(); onLeave(); });
}
