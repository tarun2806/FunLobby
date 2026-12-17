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
const lobbyTitle = $('lobby-title');
const lobbyStatus = $('lobby-status');
const lobbyPlayersEl = $('lobby-players');
const lobbyError = $('lobby-error');
const pulseDots = document.querySelector('#lobby-screen .pulse-dots');

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return String(name || 'P').slice(0, 2).toUpperCase();
}

export function renderLobby() {
  roomCodeText.textContent = State.roomCode || '------';
  lobbyGameBadge.textContent = State.gameName || State.gameId;
  lobbyCapacityBadge.textContent = `${State.players.length} / ${State.maxPlayers} Players`;

  const needMore = Math.max(0, State.minPlayers - State.players.length);
  const allReady = needMore === 0 && State.players.every(p => p.connected && p.ready);

  if (needMore > 0) {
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

    const identity = document.createElement('div');
    identity.className = 'lobby-player-identity';

    const avatar = document.createElement('span');
    avatar.className = 'lobby-avatar';
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = getInitials(player.name);

    const nameEl = document.createElement('span');
    nameEl.className = 'lobby-player-name';
    nameEl.textContent = `${player.name}${player.isYou ? ' (You)' : ''}`;

    identity.append(avatar, nameEl);

    const badges = document.createElement('span');
    badges.className = 'lobby-player-badges';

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

  const emptySeats = Math.max(0, (State.maxPlayers || 2) - State.players.length);
  for (let i = 0; i < emptySeats; i += 1) {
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
    nameEl.textContent = `Waiting for Player ${seatNumber}…`;

    identity.append(avatar, nameEl);

    const openBadge = document.createElement('span');
    openBadge.className = 'badge-pill';
    openBadge.textContent = 'Open Seat';

    row.append(identity, openBadge);
    lobbyPlayersEl.appendChild(row);
  }

  // Host start button (visible for games that require explicit start like UNO or multi-player)
  const showStart = State.isHost && (State.gameId !== 'tic-tac-toe' || State.players.length >= State.minPlayers);
  startGameBtn.classList.toggle('hidden', !showStart);
  startGameBtn.disabled = !State.canStart;

  // Ready toggle button for non-host in multi-player lobby
  const showReady = !State.isHost && State.maxPlayers > 2;
  readyBtn.classList.toggle('hidden', !showReady);
  setButtonLabel(readyBtn, State.ready ? 'Unready' : 'Ready');
  lobbyError.textContent = '';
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
