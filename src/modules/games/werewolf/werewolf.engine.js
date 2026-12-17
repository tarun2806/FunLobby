const metadata = require('./werewolf.metadata');
const { MIN_PLAYERS, MAX_PLAYERS, PHASES, ROLES } = require('./werewolf.constants');
const { createInitialState, reset } = require('./werewolf.state');
const { resolveNightActions, evaluateWinCondition } = require('./werewolf.rules');
const { isPlainObject } = require('../../../core/validation/payloads');

function validateConfiguration(config = {}) {
  if (config !== undefined && !isPlainObject(config)) {
    return { ok: false, code: 'INVALID_CONFIG', message: 'Invalid game configuration.' };
  }
  const maxPlayers = config?.maxPlayers !== undefined ? config.maxPlayers : MAX_PLAYERS;
  if (!Number.isInteger(maxPlayers) || maxPlayers < MIN_PLAYERS || maxPlayers > MAX_PLAYERS) {
    return { ok: false, code: 'INVALID_CONFIG', message: `Werewolf supports ${MIN_PLAYERS} to ${MAX_PLAYERS} players.` };
  }
  const normalized = { maxPlayers };
  for (const key of ['nightDurationMs', 'dayDurationMs', 'voteDurationMs', 'hunterDurationMs']) {
    if (config?.[key] !== undefined) {
      if (!Number.isInteger(config[key]) || config[key] < 20 || config[key] > 300_000) {
        return { ok: false, code: 'INVALID_CONFIG', message: `Invalid ${key}.` };
      }
      normalized[key] = config[key];
    }
  }
  if (Array.isArray(config?.seedRoles)) {
    if (!config.seedRoles.every(r => Boolean(ROLES[r]))) {
      return { ok: false, code: 'INVALID_CONFIG', message: 'Invalid seedRoles.' };
    }
    normalized.seedRoles = [...config.seedRoles];
  }
  return { ok: true, config: normalized };
}

function logEvent(state, msg) {
  state.eventLog.unshift(msg);
  if (state.eventLog.length > 25) state.eventLog.pop();
}

function finishGame(state, winningFaction, message) {
  const winnerPlayer = state.players.find(p => p.faction === winningFaction && p.isAlive)
    || state.players.find(p => p.faction === winningFaction)
    || state.players[0];
  state.status = 'finished';
  state.phase = PHASES.GAME_OVER;
  state.winningFaction = winningFaction;
  state.winner = winningFaction;
  state.winnerPlayerId = winnerPlayer ? winnerPlayer.playerId : null;
  state.winnerName = message;
  state.stateEndsAt = Date.now();
  logEvent(state, `GAME OVER: ${message}`);
}

function enterNight(state) {
  state.phase = PHASES.NIGHT;
  state.dayCount += 1;
  state.nightCommands = {};
  state.wolfVotes = {};
  state.dayVotes = {};
  state.stateEndsAt = Date.now() + state.durations.nightMs;
  logEvent(state, `Night ${state.dayCount} begins. Close your eyes...`);
}

function enterDay(state) {
  state.phase = PHASES.DAY;
  state.stateEndsAt = Date.now() + state.durations.dayMs;
  logEvent(state, `Day ${state.dayCount} Discussion: Debate and find the Werewolves.`);
}

function enterVoting(state) {
  state.phase = PHASES.VOTING;
  state.dayVotes = {};
  state.stateEndsAt = Date.now() + state.durations.voteMs;
  logEvent(state, 'Voting Phase: Cast your vote to eliminate a suspect.');
}

function triggerHunterShot(state, nextPhase) {
  state.phase = PHASES.HUNTER_SHOT;
  state.nextPhaseAfterHunter = nextPhase;
  state.stateEndsAt = Date.now() + state.durations.hunterMs;
  const hunter = state.players.find(p => p.playerId === state.pendingHunterId);
  logEvent(state, `${hunter?.name || 'Hunter'} was the HUNTER! Taking aim for a final shot...`);
}

function resolveNight(state) {
  const { deaths, seerResults } = resolveNightActions(state);
  state.seerResults = { ...state.seerResults, ...seerResults };

  if (deaths.length === 0) {
    logEvent(state, `Dawn breaks on Day ${state.dayCount}: Nobody died last night!`);
  } else {
    for (const id of deaths) {
      const victim = state.players.find(p => p.playerId === id);
      if (victim && victim.isAlive) {
        victim.isAlive = false;
        logEvent(state, `Dawn breaks on Day ${state.dayCount}: ${victim.name} (${victim.role}) was found dead.`);
        if (victim.role === 'HUNTER') state.pendingHunterId = victim.playerId;
      }
    }
  }

  const win = evaluateWinCondition(state.players);
  if (win) {
    finishGame(state, win.faction, win.message);
    return;
  }
  if (state.pendingHunterId) {
    triggerHunterShot(state, PHASES.DAY);
  } else {
    enterDay(state);
  }
}

