const { MIN_PLAYERS, MAX_PLAYERS, TARGET_SCORE } = require('./uno.constants');
const { deal } = require('./uno.deck');

function normalizePlayers(players = []) {
  if (!Array.isArray(players) || players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
    throw new Error(`UNO requires between ${MIN_PLAYERS} and ${MAX_PLAYERS} players.`);
  }
  return players.map((player, index) => ({
    playerId: player.playerId || player.id || `player-${index}`,
    name: player.name || `Player ${index + 1}`,
    hand: [],
    declaredUno: false,
    score: Number.isFinite(player.score) ? player.score : 0,
    connected: player.connected !== false,
  }));
}

function createInitialState(players = [], config = {}) {
  const targetScore = Number.isInteger(config?.targetScore) && config.targetScore >= 50
    ? config.targetScore
    : TARGET_SCORE;

  const state = {
    gameId: 'uno',
    players: normalizePlayers(players),
    drawPile: [],
    discardPile: [],
    currentColor: null,
    currentPlayerIndex: 0,
    direction: 1,
    drawnCardPending: null,
    phase: 'playing', // playing | round-finished | match-finished
    status: 'playing', // playing | finished
    roundWinner: null,
    roundWinnerName: null,
    roundPoints: 0,
    matchWinner: null,
    matchWinnerName: null,
    targetScore,
    turnCount: 0,
    lastAction: null,
    version: 0,
  };

  deal(state);
  return state;
}

function reset(state, players) {
  const matchWasOver = Boolean(state.matchWinner);
  const existingScores = new Map(
    (state.players || []).map(p => [p.playerId, matchWasOver ? 0 : (p.score || 0)]),
  );

  const sourcePlayers = Array.isArray(players) && players.length >= MIN_PLAYERS
    ? players
    : state.players;

  const nextPlayers = sourcePlayers.map(p => ({
    ...p,
    score: existingScores.get(p.playerId) ?? 0,
  }));

  const nextVersion = Number.isInteger(state.version) ? state.version + 1 : 1;
  const fresh = createInitialState(nextPlayers, { targetScore: state.targetScore });
  fresh.version = nextVersion;
  Object.assign(state, fresh);
  return state;
}

module.exports = { createInitialState, normalizePlayers, reset };
