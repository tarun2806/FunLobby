import { $, setButtonLabel } from '../core/dom.js';
import { validateClientName, normalizeCodeValue } from '../core/validation.js';
import { State, ClientIdentity } from '../state/store.js';
import { renderSessionStatsStrip } from '../state/session-stats.js';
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
const qbMaxPlayersSelect = $('qb-max-players');
const createLudoBtn = $('create-ludo-btn');
const ludoMaxPlayersSelect = $('ludo-max-players');
const createDgBtn = $('create-dg-btn');
const dgMaxPlayersSelect = $('dg-max-players');
const dgRoundsSelect = $('dg-rounds-select');
const createWwBtn = $('create-ww-btn');
const wwMaxPlayersSelect = $('ww-max-players');
const wwPaceSelect = $('ww-pace-select');
const createBsBtn = $('create-bs-btn');
const bsTurnTimerSelect = $('bs-turn-timer');
const bsRulesSelect = $('bs-rules-select');
const createCkBtn = $('create-ck-btn');
const createPoolBtn = $('create-pool-btn');
const createPartyBtn = $('create-party-btn');
const unoMaxPlayersSelect = $('uno-max-players');
const unoTargetScoreSelect = $('uno-target-score');
const wdMaxPlayersSelect = $('wd-max-players');
const wdRoundsSelect = $('wd-rounds-select');
const wdRoundTimeSelect = $('wd-round-time');
const modeFriendsBtn = $('mode-friends-btn');
const modeBotsBtn = $('mode-bots-btn');
const botSetupBar = $('bot-setup-bar');
const botDifficultySelect = $('bot-difficulty-select');
const botCountSelect = $('bot-count-select');

let botMode = false;
const gameMetaMap = new Map([
  ['tic-tac-toe', { minPlayers: 2, maxPlayers: 2, botSupported: true, supportsMultipleBots: false }],
  ['connect-4', { minPlayers: 2, maxPlayers: 2, botSupported: true, supportsMultipleBots: false }],
  ['checkers', { minPlayers: 2, maxPlayers: 2, botSupported: true, supportsMultipleBots: false }],
  ['speed-chess', { minPlayers: 2, maxPlayers: 2, botSupported: true, supportsMultipleBots: false }],
  ['battleship', { minPlayers: 2, maxPlayers: 2, botSupported: true, supportsMultipleBots: false }],
  ['eight-ball-pool', { minPlayers: 2, maxPlayers: 2, botSupported: true, supportsMultipleBots: false }],
  ['uno', { minPlayers: 2, maxPlayers: 6, botSupported: true, supportsMultipleBots: true }],
  ['ludo', { minPlayers: 2, maxPlayers: 4, botSupported: true, supportsMultipleBots: true }],
  ['word-duel', { minPlayers: 2, maxPlayers: 4, botSupported: true, supportsMultipleBots: true }],
  ['quiz-battle', { minPlayers: 2, maxPlayers: 8, botSupported: true, supportsMultipleBots: true }],
  ['werewolf', { minPlayers: 5, maxPlayers: 12, botSupported: true, supportsMultipleBots: true }],
  ['draw-guess', { minPlayers: 3, maxPlayers: 8, botSupported: false, supportsMultipleBots: false }],
]);
const originalBtnLabels = new Map();

let selectedAvatar = '';
let activeFilter = 'all';

const GAME_GROUPS = {
  'tic-tac-toe': ['strategy'],
  'connect-4': ['strategy'],
  checkers: ['strategy'],
  'speed-chess': ['strategy', '3d'],
  battleship: ['strategy', '3d'],
  uno: ['board-card'],
  ludo: ['board-card', '3d'],
  'word-duel': ['party'],
  'quiz-battle': ['party'],
  'draw-guess': ['party'],
  werewolf: ['party'],
  'eight-ball-pool': ['3d'],
};

