import { State } from '../../scripts/state/store.js';
import { emitWithAck } from '../../scripts/services/socket.service.js';
import { launchConfetti, stopConfetti } from '../../scripts/core/confetti.js';
import { $ } from '../../scripts/core/dom.js';
import { createPool3DController } from './eight-ball-pool.3d.js';

const TABLE_WIDTH = 1040;
const TABLE_HEIGHT = 560;
const RAIL = 48;
const POCKET_RADIUS = 23;
const BALL_RADIUS = 13.5;
const HEAD_STRING_X = RAIL + (TABLE_WIDTH - 2 * RAIL) * 0.25;
const FRICTION = 0.9885;
const STOP_SPEED = 0.06;
const WALL_RESTITUTION = 0.82;
const BALL_RESTITUTION = 0.96;
const SUBSTEPS = 8;
const MAX_POWER = 26;
const MIN_POWER = 1.5;

const POCKETS = [
  { x: RAIL + 4, y: RAIL + 4 },
  { x: TABLE_WIDTH / 2, y: RAIL - 2 },
  { x: TABLE_WIDTH - RAIL - 4, y: RAIL + 4 },
  { x: RAIL + 4, y: TABLE_HEIGHT - RAIL - 4 },
  { x: TABLE_WIDTH / 2, y: TABLE_HEIGHT - RAIL + 2 },
  { x: TABLE_WIDTH - RAIL - 4, y: TABLE_HEIGHT - RAIL - 4 },
];

const BALL_COLORS = {
  0: '#ffffff',
  1: '#eab308',
  2: '#2563eb',
  3: '#dc2626',
  4: '#7e22ce',
  5: '#ea580c',
  6: '#16a34a',
  7: '#991b1b',
  8: '#0f172a',
  9: '#eab308',
  10: '#2563eb',
  11: '#dc2626',
  12: '#7e22ce',
  13: '#ea580c',
  14: '#16a34a',
  15: '#991b1b',
};

const poolView = $('pool-view');
const poolCanvas = $('pool-canvas');
const poolTableFrame = poolCanvas?.parentElement;
const poolStage3d = $('pool-3d-stage');
const ctx = poolCanvas ? poolCanvas.getContext('2d') : null;

const poolRoomBadge = $('pool-room-badge');
const poolP1Card = $('pool-p1-card');
const poolP2Card = $('pool-p2-card');
const poolP1Name = $('pool-p1-name');
const poolP2Name = $('pool-p2-name');
const poolP1Group = $('pool-p1-group');
const poolP2Group = $('pool-p2-group');
const poolP1Tray = $('pool-p1-tray');
const poolP2Tray = $('pool-p2-tray');
const poolPhaseLabel = $('pool-phase-label');
const poolStatusText = $('pool-status-text');
const poolFeedback = $('pool-feedback');

const poolSpinPad = $('pool-spin-pad');
const poolSpinDot = $('pool-spin-dot');
const poolSpinResetBtn = $('pool-spin-reset-btn');
const poolSpinReadout = $('pool-spin-readout');
const poolPowerSlider = $('pool-power-slider');
const poolPowerReadout = $('pool-power-readout');
const poolHintBox = $('pool-hint-box');
const poolShootBtn = $('pool-shoot-btn');
const poolReturnLobbyBtn = $('pool-return-lobby-btn');
const poolLeaveGameBtn = $('pool-leave-game-btn');

const poolResultOverlay = $('pool-result-overlay');
const poolResultEmoji = $('pool-result-emoji');
const poolResultTitle = $('pool-result-title');
const poolResultSubtitle = $('pool-result-subtitle');
const poolRestartActions = $('pool-restart-actions');
const poolPlayAgainBtn = $('pool-play-again-btn');
const poolResultLobbyBtn = $('pool-result-lobby-btn');
const poolDeclineRestartBtn = $('pool-decline-restart-btn');
const poolRestartWaiting = $('pool-restart-waiting');
const poolCancelRestartBtn = $('pool-cancel-restart-btn');
const poolDisconnectActions = $('pool-disconnect-actions');
const poolLeaveBtn = $('pool-leave-btn');
const poolLeaveBtnDisc = $('pool-leave-btn-disc');

let aimAngle = 0;
let shotPower = 14;
let spinX = 0;
let spinY = 0;
let isDraggingAim = false;
let dragPullDistance = 0;
let isPlacingCue = false;
let isSettingSpin = false;
let hoverTablePos = null;

let lastRenderedShotVersion = 0;
let lastWinShotVersion = -1;
let animBalls = null;
let animRafId = null;
let animFramesLeft = 0;
let animSpinX = 0;
let animSpinY = 0;
let latestGameState = null;
let pool3d = null;
let poolUse3d = false;
let poolEpoch = 0;
let lastCuePlaceAt = 0;

function formatErrorMessage(res, fallback = 'Action rejected.') {
  if (!res) return fallback;
  if (typeof res.message === 'string' && res.message) return res.message;
  if (typeof res.error === 'string' && res.error) return res.error;
  if (typeof res.error?.message === 'string' && res.error.message) return res.error.message;
  return fallback;
}

