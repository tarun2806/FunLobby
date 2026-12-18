'use strict';

const { BOT_DIFFICULTY } = require('../../bots/bot.difficulty');
const { GRID_SIZE } = require('./word-duel.constants');
const { dictionaryTrie } = require('./word-duel.dictionary');
const { calculateWordScore } = require('./word-duel.rules');

function findBoardWords(board, { maxWords = 40, minLen = 3, maxLen = 7 } = {}) {
  const results = new Map(); // word -> { word, path, score }
  const visited = new Uint8Array(16);

  function dfs(idx, prefix, path) {
    if (results.size >= maxWords) return;
    if (prefix.length >= minLen && dictionaryTrie.has(prefix) && !results.has(prefix)) {
      results.set(prefix, {
        word: prefix,
        path: [...path],
        score: calculateWordScore(board, path, prefix),
      });
    }
    if (prefix.length >= maxLen) return;

    const r = Math.floor(idx / GRID_SIZE);
    const c = idx % GRID_SIZE;
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
        const nIdx = nr * GRID_SIZE + nc;
        if (visited[nIdx]) continue;
        const nextPrefix = prefix + board[nIdx].char;
        if (!dictionaryTrie.hasPrefix(nextPrefix)) continue;
        visited[nIdx] = 1;
        path.push(nIdx);
        dfs(nIdx, nextPrefix, path);
        path.pop();
        visited[nIdx] = 0;
        if (results.size >= maxWords) return;
      }
    }
  }

  for (let i = 0; i < 16; i += 1) {
    const start = board[i].char;
    if (!dictionaryTrie.hasPrefix(start)) continue;
    visited[i] = 1;
    dfs(i, start, [i]);
    visited[i] = 0;
  }

  return Array.from(results.values());
}

function getActionableBots({ gameState, bots }) {
  if (!gameState || gameState.status !== 'playing' || gameState.phase !== 'active-round') return [];
  return bots.filter((b) => {
    const p = gameState.players.find((pl) => pl.playerId === b.playerId);
    if (!p) return false;
    const foundCount = Object.keys(p.roundWords || {}).length;
    const cap = b.botDifficulty === 'hard' ? 8 : (b.botDifficulty === 'medium' ? 5 : 3);
    return foundCount < cap;
  });
}

function getDelayMs({ bot, fastMode }) {
  if (fastMode) return 40;
  if (bot.botDifficulty === 'hard') return 1800 + Math.random() * 1400;
  if (bot.botDifficulty === 'medium') return 2600 + Math.random() * 1800;
  return 3600 + Math.random() * 2400;
}

function chooseAction({ publicState, difficulty, bot }) {
  if (publicState.phase !== 'active-round' || !Array.isArray(publicState.board)) return null;

  const myData = (publicState.players || []).find((p) => p.playerId === bot.playerId);
  const rawFound = myData?.foundWords || myData?.myWords || [];
  const already = new Set(
    rawFound
      .map((w) => (typeof w === 'string' ? w : w?.word || ''))
      .filter(Boolean)
      .map((w) => w.toUpperCase()),
  );

  const maxLen = difficulty === BOT_DIFFICULTY.EASY ? 4 : (difficulty === BOT_DIFFICULTY.MEDIUM ? 5 : 7);
  const candidates = findBoardWords(publicState.board, { maxWords: 50, minLen: 3, maxLen })
    .filter((w) => !already.has(w.word));

  if (candidates.length === 0) return null;

  if (difficulty === BOT_DIFFICULTY.HARD) {
    candidates.sort((a, b) => b.score - a.score);
    return { path: candidates[0].path };
  }
  if (difficulty === BOT_DIFFICULTY.MEDIUM) {
    candidates.sort((a, b) => b.score - a.score);
    const top = candidates.slice(0, Math.min(5, candidates.length));
    return { path: top[Math.floor(Math.random() * top.length)].path };
  }

  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  return { path: pick.path };
}

module.exports = {
  gameId: 'word-duel',
  supported: true,
  supportsMultipleBots: true,
  getActionableBots,
  getDelayMs,
  chooseAction,
};
