'use strict';

const { PHASES } = require('./werewolf.constants');

function getActionableBots({ gameState, bots }) {
  if (!gameState || gameState.status !== 'playing') return [];

  if (gameState.phase === PHASES.NIGHT) {
    const activeRoles = new Set(['WEREWOLF', 'BODYGUARD', 'DOCTOR', 'WITCH', 'SEER']);
    return bots.filter((b) => {
      const p = gameState.players.find((pl) => pl.playerId === b.playerId);
      if (!p || !p.isAlive || !activeRoles.has(p.role)) return false;
      if (p.role === 'WEREWOLF') return !gameState.wolfVotes?.[p.playerId];
      return !gameState.nightCommands?.[p.playerId];
    });
  }

  if (gameState.phase === PHASES.VOTING) {
    return bots.filter((b) => {
      const p = gameState.players.find((pl) => pl.playerId === b.playerId);
      return p && p.isAlive && !gameState.dayVotes?.[p.playerId];
    });
  }

  if (gameState.phase === PHASES.HUNTER_SHOT) {
    return bots.filter((b) => b.playerId === gameState.pendingHunterId);
  }

  return [];
}

function pickRandom(list) {
  if (!list.length) return null;
  return list[Math.floor(Math.random() * list.length)];
}

function chooseAction({ publicState, bot }) {
  const myId = bot.playerId;
  const me = (publicState.players || []).find((p) => p.playerId === myId || p.isYou);
  if (!me || !me.isAlive) return null;

  const myRole = publicState.myRole || me.role;
  const livingOthers = (publicState.players || []).filter((p) => p.isAlive && p.playerId !== myId);
  if (livingOthers.length === 0) return null;

  const wolfSet = new Set([
    ...(publicState.wolfTeammates || []),
    ...(publicState.players || []).filter((p) => p.role === 'WEREWOLF').map((p) => p.playerId),
  ]);

  if (publicState.phase === PHASES.NIGHT) {
    if (myRole === 'WEREWOLF') {
      const targets = livingOthers.filter((p) => !wolfSet.has(p.playerId));
      const pick = pickRandom(targets.length ? targets : livingOthers);
      return pick ? { type: 'night-action', targetId: pick.playerId } : null;
    }

    if (myRole === 'SEER') {
      const known = { ...(publicState.seerResults || {}) };
      if (publicState.seerResult?.targetId) {
        known[publicState.seerResult.targetId] = publicState.seerResult.isWerewolf ? 'WEREWOLF' : 'TOWN';
      }
      const unknown = livingOthers.filter((p) => !known[p.playerId]);
      const pick = pickRandom(unknown.length ? unknown : livingOthers);
      return pick ? { type: 'night-action', targetId: pick.playerId } : null;
    }

    if (myRole === 'DOCTOR' || myRole === 'BODYGUARD') {
      const pool = myRole === 'DOCTOR' ? [me, ...livingOthers] : livingOthers;
      const pick = pickRandom(pool);
      return pick ? { type: 'night-action', targetId: pick.playerId } : null;
    }

    if (myRole === 'WITCH') {
      const pick = pickRandom(livingOthers);
      return pick ? { type: 'night-action', action: 'pass', targetId: pick.playerId } : null;
    }
    return null;
  }

  if (publicState.phase === PHASES.VOTING) {
    if (myRole === 'WEREWOLF') {
      const targets = livingOthers.filter((p) => !wolfSet.has(p.playerId));
      const pick = pickRandom(targets.length ? targets : livingOthers);
      return pick ? { type: 'day-vote', targetId: pick.playerId } : null;
    }

    if (myRole === 'SEER') {
      const knownWolfId = publicState.seerResult?.isWerewolf
        ? publicState.seerResult.targetId
        : null;
      const knownWolf = livingOthers.find(
        (p) => p.playerId === knownWolfId || publicState.seerResults?.[p.playerId] === 'WEREWOLF'
      );
      if (knownWolf) {
        return { type: 'day-vote', targetId: knownWolf.playerId };
      }
    }

    const pick = pickRandom(livingOthers);
    return pick ? { type: 'day-vote', targetId: pick.playerId } : null;
  }

  if (publicState.phase === PHASES.HUNTER_SHOT) {
    const pick = pickRandom(livingOthers);
    return pick ? { type: 'hunter-shot', targetId: pick.playerId } : null;
  }

  return null;
}

module.exports = {
  gameId: 'werewolf',
  supported: true,
  supportsMultipleBots: true,
  getActionableBots,
  chooseAction,
};
