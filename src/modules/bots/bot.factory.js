'use strict';

const crypto = require('crypto');
const { normalizeDifficulty, DIFFICULTY_META } = require('./bot.difficulty');

const BOT_PROFILES = Object.freeze([
  { name: 'NovaBot', avatar: '🤖' },
  { name: 'ApexAI', avatar: '⚡' },
  { name: 'Cipher', avatar: '🧠' },
  { name: 'Vortex', avatar: '🦊' },
  { name: 'Oracle', avatar: '🦉' },
  { name: 'Titan', avatar: '🦾' },
  { name: 'Cobalt', avatar: '🎯' },
  { name: 'Draco', avatar: '🐉' },
  { name: 'Echo', avatar: '🛰️' },
  { name: 'Pixel', avatar: '👾' },
  { name: 'Atlas', avatar: '🛡️' },
]);

function createBotPlayer({
  difficulty = 'medium',
  usedNames = new Set(),
  mark = 'P2',
  seatIndex = 1,
} = {}) {
  const normDiff = normalizeDifficulty(difficulty);
  const diffLabel = DIFFICULTY_META[normDiff].label;

  let chosen = BOT_PROFILES.find((p) => !usedNames.has(p.name));
  if (!chosen) {
    const base = BOT_PROFILES[seatIndex % BOT_PROFILES.length];
    let suffix = 2;
    while (usedNames.has(`${base.name} ${suffix}`)) {
      suffix += 1;
    }
    chosen = { name: `${base.name} ${suffix}`, avatar: base.avatar };
  }

  usedNames.add(chosen.name);

  return {
    playerId: `bot_${crypto.randomUUID()}`,
    name: chosen.name,
    avatar: chosen.avatar,
    mark,
    ready: true,
    connected: true,
    isBot: true,
    botDifficulty: normDiff,
    botDifficultyLabel: diffLabel,
    joinedAt: Date.now(),
    disconnectedAt: null,
    disconnectEpoch: 0,
    reconnectTimer: null,
  };
}

module.exports = {
  BOT_PROFILES,
  createBotPlayer,
};
