const { BASE_POINTS, MAX_SPEED_BONUS } = require('./quiz-battle.constants');

function getStreakMultiplier(streak) {
  if (streak >= 5) return 2.0;
  if (streak === 4) return 1.8;
  if (streak === 3) return 1.5;
  if (streak === 2) return 1.2;
  return 1.0;
}

function getRoundMultiplier(round, totalRounds = 10) {
  if (round >= totalRounds) return 2.0;
  if (round === totalRounds - 1) return 1.5;
  return 1.0;
}

function calculateRoundScore({
  isCorrect,
  remainingMs,
  answeringDurationMs,
  streakAfterAnswer,
  round,
  totalRounds,
}) {
  if (!isCorrect) return 0;
  const duration = Math.max(1, answeringDurationMs || 12_000);
  const clampedRemaining = Math.max(0, Math.min(duration, remainingMs || 0));
  const speedBonus = MAX_SPEED_BONUS * (clampedRemaining / duration);
  const streakMult = getStreakMultiplier(streakAfterAnswer);
  const roundMult = getRoundMultiplier(round, totalRounds);
  return Math.floor((BASE_POINTS + speedBonus) * streakMult * roundMult);
}

function sortStandings(players) {
  return [...players].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
    if (b.longestStreak !== a.longestStreak) return b.longestStreak - a.longestStreak;
    return a.cumulativeResponseMs - b.cumulativeResponseMs;
  });
}

module.exports = {
  getStreakMultiplier,
  getRoundMultiplier,
  calculateRoundScore,
  sortStandings,
};
