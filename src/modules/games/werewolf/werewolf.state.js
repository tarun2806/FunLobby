const {
  DEFAULT_NIGHT_MS,
  DEFAULT_DAY_MS,
  DEFAULT_VOTE_MS,
  DEFAULT_HUNTER_MS,
  PHASES,
  ROLES,
  ROLE_DISTRIBUTION,
} = require('./werewolf.constants');

function assignRoles(players, seedRoles = null) {
  const count = players.length;
  const deck = Array.isArray(seedRoles) && seedRoles.length === count
    ? [...seedRoles]
    : [...ROLE_DISTRIBUTION[count]].sort(() => Math.random() - 0.5);

  return players.map((p, idx) => {
    const roleKey = deck[idx];
    const roleMeta = ROLES[roleKey] || ROLES.VILLAGER;
    return {
      playerId: p.playerId || p.id,
      name: p.name || `Player ${idx + 1}`,
      role: roleMeta.name,
      faction: roleMeta.faction,
      isAlive: true,
      roleState: {},
    };
  });
}

function createInitialState(players, config = {}) {
  if (!Array.isArray(players) || players.length < 5 || players.length > 12) {
    throw new Error('Werewolf requires 5 to 12 players.');
  }
  const durations = {
    nightMs: Number.isInteger(config.nightDurationMs) ? config.nightDurationMs : DEFAULT_NIGHT_MS,
    dayMs: Number.isInteger(config.dayDurationMs) ? config.dayDurationMs : DEFAULT_DAY_MS,
    voteMs: Number.isInteger(config.voteDurationMs) ? config.voteDurationMs : DEFAULT_VOTE_MS,
    hunterMs: Number.isInteger(config.hunterDurationMs) ? config.hunterDurationMs : DEFAULT_HUNTER_MS,
  };
  const now = Date.now();
  const assigned = assignRoles(players, config.seedRoles || null);

  return {
    gameId: 'werewolf',
    status: 'playing',
    phase: PHASES.NIGHT,
    dayCount: 1,
    durations,
    seedRoles: Array.isArray(config.seedRoles) ? [...config.seedRoles] : null,
    stateEndsAt: now + durations.nightMs,
    players: assigned,
    nightCommands: {},
    wolfVotes: {},
    dayVotes: {},
    pendingHunterId: null,
    nextPhaseAfterHunter: null,
    seerResults: {},
    eventLog: ['Night 1 begins. Close your eyes...'],
    chatLog: [],
    winner: null,
    winnerPlayerId: null,
    winnerName: null,
    winningFaction: null,
    version: 0,
  };
}

function reset(state, players) {
  const nextPlayers = players
    ? players.map(p => ({ playerId: p.playerId || p.id, name: p.name }))
    : state.players.map(p => ({ playerId: p.playerId, name: p.name }));
  const fresh = createInitialState(nextPlayers, {
    nightDurationMs: state.durations?.nightMs,
    dayDurationMs: state.durations?.dayMs,
    voteDurationMs: state.durations?.voteMs,
    hunterDurationMs: state.durations?.hunterMs,
    seedRoles: state.seedRoles,
  });
  fresh.version = (state && Number.isInteger(state.version)) ? state.version + 1 : 0;
  Object.assign(state, fresh);
  return state;
}

module.exports = {
  createInitialState,
  reset,
};