function updateAvatarPreview() {
  if (!playerAvatarPreview) return;
  if (selectedAvatar) {
    playerAvatarPreview.textContent = selectedAvatar;
    return;
  }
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
  document.querySelectorAll('.create-game-btn').forEach((btn) => {
    if (!originalBtnLabels.has(btn)) {
      originalBtnLabels.set(btn, btn.querySelector('.btn-label')?.textContent || btn.textContent.trim());
    }
    btn.disabled = busy;
    setButtonLabel(btn, busy && activeBtn === btn ? activeLabel : originalBtnLabels.get(btn));
  });
  document.querySelectorAll('.game-card select').forEach((sel) => {
    sel.disabled = busy;
  });
  if (createPartyBtn) {
    createPartyBtn.disabled = busy || botMode;
    setButtonLabel(createPartyBtn, busy && activeBtn === createPartyBtn ? activeLabel : 'Create Party Lobby');
  }
  if (modeFriendsBtn) modeFriendsBtn.disabled = busy;
  if (modeBotsBtn) modeBotsBtn.disabled = busy;
  if (botDifficultySelect) botDifficultySelect.disabled = busy;
  if (botCountSelect) botCountSelect.disabled = busy;
  joinBtn.disabled = busy;
  yourNameInput.disabled = busy;
  roomCodeInput.disabled = busy;
  setButtonLabel(joinBtn, busy && activeBtn === joinBtn ? activeLabel : 'Join');
  if (!busy && botMode) {
    syncPlayModeUI();
  }
}

function syncPlayModeUI() {
  if (modeFriendsBtn) {
    modeFriendsBtn.classList.toggle('active', !botMode);
    modeFriendsBtn.setAttribute('aria-pressed', String(!botMode));
  }
  if (modeBotsBtn) {
    modeBotsBtn.classList.toggle('active', botMode);
    modeBotsBtn.setAttribute('aria-pressed', String(botMode));
  }
  if (botSetupBar) {
    botSetupBar.classList.toggle('hidden', !botMode);
  }
  if (createPartyBtn) {
    createPartyBtn.disabled = botMode;
  }

  const desiredBots = Number(botCountSelect?.value) || 1;
  document.querySelectorAll('.game-card[data-game-id]').forEach((card) => {
    const gameId = card.dataset.gameId;
    const btn = card.querySelector('.create-game-btn');
    if (!btn) return;
    if (!originalBtnLabels.has(btn)) {
      originalBtnLabels.set(btn, btn.querySelector('.btn-label')?.textContent || btn.textContent.trim());
    }

    if (!botMode) {
      btn.disabled = false;
      btn.removeAttribute('title');
      setButtonLabel(btn, originalBtnLabels.get(btn));
      return;
    }

    const meta = gameMetaMap.get(gameId);
    const supported = Boolean(meta?.botSupported);
    btn.disabled = !supported;
    if (!supported) {
      btn.title = meta?.reason || 'Friends Only — AI bots are not supported for this game.';
      setButtonLabel(btn, 'Friends Only');
    } else if (meta.supportsMultipleBots && desiredBots > 1) {
      btn.removeAttribute('title');
      const clamped = Math.min(desiredBots, (meta.maxPlayers || 2) - 1);
      setButtonLabel(btn, `Play vs ${clamped} Bots`);
    } else {
      btn.removeAttribute('title');
      setButtonLabel(btn, 'Play vs Bot');
    }
  });
}