function updateSpinReadoutText() {
  if (!poolSpinReadout) return;
  if (Math.abs(spinX) < 0.08 && Math.abs(spinY) < 0.08) {
    poolSpinReadout.textContent = 'Center';
    return;
  }
  const v = spinY > 0.15 ? 'Top' : spinY < -0.15 ? 'Back' : '';
  const h = spinX > 0.15 ? 'Right' : spinX < -0.15 ? 'Left' : '';
  poolSpinReadout.textContent = [v, h].filter(Boolean).join(' ') || 'Slight';
}

export function disposePool3D() {
  poolEpoch += 1;
  if (pool3d) {
    pool3d.dispose();
    pool3d = null;
  }
  poolUse3d = false;
  poolStage3d?.classList.add('hidden');
  poolTableFrame?.classList.remove('has-3d');
}

async function ensurePool3D(myEpoch) {
  if (!poolStage3d) return;
  if (!pool3d) {
    pool3d = createPool3DController({
      container: poolStage3d,
      onAimMove: (pt) => {
        if (!latestGameState || !isMyTurn(latestGameState) || animBalls) return;
        const cue = latestGameState.balls.find((b) => b.id === 0);
        if (!cue) return;
        if (isPlacingCue) {
          const now = Date.now();
          if (now - lastCuePlaceAt >= 50) {
            lastCuePlaceAt = now;
            submitCuePlace(pt.x, pt.y);
          }
          return;
        }
        if (isDraggingAim) {
          dragPullDistance = Math.min(140, Math.hypot(pt.x - cue.x, pt.y - cue.y));
          const power = Math.max(MIN_POWER, Math.min(MAX_POWER, (dragPullDistance / 140) * MAX_POWER));
          shotPower = Math.round(power * 10) / 10;
          if (poolPowerSlider) poolPowerSlider.value = String(shotPower);
          if (poolPowerReadout) poolPowerReadout.textContent = `${Math.round((shotPower / MAX_POWER) * 100)}%`;
          drawTable(latestGameState);
        } else {
          aimAngle = Math.atan2(pt.y - cue.y, pt.x - cue.x);
          drawTable(latestGameState);
        }
      },
      onTableDown: (pt) => {
        if (!latestGameState || !isMyTurn(latestGameState) || animBalls) return;
        const cue = latestGameState.balls.find((b) => b.id === 0);
        if (!cue) return;
        const canPlace = latestGameState.phase === 'BREAK_HAND' || latestGameState.phase === 'BALL_IN_HAND';
        if (canPlace && Math.hypot(pt.x - cue.x, pt.y - cue.y) <= BALL_RADIUS * 2.4) {
          isPlacingCue = true;
          return;
        }
        aimAngle = Math.atan2(pt.y - cue.y, pt.x - cue.x);
        isDraggingAim = true;
        dragPullDistance = 0;
        drawTable(latestGameState);
      },
      onTableUp: (pt) => {
        if (isPlacingCue) {
          isPlacingCue = false;
          if (pt) submitCuePlace(pt.x, pt.y);
          return;
        }
        if (isDraggingAim) {
          isDraggingAim = false;
          if (dragPullDistance >= 14) submitShot(shotPower);
          dragPullDistance = 0;
          drawTable(latestGameState);
        }
      },
      onFallback: () => {
        poolUse3d = false;
        poolStage3d.classList.add('hidden');
        poolTableFrame?.classList.remove('has-3d');
      },
    });
  }
  const ctrl = pool3d;
  if (!ctrl.isReady()) {
    await ctrl.init();
    if (myEpoch !== poolEpoch || ctrl !== pool3d) {
      ctrl.dispose();
      return;
    }
    if (ctrl.isReady()) {
      poolUse3d = true;
      poolStage3d.classList.remove('hidden');
      poolTableFrame?.classList.add('has-3d');
      if (latestGameState) drawTable(latestGameState);
    }
  } else if (myEpoch === poolEpoch) {
    poolUse3d = true;
    poolStage3d.classList.remove('hidden');
    poolTableFrame?.classList.add('has-3d');
    ctrl.start();
  }
}

export function showPoolView(visible) {
  if (!poolView) return;
  const wasHidden = poolView.classList.contains('hidden');
  poolView.classList.toggle('hidden', !visible);
  if (visible) {
    if (wasHidden || !pool3d) {
      const myEpoch = ++poolEpoch;
      ensurePool3D(myEpoch);
    } else if (pool3d.isReady()) {
      poolUse3d = true;
      poolStage3d?.classList.remove('hidden');
      poolTableFrame?.classList.add('has-3d');
      pool3d.start();
    }
  } else {
    poolEpoch += 1;
    try {
      pool3d?.stop();
    } catch {
      // Ignore WebGL cleanup error on deactivate
    }
    poolResultOverlay?.classList.add('hidden');
    stopConfetti();
    isDraggingAim = false;
    isPlacingCue = false;
    isSettingSpin = false;
    lastRenderedShotVersion = 0;
    lastWinShotVersion = -1;
    animBalls = null;
    if (animRafId) {
      cancelAnimationFrame(animRafId);
      animRafId = null;
    }
  }
}

export function setPoolFeedback(message, isError = false) {
  if (!poolFeedback) return;
  poolFeedback.textContent = message || '';
  poolFeedback.classList.toggle('error', Boolean(isError));
}

function getCanvasCoords(clientX, clientY) {
  if (!poolCanvas) return { x: 0, y: 0 };
  const rect = poolCanvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * TABLE_WIDTH,
    y: ((clientY - rect.top) / rect.height) * TABLE_HEIGHT,
  };
}

