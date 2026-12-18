import { $, setButtonLabel } from '../core/dom.js';
import { validateClientName, normalizeCodeValue } from '../core/validation.js';
import { State, ClientIdentity } from '../state/store.js';
import { socket, emitWithAck } from '../services/socket.service.js';

const yourNameInput = $('your-name');
const playerAvatarPreview = $('player-avatar-preview');
const roomCodeInput = $('room-code-input');
const joinBtn = $('join-btn');
const joinError = $('join-error');
const createTttBtn = $('create-btn');
const createUnoBtn = $('create-uno-btn');
const createC4Btn = $('create-c4-btn');
const createWdBtn = $('create-wd-btn');
const createScBtn = $('create-sc-btn');
const scTimeControlSelect = $('sc-time-control');
const createQbBtn = $('create-qb-btn');
const qbRoundsSelect = $('qb-rounds-select');
const createLudoBtn = $('create-ludo-btn');
const ludoMaxPlayersSelect = $('ludo-max-players');
const createDgBtn = $('create-dg-btn');
const dgMaxPlayersSelect = $('dg-max-players');
const createWwBtn = $('create-ww-btn');
const wwMaxPlayersSelect = $('ww-max-players');
const createBsBtn = $('create-bs-btn');
const createCkBtn = $('create-ck-btn');
const createPartyBtn = $('create-party-btn');
const unoMaxPlayersSelect = $('uno-max-players');

function updateAvatarPreview() {
  if (!playerAvatarPreview) return;
  const raw = yourNameInput.value.trim();
  if (!raw) {
    playerAvatarPreview.textContent = 'P1';
    return;
  }
  const parts = raw.split(/\s+/).filter(Boolean);
  const initials = parts.length >= 2
    ? `${parts[0][0]}${parts[1][0]}`
    : raw.slice(0, 2);
  playerAvatarPreview.textContent = initials.toUpperCase();
}

export function setHomeBusy(busy, activeBtn = null, activeLabel = '') {
  State.pendingAction = busy;
  createTttBtn.disabled = busy;
  createUnoBtn.disabled = busy;
  if (createC4Btn) createC4Btn.disabled = busy;
  if (createWdBtn) createWdBtn.disabled = busy;
  if (createScBtn) createScBtn.disabled = busy;
  if (scTimeControlSelect) scTimeControlSelect.disabled = busy;
  if (createPartyBtn) createPartyBtn.disabled = busy;
  joinBtn.disabled = busy;
  yourNameInput.disabled = busy;
  roomCodeInput.disabled = busy;
  unoMaxPlayersSelect.disabled = busy;

  setButtonLabel(createTttBtn, busy && activeBtn === createTttBtn ? activeLabel : 'Create Tic Tac Toe');
  setButtonLabel(createUnoBtn, busy && activeBtn === createUnoBtn ? activeLabel : 'Create UNO Room');
  if (createC4Btn) {
    setButtonLabel(createC4Btn, busy && activeBtn === createC4Btn ? activeLabel : 'Create Connect 4');
  }
  if (createWdBtn) {
    setButtonLabel(createWdBtn, busy && activeBtn === createWdBtn ? activeLabel : 'Create Word Duel');
  }
  if (createScBtn) {
    setButtonLabel(createScBtn, busy && activeBtn === createScBtn ? activeLabel : 'Create Speed Chess');
  }
  if (createPartyBtn) {
    setButtonLabel(createPartyBtn, busy && activeBtn === createPartyBtn ? activeLabel : 'Create Party Lobby');
  }
  setButtonLabel(joinBtn, busy && activeBtn === joinBtn ? activeLabel : 'Join');
}

export function setHomeError(message = '') {
  joinError.textContent = message;
}

export function resetHomeInputs({ keepName = true } = {}) {
  if (!keepName) yourNameInput.value = '';
  roomCodeInput.value = '';
  joinError.textContent = '';
}

export function focusHomeName() {
  yourNameInput.focus();
}

