'use strict';

const { BOT_DIFFICULTY } = require('../../bots/bot.difficulty');
const {
  BALL_RADIUS,
  POCKETS,
  RACK_APEX_X,
  RACK_APEX_Y,
  MAX_POWER,
  GROUPS,
} = require('./eight-ball-pool.constants');
const { getBallGroup } = require('./eight-ball-pool.rules');

function getActionableBots({ gameState, bots }) {
  if (!gameState || gameState.phase === 'GAME_OVER') return [];
  return bots.filter((b) => Number(b.mark) === gameState.turn);
}

function getTargetBalls(balls, myGroup) {
  const active = balls.filter((b) => !b.pocketed && b.id !== 0);
  if (!myGroup) {
    return active.filter((b) => b.id !== 8);
  }
  const own = active.filter((b) => getBallGroup(b.id) === myGroup);
  if (own.length > 0) return own;
  return active.filter((b) => b.id === 8);
}

function isPathClear(balls, x1, y1, x2, y2, ignoreIds = new Set()) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return true;
  const minClear = BALL_RADIUS * 2.05;

  for (const b of balls) {
    if (b.pocketed || ignoreIds.has(b.id)) continue;
    const t = Math.max(0, Math.min(1, ((b.x - x1) * dx + (b.y - y1) * dy) / lenSq));
    const px = x1 + t * dx;
    const py = y1 + t * dy;
    if (Math.hypot(b.x - px, b.y - py) < minClear) {
      return false;
    }
  }
  return true;
}

function chooseAction({ publicState, difficulty, bot }) {
  const balls = publicState.balls || [];
  const cue = balls.find((b) => b.id === 0);
  if (!cue || cue.pocketed) return null;

  if (publicState.phase === 'BREAK_HAND') {
    const angle = Math.atan2(RACK_APEX_Y - cue.y, RACK_APEX_X - cue.x) + (Math.random() - 0.5) * 0.04;
    return {
      type: 'shot',
      angle,
      power: difficulty === BOT_DIFFICULTY.EASY ? 20 : 24.5,
      spinX: 0,
      spinY: 0.15,
    };
  }

  const myRole = Number(bot.mark) || publicState.turn;
  const myGroup = publicState.groups?.[myRole] || null;
  const targets = getTargetBalls(balls, myGroup);
  if (targets.length === 0) return null;

  if (difficulty === BOT_DIFFICULTY.EASY) {
    const t = targets[Math.floor(Math.random() * targets.length)];
    const noise = (Math.random() - 0.5) * 0.16;
    return {
      type: 'shot',
      angle: Math.atan2(t.y - cue.y, t.x - cue.x) + noise,
      power: 12 + Math.random() * 6,
      spinX: 0,
      spinY: 0,
    };
  }

  let bestShot = null;
  let bestScore = -Infinity;

  for (const target of targets) {
    for (const pk of POCKETS) {
      const toPkX = pk.x - target.x;
      const toPkY = pk.y - target.y;
      const distPk = Math.hypot(toPkX, toPkY);
      if (distPk < 1) continue;

      const ux = toPkX / distPk;
      const uy = toPkY / distPk;
      const ghostX = target.x - ux * BALL_RADIUS * 2;
      const ghostY = target.y - uy * BALL_RADIUS * 2;

      const toGhostX = ghostX - cue.x;
      const toGhostY = ghostY - cue.y;
      const distCue = Math.hypot(toGhostX, toGhostY);
      if (distCue < 1) continue;

      const cx = toGhostX / distCue;
      const cy = toGhostY / distCue;
      const alignment = cx * ux + cy * uy; // 1.0 = straight in, <= 0 = impossible cut
      if (alignment <= 0.15) continue;

      let score = alignment * 100 - (distPk + distCue) * 0.04;
      if (difficulty === BOT_DIFFICULTY.HARD) {
        const ignore = new Set([0, target.id]);
        if (!isPathClear(balls, cue.x, cue.y, ghostX, ghostY, ignore)) score -= 80;
        if (!isPathClear(balls, target.x, target.y, pk.x, pk.y, ignore)) score -= 90;
      }

      if (score > bestScore) {
        bestScore = score;
        bestShot = {
          angle: Math.atan2(toGhostY, toGhostX),
          power: Math.min(MAX_POWER - 2, Math.max(8, 10 + (distCue + distPk) * 0.015)),
        };
      }
    }
  }

  if (!bestShot) {
    const fallback = targets[0];
    return {
      type: 'shot',
      angle: Math.atan2(fallback.y - cue.y, fallback.x - cue.x),
      power: 14,
      spinX: 0,
      spinY: 0,
    };
  }

  const noise = difficulty === BOT_DIFFICULTY.MEDIUM ? (Math.random() - 0.5) * 0.03 : 0;
  return {
    type: 'shot',
    angle: bestShot.angle + noise,
    power: bestShot.power,
    spinX: 0,
    spinY: difficulty === BOT_DIFFICULTY.HARD ? 0.1 : 0,
  };
}

module.exports = {
  gameId: 'eight-ball-pool',
  supported: true,
  supportsMultipleBots: false,
  getActionableBots,
  chooseAction,
};
