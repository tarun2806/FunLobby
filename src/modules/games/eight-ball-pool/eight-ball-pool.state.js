/**
 * 8-Ball Pool state factory & reset helper.
 */
'use strict';

const { STATES } = require('./eight-ball-pool.constants');
const { setupRackBalls } = require('./eight-ball-pool.rules');

function createInitialState(players = [], config = {}) {
  const starterRole = config.starterRole === 2 ? 2 : 1;
  return {
    players: players.map((p, idx) => {
      const pid = p.playerId || p.id;
      return {
        id: pid,
        playerId: pid,
        name: p.name,
        role: p.role || idx + 1,
      };
    }),
    balls: setupRackBalls(),
    turn: starterRole,
    groups: { 1: null, 2: null },
    phase: STATES.BREAK_HAND,
    isBreakShot: true,
    winnerRole: null,
    foulReason: null,
    statusText: `Player ${starterRole} breaks! Place cue ball behind the head string and shoot.`,
    shotCount: 0,
    version: 0,
    lastShot: null,
    scores: { 1: 0, 2: 0 },
  };
}

function resetState(state, players) {
  const nextStarter = state.turn === 1 ? 2 : 1;
  const fresh = createInitialState(players || state.players, { starterRole: nextStarter });
  fresh.scores = { ...(state.scores || { 1: 0, 2: 0 }) };
  fresh.version = (state.version || 0) + 1;
  return fresh;
}

module.exports = {
  createInitialState,
  resetState,
};