export function initHomePage() {
  try {
    const params = new URLSearchParams(window.location.search);
    const inviteCode = normalizeCodeValue(params.get('room'));
    if (inviteCode.length === 6 && !State.roomCode) {
      roomCodeInput.value = inviteCode;
      joinError.textContent = '';
    }
  } catch {
    // Ignore malformed query
  }

  yourNameInput.addEventListener('input', updateAvatarPreview);
  updateAvatarPreview();

  roomCodeInput.addEventListener('input', () => {
    const cleaned = normalizeCodeValue(roomCodeInput.value);
    if (roomCodeInput.value !== cleaned) {
      roomCodeInput.value = cleaned;
    }
  });

  createTttBtn.addEventListener('click', () => sendCreate('tic-tac-toe', createTttBtn));
  createUnoBtn.addEventListener('click', () => sendCreate('uno', createUnoBtn));
  if (createC4Btn) {
    createC4Btn.addEventListener('click', () => sendCreate('connect-4', createC4Btn));
  }
  if (createWdBtn) {
    createWdBtn.addEventListener('click', () => sendCreate('word-duel', createWdBtn));
  }
  if (createScBtn) {
    createScBtn.addEventListener('click', () => sendCreate('speed-chess', createScBtn, {
      timeControl: scTimeControlSelect?.value || '3+0',
    }));
  }
  if (createQbBtn) {
    createQbBtn.addEventListener('click', () => sendCreate('quiz-battle', createQbBtn, {
      totalRounds: Number(qbRoundsSelect?.value) || 10,
      maxPlayers: 8,
    }));
  }
  if (createLudoBtn) {
    createLudoBtn.addEventListener('click', () => sendCreate('ludo', createLudoBtn, {
      maxPlayers: Number(ludoMaxPlayersSelect?.value) || 4,
    }));
  }
  if (createDgBtn) {
    createDgBtn.addEventListener('click', () => sendCreate('draw-guess', createDgBtn, {
      maxPlayers: Number(dgMaxPlayersSelect?.value) || 8,
    }));
  }
  if (createWwBtn) {
    createWwBtn.addEventListener('click', () => sendCreate('werewolf', createWwBtn, {
      maxPlayers: Number(wwMaxPlayersSelect?.value) || 12,
    }));
  }
  if (createBsBtn) {
    createBsBtn.addEventListener('click', () => sendCreate('battleship', createBsBtn));
  }
  if (createCkBtn) {
    createCkBtn.addEventListener('click', () => sendCreate('checkers', createCkBtn));
  }
  if (createPartyBtn) {
    createPartyBtn.addEventListener('click', () => sendCreate(null, createPartyBtn, {
      isPartyRoom: true,
      autoStart: false,
      maxPlayers: 12,
    }));
  }
  joinBtn.addEventListener('click', sendJoin);
  roomCodeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') sendJoin();
  });
}

async function sendCreate(gameId, triggerBtn, extraConfig = {}) {
  if (State.pendingAction) return;
  joinError.textContent = '';

  const nameCheck = validateClientName(yourNameInput.value, 'Player 1');
  if (!nameCheck.ok) {
    joinError.textContent = nameCheck.message;
    yourNameInput.focus();
    return;
  }

  if (!socket.connected) {
    joinError.textContent = 'Connection lost. Please wait for reconnect.';
    return;
  }

  State.myName = nameCheck.name;
  setHomeBusy(true, triggerBtn, 'Creating…');

  const payload = {
    gameId,
    playerName: nameCheck.name,
    installationId: ClientIdentity.clientId,
  };
  if (gameId === 'uno') {
    payload.maxPlayers = extraConfig.maxPlayers || Number(unoMaxPlayersSelect.value) || 4;
  }
  if (extraConfig.autoStart !== undefined) {
    payload.autoStart = extraConfig.autoStart;
  }
  if (extraConfig.timeControl) {
    payload.config = { timeControl: extraConfig.timeControl };
  }

  const res = await emitWithAck('create-room', payload);
  setHomeBusy(false);

  if (!res.ok) {
    joinError.textContent = res.message || 'Could not create room.';
  }
}

async function sendJoin() {
  if (State.pendingAction) return;
  joinError.textContent = '';

  const nameCheck = validateClientName(yourNameInput.value, 'Player');
  if (!nameCheck.ok) {
    joinError.textContent = nameCheck.message;
    yourNameInput.focus();
    return;
  }

  const code = normalizeCodeValue(roomCodeInput.value);
  roomCodeInput.value = code;
  if (code.length !== 6) {
    joinError.textContent = 'Enter the 6-character room code.';
    roomCodeInput.focus();
    return;
  }

  if (!socket.connected) {
    joinError.textContent = 'Connection lost. Please wait for reconnect.';
    return;
  }

  State.myName = nameCheck.name;
  setHomeBusy(true, joinBtn, 'Joining…');

  const res = await emitWithAck('join-room', {
    playerName: nameCheck.name,
    roomCode: code,
    installationId: ClientIdentity.clientId,
  });
  setHomeBusy(false);

  if (!res.ok) {
    joinError.textContent = res.message || 'Could not join room.';
  }
}
