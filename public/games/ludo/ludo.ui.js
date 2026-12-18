import { State } from '../../scripts/state/store.js';
import { emitWithAck } from '../../scripts/services/socket.service.js';
import { launchConfetti, stopConfetti } from '../../scripts/core/confetti.js';
import { $ } from '../../scripts/core/dom.js';
import { createLudo3DController } from './ludo.3d.js';

const ludoView = $('ludo-view');
const ludoCanvas = $('ludo-board');
const ludoBoardWrap = ludoCanvas?.parentElement;
const ludoStage3d = $('ludo-3d-stage');
const ludoCtx = ludoCanvas ? ludoCanvas.getContext('2d') : null;
const ludoTurnBanner = $('ludo-turn-banner');
const ludoDice = $('ludo-dice');
const ludoRollBtn = $('ludo-roll-btn');
const ludoScoreList = $('ludo-score-list');
const ludoEventText = $('ludo-event-text');
const ludoFeedback = $('ludo-feedback');
const ludoRoomBadge = $('ludo-room-badge');
const ludoReturnLobbyBtn = $('ludo-return-lobby-btn');
const ludoLeaveGameBtn = $('ludo-leave-game-btn');

const ludoResultOverlay = $('ludo-result-overlay');
const ludoResultEmoji = $('ludo-result-emoji');
const ludoResultTitle = $('ludo-result-title');
const ludoResultSubtitle = $('ludo-result-subtitle');
const ludoRestartActions = $('ludo-restart-actions');
const ludoPlayAgainBtn = $('ludo-play-again-btn');
const ludoResultLobbyBtn = $('ludo-result-lobby-btn');
const ludoDeclineRestartBtn = $('ludo-decline-restart-btn');
const ludoRestartWaiting = $('ludo-restart-waiting');
const ludoCancelRestartBtn = $('ludo-cancel-restart-btn');
const ludoDisconnectActions = $('ludo-disconnect-actions');
const ludoLeaveBtn = $('ludo-leave-btn');
const ludoLeaveBtnDisc = $('ludo-leave-btn-disc');

const COLORS = [
  { hex: '#ef4444', light: '#fecaca' },
  { hex: '#22c55e', light: '#bbf7d0' },
  { hex: '#eab308', light: '#fef08a' },
  { hex: '#3b82f6', light: '#bfdbfe' },
];

const MAIN_TRACK = [
  [1, 6], [2, 6], [3, 6], [4, 6], [5, 6],
  [6, 5], [6, 4], [6, 3], [6, 2], [6, 1], [6, 0],
  [7, 0], [8, 0],
  [8, 1], [8, 2], [8, 3], [8, 4], [8, 5],
  [9, 6], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6],
  [14, 7], [14, 8],
  [13, 8], [12, 8], [11, 8], [10, 8], [9, 8],
  [8, 9], [8, 10], [8, 11], [8, 12], [8, 13], [8, 14],
  [7, 14], [6, 14],
  [6, 13], [6, 12], [6, 11], [6, 10], [6, 9],
  [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  [0, 7], [0, 6],
];

const HOME_PATHS = [
  [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7]],
  [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6]],
  [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7], [8, 7]],
  [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9], [7, 8]],
];

const YARD_COORDS = [
  [[2, 2], [3.5, 2], [2, 3.5], [3.5, 3.5]],
  [[10.5, 2], [12, 2], [10.5, 3.5], [12, 3.5]],
  [[10.5, 10.5], [12, 10.5], [10.5, 12], [12, 12]],
  [[2, 10.5], [3.5, 10.5], [2, 12], [3.5, 12]],
];

const SAFE_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
let pulsePhase = 0;
let animFrameId = null;
let lastWinVersion = -1;

function ensurePulseLoop() {
  if (animFrameId || !ludoView || ludoView.classList.contains('hidden')) return;
  const gs = State.gameState;
  if (!gs || gs.gameId !== 'ludo' || gs.phase !== 'SELECTING' || gs.status !== 'playing') return;

  const tick = () => {
    const current = State.gameState;
    if (!ludoView || ludoView.classList.contains('hidden') || !current || current.phase !== 'SELECTING' || current.status !== 'playing') {
      animFrameId = null;
      return;
    }
    pulsePhase += 0.08;
    drawLudoCanvas(current);
    animFrameId = requestAnimationFrame(tick);
  };
  animFrameId = requestAnimationFrame(tick);
}

let ludo3d = null;
let ludoUse3d = false;
let ludoEpoch = 0;

export function disposeLudo3D() {
  ludoEpoch += 1;
  if (ludo3d) {
    ludo3d.dispose();
    ludo3d = null;
  }
  ludoUse3d = false;
  ludoStage3d?.classList.add('hidden');
  ludoBoardWrap?.classList.remove('has-3d');
}

