/**
 * Deterministic 2D rigid-body physics engine for 8-Ball Pool.
 * Uses 8 sub-steps per frame so high-velocity shots never tunnel through rails or balls.
 */
'use strict';

const {
  TABLE_WIDTH,
  TABLE_HEIGHT,
  RAIL,
  POCKET_RADIUS,
  BALL_RADIUS,
  FRICTION,
  STOP_SPEED,
  WALL_RESTITUTION,
  BALL_RESTITUTION,
  SUBSTEPS,
  MAX_SIM_FRAMES,
  POCKETS,
} = require('./eight-ball-pool.constants');

function cloneBalls(balls) {
  return balls.map((b) => ({
    id: b.id,
    x: b.x,
    y: b.y,
    vx: b.vx || 0,
    vy: b.vy || 0,
    pocketed: Boolean(b.pocketed),
  }));
}

/**
 * Simulates a full shot until all balls come to rest (or MAX_SIM_FRAMES is reached).
 * Returns final ball positions plus referee telemetry (firstHit, railContactCount, pocketedThisShot).
 */
function simulateShot(inputBalls, { angle, power, spinX = 0, spinY = 0 }) {
  const balls = cloneBalls(inputBalls);
  const cue = balls.find((b) => b.id === 0);
  if (!cue || cue.pocketed) {
    return {
      balls,
      firstHit: null,
      railContactCount: 0,
      pocketedThisShot: [],
      framesSimulated: 0,
    };
  }

  const clampedSpinX = Math.max(-1, Math.min(1, Number(spinX) || 0));
  const clampedSpinY = Math.max(-1, Math.min(1, Number(spinY) || 0));

  cue.vx = Math.cos(angle) * power;
  cue.vy = Math.sin(angle) * power;

  let spinRemainingY = clampedSpinY;
  let spinRemainingX = clampedSpinX;
  let firstHit = null;
  const railContacts = new Set();
  const pocketedThisShot = [];

  const minX = RAIL + BALL_RADIUS;
  const maxX = TABLE_WIDTH - RAIL - BALL_RADIUS;
  const minY = RAIL + BALL_RADIUS;
  const maxY = TABLE_HEIGHT - RAIL - BALL_RADIUS;
  const pocketDistSq = (POCKET_RADIUS + 2) * (POCKET_RADIUS + 2);
  const minBallDist = BALL_RADIUS * 2;
  const minBallDistSq = minBallDist * minBallDist;
  const subDt = 1 / SUBSTEPS;

  let framesSimulated = 0;

  for (let frame = 0; frame < MAX_SIM_FRAMES; frame++) {
    framesSimulated++;

    for (let step = 0; step < SUBSTEPS; step++) {
      // 1. Integrate positions & check pockets / rails
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        if (b.pocketed) continue;

        b.x += b.vx * subDt;
        b.y += b.vy * subDt;

        // Pocket check
        let fellIn = false;
        for (let p = 0; p < POCKETS.length; p++) {
          const pk = POCKETS[p];
          const dx = b.x - pk.x;
          const dy = b.y - pk.y;
          if (dx * dx + dy * dy < pocketDistSq) {
            b.pocketed = true;
            b.vx = 0;
            b.vy = 0;
            pocketedThisShot.push(b.id);
            fellIn = true;
            break;
          }
        }
        if (fellIn) continue;

        // Rail collisions
        if (b.x < minX) {
          b.x = minX;
          b.vx = Math.abs(b.vx) * WALL_RESTITUTION;
          if (b.id === 0 && spinRemainingX !== 0) {
            b.vy += spinRemainingX * 1.4;
            spinRemainingX *= 0.4;
          }
          railContacts.add(b.id);
        } else if (b.x > maxX) {
          b.x = maxX;
          b.vx = -Math.abs(b.vx) * WALL_RESTITUTION;
          if (b.id === 0 && spinRemainingX !== 0) {
            b.vy -= spinRemainingX * 1.4;
            spinRemainingX *= 0.4;
          }
          railContacts.add(b.id);
        }

        if (b.y < minY) {
          b.y = minY;
          b.vy = Math.abs(b.vy) * WALL_RESTITUTION;
          if (b.id === 0 && spinRemainingX !== 0) {
            b.vx -= spinRemainingX * 1.4;
            spinRemainingX *= 0.4;
          }
          railContacts.add(b.id);
        } else if (b.y > maxY) {
          b.y = maxY;
          b.vy = -Math.abs(b.vy) * WALL_RESTITUTION;
          if (b.id === 0 && spinRemainingX !== 0) {
            b.vx += spinRemainingX * 1.4;
            spinRemainingX *= 0.4;
          }
          railContacts.add(b.id);
        }
      }

      // 2. Pairwise ball-ball collisions
      for (let i = 0; i < balls.length; i++) {
        const b1 = balls[i];
        if (b1.pocketed) continue;

        for (let j = i + 1; j < balls.length; j++) {
          const b2 = balls[j];
          if (b2.pocketed) continue;

          const dx = b2.x - b1.x;
          const dy = b2.y - b1.y;
          const distSq = dx * dx + dy * dy;

          if (distSq < minBallDistSq && distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const ny = dy / dist;

            if (firstHit === null) {
              if (b1.id === 0) firstHit = b2.id;
              else if (b2.id === 0) firstHit = b1.id;
            }

            // Positional correction
            const overlap = (minBallDist - dist) * 0.5;
            b1.x -= nx * overlap;
            b1.y -= ny * overlap;
            b2.x += nx * overlap;
            b2.y += ny * overlap;

            // Elastic impulse (equal mass)
            const rvx = b1.vx - b2.vx;
            const rvy = b1.vy - b2.vy;
            const velAlongNormal = rvx * nx + rvy * ny;

            if (velAlongNormal > 0) {
              const impulse = (1 + BALL_RESTITUTION) * 0.5 * velAlongNormal;
              b1.vx -= impulse * nx;
              b1.vy -= impulse * ny;
              b2.vx += impulse * nx;
              b2.vy += impulse * ny;

              // Apply topspin / backspin on cue ball's first contact
              if (spinRemainingY !== 0 && (b1.id === 0 || b2.id === 0)) {
                const spinDir = b1.id === 0 ? 1 : -1;
                const cueRef = b1.id === 0 ? b1 : b2;
                const followScale = Math.min(3.5, Math.abs(velAlongNormal) * 0.35) * spinRemainingY;
                cueRef.vx += nx * spinDir * followScale;
                cueRef.vy += ny * spinDir * followScale;
                spinRemainingY = 0;
              }
            }
          }
        }
      }
    }

    // 3. Apply rolling friction & check stop threshold
    let anyMoving = false;
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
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

    if (!anyMoving) break;
  }

  // Normalize final velocities to 0
  for (let i = 0; i < balls.length; i++) {
    balls[i].vx = 0;
    balls[i].vy = 0;
    balls[i].x = Math.round(balls[i].x * 100) / 100;
    balls[i].y = Math.round(balls[i].y * 100) / 100;
  }

  return {
    balls,
    firstHit,
    railContactCount: railContacts.size,
    pocketedThisShot,
    framesSimulated,
  };
}

module.exports = {
  cloneBalls,
  simulateShot,
};
