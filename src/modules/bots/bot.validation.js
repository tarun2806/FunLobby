'use strict';

const { isValidDifficulty } = require('./bot.difficulty');

function validateBotMatchConfig({
  gameRegistry,
  botRegistry,
  gameId,
  difficulty = 'medium',
  botCount,
  humanCount = 1,
} = {}) {
  if (!gameId || typeof gameId !== 'string') {
    return { ok: false, code: 'INVALID_GAME', message: 'Please select a game.' };
  }

  const engine = gameRegistry.get(gameId);
  if (!engine) {
    return { ok: false, code: 'UNSUPPORTED_GAME', message: 'Unsupported game type.' };
  }

  if (!botRegistry.isSupported(gameId)) {
    const policy = botRegistry.get(gameId);
    return {
      ok: false,
      code: 'BOT_UNSUPPORTED',
      message: policy?.reason || `${engine.metadata.name} does not support AI bots yet.`,
    };
  }

  if (!isValidDifficulty(difficulty)) {
    return {
      ok: false,
      code: 'INVALID_DIFFICULTY',
      message: 'Bot difficulty must be easy, medium, or hard.',
    };
  }

  const minPlayers = engine.metadata.minPlayers || 2;
  const maxPlayers = engine.metadata.maxPlayers || 2;
  const minBotsNeeded = Math.max(1, minPlayers - humanCount);
  const maxBotsAllowed = Math.max(1, maxPlayers - humanCount);

  const requestedBots = botCount === undefined ? minBotsNeeded : Number(botCount);
  if (!Number.isInteger(requestedBots) || requestedBots < minBotsNeeded || requestedBots > maxBotsAllowed) {
    return {
      ok: false,
      code: 'INVALID_BOT_COUNT',
      message: `${engine.metadata.name} requires ${minBotsNeeded} to ${maxBotsAllowed} bots for ${humanCount} human player.`,
    };
  }

  const policy = botRegistry.get(gameId);
  if (requestedBots > 1 && !policy.supportsMultipleBots) {
    return {
      ok: false,
      code: 'INVALID_BOT_COUNT',
      message: `${engine.metadata.name} supports only 1 bot opponent.`,
    };
  }

  return {
    ok: true,
    gameId,
    difficulty,
    botCount: requestedBots,
    totalPlayers: humanCount + requestedBots,
  };
}

module.exports = {
  validateBotMatchConfig,
};
