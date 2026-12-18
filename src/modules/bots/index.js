'use strict';

const { BOT_DIFFICULTY, DIFFICULTY_LIST, DIFFICULTY_META, isValidDifficulty, normalizeDifficulty, getThinkDelayMs } = require('./bot.difficulty');
const { createBotPlayer, BOT_PROFILES } = require('./bot.factory');
const { createBotRegistry } = require('./bot.registry');
const { createBotScheduler } = require('./bot.scheduler');
const { validateBotMatchConfig } = require('./bot.validation');
const { createBotManager } = require('./bot.manager');

module.exports = {
  BOT_DIFFICULTY,
  DIFFICULTY_LIST,
  DIFFICULTY_META,
  isValidDifficulty,
  normalizeDifficulty,
  getThinkDelayMs,
  createBotPlayer,
  BOT_PROFILES,
  createBotRegistry,
  createBotScheduler,
  validateBotMatchConfig,
  createBotManager,
};