async function ensureLudo3D(gs, myEpoch = ludoEpoch) {
  if (!ludoStage3d) return;
  if (!ludo3d) {
    ludo3d = createLudo3DController({
      container: ludoStage3d,
      onFallback: () => {
        ludoUse3d = false;
        ludoStage3d.classList.add('hidden');
        ludoBoardWrap?.classList.remove('has-3d');
      },
    });
  }
  const ctrl = ludo3d;
  if (!ctrl.isReady()) {
    await ctrl.init();
    if (myEpoch !== ludoEpoch || ctrl !== ludo3d) {
      ctrl.dispose();
      return;
    }
    if (ctrl.isReady()) {
      ludoUse3d = true;
      ludoStage3d.classList.remove('hidden');
      ludoBoardWrap?.classList.add('has-3d');
    }
  } else if (myEpoch === ludoEpoch) {
    ludoUse3d = true;
    ludoStage3d.classList.remove('hidden');
    ludoBoardWrap?.classList.add('has-3d');
    ctrl.start();
  }
  if (myEpoch === ludoEpoch && ctrl === ludo3d && ludoUse3d && ctrl.isReady() && gs) {
    ctrl.syncBoard(gs, (p, step, tIdx) => {
      const [gx, gy] = getTokenCoords(p, tIdx);
      return { r: gy, c: gx };
    });
  }
}