function getMyRole(gs) {
  const me = (gs?.players || []).find((p) => p.playerId === State.playerId || p.id === State.playerId);
  return me ? me.role : null;
}

function isMyTurn(gs) {
  if (!gs || gs.phase === 'GAME_OVER') return false;
  return getMyRole(gs) === gs.turn;
}

function renderMiniTray(container, balls, group) {
  if (!container) return;
  container.innerHTML = '';
  const ids = group === 'SOLIDS'
    ? [1, 2, 3, 4, 5, 6, 7]
    : group === 'STRIPES'
      ? [9, 10, 11, 12, 13, 14, 15]
      : [];

  if (ids.length === 0) {
    const empty = document.createElement('span');
    empty.style.fontSize = '0.75rem';
    empty.style.color = '#64748b';
    empty.textContent = 'Table Open — Pocket any ball to claim suit';
    container.appendChild(empty);
    return;
  }

  for (const id of ids) {
    const ball = balls.find((b) => b.id === id);
    const el = document.createElement('span');
    el.className = `pool-mini-ball${ball && ball.pocketed ? ' pocketed' : ''}`;
    if (id <= 8) {
      el.style.background = BALL_COLORS[id];
      el.style.color = id === 1 ? '#0f172a' : '#ffffff';
    } else {
      el.style.background = `linear-gradient(180deg, #ffffff 22%, ${BALL_COLORS[id]} 22%, ${BALL_COLORS[id]} 78%, #ffffff 78%)`;
      el.style.color = '#0f172a';
    }
    el.textContent = String(id);
    container.appendChild(el);
  }
}

function updateGroupBadge(el, group) {
  if (!el) return;
  el.classList.remove('solids', 'stripes');
  if (group === 'SOLIDS') {
    el.textContent = 'Solids (1–7)';
    el.classList.add('solids');
  } else if (group === 'STRIPES') {
    el.textContent = 'Stripes (9–15)';
    el.classList.add('stripes');
  } else {
    el.textContent = 'Open';
  }
}

function stepClientAnimation() {
  if (!animBalls || animFramesLeft <= 0) {
    animBalls = null;
    animRafId = null;
    drawTable(latestGameState);
    return;
  }

  animFramesLeft--;
  const minX = RAIL + BALL_RADIUS;
  const maxX = TABLE_WIDTH - RAIL - BALL_RADIUS;
  const minY = RAIL + BALL_RADIUS;
  const maxY = TABLE_HEIGHT - RAIL - BALL_RADIUS;
  const pocketDistSq = (POCKET_RADIUS + 2) * (POCKET_RADIUS + 2);
  const minBallDist = BALL_RADIUS * 2;
  const minBallDistSq = minBallDist * minBallDist;
  const subDt = 1 / SUBSTEPS;

  for (let step = 0; step < SUBSTEPS; step++) {
    for (let i = 0; i < animBalls.length; i++) {
      const b = animBalls[i];
      if (b.pocketed) continue;
      b.x += b.vx * subDt;
      b.y += b.vy * subDt;

      let fell = false;
      for (const pk of POCKETS) {
        const dx = b.x - pk.x;
        const dy = b.y - pk.y;
        if (dx * dx + dy * dy < pocketDistSq) {
          b.pocketed = true;
          b.vx = 0;
          b.vy = 0;
          fell = true;
          break;
        }
      }
      if (fell) continue;

      if (b.x < minX) {
        b.x = minX;
        b.vx = Math.abs(b.vx) * WALL_RESTITUTION;
        if (b.id === 0 && animSpinX !== 0) {
          b.vy += animSpinX * 1.4;
          animSpinX *= 0.4;
        }
      } else if (b.x > maxX) {
        b.x = maxX;
        b.vx = -Math.abs(b.vx) * WALL_RESTITUTION;
        if (b.id === 0 && animSpinX !== 0) {
          b.vy -= animSpinX * 1.4;
          animSpinX *= 0.4;
        }
      }

      if (b.y < minY) {
        b.y = minY;
        b.vy = Math.abs(b.vy) * WALL_RESTITUTION;
        if (b.id === 0 && animSpinX !== 0) {
          b.vx -= animSpinX * 1.4;
          animSpinX *= 0.4;
        }
      } else if (b.y > maxY) {
        b.y = maxY;
        b.vy = -Math.abs(b.vy) * WALL_RESTITUTION;
        if (b.id === 0 && animSpinX !== 0) {
          b.vx += animSpinX * 1.4;
          animSpinX *= 0.4;
        }
      }
    }

    for (let i = 0; i < animBalls.length; i++) {
      const b1 = animBalls[i];
      if (b1.pocketed) continue;
      for (let j = i + 1; j < animBalls.length; j++) {
        const b2 = animBalls[j];
        if (b2.pocketed) continue;
        const dx = b2.x - b1.x;
        const dy = b2.y - b1.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < minBallDistSq && distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minBallDist - dist) * 0.5;
          b1.x -= nx * overlap;
          b1.y -= ny * overlap;
          b2.x += nx * overlap;
          b2.y += ny * overlap;
          const rvx = b1.vx - b2.vx;
          const rvy = b1.vy - b2.vy;
          const vn = rvx * nx + rvy * ny;
          if (vn > 0) {
            const imp = (1 + BALL_RESTITUTION) * 0.5 * vn;
            b1.vx -= imp * nx;
            b1.vy -= imp * ny;
            b2.vx += imp * nx;
            b2.vy += imp * ny;
            if (animSpinY !== 0 && (b1.id === 0 || b2.id === 0)) {
              const dir = b1.id === 0 ? 1 : -1;
              const cueRef = b1.id === 0 ? b1 : b2;
              const follow = Math.min(3.5, Math.abs(vn) * 0.35) * animSpinY;
              cueRef.vx += nx * dir * follow;
              cueRef.vy += ny * dir * follow;
              animSpinY = 0;
            }
          }
        }
      }
    }
  }

  let anyMoving = false;
  for (const b of animBalls) {
    if (b.pocketed) continue;
    b.vx *= FRICTION;
    b.vy *= FRICTION;
    if (b.vx * b.vx + b.vy * b.vy < STOP_SPEED * STOP_SPEED) {
      b.vx = 0;
      b.vy = 0;
    } else {
      anyMoving = true;
    }
  }

  drawTable(latestGameState, animBalls);

  if (anyMoving && animFramesLeft > 0) {
    animRafId = requestAnimationFrame(stepClientAnimation);
  } else {
    animBalls = null;
    animRafId = null;
    drawTable(latestGameState);
  }
}

