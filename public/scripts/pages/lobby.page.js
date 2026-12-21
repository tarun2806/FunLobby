import { $, setButtonLabel } from '../core/dom.js';
import { copyTextWithFeedback } from '../core/clipboard.js';
import { State } from '../state/store.js';
import { socket, emitWithAck } from '../services/socket.service.js';

const roomCodeText = $('room-code-text');
const copyBtn = $('copy-btn');
const copyIcon = $('copy-icon');
const checkIcon = $('check-icon');
const copyStatus = $('copy-status');
const copyInviteBtn = $('copy-invite-btn');
const cancelLobbyBtn = $('cancel-lobby-btn');
const readyBtn = $('ready-btn');
const startGameBtn = $('start-game-btn');
const lobbyGameBadge = $('lobby-game-badge');
const lobbyCapacityBadge = $('lobby-capacity-badge');
const lobbyEmblem = $('lobby-emblem');
const lobbyGameMeta = $('lobby-game-meta');
const lobbyStartHint = $('lobby-start-hint');
const lobbyTitle = $('lobby-title');
const lobbyStatus = $('lobby-status');
const lobbyPlayersEl = $('lobby-players');
const lobbyError = $('lobby-error');
const pulseDots = document.querySelector('#lobby-screen .pulse-dots');
const leaderControls = $('leader-controls');
const leaderTttBtn = $('leader-game-ttt');
const leaderUnoBtn = $('leader-game-uno');
const leaderC4Btn = $('leader-game-c4');
const leaderWdBtn = $('leader-game-wd');
const leaderScBtn = $('leader-game-sc');
const leaderQbBtn = $('leader-game-qb');
const leaderLudoBtn = $('leader-game-ludo');
const leaderDgBtn = $('leader-game-dg');
const leaderWwBtn = $('leader-game-ww');
const leaderBsBtn = $('leader-game-bs');
const leaderCkBtn = $('leader-game-ck');
const leaderPoolBtn = $('leader-game-pool');
const leaderUnoRow = $('leader-uno-row');
const leaderUnoMax = $('leader-uno-max');
const readyCheckBtn = $('ready-check-btn');
const lobbyReadyPrompt = $('lobby-ready-prompt');

const LOBBY_GAME_DETAILS = {
  'tic-tac-toe': { icon: '❌⭕', players: '2 Players', bots: 'Bots Supported', max: 2 },
  uno: { icon: '🃏', players: '2–6 Players', bots: 'Bots Supported', max: 6 },
  'connect-4': { icon: '🔴🟡', players: '2 Players', bots: 'Bots Supported', max: 2 },
  'word-duel': { icon: '🔤', players: '2–4 Players', bots: 'Bots Supported', max: 4 },
  'speed-chess': { icon: '♟️', players: '2 Players', bots: 'Bots Supported', max: 2 },
  'quiz-battle': { icon: '⚡', players: '2–8 Players', bots: 'Bots Supported', max: 8 },
  ludo: { icon: '🎲', players: '2–4 Players', bots: 'Bots Supported', max: 4 },
  'draw-guess': { icon: '🎨', players: '3–8 Players', bots: 'Friends Only', max: 8 },
  werewolf: { icon: '🐺', players: '5–12 Players', bots: 'Bots Supported', max: 12 },
  battleship: { icon: '🚢', players: '2 Players', bots: 'Bots Supported', max: 2 },
  checkers: { icon: '⚫🔴', players: '2 Players', bots: 'Bots Supported', max: 2 },
  'eight-ball-pool': { icon: '🎱', players: '2 Players', bots: 'Bots Supported', max: 2 },
};

const SPEED_CHESS_TC_LABELS = {
  '1+0': '1+0 Bullet',
  '3+0': '3+0 Blitz',
  '3+2': '3+2 Blitz',
  '5+0': '5+0 Rapid',
};

