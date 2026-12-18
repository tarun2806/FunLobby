const STATS_KEY = 'funlobby_session_stats_v1';

const GAME_TITLES = {
  'tic-tac-toe': 'Tic Tac Toe',
  uno: 'UNO',
  'connect-4': 'Connect 4',
  'word-duel': 'Word Duel',
  'speed-chess': 'Speed Chess',
  'quiz-battle': 'Quiz Battle',
  ludo: 'Ludo',
  'draw-guess': 'Draw & Guess',
  werewolf: 'Werewolf',
  battleship: 'Battleship',
  checkers: 'Checkers',
  'eight-ball-pool': '8-Ball Pool',
};

function loadStats() {
  const fallback = {
    gamesPlayed: 0,
    wins: 0,
    currentStreak: 0,
    bestStreak: 0,
    roomsHosted: 0,
    recentGames: [],
    distinctGames: [],
  };
  try {
    const raw = window.localStorage?.getItem(STATS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      ...fallback,
      ...parsed,
      recentGames: Array.isArray(parsed.recentGames) ? parsed.recentGames.slice(0, 4) : [],
      distinctGames: Array.isArray(parsed.distinctGames) ? parsed.distinctGames : [],
    };
  } catch {
    return fallback;
  }
}

function saveStats(stats) {
  try {
    window.localStorage?.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota / privacy-mode errors
  }
}

export function recordGamePlayed(gameId) {
  if (!gameId) return;
  const stats = loadStats();
  if (!stats.distinctGames.includes(gameId)) {
    stats.distinctGames.push(gameId);
  }
  stats.recentGames = [gameId, ...stats.recentGames.filter((id) => id !== gameId)].slice(0, 4);
  saveStats(stats);
  renderSessionStatsStrip();
}

export function recordRoomHosted() {
  const stats = loadStats();
  stats.roomsHosted += 1;
  saveStats(stats);
  renderSessionStatsStrip();
}

export function recordMatchOutcome({ gameId, won = false } = {}) {
  const stats = loadStats();
  stats.gamesPlayed += 1;
  if (won) {
    stats.wins += 1;
    stats.currentStreak += 1;
    if (stats.currentStreak > stats.bestStreak) {
      stats.bestStreak = stats.currentStreak;
    }
  } else {
    stats.currentStreak = 0;
  }
  if (gameId && !stats.distinctGames.includes(gameId)) {
    stats.distinctGames.push(gameId);
  }
  saveStats(stats);
  renderSessionStatsStrip();
}

export function renderSessionStatsStrip() {
  const el = document.getElementById('session-activity-strip');
  if (!el) return;
  const stats = loadStats();
  const winRate = stats.gamesPlayed > 0 ? Math.round((stats.wins / stats.gamesPlayed) * 100) : 0;
  const recentLabel = stats.recentGames.length > 0
    ? stats.recentGames.map((id) => GAME_TITLES[id] || id).slice(0, 2).join(', ')
    : 'No matches yet';
  const challengeText = stats.distinctGames.length >= 3
    ? 'Explorer Complete (3+ Games)'
    : `Play ${3 - stats.distinctGames.length} more game${3 - stats.distinctGames.length === 1 ? '' : 's'} (Browser Session)`;

  el.innerHTML = '';
  const boxes = [
    { label: 'Session Matches', value: String(stats.gamesPlayed), sub: `${stats.wins} Wins (${winRate}%)` },
    { label: 'Win Streak', value: String(stats.currentStreak), sub: `Best: ${stats.bestStreak}` },
    { label: 'Recently Played', value: stats.recentGames[0] ? (GAME_TITLES[stats.recentGames[0]] || stats.recentGames[0]) : '—', sub: recentLabel },
    { label: 'Session Challenge', value: `${Math.min(3, stats.distinctGames.length)} / 3`, sub: challengeText },
  ];
  for (const b of boxes) {
    const box = document.createElement('div');
    box.className = 'session-stat-box';
    const lbl = document.createElement('span');
    lbl.className = 'session-stat-label';
    lbl.textContent = b.label;
    const val = document.createElement('span');
    val.className = 'session-stat-value';
    val.textContent = b.value;
    const sub = document.createElement('span');
    sub.className = 'session-stat-sub';
    sub.textContent = b.sub;
    box.append(lbl, val, sub);
    el.appendChild(box);
  }
}