function drawBall(b) {
  if (!ctx || b.pocketed) return;
  const { id, x, y } = b;

  // Drop shadow
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + 2.5, y + 3.5, BALL_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.fill();

  // Base sphere
  ctx.beginPath();
  ctx.arc(x, y, BALL_RADIUS, 0, Math.PI * 2);
  ctx.clip();

  if (id === 0) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x - BALL_RADIUS, y - BALL_RADIUS, BALL_RADIUS * 2, BALL_RADIUS * 2);
    // Spin indicator dot on cue ball
    ctx.beginPath();
    ctx.arc(x + spinX * 5, y - spinY * 5, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(239, 68, 68, 0.7)';
    ctx.fill();
  } else if (id >= 9) {
    // Stripe ball
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x - BALL_RADIUS, y - BALL_RADIUS, BALL_RADIUS * 2, BALL_RADIUS * 2);
    ctx.fillStyle = BALL_COLORS[id];
    ctx.fillRect(x - BALL_RADIUS, y - BALL_RADIUS * 0.56, BALL_RADIUS * 2, BALL_RADIUS * 1.12);
  } else {
    ctx.fillStyle = BALL_COLORS[id];
    ctx.fillRect(x - BALL_RADIUS, y - BALL_RADIUS, BALL_RADIUS * 2, BALL_RADIUS * 2);
  }

  // Number circle for object balls
  if (id > 0) {
    ctx.beginPath();
    ctx.arc(x, y, 5.6, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 8.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(id), x, y + 0.5);
  }

  // Specular highlight
  const grad = ctx.createRadialGradient(
    x - BALL_RADIUS * 0.35,
    y - BALL_RADIUS * 0.35,
    1,
    x,
    y,
    BALL_RADIUS
  );
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.48)');
  grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.05)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
  ctx.fillStyle = grad;
  ctx.fillRect(x - BALL_RADIUS, y - BALL_RADIUS, BALL_RADIUS * 2, BALL_RADIUS * 2);
  ctx.restore();
}

function drawAimGuide(gs, balls) {
  if (!ctx || !gs || !isMyTurn(gs) || animBalls) return;
  const cue = balls.find((b) => b.id === 0);
  if (!cue || cue.pocketed) return;

  const dx = Math.cos(aimAngle);
  const dy = Math.sin(aimAngle);

  // Raycast to nearest ball or rail
  let closestT = 1200;
  let hitBall = null;

  // Rail bounds
  if (dx > 0.0001) closestT = Math.min(closestT, (TABLE_WIDTH - RAIL - BALL_RADIUS - cue.x) / dx);
  if (dx < -0.0001) closestT = Math.min(closestT, (RAIL + BALL_RADIUS - cue.x) / dx);
  if (dy > 0.0001) closestT = Math.min(closestT, (TABLE_HEIGHT - RAIL - BALL_RADIUS - cue.y) / dy);
  if (dy < -0.0001) closestT = Math.min(closestT, (RAIL + BALL_RADIUS - cue.y) / dy);

  const minDist = BALL_RADIUS * 2;
  for (const b of balls) {
    if (b.id === 0 || b.pocketed) continue;
    const ocX = cue.x - b.x;
    const ocY = cue.y - b.y;
    const bCoef = ocX * dx + ocY * dy;
    const cCoef = ocX * ocX + ocY * ocY - minDist * minDist;
    const disc = bCoef * bCoef - cCoef;
    if (disc >= 0) {
      const t = -bCoef - Math.sqrt(disc);
      if (t > 0 && t < closestT) {
        closestT = t;
        hitBall = b;
      }
    }
  }

  const endX = cue.x + dx * closestT;
  const endY = cue.y + dy * closestT;

  ctx.save();
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cue.x, cue.y);
  ctx.lineTo(endX, endY);
  ctx.stroke();

  // Ghost ball circle
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(endX, endY, BALL_RADIUS, 0, Math.PI * 2);
  ctx.strokeStyle = hitBall ? 'rgba(16, 185, 129, 0.85)' : 'rgba(255, 255, 255, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Target ball deflection vector
  if (hitBall) {
    const nx = (hitBall.x - endX) / minDist;
    const ny = (hitBall.y - endY) / minDist;
    ctx.beginPath();
    ctx.moveTo(hitBall.x, hitBall.y);
    ctx.lineTo(hitBall.x + nx * 70, hitBall.y + ny * 70);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Cue stick behind cue ball
  const pullback = isDraggingAim ? 18 + dragPullDistance * 0.45 : 18 + (shotPower / MAX_POWER) * 28;
  const stickStartX = cue.x - dx * pullback;
  const stickStartY = cue.y - dy * pullback;
  const stickEndX = cue.x - dx * (pullback + 220);
  const stickEndY = cue.y - dy * (pullback + 220);

  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(stickStartX, stickStartY);
  ctx.lineTo(stickEndX, stickEndY);
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 6.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(stickStartX, stickStartY);
  ctx.lineTo(cue.x - dx * (pullback + 14), cue.y - dy * (pullback + 14));
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 4.5;
  ctx.stroke();

  ctx.restore();
}

