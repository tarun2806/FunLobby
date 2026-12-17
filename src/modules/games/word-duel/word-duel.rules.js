const {
  GRID_SIZE,
  LETTER_POINTS,
  VOWELS,
  COMMON_CONSONANTS,
  HIGH_CONSONANTS,
} = require('./word-duel.constants');
const { dictionaryTrie } = require('./word-duel.dictionary');

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function generateBoard() {
  const letters = [];
  // Guarantee at least 4 vowels (35% target -> 5 vowels, 7 common, 4 high/common)
  for (let i = 0; i < 5; i += 1) letters.push(pickRandom(VOWELS));
  for (let i = 0; i < 8; i += 1) letters.push(pickRandom(COMMON_CONSONANTS));
  for (let i = 0; i < 3; i += 1) letters.push(pickRandom(HIGH_CONSONANTS));

  for (let i = letters.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [letters[i], letters[j]] = [letters[j], letters[i]];
  }

  const bonus2L = Math.floor(Math.random() * 16);
  let bonus2W = Math.floor(Math.random() * 16);
  while (bonus2W === bonus2L) {
    bonus2W = Math.floor(Math.random() * 16);
  }

  return letters.map((char, idx) => ({
    index: idx,
    row: Math.floor(idx / GRID_SIZE),
    col: idx % GRID_SIZE,
    char,
    points: LETTER_POINTS[char] || 1,
    bonus: idx === bonus2L ? '2L' : (idx === bonus2W ? '2W' : null),
  }));
}

function validatePathAndWord(board, path) {
  if (!Array.isArray(path) || path.length < 3) {
    return { ok: false, code: 'WORD_TOO_SHORT', message: 'Words must be at least 3 letters.' };
  }
  const visited = new Set();
  let word = '';
  for (let i = 0; i < path.length; i += 1) {
    const idx = path[i];
    if (!Number.isInteger(idx) || idx < 0 || idx >= 16 || visited.has(idx)) {
      return { ok: false, code: 'INVALID_PATH', message: 'Invalid or reused tile.' };
    }
    if (i > 0) {
      const prev = board[path[i - 1]];
      const curr = board[idx];
      if (Math.abs(prev.row - curr.row) > 1 || Math.abs(prev.col - curr.col) > 1) {
        return { ok: false, code: 'INVALID_PATH', message: 'Tiles must be adjacent.' };
      }
    }
    visited.add(idx);
    word += board[idx].char;
  }

  if (word.length < 3) {
    return { ok: false, code: 'WORD_TOO_SHORT', message: 'Words must be at least 3 letters.' };
  }
  if (!dictionaryTrie.has(word)) {
    return { ok: false, code: 'NOT_IN_DICTIONARY', message: `"${word}" is not in dictionary.` };
  }

  return { ok: true, word };
}

function calculateWordScore(board, path) {
  let base = 0;
  let wordMult = 1;
  let letterCount = 0;

  for (const idx of path) {
    const tile = board[idx];
    let pts = tile.points;
    if (tile.bonus === '2L') pts *= 2;
    if (tile.bonus === '2W') wordMult *= 2;
    base += pts;
    letterCount += tile.char.length;
  }

  const lenBonus = letterCount === 5 ? 5 : letterCount === 6 ? 10 : letterCount >= 7 ? 20 : 0;
  return (base * wordMult) + lenBonus;
}

module.exports = { generateBoard, validatePathAndWord, calculateWordScore };
