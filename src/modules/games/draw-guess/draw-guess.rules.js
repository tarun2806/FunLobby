const { WORDS } = require('./draw-guess.constants');

function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[a.length][b.length];
}

function getMaskedWord(word, revealedIndices = []) {
  if (!word) return '';
  const revealed = revealedIndices instanceof Set ? revealedIndices : new Set(revealedIndices);
  return word
    .split('')
    .map((ch, idx) => (ch === ' ' ? ' ' : revealed.has(idx) ? ch : '_'))
    .join(' ');
}

function pickWordChoices(customWords = []) {
  if (Array.isArray(customWords) && customWords.length >= 3) {
    const shuffled = [...customWords].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, 3).map(w => String(w).trim().toUpperCase());
  }
  const pick = arr => arr[Math.floor(Math.random() * arr.length)].toUpperCase();
  return [pick(WORDS.easy), pick(WORDS.medium), pick(WORDS.hard)];
}

function revealOneHintLetter(word, revealedIndices) {
  if (!word) return false;
  const unrevealed = [];
  for (let i = 0; i < word.length; i += 1) {
    if (word[i] !== ' ' && !revealedIndices.includes(i)) {
      unrevealed.push(i);
    }
  }
  // Keep at least 50% of the word hidden
  if (unrevealed.length > Math.ceil(word.length / 2)) {
    const chosen = unrevealed[Math.floor(Math.random() * unrevealed.length)];
    revealedIndices.push(chosen);
    return true;
  }
  return false;
}

function calculateGuesserScore(remainingMs, totalDrawMs) {
  const ratio = Math.max(0, Math.min(1, remainingMs / Math.max(1, totalDrawMs)));
  return Math.max(50, Math.floor(500 * ratio));
}

function calculateDrawerScore(correctCount, totalGuessers) {
  const allGuessedBonus = totalGuessers > 0 && correctCount >= totalGuessers ? 100 : 0;
  return (75 * correctCount) + allGuessedBonus;
}

module.exports = {
  levenshtein,
  getMaskedWord,
  pickWordChoices,
  revealOneHintLetter,
  calculateGuesserScore,
  calculateDrawerScore,
};