function resolveVoting(state) {
  const tally = {};
  Object.values(state.dayVotes || {}).forEach((targetId) => {
    if (targetId && targetId !== 'SKIP') {
      tally[targetId] = (tally[targetId] || 0) + 1;
    }
  });
  const sorted = Object.entries(tally).sort((a, b) => b[1] - a[1]);
  if (sorted.length === 0 || (sorted.length > 1 && sorted[0][1] === sorted[1][1])) {
    logEvent(state, 'The village could not reach a majority. No one was eliminated.');
    enterNight(state);
    return;
  }

  const victim = state.players.find(p => p.playerId === sorted[0][0]);
  if (victim) {
    victim.isAlive = false;
    logEvent(state, `The village voted to execute ${victim.name} (${victim.role}).`);
    if (victim.role === 'JESTER') {
      finishGame(state, 'NEUTRAL', `${victim.name} (JESTER) tricked the village into executing them!`);
      return;
    }
    if (victim.role === 'HUNTER') state.pendingHunterId = victim.playerId;
  }

  const win = evaluateWinCondition(state.players);
  if (win) {
    finishGame(state, win.faction, win.message);
    return;
  }
  if (state.pendingHunterId) {
    triggerHunterShot(state, PHASES.NIGHT);
  } else {
    enterNight(state);
  }
}

function validateMove(state, playerId, move) {
  if (!state || state.status !== 'playing') {
    return { ok: false, code: 'GAME_FINISHED', message: 'Match has already finished.' };
  }
  if (!isPlainObject(move)) {
    return { ok: false, code: 'INVALID_MOVE', message: 'Invalid action payload.' };
  }
  const actor = state.players.find(p => p.playerId === playerId);
  if (!actor) {
    return { ok: false, code: 'UNAUTHORIZED', message: 'You are not a player in this match.' };
  }
  if (!actor.isAlive) {
    return { ok: false, code: 'DEAD_PLAYER', message: 'Eliminated players cannot act.' };
  }

  if (move.type === 'night-action') {
    if (state.phase !== PHASES.NIGHT) {
      return { ok: false, code: 'PHASE_MISMATCH', message: 'Night actions only allowed at night.' };
    }
    if (!['WEREWOLF', 'BODYGUARD', 'DOCTOR', 'WITCH', 'SEER'].includes(actor.role)) {
      return { ok: false, code: 'NO_NIGHT_ROLE', message: 'Your role has no night action.' };
    }
    return { ok: true, action: 'night-action', actor };
  }

  if (move.type === 'skip-day') {
    if (state.phase !== PHASES.DAY) {
      return { ok: false, code: 'PHASE_MISMATCH', message: 'Not in Day Discussion phase.' };
    }
    return { ok: true, action: 'skip-day', actor };
  }

  if (move.type === 'day-vote') {
    if (state.phase !== PHASES.VOTING) {
      return { ok: false, code: 'PHASE_MISMATCH', message: 'Voting is not open.' };
    }
    return { ok: true, action: 'day-vote', actor };
  }

  if (move.type === 'hunter-shot') {
    if (state.phase !== PHASES.HUNTER_SHOT || state.pendingHunterId !== playerId) {
      return { ok: false, code: 'UNAUTHORIZED', message: 'Only the dying Hunter can fire.' };
    }
    return { ok: true, action: 'hunter-shot', actor };
  }

  if (move.type === 'chat') {
    const text = typeof move.text === 'string' ? move.text.trim().slice(0, 140) : '';
    if (!text) return { ok: false, code: 'EMPTY_CHAT', message: 'Empty message.' };
    if (state.phase === PHASES.NIGHT && actor.role !== 'WEREWOLF') {
      return { ok: false, code: 'WOLF_CHAT_ONLY', message: 'Only Werewolves can chat at night.' };
    }
    return { ok: true, action: 'chat', actor, text };
  }

  return { ok: false, code: 'INVALID_MOVE', message: 'Unknown Werewolf action.' };
}