export function showLudoView(visible) {
  if (!ludoView) return;
  const wasHidden = ludoView.classList.contains('hidden');
  ludoView.classList.toggle('hidden', !visible);
  if (visible) {
    ensurePulseLoop();
    if (wasHidden || !ludo3d) {
      const myEpoch = ++ludoEpoch;
      if (State.gameState) ensureLudo3D(State.gameState, myEpoch);
    } else if (ludo3d.isReady()) {
      ludoUse3d = true;
      ludoStage3d?.classList.remove('hidden');
      ludoBoardWrap?.classList.add('has-3d');
      ludo3d.start();
    }
  } else {
    ludoEpoch += 1;
    ludo3d?.stop();
    if (animFrameId) {
      cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
  }
}

export function setLudoFeedback(message, isError = false) {
  if (!ludoFeedback) return;
  ludoFeedback.textContent = message || '';
  ludoFeedback.classList.toggle('error', Boolean(isError));
}

function getTokenCoords(player, tokenIdx) {
  const step = player.tokens[tokenIdx];
  if (step === -1) return YARD_COORDS[player.colorId][tokenIdx];
  if (step <= 50) return MAIN_TRACK[(player.startOffset + step) % 52];
  return HOME_PATHS[player.colorId][step - 51];
}

function drawLudoCanvas(gs) {
  if (!ludoCtx || !ludoCanvas) return;
  const ctx = ludoCtx;
  const c = ludoCanvas.width / 15;
  ctx.clearRect(0, 0, ludoCanvas.width, ludoCanvas.height);

  // 1. Yards
  const yards = [
    { x: 0, y: 0, color: COLORS[0].hex, light: COLORS[0].light },
    { x: 9, y: 0, color: COLORS[1].hex, light: COLORS[1].light },
    { x: 9, y: 9, color: COLORS[2].hex, light: COLORS[2].light },
    { x: 0, y: 9, color: COLORS[3].hex, light: COLORS[3].light },
  ];
  yards.forEach((yd) => {
    ctx.fillStyle = yd.color;
    ctx.fillRect(yd.x * c, yd.y * c, 6 * c, 6 * c);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect((yd.x + 1) * c, (yd.y + 1) * c, 4 * c, 4 * c);
    ctx.fillStyle = yd.light;
    [[1.5, 1.5], [3.5, 1.5], [1.5, 3.5], [3.5, 3.5]].forEach(([ox, oy]) => {
      ctx.beginPath();
      ctx.arc((yd.x + ox + 0.5) * c, (yd.y + oy + 0.5) * c, c * 0.45, 0, Math.PI * 2);
      ctx.fill();
    });
  });

  // 2. Main Track
  MAIN_TRACK.forEach(([gx, gy], idx) => {
    ctx.fillStyle = '#ffffff';
    if (idx === 0) ctx.fillStyle = COLORS[0].hex;
    if (idx === 13) ctx.fillStyle = COLORS[1].hex;
    if (idx === 26) ctx.fillStyle = COLORS[2].hex;
    if (idx === 39) ctx.fillStyle = COLORS[3].hex;
    if ([8, 21, 34, 47].includes(idx)) ctx.fillStyle = '#e2e8f0';

    ctx.fillRect(gx * c, gy * c, c, c);
    ctx.strokeStyle = '#94a3b8';
    ctx.strokeRect(gx * c, gy * c, c, c);

    if (SAFE_INDICES.has(idx)) {
      ctx.fillStyle = [0, 13, 26, 39].includes(idx) ? '#ffffff' : '#64748b';
      ctx.font = `${c * 0.55}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', (gx + 0.5) * c, (gy + 0.54) * c);
    }
  });

  // 3. Home Stretches
  HOME_PATHS.forEach((path, pIdx) => {
    for (let i = 0; i < 5; i += 1) {
      const [gx, gy] = path[i];
      ctx.fillStyle = COLORS[pIdx].hex;
      ctx.fillRect(gx * c, gy * c, c, c);
      ctx.strokeStyle = '#94a3b8';
      ctx.strokeRect(gx * c, gy * c, c, c);
    }
  });

  // 4. Center Goal Triangles
  const cx = 7.5 * c;
  const cy = 7.5 * c;
  const tris = [
    { pts: [[6 * c, 6 * c], [6 * c, 9 * c]], color: COLORS[0].hex },
    { pts: [[6 * c, 6 * c], [9 * c, 6 * c]], color: COLORS[1].hex },
    { pts: [[9 * c, 6 * c], [9 * c, 9 * c]], color: COLORS[2].hex },
    { pts: [[6 * c, 9 * c], [9 * c, 9 * c]], color: COLORS[3].hex },
  ];
  tris.forEach((t) => {
    ctx.fillStyle = t.color;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(t.pts[0][0], t.pts[0][1]);
    ctx.lineTo(t.pts[1][0], t.pts[1][1]);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.stroke();
  });

  // 5. Tokens
  const me = gs.players.find(p => p.isYou);
  const cellGroups = {};
  gs.players.forEach((p) => {
    p.tokens.forEach((_, tIdx) => {
      const [gx, gy] = getTokenCoords(p, tIdx);
      const key = `${gx},${gy}`;
      if (!cellGroups[key]) cellGroups[key] = [];
      cellGroups[key].push({ player: p, tokenIdx: tIdx, gx, gy });
    });
  });

  Object.values(cellGroups).forEach((group) => {
    group.forEach((item, i) => {
      const { player, tokenIdx, gx, gy } = item;
      const isSelectable = gs.phase === 'SELECTING'
        && me
        && player.playerId === me.playerId
        && (gs.validTokens || []).includes(tokenIdx);

      const offset = group.length > 1 ? (i - (group.length - 1) / 2) * (c * 0.18) : 0;
      const px = (gx + 0.5) * c + offset;
      const py = (gy + 0.5) * c + offset;
      const radius = (group.length > 1 ? c * 0.28 : c * 0.34)
        + (isSelectable ? Math.sin(pulsePhase) * 2.5 : 0);

      if (isSelectable) {
        ctx.beginPath();
        ctx.arc(px, py, radius + 5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.38)';
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fillStyle = player.hex;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(px, py, radius * 0.55, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
  });
}

export function renderLudo() {
  const gs = State.gameState;
  if (!gs || !ludoView) return;

  if (ludoRoomBadge) ludoRoomBadge.textContent = State.roomCode || '------';
  if (ludoReturnLobbyBtn) ludoReturnLobbyBtn.classList.toggle('hidden', !State.isHost);

  const curPlayer = gs.players[gs.turnIndex] || gs.players[0];
  const me = gs.players.find(p => p.isYou);
  const isMyTurn = Boolean(me && gs.currentPlayerId === me.playerId && gs.status === 'playing');

  if (ludoTurnBanner && curPlayer) {
    ludoTurnBanner.style.background = curPlayer.hex;
    ludoTurnBanner.textContent = isMyTurn ? 'Your Turn!' : `${curPlayer.name}'s Turn`;
  }
  if (ludoDice) {
    ludoDice.textContent = gs.dice ? String(gs.dice) : '🎲';
  }
  if (ludoRollBtn) {
    ludoRollBtn.disabled = !(isMyTurn && gs.phase === 'ROLLING');
  }
  if (ludoEventText) {
    ludoEventText.textContent = gs.lastEvent || '';
  }
  if (ludoScoreList) {
    ludoScoreList.innerHTML = '';
    gs.players.forEach((pl) => {
      const row = document.createElement('div');
      row.className = 'ludo-score-item';
      const left = document.createElement('span');
      left.style.color = pl.hex;
      left.style.fontWeight = '700';
      left.textContent = `● ${pl.isYou ? `${pl.name} (You)` : pl.name}`;
      const right = document.createElement('span');
      right.textContent = `${pl.homeCount} / 4 Home`;
      row.append(left, right);
      ludoScoreList.appendChild(row);
    });
  }

  drawLudoCanvas(gs);
  ensurePulseLoop();
  ensureLudo3D(gs);

  if (gs.status === 'finished' || gs.phase === 'GAME_OVER') {
    const won = me && gs.winnerPlayerId === me.playerId;
    if (ludoResultEmoji) ludoResultEmoji.textContent = won ? '🏆' : '🎲';
    if (ludoResultTitle) ludoResultTitle.textContent = won ? 'You Win Ludo!' : `${gs.winnerName || 'Winner'} Wins!`;
    if (ludoResultSubtitle) ludoResultSubtitle.textContent = 'All 4 tokens reached the center home!';
    if (ludoResultOverlay) ludoResultOverlay.classList.remove('hidden');
    if (won && lastWinVersion !== gs.version) {
      lastWinVersion = gs.version;
      launchConfetti();
    }
    syncLudoRestartOverlay();
  } else if (ludoResultOverlay) {
    ludoResultOverlay.classList.add('hidden');
  }
}

export function syncLudoRestartOverlay(customMsg) {
  if (!ludoRestartActions || !ludoRestartWaiting || !ludoDisconnectActions) return;
  ludoDisconnectActions.classList.add('hidden');
  if (State.iAskedRestart) {
    ludoRestartActions.classList.add('hidden');
    ludoRestartWaiting.classList.remove('hidden');
    return;
  }
  ludoRestartWaiting.classList.add('hidden');
  ludoRestartActions.classList.remove('hidden');
  if (ludoResultLobbyBtn) ludoResultLobbyBtn.classList.toggle('hidden', !State.isHost);
  if (ludoDeclineRestartBtn) ludoDeclineRestartBtn.classList.toggle('hidden', !State.restartPending);
  if (customMsg && ludoResultSubtitle) ludoResultSubtitle.textContent = customMsg;
}

export function showLudoClosedOverlay(title, msg) {
  if (!ludoResultOverlay) return;
  if (ludoResultEmoji) ludoResultEmoji.textContent = '🚪';
  if (ludoResultTitle) ludoResultTitle.textContent = title || 'Room Closed';
  if (ludoResultSubtitle) ludoResultSubtitle.textContent = msg || 'A player left the match.';
  if (ludoRestartActions) ludoRestartActions.classList.add('hidden');
  if (ludoRestartWaiting) ludoRestartWaiting.classList.add('hidden');
  if (ludoDisconnectActions) ludoDisconnectActions.classList.remove('hidden');
  ludoResultOverlay.classList.remove('hidden');
}

export function initLudoUI({ onLeave, onReturnToLobby }) {
  ludoRollBtn?.addEventListener('click', async () => {
    setLudoFeedback('');
    const res = await emitWithAck('make-move', { type: 'roll' });
    if (!res?.ok) setLudoFeedback(res?.error?.message || 'Could not roll dice.', true);
  });

  ludoCanvas?.addEventListener('click', async (e) => {
    const gs = State.gameState;
    if (!gs || gs.phase !== 'SELECTING') return;
    const me = gs.players.find(p => p.isYou);
    if (!me || gs.currentPlayerId !== me.playerId) return;

    const rect = ludoCanvas.getBoundingClientRect();
    const scaleX = ludoCanvas.width / rect.width;
    const scaleY = ludoCanvas.height / rect.height;
    const clickX = (e.clientX - rect.left) * scaleX;
    const clickY = (e.clientY - rect.top) * scaleY;
    const c = ludoCanvas.width / 15;

    for (const idx of (gs.validTokens || [])) {
      const [gx, gy] = getTokenCoords(me, idx);
      const px = (gx + 0.5) * c;
      const py = (gy + 0.5) * c;
      if (Math.hypot(clickX - px, clickY - py) <= c * 0.7) {
        const res = await emitWithAck('make-move', { type: 'move', tokenIndex: idx });
        if (!res?.ok) setLudoFeedback(res?.error?.message || 'Invalid move.', true);
        return;
      }
    }
  });

  ludoPlayAgainBtn?.addEventListener('click', async () => {
    State.iAskedRestart = true;
    syncLudoRestartOverlay();
    await emitWithAck('request-rematch', {});
  });
  ludoCancelRestartBtn?.addEventListener('click', async () => {
    State.iAskedRestart = false;
    syncLudoRestartOverlay();
    await emitWithAck('cancel-rematch', {});
  });
  ludoDeclineRestartBtn?.addEventListener('click', async () => {
    await emitWithAck('decline-rematch', {});
  });
  ludoReturnLobbyBtn?.addEventListener('click', onReturnToLobby);
  ludoResultLobbyBtn?.addEventListener('click', onReturnToLobby);
  ludoLeaveGameBtn?.addEventListener('click', () => { stopConfetti(); onLeave(); });
  ludoLeaveBtn?.addEventListener('click', () => { stopConfetti(); onLeave(); });
  ludoLeaveBtnDisc?.addEventListener('click', () => { stopConfetti(); onLeave(); });
}