function formatGameRulesChips(gameId, cfg = {}) {
  const chips = [];
  const push = (label) => { if (label) chips.push(label); };
  switch (gameId) {
    case 'uno':
      if (cfg.targetScore) push(`${cfg.targetScore} pts Target`);
      break;
    case 'word-duel':
      if (cfg.maxRounds) push(`${cfg.maxRounds} Rounds`);
      if (cfg.roundDurationMs) push(`${Math.round(cfg.roundDurationMs / 1000)}s Rounds`);
      break;
    case 'speed-chess':
      if (cfg.timeControl) push(SPEED_CHESS_TC_LABELS[cfg.timeControl] || cfg.timeControl);
      break;
    case 'quiz-battle':
      if (cfg.totalRounds) push(`${cfg.totalRounds} Rounds`);
      break;
    case 'draw-guess':
      if (cfg.maxRounds) push(`${cfg.maxRounds} Rounds`);
      break;
    case 'werewolf': {
      const night = cfg.nightDurationMs;
      if (night === 20_000) push('Blitz Pace');
      else if (night === 45_000) push('Relaxed Pace');
      else if (night) push('Custom Pace');
      break;
    }
    case 'battleship': {
      if (cfg.turnDurationMs) push(`${Math.round(cfg.turnDurationMs / 1000)}s Turns`);
      const rules = [];
      if (cfg.streakMode) rules.push('Streak');
      if (cfg.noTouchRule) rules.push('No-Touch');
      if (rules.length) push(rules.join(' + '));
      break;
    }
    default:
      break;
  }
  return chips;
}

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return String(name || 'P').slice(0, 2).toUpperCase();
}

