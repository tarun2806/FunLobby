/**
 * WPA / BCA 8-Ball Pool Rules Referee & Rack Setup.
 */
'use strict';

const {
  TABLE_WIDTH,
  TABLE_HEIGHT,
  RAIL,
  BALL_RADIUS,
  HEAD_STRING_X,
  RACK_APEX_X,
  RACK_APEX_Y,
  CUE_DEFAULT_X,
  CUE_DEFAULT_Y,
  RACK_ORDER,
  STATES,
  GROUPS,
} = require('./eight-ball-pool.constants');

function getBallGroup(id) {
  if (id === 0) return 'CUE';
  if (id === 8) return 'EIGHT';
  if (id >= 1 && id <= 7) return GROUPS.SOLIDS;
  if (id >= 9 && id <= 15) return GROUPS.STRIPES;
  return null;
}

function setupRackBalls() {
  const balls = [
    { id: 0, x: CUE_DEFAULT_X, y: CUE_DEFAULT_Y, vx: 0, vy: 0, pocketed: false },
  ];

  const spacing = BALL_RADIUS * 2 + 0.6;
  const colDx = spacing * Math.cos(Math.PI / 6);
  let idx = 0;

  for (let row = 0; row < 5; row++) {
    for (let col = 0; col <= row; col++) {
      const id = RACK_ORDER[idx++];
      const x = RACK_APEX_X + row * colDx;
      const y = RACK_APEX_Y + (col - row / 2) * spacing;
      balls.push({
        id,
        x: Math.round(x * 100) / 100,
        y: Math.round(y * 100) / 100,
        vx: 0,
        vy: 0,
        pocketed: false,
      });
    }
  }

  return balls;
}

function isValidCuePlacement(balls, x, y, isBreak) {
  if (typeof x !== 'number' || typeof y !== 'number' || Number.isNaN(x) || Number.isNaN(y)) {
    return false;
  }

  const minX = RAIL + BALL_RADIUS;
  const maxX = isBreak ? HEAD_STRING_X : TABLE_WIDTH - RAIL - BALL_RADIUS;
  const minY = RAIL + BALL_RADIUS;
  const maxY = TABLE_HEIGHT - RAIL - BALL_RADIUS;

  if (x < minX || x > maxX || y < minY || y > maxY) {
    return false;
  }

  const minClearanceSq = (BALL_RADIUS * 2 + 1) * (BALL_RADIUS * 2 + 1);
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i];
    if (b.id === 0 || b.pocketed) continue;
    const dx = x - b.x;
    const dy = y - b.y;
    if (dx * dx + dy * dy < minClearanceSq) {
      return false;
    }
  }

  return true;
}

function findSafeCueSpot(balls) {
  const candidates = [
    { x: CUE_DEFAULT_X, y: CUE_DEFAULT_Y },
    { x: RAIL + 160, y: TABLE_HEIGHT * 0.3 },
    { x: RAIL + 160, y: TABLE_HEIGHT * 0.7 },
    { x: TABLE_WIDTH / 2, y: TABLE_HEIGHT / 2 },
  ];

  for (const pt of candidates) {
    if (isValidCuePlacement(balls, pt.x, pt.y, false)) return pt;
  }

  for (let gx = RAIL + BALL_RADIUS * 2; gx < TABLE_WIDTH - RAIL - BALL_RADIUS * 2; gx += 32) {
    for (let gy = RAIL + BALL_RADIUS * 2; gy < TABLE_HEIGHT - RAIL - BALL_RADIUS * 2; gy += 32) {
      if (isValidCuePlacement(balls, gx, gy, false)) return { x: gx, y: gy };
    }
  }

  return { x: CUE_DEFAULT_X, y: CUE_DEFAULT_Y };
}

function countRemainingInGroup(balls, group) {
  return balls.filter((b) => !b.pocketed && getBallGroup(b.id) === group).length;
}

/**
 * Evaluates a completed shot simulation against WPA/BCA 8-Ball rules.
 * Returns updated state fields.
 */