function applyMove(state, playerId, move) {
  const check = validateMove(state, playerId, move);
  if (!check.ok) return check;
  const { actor, action } = check;
  let phaseChanged = false;

  if (action === 'night-action') {
    if (actor.role === 'WEREWOLF') {
      state.wolfVotes[actor.playerId] = move.targetId || null;
    } else {
      state.nightCommands[actor.playerId] = {
        actorId: actor.playerId,
        role: actor.role,
        targetId: move.targetId || null,
        action: move.action || null,
      };
    }
    const activeRoles = ['WEREWOLF', 'BODYGUARD', 'DOCTOR', 'SEER'];
    const required = state.players.filter(p => p.isAlive && activeRoles.includes(p.role));
    const allSubmitted = required.length > 0 && required.every(p => (
      p.role === 'WEREWOLF' ? Boolean(state.wolfVotes[p.playerId]) : Boolean(state.nightCommands[p.playerId])
    ));
    const witch = state.players.find(p => p.isAlive && p.role === 'WITCH');
    if (allSubmitted && (!witch || state.nightCommands[witch.playerId])) {
      resolveNight(state);
      phaseChanged = true;
    }
    state.version += 1;
    return { ok: true, outcome: state.status === 'finished' ? 'win' : 'continue', state, phaseChanged };
  }

  if (action === 'skip-day') {
    enterVoting(state);
    state.version += 1;
    return { ok: true, outcome: 'continue', state, phaseChanged: true };
  }

  if (action === 'day-vote') {
    state.dayVotes[actor.playerId] = move.targetId || 'SKIP';
    const aliveCount = state.players.filter(p => p.isAlive).length;
    if (Object.keys(state.dayVotes).length >= aliveCount) {
      resolveVoting(state);
      phaseChanged = true;
    }
    state.version += 1;
    return { ok: true, outcome: state.status === 'finished' ? 'win' : 'continue', state, phaseChanged };
  }

  if (action === 'hunter-shot') {
    const target = state.players.find(p => p.playerId === move.targetId && p.isAlive);
    if (target) {
      target.isAlive = false;
      logEvent(state, `BANG! The Hunter shot ${target.name} (${target.role}) before dying.`);
    } else {
      logEvent(state, 'The Hunter died without firing a shot.');
    }
    state.pendingHunterId = null;
    const win = evaluateWinCondition(state.players);
    if (win) {
      finishGame(state, win.faction, win.message);
    } else if (state.nextPhaseAfterHunter === PHASES.DAY) {
      enterDay(state);
    } else {
      enterNight(state);
    }
    state.version += 1;
    return { ok: true, outcome: state.status === 'finished' ? 'win' : 'continue', state, phaseChanged: true };
  }

  // action === 'chat'
  state.chatLog.push({
    sender: actor.name,
    text: check.text,
    isWolf: state.phase === PHASES.NIGHT && actor.role === 'WEREWOLF',
  });
  if (state.chatLog.length > 40) state.chatLog.shift();
  state.version += 1;
  return { ok: true, outcome: 'continue', state };
}

function advancePhase(state) {
  if (!state || state.status === 'finished') return state;
  if (state.phase === PHASES.NIGHT) {
    resolveNight(state);
  } else if (state.phase === PHASES.DAY) {
    enterVoting(state);
  } else if (state.phase === PHASES.VOTING) {
    resolveVoting(state);
  } else if (state.phase === PHASES.HUNTER_SHOT) {
    state.pendingHunterId = null;
    logEvent(state, 'The Hunter died without firing a shot.');
    const win = evaluateWinCondition(state.players);
    if (win) finishGame(state, win.faction, win.message);
    else if (state.nextPhaseAfterHunter === PHASES.DAY) enterDay(state);
    else enterNight(state);
  }
  state.version += 1;
  return state;
}

function getGameStatus(state) {
  return state ? state.status : 'unknown';
}

function getResult(state) {
  if (!state) return null;
  return {
    status: state.status,
    phase: state.phase,
    winner: state.winner || null,
    winnerPlayerId: state.winnerPlayerId || null,
    winnerName: state.winnerName || null,
    winningFaction: state.winningFaction || null,
  };
}

function getPublicState(state, playerId) {
  if (!state) return null;
  const viewer = state.players.find(p => p.playerId === playerId);
  const now = Date.now();

  return {
    gameId: 'werewolf',
    status: state.status,
    phase: state.phase,
    dayCount: state.dayCount,
    timeLeftMs: Math.max(0, (state.stateEndsAt || now) - now),
    pendingHunterId: state.pendingHunterId,
    eventLog: state.eventLog,
    chatLog: state.chatLog.filter(msg => !msg.isWolf || viewer?.role === 'WEREWOLF' || state.phase === PHASES.GAME_OVER),
    seerResult: viewer ? (state.seerResults[viewer.playerId] || null) : null,
    me: viewer ? {
      playerId: viewer.playerId,
      name: viewer.name,
      role: viewer.role,
      roleDesc: ROLES[viewer.role]?.desc || '',
      faction: viewer.faction,
      isAlive: viewer.isAlive,
      roleState: viewer.roleState,
    } : null,
    players: state.players.map((p) => {
      const showRole = state.phase === PHASES.GAME_OVER
        || !p.isAlive
        || p.playerId === playerId
        || (viewer?.role === 'WEREWOLF' && p.role === 'WEREWOLF');
      return {
        playerId: p.playerId,
        name: p.name,
        isAlive: p.isAlive,
        role: showRole ? p.role : 'UNKNOWN',
        faction: showRole ? p.faction : 'UNKNOWN',
        voteCount: state.phase === PHASES.VOTING
          ? Object.values(state.dayVotes || {}).filter(v => v === p.playerId).length
          : 0,
        isYou: p.playerId === playerId,
      };
    }),
    version: state.version,
    ...getResult(state),
  };
}

module.exports = {
  id: metadata.id,
  metadata,
  validateConfiguration,
  createInitialState,
  validateMove,
  applyMove,
  advancePhase,
  getGameStatus,
  getResult,
  getPublicState,
  reset,
};