function drawTable(gs, overrideBalls = null) {
  if (!ctx) return;
  const balls = overrideBalls || gs?.balls || [];

  ctx.clearRect(0, 0, TABLE_WIDTH, TABLE_HEIGHT);

  // Mahogany outer rail
  ctx.fillStyle = '#3e1f0d';
  ctx.fillRect(0, 0, TABLE_WIDTH, TABLE_HEIGHT);

  // Inner rail bevel
  ctx.strokeStyle = '#1f0d05';
  ctx.lineWidth = 4;
  ctx.strokeRect(RAIL - 2, RAIL - 2, TABLE_WIDTH - 2 * RAIL + 4, TABLE_HEIGHT - 2 * RAIL + 4);

  // Emerald felt radial gradient
  const feltGrad = ctx.createRadialGradient(
    TABLE_WIDTH / 2,
    TABLE_HEIGHT / 2,
    60,
    TABLE_WIDTH / 2,
    TABLE_HEIGHT / 2,
    TABLE_WIDTH * 0.65
  );
  feltGrad.addColorStop(0, '#0f6a3f');
  feltGrad.addColorStop(1, '#073b22');
  ctx.fillStyle = feltGrad;
  ctx.fillRect(RAIL, RAIL, TABLE_WIDTH - 2 * RAIL, TABLE_HEIGHT - 2 * RAIL);

  // Head string line (kitchen)
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(HEAD_STRING_X, RAIL);
  ctx.lineTo(HEAD_STRING_X, TABLE_HEIGHT - RAIL);
  ctx.stroke();

  // Foot spot
  ctx.beginPath();
  ctx.arc(RAIL + (TABLE_WIDTH - 2 * RAIL) * 0.72, TABLE_HEIGHT / 2, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fill();
  ctx.restore();

  // Brass diamond sights on rails
  ctx.fillStyle = '#d4af37';
  const sightXs = [0.125, 0.25, 0.375, 0.625, 0.75, 0.875];
  for (const frac of sightXs) {
    const sx = RAIL + (TABLE_WIDTH - 2 * RAIL) * frac;
    ctx.beginPath();
    ctx.arc(sx, RAIL / 2, 3.2, 0, Math.PI * 2);
    ctx.arc(sx, TABLE_HEIGHT - RAIL / 2, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  const sightYs = [0.25, 0.5, 0.75];
  for (const frac of sightYs) {
    const sy = RAIL + (TABLE_HEIGHT - 2 * RAIL) * frac;
    ctx.beginPath();
    ctx.arc(RAIL / 2, sy, 3.2, 0, Math.PI * 2);
    ctx.arc(TABLE_WIDTH - RAIL / 2, sy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6 Pockets
  for (const pk of POCKETS) {
    ctx.beginPath();
    ctx.arc(pk.x, pk.y, POCKET_RADIUS + 3, 0, Math.PI * 2);
    ctx.fillStyle = '#1e1008';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(pk.x, pk.y, POCKET_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = '#05080c';
    ctx.fill();
  }

  // Ball-in-Hand placement highlight
  if (gs && isMyTurn(gs) && (gs.phase === 'BREAK_HAND' || gs.phase === 'BALL_IN_HAND') && !animBalls) {
    ctx.save();
    ctx.fillStyle = 'rgba(16, 185, 129, 0.08)';
    const maxW = gs.phase === 'BREAK_HAND' ? HEAD_STRING_X - RAIL : TABLE_WIDTH - 2 * RAIL;
    ctx.fillRect(RAIL, RAIL, maxW, TABLE_HEIGHT - 2 * RAIL);
    if (hoverTablePos && isPlacingCue) {
      ctx.beginPath();
      ctx.arc(hoverTablePos.x, hoverTablePos.y, BALL_RADIUS + 3, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.75)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Draw all balls
  for (const b of balls) {
    drawBall(b);
  }

  // Aim guide & cue stick
  drawAimGuide(gs, balls);

  if (poolUse3d && pool3d?.isReady()) {
    const pullback = isDraggingAim ? 0.15 + (dragPullDistance / 140) * 0.65 : 0.15 + (shotPower / MAX_POWER) * 0.35;
    pool3d.syncBalls(balls, {
      canAim: Boolean(gs && isMyTurn(gs) && !animBalls),
      aimAngle,
      pullback,
    });
  }
}

export function renderPool(gs) {
  if (!gs) return;
  latestGameState = gs;

  if (poolRoomBadge) {
    poolRoomBadge.textContent = State.roomCode ? `ROOM ${State.roomCode}` : 'ROOM —';
  }

  const p1 = gs.players.find((p) => p.role === 1);
  const p2 = gs.players.find((p) => p.role === 2);
  const myRole = getMyRole(gs);

  if (poolP1Name) {
    poolP1Name.textContent = p1 ? `${p1.name}${myRole === 1 ? ' (You)' : ''}` : 'Player 1';
  }
  if (poolP2Name) {
    poolP2Name.textContent = p2 ? `${p2.name}${myRole === 2 ? ' (You)' : ''}` : 'Player 2';
  }

  if (poolP1Card) poolP1Card.classList.toggle('active', gs.turn === 1 && gs.phase !== 'GAME_OVER');
  if (poolP2Card) poolP2Card.classList.toggle('active', gs.turn === 2 && gs.phase !== 'GAME_OVER');

  updateGroupBadge(poolP1Group, gs.groups?.[1]);
  updateGroupBadge(poolP2Group, gs.groups?.[2]);
  renderMiniTray(poolP1Tray, gs.balls, gs.groups?.[1]);
  renderMiniTray(poolP2Tray, gs.balls, gs.groups?.[2]);

  if (poolPhaseLabel) {
    poolPhaseLabel.classList.toggle('foul', Boolean(gs.foulReason));
    if (gs.phase === 'GAME_OVER') poolPhaseLabel.textContent = 'Match Complete';
    else if (gs.phase === 'BREAK_HAND') poolPhaseLabel.textContent = 'Break Shot';
    else if (gs.phase === 'BALL_IN_HAND') poolPhaseLabel.textContent = 'Ball in Hand';
    else poolPhaseLabel.textContent = `Shot #${(gs.shotCount || 0) + 1}`;
  }
  if (poolStatusText) {
    poolStatusText.textContent = gs.statusText || '';
  }

  if (gs.shotCount === 0 && !gs.lastShot) {
    lastRenderedShotVersion = 0;
    lastWinShotVersion = -1;
  }

  const canAct = isMyTurn(gs) && !animBalls;
  if (poolShootBtn) {
    poolShootBtn.disabled = !canAct;
  }
  if (poolPowerSlider) {
    poolPowerSlider.disabled = !canAct;
  }
  if (poolSpinResetBtn) {
    poolSpinResetBtn.disabled = !canAct;
  }
  if (poolSpinPad) {
    poolSpinPad.classList.toggle('is-disabled', !canAct);
  }
  if (poolHintBox) {
    if (gs.phase === 'GAME_OVER') {
      poolHintBox.textContent = 'Match complete — choose Play Again or return to the Party Lobby.';
    } else if (!isMyTurn(gs)) {
      poolHintBox.textContent = 'Opponent is lining up their shot…';
    } else if (gs.phase === 'BREAK_HAND') {
      poolHintBox.textContent = 'Drag the cue ball inside the kitchen (left zone), aim, and Strike Cue to break.';
    } else if (gs.phase === 'BALL_IN_HAND') {
      poolHintBox.textContent = 'Ball in Hand: drag the cue ball anywhere on the felt, then aim & Strike Cue.';
    } else {
      poolHintBox.textContent = 'Aim around the cue ball, drag back to pull cue stick & release — or set Power and click Strike Cue.';
    }
  }
  if (poolReturnLobbyBtn) {
    poolReturnLobbyBtn.classList.toggle('hidden', !State.isHost);
  }

  // Trigger smooth client-side replay if a new shot occurred
  if (gs.lastShot && gs.lastShot.version > lastRenderedShotVersion) {
    lastRenderedShotVersion = gs.lastShot.version;
    if (animRafId) cancelAnimationFrame(animRafId);
    animBalls = gs.lastShot.preShotBalls.map((b) => ({ ...b, vx: 0, vy: 0 }));
    const cue = animBalls.find((b) => b.id === 0);
    if (cue) {
      cue.vx = Math.cos(gs.lastShot.angle) * gs.lastShot.power;
      cue.vy = Math.sin(gs.lastShot.angle) * gs.lastShot.power;
    }
    animSpinX = gs.lastShot.spinX || 0;
    animSpinY = gs.lastShot.spinY || 0;
    animFramesLeft = 1200;
    animRafId = requestAnimationFrame(stepClientAnimation);
  } else if (!animBalls) {
    drawTable(gs);
  }
}

export function syncPoolRestartOverlay(gs, restartVotes = [], closedReason = null) {
  if (!poolResultOverlay) return;
  if (!gs || (gs.phase !== 'GAME_OVER' && !closedReason)) {
    poolResultOverlay.classList.add('hidden');
    stopConfetti();
    return;
  }

  poolResultOverlay.classList.remove('hidden');

  if (closedReason) {
    if (poolResultEmoji) poolResultEmoji.textContent = '🔌';
    if (poolResultTitle) poolResultTitle.textContent = 'Opponent Left';
    if (poolResultSubtitle) poolResultSubtitle.textContent = closedReason;
    poolRestartActions?.classList.add('hidden');
    poolRestartWaiting?.classList.add('hidden');
    poolDisconnectActions?.classList.remove('hidden');
    stopConfetti();
    return;
  }

  poolDisconnectActions?.classList.add('hidden');
  const myRole = getMyRole(gs);
  const iWon = gs.winnerRole === myRole;
  const winnerPlayer = gs.players.find((p) => p.role === gs.winnerRole);

  if (poolResultEmoji) poolResultEmoji.textContent = iWon ? '🎱' : '🏆';
  if (poolResultTitle) {
    poolResultTitle.textContent = iWon ? 'You Won the Rack!' : `${winnerPlayer?.name || 'Opponent'} Wins!`;
  }
  if (poolResultSubtitle) {
    poolResultSubtitle.textContent = gs.statusText || '';
  }

  if (iWon && lastWinShotVersion !== gs.shotCount) {
    lastWinShotVersion = gs.shotCount;
    launchConfetti();
  }

  const iVoted = restartVotes.includes(State.playerId);
  if (iVoted) {
    poolRestartActions?.classList.add('hidden');
    poolRestartWaiting?.classList.remove('hidden');
  } else {
    poolRestartActions?.classList.remove('hidden');
    poolRestartWaiting?.classList.add('hidden');
  }
}

export function showPoolClosedOverlay(reason) {
  syncPoolRestartOverlay(latestGameState || { phase: 'GAME_OVER', players: [] }, [], reason);
}

async function submitShot(powerValue) {
  if (!latestGameState || !isMyTurn(latestGameState) || animBalls) return;
  const power = Math.max(MIN_POWER, Math.min(MAX_POWER, powerValue));
  setPoolFeedback('');
  const res = await emitWithAck('make-move', {
    type: 'shot',
    angle: aimAngle,
    power,
    spinX,
    spinY,
  });
  if (res && !res.ok) {
    setPoolFeedback(formatErrorMessage(res, 'Shot rejected.'), true);
  }
}

async function submitCuePlace(x, y) {
  if (!latestGameState || !isMyTurn(latestGameState)) return;
  const res = await emitWithAck('make-move', {
    type: 'place-cue',
    x,
    y,
  });
  if (res && !res.ok) {
    setPoolFeedback(formatErrorMessage(res, 'Invalid cue ball placement.'), true);
  } else {
    setPoolFeedback('');
  }
}

function updateSpinFromPointer(clientX, clientY) {
  if (!poolSpinPad || !poolSpinDot) return;
  const rect = poolSpinPad.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const r = rect.width / 2 - 8;
  let dx = (clientX - cx) / r;
  let dy = (clientY - cy) / r;
  const mag = Math.hypot(dx, dy);
  if (mag > 1) {
    dx /= mag;
    dy /= mag;
  }
  spinX = Math.round(dx * 100) / 100;
  spinY = Math.round(-dy * 100) / 100;
  poolSpinDot.style.left = `${50 + dx * 38}%`;
  poolSpinDot.style.top = `${50 + dy * 38}%`;
  updateSpinReadoutText();
  if (!animBalls) drawTable(latestGameState);
}

export function initPoolUI({ onReturnLobby, onLeaveRoom }) {
  if (poolCanvas) {
    poolCanvas.addEventListener('pointerdown', (e) => {
      if (!latestGameState || !isMyTurn(latestGameState) || animBalls) return;
      const pt = getCanvasCoords(e.clientX, e.clientY);
      const cue = latestGameState.balls.find((b) => b.id === 0);
      if (!cue) return;

      const distToCue = Math.hypot(pt.x - cue.x, pt.y - cue.y);
      const canPlace = latestGameState.phase === 'BREAK_HAND' || latestGameState.phase === 'BALL_IN_HAND';

      if (canPlace && distToCue <= BALL_RADIUS * 2.2) {
        isPlacingCue = true;
        poolCanvas.setPointerCapture(e.pointerId);
        return;
      }

      aimAngle = Math.atan2(pt.y - cue.y, pt.x - cue.x);
      isDraggingAim = true;
      dragPullDistance = 0;
      poolCanvas.setPointerCapture(e.pointerId);
      drawTable(latestGameState);
    });

    poolCanvas.addEventListener('pointermove', (e) => {
      if (!latestGameState || !isMyTurn(latestGameState) || animBalls) return;
      const pt = getCanvasCoords(e.clientX, e.clientY);
      hoverTablePos = pt;
      const cue = latestGameState.balls.find((b) => b.id === 0);
      if (!cue) return;

      if (isPlacingCue) {
        const now = Date.now();
        if (now - lastCuePlaceAt >= 50) {
          lastCuePlaceAt = now;
          submitCuePlace(pt.x, pt.y);
        }
        return;
      }

      if (isDraggingAim) {
        const dx = pt.x - cue.x;
        const dy = pt.y - cue.y;
        dragPullDistance = Math.min(140, Math.hypot(dx, dy));
        const power = Math.max(MIN_POWER, Math.min(MAX_POWER, (dragPullDistance / 140) * MAX_POWER));
        shotPower = Math.round(power * 10) / 10;
        if (poolPowerSlider) poolPowerSlider.value = String(shotPower);
        if (poolPowerReadout) poolPowerReadout.textContent = `${Math.round((shotPower / MAX_POWER) * 100)}%`;
        drawTable(latestGameState);
      } else {
        aimAngle = Math.atan2(pt.y - cue.y, pt.x - cue.x);
        drawTable(latestGameState);
      }
    });

    poolCanvas.addEventListener('pointerup', (e) => {
      if (isPlacingCue) {
        isPlacingCue = false;
        const pt = getCanvasCoords(e.clientX, e.clientY);
        submitCuePlace(pt.x, pt.y);
        if (poolCanvas.hasPointerCapture?.(e.pointerId)) poolCanvas.releasePointerCapture(e.pointerId);
        return;
      }
      if (isDraggingAim) {
        isDraggingAim = false;
        if (poolCanvas.hasPointerCapture?.(e.pointerId)) poolCanvas.releasePointerCapture(e.pointerId);
        if (dragPullDistance >= 14) {
          submitShot(shotPower);
        }
        dragPullDistance = 0;
        drawTable(latestGameState);
      }
    });

    const cancelCanvasDrag = (e) => {
      if (!isPlacingCue && !isDraggingAim) return;
      isPlacingCue = false;
      isDraggingAim = false;
      dragPullDistance = 0;
      if (e?.pointerId !== undefined && poolCanvas.hasPointerCapture?.(e.pointerId)) {
        poolCanvas.releasePointerCapture(e.pointerId);
      }
      drawTable(latestGameState);
    };
    poolCanvas.addEventListener('pointercancel', cancelCanvasDrag);
    poolCanvas.addEventListener('lostpointercapture', cancelCanvasDrag);
  }

  if (poolSpinPad) {
    poolSpinPad.addEventListener('pointerdown', (e) => {
      if (!latestGameState || !isMyTurn(latestGameState) || animBalls) return;
      isSettingSpin = true;
      poolSpinPad.setPointerCapture(e.pointerId);
      updateSpinFromPointer(e.clientX, e.clientY);
    });
    poolSpinPad.addEventListener('pointermove', (e) => {
      if (!isSettingSpin) return;
      updateSpinFromPointer(e.clientX, e.clientY);
    });
    const endSpinDrag = (e) => {
      if (!isSettingSpin) return;
      isSettingSpin = false;
      if (e?.pointerId !== undefined && poolSpinPad.hasPointerCapture?.(e.pointerId)) {
        poolSpinPad.releasePointerCapture(e.pointerId);
      }
    };
    poolSpinPad.addEventListener('pointerup', endSpinDrag);
    poolSpinPad.addEventListener('pointercancel', endSpinDrag);
    poolSpinPad.addEventListener('lostpointercapture', endSpinDrag);
    poolSpinPad.addEventListener('keydown', (e) => {
      if (!latestGameState || !isMyTurn(latestGameState) || animBalls) return;
      const step = 0.15;
      let handled = true;
      if (e.key === 'ArrowLeft') spinX = Math.max(-1, spinX - step);
      else if (e.key === 'ArrowRight') spinX = Math.min(1, spinX + step);
      else if (e.key === 'ArrowUp') spinY = Math.min(1, spinY + step);
      else if (e.key === 'ArrowDown') spinY = Math.max(-1, spinY - step);
      else if (e.key === 'Home' || e.key === 'Escape') { spinX = 0; spinY = 0; }
      else handled = false;
      if (!handled) return;
      e.preventDefault();
      const mag = Math.hypot(spinX, spinY);
      if (mag > 1) { spinX /= mag; spinY /= mag; }
      spinX = Math.round(spinX * 100) / 100;
      spinY = Math.round(spinY * 100) / 100;
      if (poolSpinDot) {
        poolSpinDot.style.left = `${50 + spinX * 38}%`;
        poolSpinDot.style.top = `${50 - spinY * 38}%`;
      }
      updateSpinReadoutText();
      if (!animBalls) drawTable(latestGameState);
    });
  }

  poolSpinResetBtn?.addEventListener('click', () => {
    spinX = 0;
    spinY = 0;
    if (poolSpinDot) {
      poolSpinDot.style.left = '50%';
      poolSpinDot.style.top = '50%';
    }
    updateSpinReadoutText();
    if (!animBalls) drawTable(latestGameState);
  });

  poolPowerSlider?.addEventListener('input', () => {
    shotPower = Number(poolPowerSlider.value) || 14;
    if (poolPowerReadout) {
      poolPowerReadout.textContent = `${Math.round((shotPower / MAX_POWER) * 100)}%`;
    }
  });

  poolShootBtn?.addEventListener('click', () => {
    submitShot(shotPower);
  });

  poolReturnLobbyBtn?.addEventListener('click', () => { stopConfetti(); onReturnLobby?.(poolReturnLobbyBtn); });
  poolResultLobbyBtn?.addEventListener('click', () => { stopConfetti(); onReturnLobby?.(poolResultLobbyBtn); });
  poolLeaveGameBtn?.addEventListener('click', () => { stopConfetti(); onLeaveRoom?.(); });
  poolLeaveBtn?.addEventListener('click', () => { stopConfetti(); onLeaveRoom?.(); });
  poolLeaveBtnDisc?.addEventListener('click', () => { stopConfetti(); onLeaveRoom?.(); });

  poolPlayAgainBtn?.addEventListener('click', async () => {
    State.iAskedRestart = true;
    const res = await emitWithAck('request-restart');
    if (res && !res.ok) {
      State.iAskedRestart = false;
      setPoolFeedback(formatErrorMessage(res, 'Could not request rematch.'), true);
    }
  });
  poolDeclineRestartBtn?.addEventListener('click', async () => {
    await emitWithAck('reject-restart', {});
  });
  poolCancelRestartBtn?.addEventListener('click', async () => {
    await emitWithAck('cancel-restart');
  });
}