function evaluateShot(state, simResult) {
  const prevBalls = state.balls;
  const nextBalls = simResult.balls;
  const { firstHit, railContactCount, pocketedThisShot } = simResult;

  const currentTurn = state.turn; // 1 or 2
  const opponentTurn = currentTurn === 1 ? 2 : 1;
  const scratched = pocketedThisShot.includes(0);
  const eightPocketed = pocketedThisShot.includes(8);
  const objectPocketed = pocketedThisShot.filter((id) => id !== 0 && id !== 8);
  const myGroup = state.groups[currentTurn];

  // 1. Check 8-Ball pocketed
  if (eightPocketed) {
    if (state.isBreakShot) {
      return {
        balls: setupRackBalls(),
        turn: currentTurn,
        groups: { 1: null, 2: null },
        phase: STATES.BREAK_HAND,
        isBreakShot: true,
        winnerRole: null,
        foulReason: '8-ball pocketed on break — Table re-racked!',
        statusText: `Player ${currentTurn} re-racks and breaks again.`,
      };
    }

    const clearedOwnGroup = myGroup !== null && countRemainingInGroup(prevBalls, myGroup) === 0;
    const legalEightShot = clearedOwnGroup && !scratched && firstHit === 8;

    const winnerRole = legalEightShot ? currentTurn : opponentTurn;
    const reason = legalEightShot
      ? `Player ${currentTurn} legally pocketed the 8-ball!`
      : scratched
        ? `Player ${currentTurn} scratched on the 8-ball — Player ${opponentTurn} wins!`
        : `Player ${currentTurn} pocketed the 8-ball illegally — Player ${opponentTurn} wins!`;

    return {
      balls: nextBalls,
      turn: currentTurn,
      groups: state.groups,
      phase: STATES.GAME_OVER,
      isBreakShot: false,
      winnerRole,
      foulReason: legalEightShot ? null : reason,
      statusText: reason,
    };
  }

  // 2. Break shot evaluation
  if (state.isBreakShot) {
    const legalBreak = pocketedThisShot.length > 0 || railContactCount >= 4;

    if (scratched || !legalBreak) {
      const safeSpot = findSafeCueSpot(nextBalls);
      const cue = nextBalls.find((b) => b.id === 0);
      if (cue) {
        cue.pocketed = false;
        cue.x = safeSpot.x;
        cue.y = safeSpot.y;
      }

      const reason = scratched
        ? 'Scratch on the break! Opponent gets Ball-in-Hand.'
        : 'Illegal break (need 4+ rails or pocketed ball). Opponent gets Ball-in-Hand.';

      return {
        balls: nextBalls,
        turn: opponentTurn,
        groups: { 1: null, 2: null },
        phase: STATES.BALL_IN_HAND,
        isBreakShot: false,
        winnerRole: null,
        foulReason: reason,
        statusText: `Player ${opponentTurn} has Ball-in-Hand.`,
      };
    }

    // Legal break
    const keepTurn = objectPocketed.length > 0;
    const nextTurn = keepTurn ? currentTurn : opponentTurn;
    return {
      balls: nextBalls,
      turn: nextTurn,
      groups: { 1: null, 2: null },
      phase: STATES.AIMING,
      isBreakShot: false,
      winnerRole: null,
      foulReason: null,
      statusText: keepTurn
        ? `Legal break! Ball pocketed — Player ${nextTurn} continues (Open Table).`
        : `Legal break! Player ${nextTurn}'s turn (Open Table).`,
    };
  }

  // 3. Standard shot evaluation
  let foulReason = null;

  if (scratched) {
    foulReason = 'Scratch! Cue ball pocketed.';
  } else if (firstHit === null) {
    foulReason = 'Foul! Cue ball missed all balls.';
  } else if (myGroup) {
    const remainingOwn = countRemainingInGroup(prevBalls, myGroup);
    if (remainingOwn > 0 && getBallGroup(firstHit) !== myGroup) {
      foulReason = `Foul! Must hit ${myGroup.toLowerCase()} first.`;
    } else if (remainingOwn === 0 && firstHit !== 8) {
      foulReason = 'Foul! Must hit the 8-ball first.';
    }
  } else if (firstHit === 8) {
    foulReason = 'Foul! Cannot hit the 8-ball first on an open table.';
  }

  if (!foulReason && pocketedThisShot.length === 0 && railContactCount === 0) {
    foulReason = 'Foul! No ball reached a rail after contact.';
  }

  if (foulReason) {
    const safeSpot = findSafeCueSpot(nextBalls);
    const cue = nextBalls.find((b) => b.id === 0);
    if (cue) {
      cue.pocketed = false;
      cue.x = safeSpot.x;
      cue.y = safeSpot.y;
    }

    return {
      balls: nextBalls,
      turn: opponentTurn,
      groups: state.groups,
      phase: STATES.BALL_IN_HAND,
      isBreakShot: false,
      winnerRole: null,
      foulReason,
      statusText: `${foulReason} Player ${opponentTurn} has Ball-in-Hand.`,
    };
  }

  // 4. Legal shot — assign groups if open table & object ball pocketed
  const nextGroups = { ...state.groups };
  if (!myGroup && objectPocketed.length > 0) {
    const assigned = getBallGroup(objectPocketed[0]);
    if (assigned === GROUPS.SOLIDS || assigned === GROUPS.STRIPES) {
      nextGroups[currentTurn] = assigned;
      nextGroups[opponentTurn] = assigned === GROUPS.SOLIDS ? GROUPS.STRIPES : GROUPS.SOLIDS;
    }
  }

  const activeGroup = nextGroups[currentTurn];
  const pocketedOwn = activeGroup
    ? objectPocketed.some((id) => getBallGroup(id) === activeGroup)
    : objectPocketed.length > 0;

  const nextTurn = pocketedOwn ? currentTurn : opponentTurn;
  const groupNote = !myGroup && nextGroups[currentTurn]
    ? ` Player ${currentTurn} is ${nextGroups[currentTurn]}.`
    : '';

  return {
    balls: nextBalls,
    turn: nextTurn,
    groups: nextGroups,
    phase: STATES.AIMING,
    isBreakShot: false,
    winnerRole: null,
    foulReason: null,
    statusText: pocketedOwn
      ? `Nice shot!${groupNote} Player ${nextTurn} continues.`
      : `Turn passes to Player ${nextTurn}.`,
  };
}

module.exports = {
  getBallGroup,
  setupRackBalls,
  isValidCuePlacement,
  findSafeCueSpot,
  countRemainingInGroup,
  evaluateShot,
};