async function loadGameBotMetadata() {
  try {
    const base = window.FUNLOBBY_API_BASE || '';
    const res = await fetch(`${base}/api/games`);
    if (!res.ok) return;
    const data = await res.json();
    if (!Array.isArray(data?.games)) return;
    for (const g of data.games) {
      gameMetaMap.set(g.id, {
        minPlayers: g.minPlayers,
        maxPlayers: g.maxPlayers,
        botSupported: Boolean(g.botSupported),
        supportsMultipleBots: Boolean(g.supportsMultipleBots),
        reason: g.reason || '',
      });
    }
    if (botMode) syncPlayModeUI();
  } catch {
    // Ignore transient fetch errors; fallback map remains active
  }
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
  createUnoBtn.addEventListener('click', () => sendCreate('uno', createUnoBtn, {
    targetScore: Number(unoTargetScoreSelect?.value) || 500,
  }));
  if (createC4Btn) {
    createC4Btn.addEventListener('click', () => sendCreate('connect-4', createC4Btn));
  }
  if (createWdBtn) {
    createWdBtn.addEventListener('click', () => sendCreate('word-duel', createWdBtn, {
      maxPlayers: Number(wdMaxPlayersSelect?.value) || 4,
      maxRounds: Number(wdRoundsSelect?.value) || 5,
      roundDurationMs: Number(wdRoundTimeSelect?.value) || 45_000,
    }));
  }
  if (createScBtn) {
    createScBtn.addEventListener('click', () => sendCreate('speed-chess', createScBtn, {
      timeControl: scTimeControlSelect?.value || '3+0',
    }));
  }
  if (createQbBtn) {
    createQbBtn.addEventListener('click', () => sendCreate('quiz-battle', createQbBtn, {
      totalRounds: Number(qbRoundsSelect?.value) || 10,
      maxPlayers: Number(qbMaxPlayersSelect?.value) || 8,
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
      maxRounds: Number(dgRoundsSelect?.value) || 3,
    }));
  }
  if (createWwBtn) {
    createWwBtn.addEventListener('click', () => sendCreate('werewolf', createWwBtn, {
      maxPlayers: Number(wwMaxPlayersSelect?.value) || 12,
      ...(WW_PACE_PRESETS[wwPaceSelect?.value] || {}),
    }));
  }
  if (createBsBtn) {
    createBsBtn.addEventListener('click', () => sendCreate('battleship', createBsBtn, {
      turnDurationMs: Number(bsTurnTimerSelect?.value) || 45_000,
      ...(BS_RULESET_PRESETS[bsRulesSelect?.value] || {}),
    }));
  }
  if (createCkBtn) {
    createCkBtn.addEventListener('click', () => sendCreate('checkers', createCkBtn));
  }
  if (createPoolBtn) {
    createPoolBtn.addEventListener('click', () => sendCreate('eight-ball-pool', createPoolBtn));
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

  modeFriendsBtn?.addEventListener('click', () => {
    botMode = false;
    syncPlayModeUI();
  });
  modeBotsBtn?.addEventListener('click', () => {
    botMode = true;
    syncPlayModeUI();
    loadGameBotMetadata();
  });
  botCountSelect?.addEventListener('change', () => {
    if (botMode) syncPlayModeUI();
  });

  // Avatar Picker
  const avatarPicker = $('avatar-picker');
  avatarPicker?.addEventListener('click', (e) => {
    const chip = e.target.closest('.avatar-chip');
    if (!chip) return;
    selectedAvatar = chip.dataset.avatar || '';
    avatarPicker.querySelectorAll('.avatar-chip').forEach((c) => c.classList.toggle('active', c === chip));
    updateAvatarPreview();
  });

  // Launcher topbar shortcuts
  $('nav-friends-link')?.addEventListener('click', () => {
    botMode = false;
    syncPlayModeUI();
    $('game-library-grid')?.scrollIntoView({ behavior: 'smooth' });
  });
  $('nav-bots-link')?.addEventListener('click', () => {
    botMode = true;
    syncPlayModeUI();
    loadGameBotMetadata();
    $('game-library-grid')?.scrollIntoView({ behavior: 'smooth' });
  });

  // Game Search & Category Filtering
  const searchInput = $('game-search-input');
  const filterPills = $('category-filter-pills');
  const emptyState = $('library-empty-state');
  const countBadge = $('library-visible-count');

  function applyLibraryFilters() {
    const query = (searchInput?.value || '').trim().toLowerCase();
    let visibleCount = 0;
    document.querySelectorAll('.game-card[data-game-id]').forEach((card) => {
      const id = card.dataset.gameId;
      const title = (card.querySelector('.game-card-title')?.textContent || '').toLowerCase();
      const desc = (card.querySelector('.game-card-desc')?.textContent || '').toLowerCase();
      const groups = GAME_GROUPS[id] || [];
      const matchesFilter = activeFilter === 'all' || groups.includes(activeFilter);
      const matchesQuery = !query || title.includes(query) || desc.includes(query) || id.includes(query);
      const show = matchesFilter && matchesQuery;
      card.classList.toggle('hidden', !show);
      if (show) visibleCount += 1;
    });
    if (emptyState) emptyState.classList.toggle('hidden', visibleCount > 0);
    if (countBadge) countBadge.textContent = `${visibleCount} Live Arena${visibleCount === 1 ? '' : 's'}`;
  }

  searchInput?.addEventListener('input', applyLibraryFilters);
  filterPills?.addEventListener('click', (e) => {
    const pill = e.target.closest('.filter-pill');
    if (!pill) return;
    activeFilter = pill.dataset.filter || 'all';
    filterPills.querySelectorAll('.filter-pill').forEach((p) => p.classList.toggle('active', p === pill));
    applyLibraryFilters();
  });
  $('reset-filters-btn')?.addEventListener('click', () => {
    activeFilter = 'all';
    if (searchInput) searchInput.value = '';
    filterPills?.querySelectorAll('.filter-pill').forEach((p) => p.classList.toggle('active', p.dataset.filter === 'all'));
    applyLibraryFilters();
  });

  loadGameBotMetadata();
  renderSessionStatsStrip();
}

const WW_PACE_PRESETS = {
  relaxed: { nightDurationMs: 45_000, dayDurationMs: 150_000, voteDurationMs: 45_000, hunterDurationMs: 30_000 },
  standard: {},
  blitz: { nightDurationMs: 20_000, dayDurationMs: 60_000, voteDurationMs: 15_000, hunterDurationMs: 15_000 },
};

const BS_RULESET_PRESETS = {
  standard: {},
  streak: { streakMode: true },
  notouch: { noTouchRule: true },
  marathon: { streakMode: true, noTouchRule: true },
};

const CONFIG_RESERVED_KEYS = new Set(['maxPlayers', 'isPartyRoom', 'autoStart']);

function buildGameConfig(extraConfig) {
  const gameConfig = {};
  for (const [key, value] of Object.entries(extraConfig)) {
    if (CONFIG_RESERVED_KEYS.has(key) || value === undefined || value === null || value === '') continue;
    gameConfig[key] = value;
  }
  return gameConfig;
}

function formatJoinError(res) {
  if (!res) return 'Could not join room. Check the code and try again.';
  if (res.code === 'ROOM_NOT_FOUND') return 'Room not found or expired. Double-check the 6-character code or create a new room.';
  if (res.code === 'ROOM_FULL') return 'This room is full. Ask the host for a larger lobby or create a new room.';
  if (res.code === 'GAME_ALREADY_STARTED') return 'That match has already started. Wait for the next round or create your own room.';
  if (res.code === 'ALREADY_IN_ROOM' || res.code === 'BROWSER_IN_GAME') {
    return 'You already have an active room open in this browser. Leave it first or return to that tab.';
  }
  return res.message || 'Could not join room.';
}

function formatCreateError(res) {
  if (!res) return 'Could not create room. Please try again.';
  if (res.code === 'ALREADY_IN_ROOM' || res.code === 'BROWSER_IN_GAME') {
    return 'You already have an active room open in this browser. Leave it first or return to that tab.';
  }
  return res.message || 'Could not create room.';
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
    ...(selectedAvatar ? { avatar: selectedAvatar } : {}),
  };
  if (extraConfig.maxPlayers !== undefined) {
    payload.maxPlayers = Number(extraConfig.maxPlayers);
  } else if (gameId === 'uno') {
    payload.maxPlayers = Number(unoMaxPlayersSelect.value) || 4;
  }
  if (extraConfig.isPartyRoom !== undefined) {
    payload.isPartyRoom = Boolean(extraConfig.isPartyRoom);
  }
  if (extraConfig.autoStart !== undefined) {
    payload.autoStart = extraConfig.autoStart;
  }
  const gameConfig = buildGameConfig(extraConfig);
  if (Object.keys(gameConfig).length > 0) {
    payload.config = gameConfig;
  }

  if (botMode && gameId) {
    const meta = gameMetaMap.get(gameId) || { minPlayers: 2, maxPlayers: 2, supportsMultipleBots: false };
    const minBots = Math.max(1, (meta.minPlayers || 2) - 1);
    const maxBots = Math.max(1, (meta.maxPlayers || 2) - 1);
    const requestedBots = Number(botCountSelect?.value) || 1;
    const botCount = meta.supportsMultipleBots
      ? Math.max(minBots, Math.min(maxBots, requestedBots))
      : minBots;
    payload.difficulty = botDifficultySelect?.value || 'medium';
    payload.botCount = botCount;

    const res = await emitWithAck('create-bot-room', payload);
    setHomeBusy(false);
    if (!res.ok) {
      joinError.textContent = formatCreateError(res);
    }
    return;
  }

  const res = await emitWithAck('create-room', payload);
  setHomeBusy(false);

  if (!res.ok) {
    joinError.textContent = formatCreateError(res);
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
    ...(selectedAvatar ? { avatar: selectedAvatar } : {}),
  });
  setHomeBusy(false);

  if (!res.ok) {
    joinError.textContent = formatJoinError(res);
  }
}