export function renderLobby() {
  roomCodeText.textContent = State.roomCode || '------';
  lobbyGameBadge.textContent = State.gameId ? (State.gameName || State.gameId) : 'PARTY ROOM';
  lobbyCapacityBadge.textContent = `${State.players.length} / ${State.maxPlayers} Players`;

  const details = State.gameId ? LOBBY_GAME_DETAILS[State.gameId] : null;
  if (lobbyEmblem) {
    if (details?.icon) {
      lobbyEmblem.textContent = details.icon;
    } else {
      lobbyEmblem.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9" stroke-opacity="0.25"/><path d="M12 3a9 9 0 0 1 9 9" stroke="currentColor"/><circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/></svg>`;
    }
  }
  if (lobbyGameMeta) {
    lobbyGameMeta.innerHTML = '';
    if (details) {
      const pChip = document.createElement('span');
      pChip.className = 'lobby-meta-chip';
      pChip.textContent = details.players;
      const bChip = document.createElement('span');
      bChip.className = 'lobby-meta-chip';
      bChip.textContent = details.bots;
      lobbyGameMeta.append(pChip, bChip);
      const variableSeats = ['uno', 'word-duel', 'quiz-battle', 'ludo', 'draw-guess', 'werewolf'];
      if (variableSeats.includes(State.gameId) && State.maxPlayers) {
        const seatsChip = document.createElement('span');
        seatsChip.className = 'lobby-meta-chip';
        seatsChip.textContent = `Up to ${State.maxPlayers} Seats`;
        lobbyGameMeta.appendChild(seatsChip);
      }
      for (const ruleLabel of formatGameRulesChips(State.gameId, State.gameConfig)) {
        const ruleChip = document.createElement('span');
        ruleChip.className = 'lobby-meta-chip lobby-meta-chip-rule';
        ruleChip.textContent = ruleLabel;
        lobbyGameMeta.appendChild(ruleChip);
      }
    }
  }

  const needMore = Math.max(0, State.minPlayers - State.players.length);
  const allReady = needMore === 0 && State.players.every(p => p.connected && p.ready);

  if (!State.gameId) {
    lobbyTitle.textContent = 'Your Party Room';
    lobbyStatus.textContent = State.isHost
      ? 'Choose a game below to play with your squad!'
      : 'Waiting for the leader to choose a game…';
  } else if (needMore > 0) {
    lobbyTitle.textContent = 'Waiting for Players…';
    lobbyStatus.textContent = `Need ${needMore} more ${needMore === 1 ? 'player' : 'players'} to start`;
  } else if (State.canStart || allReady) {
    lobbyTitle.textContent = 'Room Ready!';
    lobbyStatus.textContent = State.isHost
      ? 'Everyone is ready — click Start Game when ready!'
      : 'Waiting for the host to start the game…';
  } else {
    lobbyTitle.textContent = 'Players Gathering…';
    lobbyStatus.textContent = 'All seated players must be ready before starting';
  }

  if (pulseDots) {
    pulseDots.classList.toggle('hidden', allReady);
  }

  lobbyPlayersEl.innerHTML = '';
  for (const player of State.players) {
    const row = document.createElement('div');
    row.className = 'lobby-player-row';
    if (player.playerId) row.dataset.playerId = player.playerId;

    const identity = document.createElement('div');
    identity.className = 'lobby-player-identity';

    const avatar = document.createElement('span');
    avatar.className = 'lobby-avatar';
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = player.avatar ? player.avatar : getInitials(player.name);

    const connDot = document.createElement('span');
    connDot.className = `lobby-conn-dot ${player.connected ? 'online' : 'offline'}`;
    connDot.title = player.connected ? 'Connected' : 'Disconnected';
    connDot.setAttribute('aria-hidden', 'true');

    const nameEl = document.createElement('span');
    nameEl.className = 'lobby-player-name';
    nameEl.textContent = `${player.name}${player.isYou ? ' (You)' : ''}`;

    identity.append(avatar, connDot, nameEl);

    const badges = document.createElement('span');
    badges.className = 'lobby-player-badges';

    if (player.isBot) {
      const botBadge = document.createElement('span');
      botBadge.className = 'badge-pill bot';
      botBadge.textContent = 'BOT';
      badges.appendChild(botBadge);

      if (player.botDifficultyLabel) {
        const diffBadge = document.createElement('span');
        diffBadge.className = 'badge-pill bot-diff-pill';
        diffBadge.textContent = player.botDifficultyLabel;
        badges.appendChild(diffBadge);
      }
    }

    if (player.isHost) {
      const hostBadge = document.createElement('span');
      hostBadge.className = 'badge-pill host';
      hostBadge.textContent = 'Host';
      badges.appendChild(hostBadge);
    }

    const readyBadge = document.createElement('span');
    readyBadge.className = `badge-pill${player.ready ? ' ready' : ''}`;
    readyBadge.textContent = player.connected ? (player.ready ? 'Ready' : 'Not Ready') : 'Offline';
    badges.appendChild(readyBadge);

    row.append(identity, badges);
    lobbyPlayersEl.appendChild(row);
  }

  const totalEmpty = Math.max(0, (State.maxPlayers || 2) - State.players.length);
  const shownEmpty = Math.min(2, totalEmpty);
  for (let i = 0; i < shownEmpty; i += 1) {
    const seatNumber = State.players.length + i + 1;
    const row = document.createElement('div');
    row.className = 'lobby-player-row empty-slot';

    const identity = document.createElement('div');
    identity.className = 'lobby-player-identity';

    const avatar = document.createElement('span');
    avatar.className = 'lobby-avatar';
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = '?';

    const nameEl = document.createElement('span');
    nameEl.className = 'lobby-player-name';
    nameEl.textContent = i === 1 && totalEmpty > 2
      ? `Waiting for Player ${seatNumber}… (+${totalEmpty - 1} more open seats)`
      : `Waiting for Player ${seatNumber}…`;

    identity.append(avatar, nameEl);

    const openBadge = document.createElement('span');
    openBadge.className = 'badge-pill';
    openBadge.textContent = 'Open Seat';

    row.append(identity, openBadge);
    lobbyPlayersEl.appendChild(row);
  }

  // Host start button (visible for games that require explicit start or when ready)
  const showStart = State.isHost && (State.gameId !== 'tic-tac-toe' || !State.autoStart || State.players.length >= State.minPlayers);
  startGameBtn.classList.toggle('hidden', !showStart);
  startGameBtn.disabled = !State.canStart;

  if (lobbyStartHint) {
    if (State.isHost) {
      let hintText = '';
      let readyToLaunch = false;
      const unreadyCount = State.players.filter(p => p.connected && !p.ready).length;
      if (!State.gameId) {
        hintText = 'Select a game on the left to unlock Start Game.';
      } else if (needMore > 0) {
        hintText = `Share the code or invite link — need ${needMore} more ${needMore === 1 ? 'player' : 'players'}.`;
      } else if (unreadyCount > 0) {
        hintText = `Waiting for ${unreadyCount} ${unreadyCount === 1 ? 'player' : 'players'} to ready up.`;
      } else if (State.canStart || allReady) {
        hintText = 'All players ready — launch whenever you are!';
        readyToLaunch = true;
      }
      lobbyStartHint.textContent = hintText;
      lobbyStartHint.classList.toggle('is-ready', readyToLaunch);
      lobbyStartHint.classList.toggle('hidden', !hintText);
    } else {
      lobbyStartHint.classList.add('hidden');
    }
  }

  // Ready toggle button for any non-host player in the lobby
  const showReady = !State.isHost;
  readyBtn.classList.toggle('hidden', !showReady);
  readyBtn.classList.toggle('btn-primary', !State.ready);
  readyBtn.classList.toggle('btn-secondary', Boolean(State.ready));
  setButtonLabel(readyBtn, State.ready ? 'Unready' : 'Ready Up');

  // Leader match selector & ready-check controls
  if (leaderControls) {
    leaderControls.classList.toggle('hidden', !State.isHost);
    const syncLeaderBtn = (btn, gameId, maxP) => {
      if (!btn) return;
      btn.classList.toggle('active', State.gameId === gameId);
      const tooMany = maxP ? State.players.length > maxP : false;
      btn.disabled = tooMany;
      btn.title = tooMany ? `Too many players seated (${State.players.length}/${maxP} max)` : '';
    };
    syncLeaderBtn(leaderTttBtn, 'tic-tac-toe', 2);
    syncLeaderBtn(leaderUnoBtn, 'uno', 6);
    syncLeaderBtn(leaderC4Btn, 'connect-4', 2);
    syncLeaderBtn(leaderWdBtn, 'word-duel', 4);
    syncLeaderBtn(leaderScBtn, 'speed-chess', 2);
    syncLeaderBtn(leaderQbBtn, 'quiz-battle', 8);
    syncLeaderBtn(leaderLudoBtn, 'ludo', 4);
    syncLeaderBtn(leaderDgBtn, 'draw-guess', 8);
    syncLeaderBtn(leaderWwBtn, 'werewolf', 12);
    syncLeaderBtn(leaderBsBtn, 'battleship', 2);
    syncLeaderBtn(leaderCkBtn, 'checkers', 2);
    syncLeaderBtn(leaderPoolBtn, 'eight-ball-pool', 2);
    if (leaderUnoRow) {
      leaderUnoRow.classList.toggle('hidden', State.gameId !== 'uno');
    }
    if (leaderUnoMax && State.gameId === 'uno') {
      leaderUnoMax.value = String(State.maxPlayers || 4);
    }
    if (readyCheckBtn) {
      readyCheckBtn.disabled = State.players.length < 2;
    }
  }

  // Guest ready-check prompt when leader asks players to ready up
  if (lobbyReadyPrompt) {
    const showPrompt = !State.isHost && !State.ready;
    lobbyReadyPrompt.classList.toggle('hidden', !showPrompt);
    if (showPrompt) {
      lobbyReadyPrompt.textContent = `Leader selected ${State.gameName || State.gameId} — click Ready Up to join the match!`;
    }
  }

  if (socket.connected) {
    lobbyError.textContent = '';
  }
}

