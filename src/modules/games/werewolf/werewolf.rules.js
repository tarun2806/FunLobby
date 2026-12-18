const { ROLES } = require('./werewolf.constants');

function calculateWolfTarget(wolfVotes) {
  const entries = Object.values(wolfVotes || {}).filter(Boolean);
  if (entries.length === 0) return null;
  const tally = {};
  for (const targetId of entries) {
    tally[targetId] = (tally[targetId] || 0) + 1;
  }
  const sorted = Object.entries(tally).sort((a, b) => b[1] - a[1]);
  return sorted[0][0];
}

function resolveNightActions(state) {
  const playersById = new Map(state.players.map(p => [p.playerId, p]));
  const wolfTargetId = calculateWolfTarget(state.wolfVotes);
  const ctx = {
    wolfTargetId,
    guardedBy: new Map(),
    healed: new Set(),
    poisoned: new Set(),
    seerResults: {},
  };

  const sortedCommands = Object.values(state.nightCommands || {})
    .sort((a, b) => (ROLES[a.role]?.priority || 99) - (ROLES[b.role]?.priority || 99));

  for (const cmd of sortedCommands) {
    const actor = playersById.get(cmd.actorId);
    const target = playersById.get(cmd.targetId);
    if (!actor || !actor.isAlive) continue;

    if (cmd.role === 'BODYGUARD') {
      if (target && target.isAlive && actor.roleState.lastProtected !== target.playerId) {
        ctx.guardedBy.set(target.playerId, actor.playerId);
        actor.roleState.lastProtected = target.playerId;
      }
    } else if (cmd.role === 'DOCTOR') {
      if (target && target.isAlive && actor.roleState.lastHealed !== target.playerId) {
        if (target.playerId === actor.playerId && actor.roleState.selfHealUsed) continue;
        if (target.playerId === actor.playerId) actor.roleState.selfHealUsed = true;
        ctx.healed.add(target.playerId);
        actor.roleState.lastHealed = target.playerId;
      }
    } else if (cmd.role === 'WITCH') {
      if (cmd.action === 'SAVE' && !actor.roleState.lifeUsed && ctx.wolfTargetId) {
        ctx.healed.add(ctx.wolfTargetId);
        actor.roleState.lifeUsed = true;
      } else if (cmd.action === 'POISON' && !actor.roleState.deathUsed && target && target.isAlive) {
        ctx.poisoned.add(target.playerId);
        actor.roleState.deathUsed = true;
      }
    } else if (cmd.role === 'SEER') {
      if (target && target.isAlive) {
        ctx.seerResults[actor.playerId] = {
          targetId: target.playerId,
          targetName: target.name,
          isWerewolf: target.role === 'WEREWOLF',
        };
      }
    }
  }

  const deaths = new Set();
  if (ctx.wolfTargetId) {
    if (ctx.guardedBy.has(ctx.wolfTargetId)) {
      deaths.add(ctx.guardedBy.get(ctx.wolfTargetId));
    } else if (!ctx.healed.has(ctx.wolfTargetId)) {
      deaths.add(ctx.wolfTargetId);
    }
  }
  ctx.poisoned.forEach(id => deaths.add(id));

  return { deaths: [...deaths], seerResults: ctx.seerResults };
}

function evaluateWinCondition(players) {
  let wolves = 0;
  let villagers = 0;
  for (const p of players) {
    if (!p.isAlive) continue;
    if (p.faction === 'MAFIA') wolves += 1;
    else if (p.faction === 'TOWN') villagers += 1;
  }
  if (wolves === 0) {
    return { faction: 'TOWN', message: 'All Werewolves have been eliminated! The Village wins!' };
  }
  if (wolves >= villagers) {
    return { faction: 'MAFIA', message: 'Werewolves equal or outnumber the Villagers! The Pack wins!' };
  }
  return null;
}

module.exports = {
  calculateWolfTarget,
  resolveNightActions,
  evaluateWinCondition,
};