export function initLobbyPage({ onLeaveComplete }) {
  copyBtn.addEventListener('click', () => {
    copyTextWithFeedback({
      text: State.roomCode,
      successMsg: 'Code copied!',
      statusEl: copyStatus,
      copyIcon,
      checkIcon,
    });
  });

  copyInviteBtn.addEventListener('click', () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(State.roomCode)}`;
    copyTextWithFeedback({
      text: url,
      successMsg: 'Invite link copied!',
      statusEl: copyStatus,
    });
  });

  readyBtn.addEventListener('click', async () => {
    if (!socket.connected) return;
    readyBtn.disabled = true;
    const res = await emitWithAck('player-ready', { ready: !State.ready });
    readyBtn.disabled = false;
    if (!res.ok) lobbyError.textContent = res.message || 'Could not update ready state.';
  });

  if (leaderTttBtn) {
    leaderTttBtn.addEventListener('click', async () => {
      if (!socket.connected || !State.isHost) return;
      const res = await emitWithAck('select-game', { gameId: 'tic-tac-toe' });
      if (!res.ok) lobbyError.textContent = res.message || 'Could not switch game.';
    });
  }

  if (leaderUnoBtn) {
    leaderUnoBtn.addEventListener('click', async () => {
      if (!socket.connected || !State.isHost) return;
      const maxPlayers = Number(leaderUnoMax?.value) || 4;
      const res = await emitWithAck('select-game', { gameId: 'uno', maxPlayers });
      if (!res.ok) lobbyError.textContent = res.message || 'Could not switch game.';
    });
  }

  if (leaderC4Btn) {
    leaderC4Btn.addEventListener('click', async () => {
      if (!socket.connected || !State.isHost) return;
      const res = await emitWithAck('select-game', { gameId: 'connect-4' });
      if (!res.ok) lobbyError.textContent = res.message || 'Could not switch game.';
    });
  }

  if (leaderWdBtn) {
    leaderWdBtn.addEventListener('click', async () => {
      if (!socket.connected || !State.isHost) return;
      const res = await emitWithAck('select-game', { gameId: 'word-duel' });
      if (!res.ok) lobbyError.textContent = res.message || 'Could not switch game.';
    });
  }

  if (leaderScBtn) {
    leaderScBtn.addEventListener('click', async () => {
      if (!socket.connected || !State.isHost) return;
      const res = await emitWithAck('select-game', { gameId: 'speed-chess' });
      if (!res.ok) lobbyError.textContent = res.message || 'Could not switch game.';
    });
  }

  if (leaderQbBtn) {
    leaderQbBtn.addEventListener('click', async () => {
      if (!socket.connected || !State.isHost) return;
      const res = await emitWithAck('select-game', { gameId: 'quiz-battle' });
      if (!res.ok) lobbyError.textContent = res.message || 'Could not switch game.';
    });
  }

  if (leaderLudoBtn) {
    leaderLudoBtn.addEventListener('click', async () => {
      if (!socket.connected || !State.isHost) return;
      const res = await emitWithAck('select-game', { gameId: 'ludo' });
      if (!res.ok) lobbyError.textContent = res.message || 'Could not switch game.';
    });
  }

  if (leaderDgBtn) {
    leaderDgBtn.addEventListener('click', async () => {
      if (!socket.connected || !State.isHost) return;
      const res = await emitWithAck('select-game', { gameId: 'draw-guess' });
      if (!res.ok) lobbyError.textContent = res.message || 'Could not switch game.';
    });
  }

  if (leaderWwBtn) {
    leaderWwBtn.addEventListener('click', async () => {
      if (!socket.connected || !State.isHost) return;
      const res = await emitWithAck('select-game', { gameId: 'werewolf' });
      if (!res.ok) lobbyError.textContent = res.message || 'Could not switch game.';
    });
  }

  if (leaderBsBtn) {
    leaderBsBtn.addEventListener('click', async () => {
      if (!socket.connected || !State.isHost) return;
      const res = await emitWithAck('select-game', { gameId: 'battleship' });
      if (!res.ok) lobbyError.textContent = res.message || 'Could not switch game.';
    });
  }

  if (leaderCkBtn) {
    leaderCkBtn.addEventListener('click', async () => {
      if (!socket.connected || !State.isHost) return;
      const res = await emitWithAck('select-game', { gameId: 'checkers' });
      if (!res.ok) lobbyError.textContent = res.message || 'Could not switch game.';
    });
  }

  if (leaderPoolBtn) {
    leaderPoolBtn.addEventListener('click', async () => {
      if (!socket.connected || !State.isHost) return;
      const res = await emitWithAck('select-game', { gameId: 'eight-ball-pool' });
      if (!res.ok) lobbyError.textContent = res.message || 'Could not switch game.';
    });
  }

  if (leaderUnoMax) {
    leaderUnoMax.addEventListener('change', async () => {
      if (!socket.connected || !State.isHost || State.gameId !== 'uno') return;
      const res = await emitWithAck('select-game', { gameId: 'uno', maxPlayers: Number(leaderUnoMax.value) || 4 });
      if (!res.ok) lobbyError.textContent = res.message || 'Could not update max players.';
    });
  }

  if (readyCheckBtn) {
    readyCheckBtn.addEventListener('click', async () => {
      if (!socket.connected || !State.isHost) return;
      readyCheckBtn.disabled = true;
      const res = await emitWithAck('ready-check', {});
      readyCheckBtn.disabled = State.players.length < 2;
      if (!res.ok) lobbyError.textContent = res.message || 'Could not send ready check.';
    });
  }

  startGameBtn.addEventListener('click', async () => {
    if (!socket.connected || !State.isHost) return;
    startGameBtn.disabled = true;
    setButtonLabel(startGameBtn, 'Starting…');
    const res = await emitWithAck('start-game', {});
    setButtonLabel(startGameBtn, 'Start Game');
    if (!res.ok) {
      startGameBtn.disabled = !State.canStart;
      lobbyError.textContent = res.message || 'Could not start game.';
    }
  });

  cancelLobbyBtn.addEventListener('click', async () => {
    cancelLobbyBtn.disabled = true;
    if (socket.connected && State.roomCode) {
      await emitWithAck('leave-room', {});
    }
    cancelLobbyBtn.disabled = false;
    onLeaveComplete();
  });
}

export function focusLobbyCopy() {
  copyBtn.focus();
}
