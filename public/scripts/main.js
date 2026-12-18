import { $ } from './core/dom.js';
import { stopConfetti } from './core/confetti.js';
import { State, saveGameSession, restoreSavedSession, resetState } from './state/store.js';
import { socket, emitWithAck } from './services/socket.service.js';
import { initVoiceService, leaveVoice, syncVoiceHudVisibility } from './services/voice.service.js';
import { setConnectionStatus } from './components/status-pill.js';
import { initHomePage, setHomeBusy, setHomeError, resetHomeInputs, focusHomeName } from './pages/home.page.js';
import { initLobbyPage, renderLobby, focusLobbyCopy } from './pages/lobby.page.js';
import {
  initTttUI,
  showTttView,
  renderTttFull,
  renderTttUpdate,
  renderTttGameOver,
  renderTttBoard,
  updateTttTurnUI,
  syncTttRestartOverlay,
  showTttClosedOverlay,
  setTttFeedback,
  hideTttResult,
  resetTttControls,
} from '../games/tic-tac-toe/tic-tac-toe.ui.js';
import {
  initUnoUI,
  showUnoView,
  renderUno,
  syncUnoRestartOverlay,
  showUnoClosedOverlay,
  setUnoError,
  hideUnoResult,
} from '../games/uno/uno.ui.js';
import {
  initC4UI,
  showC4View,
  renderC4Full,
  renderC4Update,
  renderC4GameOver,
  renderC4Board,
  syncC4RestartOverlay,
  showC4ClosedOverlay,
  setC4Feedback,
  hideC4Result,
  resetC4Controls,
} from '../games/connect-4/connect-4.ui.js';
import {
  initWdUI,
  showWdView,
  renderWd,
  syncWdRestartOverlay,
  showWdClosedOverlay,
  setWdFeedback,
  hideWdResult,
} from '../games/word-duel/word-duel.ui.js';
import {
  initScUI,
  showScView,
  renderSc,
  syncScRestartOverlay,
  showScClosedOverlay,
  setScFeedback,
  hideScResult,
} from '../games/speed-chess/speed-chess.ui.js';
import {
  initQbUI,
  showQbView,
  renderQb,
  syncQbRestartOverlay,
  showQbClosedOverlay,
  setQbFeedback,
} from '../games/quiz-battle/quiz-battle.ui.js';
import {
  initLudoUI,
  showLudoView,
  renderLudo,
  syncLudoRestartOverlay,
  showLudoClosedOverlay,
  setLudoFeedback,
} from '../games/ludo/ludo.ui.js';
import {
  initDgUI,
  showDgView,
  renderDg,
  syncDgRestartOverlay,
  showDgClosedOverlay,
  setDgFeedback,
} from '../games/draw-guess/draw-guess.ui.js';
import {
  initWwUI,
  showWwView,
  renderWw,
  syncWwRestartOverlay,
  showWwClosedOverlay,
  setWwFeedback,
} from '../games/werewolf/werewolf.ui.js';
import {
  initBsUI,
  showBsView,
  renderBs,
  syncBsRestartOverlay,
  showBsClosedOverlay,
  setBsFeedback,
} from '../games/battleship/battleship.ui.js';
import {
  initCkUI,
  showCkView,
  renderCk,
  syncCkRestartOverlay,
  showCkClosedOverlay,
  setCkFeedback,
} from '../games/checkers/checkers.ui.js';
import {
  initPoolUI,
  showPoolView,
  renderPool,
  syncPoolRestartOverlay,
  showPoolClosedOverlay,
  setPoolFeedback,
} from '../games/eight-ball-pool/eight-ball-pool.ui.js';

const screens = {
  home: $('home-screen'),
  lobby: $('lobby-screen'),
  game: $('game-screen'),
};
const topbarBrand = $('topbar-brand');

function showScreen(name) {
  State.activeScreen = name;
  if (topbarBrand) {
    topbarBrand.classList.toggle('visible', name !== 'home');
  }
  Object.entries(screens).forEach(([key, el]) => {
    const isActive = key === name;
    el.classList.toggle('active', isActive);
    if (isActive) {
      el.removeAttribute('inert');
      el.removeAttribute('aria-hidden');
    } else {
      el.setAttribute('inert', '');
      el.setAttribute('aria-hidden', 'true');
    }
  });
  syncVoiceHudVisibility();
}

function applySnapshot(payload, { isRestart = false } = {}) {
  setHomeBusy(false);

  State.roomCode = payload.roomCode || State.roomCode;
  State.roomStatus = payload.roomStatus || State.roomStatus;
  State.gameId = payload.gameId !== undefined ? payload.gameId : State.gameId;
  State.gameName = payload.gameName || State.gameName;
  State.minPlayers = payload.minPlayers ?? State.minPlayers;
  State.maxPlayers = payload.maxPlayers ?? State.maxPlayers;
  State.isHost = Boolean(payload.isHost);
  State.hasBots = Boolean(payload.hasBots || (payload.players || []).some((p) => p.isBot));
  State.ready = payload.ready !== false;
  State.canStart = Boolean(payload.canStart);
  State.autoStart = Boolean(payload.autoStart);
  State.readyCheckAt = payload.readyCheckAt || null;
  State.players = Array.isArray(payload.players) ? payload.players : State.players;

  if (payload.playerId) State.playerId = payload.playerId;
  if (payload.sessionToken) State.sessionToken = payload.sessionToken;

  State.myMark = payload.assignedMark || payload.yourMark || payload.mark || State.myMark;
  State.myName = payload.playerName || payload.yourName || State.myName;
  State.oppName = payload.opponentName || payload.opponent?.name || '';
  State.opponentConnected = payload.opponentConnected !== false;
  State.board = payload.board || [];
  State.currentTurn = payload.currentTurn || 'X';
  State.version = Number.isInteger(payload.version) ? payload.version : State.version;
  State.winCells = payload.winCells || [];
  State.gameState = payload.gameState || State.gameState;
  State.iAskedRestart = Boolean(payload.iAskedRestart);
  State.pendingMove = false;
  State.restartPending = Boolean(payload.restartPending || payload.roomStatus === 'RESTART_PENDING');
  State.restartRequestedBy = payload.restartRequestedBy || '';

  if (payload.scores) {
    State.scores = {
      my: payload.scores.my ?? 0,
      opp: payload.scores.opp ?? 0,
      draw: payload.scores.draw ?? 0,
    };
  }

  if (payload.roomStatus === 'RESTART_PENDING' || State.restartPending) {
    State.status = 'RESTART_PENDING';
  } else if (payload.roomStatus === 'FINISHED' || payload.status === 'finished') {
    State.status = 'FINISHED';
  } else if (payload.roomStatus === 'PLAYING' || payload.status === 'playing') {
    State.status = 'PLAYING';
  } else {
    State.status = 'WAITING';
  }

  saveGameSession({
    roomCode: State.roomCode,
    mark: State.myMark,
    playerId: State.playerId,
    sessionToken: State.sessionToken,
    gameId: State.gameId,
  });

  if (State.roomStatus === 'WAITING' || State.roomStatus === 'READY' || State.status === 'WAITING') {
    stopConfetti();
    hideTttResult();
    hideUnoResult();
    hideC4Result();
    hideWdResult();
    hideScResult();
    showTttView(false);
    showUnoView(false);
    showC4View(false);
    showWdView(false);
    showScView(false);
    showQbView(false);
    showLudoView(false);
    showDgView(false);
    showWwView(false);
    showBsView(false);
    showCkView(false);
    showPoolView(false);
    renderLobby();
    showScreen('lobby');
    syncBotStatusBanner();
    return;
  }

  if (State.gameId === 'uno') {
    showTttView(false);
    showC4View(false);
    showWdView(false);
    showScView(false);
    showQbView(false);
    showLudoView(false);
    showUnoView(true);
    if (isRestart) stopConfetti();
    renderUno();
  } else if (State.gameId === 'connect-4') {
    showTttView(false);
    showUnoView(false);
    showWdView(false);
    showScView(false);
    showQbView(false);
    showLudoView(false);
    showC4View(true);
    renderC4Full(payload, { isRestart });
  } else if (State.gameId === 'word-duel') {
    showTttView(false);
    showUnoView(false);
    showC4View(false);
    showScView(false);
    showQbView(false);
    showLudoView(false);
    showWdView(true);
    if (isRestart) stopConfetti();
    renderWd();
  } else if (State.gameId === 'speed-chess') {
    showTttView(false);
    showUnoView(false);
    showC4View(false);
    showWdView(false);
    showQbView(false);
    showLudoView(false);
    showScView(true);
    if (isRestart) stopConfetti();
    renderSc();
  } else if (State.gameId === 'quiz-battle') {
    showTttView(false);
    showUnoView(false);
    showC4View(false);
    showWdView(false);
    showScView(false);
    showLudoView(false);
    showQbView(true);
    if (isRestart) stopConfetti();
    renderQb();
  } else if (State.gameId === 'ludo') {
    showTttView(false);
    showUnoView(false);
    showC4View(false);
    showWdView(false);
    showScView(false);
    showQbView(false);
    showDgView(false);
    showLudoView(true);
    if (isRestart) stopConfetti();
    renderLudo();
  } else if (State.gameId === 'draw-guess') {
    showTttView(false);
    showUnoView(false);
    showC4View(false);
    showWdView(false);
    showScView(false);
    showQbView(false);
    showLudoView(false);
    showWwView(false);
    showDgView(true);
    if (isRestart) stopConfetti();
    renderDg();
  } else if (State.gameId === 'werewolf') {
    showTttView(false);
    showUnoView(false);
    showC4View(false);
    showWdView(false);
    showScView(false);
    showQbView(false);
    showLudoView(false);
    showDgView(false);
    showBsView(false);
    showWwView(true);
    if (isRestart) stopConfetti();
    renderWw();
  } else if (State.gameId === 'battleship') {
    showTttView(false);
    showUnoView(false);
    showC4View(false);
    showWdView(false);
    showScView(false);
    showQbView(false);
    showLudoView(false);
    showDgView(false);
    showWwView(false);
    showCkView(false);
    showBsView(true);
    if (isRestart) stopConfetti();
    renderBs();
  } else if (State.gameId === 'checkers') {
    showTttView(false);
    showUnoView(false);
    showC4View(false);
    showWdView(false);
    showScView(false);
    showQbView(false);
    showLudoView(false);
    showDgView(false);
    showWwView(false);
    showBsView(false);
    showCkView(true);
    showPoolView(false);
    if (isRestart) stopConfetti();
    renderCk();
  } else if (State.gameId === 'eight-ball-pool') {
    showTttView(false);
    showUnoView(false);
    showC4View(false);
    showWdView(false);
    showScView(false);
    showQbView(false);
    showLudoView(false);
    showDgView(false);
    showWwView(false);
    showBsView(false);
    showCkView(false);
    showPoolView(true);
    if (isRestart) stopConfetti();
    renderPool(State.gameState);
    syncPoolRestartOverlay(State.gameState, State.iAskedRestart ? [State.playerId] : []);
  } else {
    showUnoView(false);
    showC4View(false);
    showWdView(false);
    showScView(false);
    showQbView(false);
    showLudoView(false);
    showDgView(false);
    showWwView(false);
    showBsView(false);
    showCkView(false);
    showPoolView(false);
    showTttView(true);
    renderTttFull(payload, { isRestart });
  }
  showScreen('game');
  syncBotStatusBanner();
}

function syncBotStatusBanner(overrideText = null, { thinking = false, avatar = null, difficulty = null } = {}) {
  const banner = $('bot-status-banner');
  if (!banner) return;
  const bots = (State.players || []).filter((p) => p.isBot);
  if (!State.hasBots || bots.length === 0 || State.activeScreen !== 'game') {
    banner.classList.add('hidden');
    banner.classList.remove('thinking');
    return;
  }
  const primary = bots[0];
  const avEl = $('bot-status-avatar');
  const txtEl = $('bot-status-text');
  const diffEl = $('bot-status-diff');
  if (avEl) avEl.textContent = avatar || primary.avatar || '🤖';
  if (txtEl) {
    txtEl.textContent = overrideText || (bots.length > 1
      ? `${bots.length} AI Opponents Active`
      : `${primary.name} (AI Opponent)`);
  }
  if (diffEl) {
    const label = difficulty
      ? difficulty.charAt(0).toUpperCase() + difficulty.slice(1)
      : (primary.botDifficultyLabel || 'Medium');
    diffEl.textContent = label;
  }
  banner.classList.toggle('thinking', Boolean(thinking));
  banner.classList.remove('hidden');
}

function handleSessionLost(message) {
  leaveVoice({ silent: true });
  stopConfetti();
  resetTttControls();
  resetC4Controls();
  hideUnoResult();
  hideWdResult();
  hideScResult();
  resetState();
  setHomeError(message || '');
  showScreen('home');
}

async function leaveAndGoHome(triggerBtn = null) {
  leaveVoice();
  if (triggerBtn) triggerBtn.disabled = true;
  if (socket.connected && (State.roomCode || State.status !== 'IDLE')) {
    await emitWithAck('leave-room', {});
  }
  if (triggerBtn) triggerBtn.disabled = false;

  stopConfetti();
  resetTttControls();
  resetC4Controls();
  hideUnoResult();
  hideWdResult();
  hideScResult();
  resetState();
  resetHomeInputs({ keepName: true });
  showScreen('home');
  focusHomeName();
}

async function returnToLobby(triggerBtn = null) {
  if (!socket.connected || !State.roomCode || !State.isHost) return;
  if (triggerBtn) triggerBtn.disabled = true;
  await emitWithAck('return-to-lobby', {});
  if (triggerBtn) triggerBtn.disabled = false;
}

// ── Initialize UI Modules ───────────────────────
restoreSavedSession();
initVoiceService();
initHomePage();
initLobbyPage({ onLeaveComplete: () => leaveAndGoHome() });
initTttUI({ onLeave: leaveAndGoHome, onReturnToLobby: returnToLobby });
initUnoUI({ onLeave: leaveAndGoHome, onReturnToLobby: returnToLobby });
initC4UI({ onLeave: leaveAndGoHome, onReturnToLobby: returnToLobby });
initWdUI({ onLeave: leaveAndGoHome, onReturnToLobby: returnToLobby });
initScUI({ onLeave: leaveAndGoHome, onReturnToLobby: returnToLobby });
initQbUI({ onLeaveRoom: leaveAndGoHome, onReturnToLobby: returnToLobby });
initLudoUI({ onLeave: leaveAndGoHome, onReturnToLobby: returnToLobby });
initDgUI({ onLeave: leaveAndGoHome, onReturnToLobby: returnToLobby });
initWwUI({ onLeave: leaveAndGoHome, onReturnToLobby: returnToLobby });
initBsUI({ onLeave: leaveAndGoHome, onReturnToLobby: returnToLobby });
initCkUI({ onLeave: leaveAndGoHome, onReturnToLobby: returnToLobby });
initPoolUI({ onLeaveRoom: leaveAndGoHome, onReturnLobby: returnToLobby });

// ── Connection & Recovery ───────────────────────
socket.on('connect', async () => {
  setConnectionStatus('connected', 'Connected');

  if (State.roomCode && State.playerId && State.sessionToken) {
    setConnectionStatus('reconnecting', 'Restoring…');
    const res = await emitWithAck('reconnect-room', {
      roomCode: State.roomCode,
      mark: State.myMark || undefined,
      playerId: State.playerId,
      sessionToken: State.sessionToken,
    });

    if (socket.connected) setConnectionStatus('connected', 'Connected');
    if (!res.ok) {
      handleSessionLost(res.message || 'Room is no longer available.');
    }
  }
});

socket.on('disconnect', () => {
  setConnectionStatus('disconnected', 'Disconnected');
  State.pendingMove = false;
  setHomeBusy(false);
  if (State.gameId === 'tic-tac-toe' && State.board.length) {
    renderTttBoard();
  } else if (State.gameId === 'connect-4' && State.board.length) {
    renderC4Board();
  } else if (State.gameId === 'uno' && State.gameState) {
    renderUno();
  }
});

socket.io.on('reconnect_attempt', () => {
  setConnectionStatus('reconnecting', 'Reconnecting…');
});

// ── Room & Lobby Events ─────────────────────────
socket.on('room-created', (payload) => {
  applySnapshot(payload);
  focusLobbyCopy();
});

socket.on('room-joined', (payload) => applySnapshot(payload));
socket.on('room-updated', (payload) => applySnapshot(payload));
socket.on('ready-check-requested', () => {
  renderLobby();
});
socket.on('game-started', (payload) => applySnapshot(payload));
socket.on('session-recovered', (payload) => applySnapshot(payload));
socket.on('game-restarted', (payload) => applySnapshot(payload, { isRestart: true }));

socket.on('create-error', ({ message }) => {
  setHomeBusy(false);
  setHomeError(message);
});

socket.on('join-error', ({ message }) => {
  setHomeBusy(false);
  setHomeError(message);
});

socket.on('rejoin-error', ({ message }) => {
  handleSessionLost(message || 'Room is no longer available.');
});

socket.on('session-superseded', ({ message }) => {
  handleSessionLost(message || 'Your session was opened in another tab.');
});

// ── Gameplay Events ─────────────────────────────
socket.on('game-update', (payload) => {
  State.pendingMove = false;
  State.version = Number.isInteger(payload.version) ? payload.version : State.version;

  if (State.gameId === 'uno') {
    State.gameState = payload.gameState || State.gameState;
    renderUno();
    return;
  }
  if (State.gameId === 'word-duel') {
    State.gameState = payload.gameState || State.gameState;
    renderWd();
    return;
  }
  if (State.gameId === 'speed-chess') {
    State.gameState = payload.gameState || State.gameState;
    renderSc();
    return;
  }
  if (State.gameId === 'quiz-battle') {
    State.gameState = payload.gameState || State.gameState;
    renderQb();
    return;
  }
  if (State.gameId === 'ludo') {
    State.gameState = payload.gameState || State.gameState;
    renderLudo();
    return;
  }
  if (State.gameId === 'draw-guess') {
    State.gameState = payload.gameState || State.gameState;
    renderDg();
    return;
  }
  if (State.gameId === 'werewolf') {
    State.gameState = payload.gameState || State.gameState;
    renderWw();
    return;
  }
  if (State.gameId === 'battleship') {
    State.gameState = payload.gameState || State.gameState;
    renderBs();
    return;
  }
  if (State.gameId === 'checkers') {
    State.gameState = payload.gameState || State.gameState;
    renderCk();
    return;
  }
  if (State.gameId === 'eight-ball-pool') {
    State.gameState = payload.gameState || State.gameState;
    renderPool(State.gameState);
    return;
  }

  State.board = payload.board;
  State.currentTurn = payload.currentTurn;
  if (payload.scores) {
    State.scores = { my: payload.scores.my ?? 0, opp: payload.scores.opp ?? 0, draw: payload.scores.draw ?? 0 };
  }
  if (State.gameId === 'connect-4') renderC4Update(payload);
  else renderTttUpdate(payload);
});

socket.on('game-over', (payload) => {
  State.status = 'FINISHED';
  State.pendingMove = false;
  State.iAskedRestart = false;
  State.restartPending = false;
  State.restartRequestedBy = '';
  State.version = Number.isInteger(payload.version) ? payload.version : State.version;

  if (State.gameId === 'uno') {
    State.gameState = payload.gameState || State.gameState;
    renderUno();
    return;
  }
  if (State.gameId === 'word-duel') {
    State.gameState = payload.gameState || State.gameState;
    renderWd();
    return;
  }
  if (State.gameId === 'speed-chess') {
    State.gameState = payload.gameState || State.gameState;
    renderSc();
    return;
  }
  if (State.gameId === 'quiz-battle') {
    State.gameState = payload.gameState || State.gameState;
    renderQb();
    return;
  }
  if (State.gameId === 'ludo') {
    State.gameState = payload.gameState || State.gameState;
    renderLudo();
    return;
  }
  if (State.gameId === 'draw-guess') {
    State.gameState = payload.gameState || State.gameState;
    renderDg();
    return;
  }
  if (State.gameId === 'werewolf') {
    State.gameState = payload.gameState || State.gameState;
    renderWw();
    return;
  }
  if (State.gameId === 'battleship') {
    State.gameState = payload.gameState || State.gameState;
    renderBs();
    return;
  }
  if (State.gameId === 'checkers') {
    State.gameState = payload.gameState || State.gameState;
    renderCk();
    return;
  }
  if (State.gameId === 'eight-ball-pool') {
    State.gameState = payload.gameState || State.gameState;
    renderPool(State.gameState);
    syncPoolRestartOverlay(State.gameState, []);
    return;
  }

  State.board = payload.board;
  State.winCells = payload.winCells || [];
  if (payload.scores) {
    State.scores = { my: payload.scores.my ?? 0, opp: payload.scores.opp ?? 0, draw: payload.scores.draw ?? 0 };
  }
  if (State.gameId === 'connect-4') renderC4GameOver(payload);
  else renderTttGameOver(payload);
});

socket.on('move-error', ({ message }) => {
  State.pendingMove = false;
  if (State.gameId === 'uno') {
    setUnoError(message || 'Invalid action.');
    renderUno();
  } else if (State.gameId === 'connect-4') {
    renderC4Board();
    setC4Feedback(message || 'Invalid move.', true);
  } else {
    renderTttBoard();
    updateTttTurnUI();
    setTttFeedback(message || 'Invalid move.', true);
  }
});

// ── Rematch / Restart Events ────────────────────
socket.on('restart-requested', ({ fromName }) => {
  State.status = 'RESTART_PENDING';
  State.restartPending = true;
  State.restartRequestedBy = fromName;
  if (State.gameId === 'uno') syncUnoRestartOverlay(State.gameState?.phase === 'match-finished');
  else if (State.gameId === 'connect-4') syncC4RestartOverlay();
  else if (State.gameId === 'word-duel') syncWdRestartOverlay();
  else if (State.gameId === 'speed-chess') syncScRestartOverlay();
  else if (State.gameId === 'quiz-battle') syncQbRestartOverlay();
  else if (State.gameId === 'ludo') syncLudoRestartOverlay();
  else if (State.gameId === 'draw-guess') syncDgRestartOverlay();
  else if (State.gameId === 'werewolf') syncWwRestartOverlay();
  else if (State.gameId === 'battleship') syncBsRestartOverlay();
  else if (State.gameId === 'checkers') syncCkRestartOverlay();
  else if (State.gameId === 'eight-ball-pool') syncPoolRestartOverlay(State.gameState, State.iAskedRestart ? [State.playerId] : []);
  else syncTttRestartOverlay();
});

socket.on('restart-cancelled', ({ byName }) => {
  State.status = 'FINISHED';
  State.restartPending = false;
  State.restartRequestedBy = '';
  State.iAskedRestart = false;
  const msg = byName ? `${byName} cancelled the rematch request.` : State.resultSubtitle;
  if (State.gameId === 'uno') syncUnoRestartOverlay(State.gameState?.phase === 'match-finished', msg);
  else if (State.gameId === 'connect-4') syncC4RestartOverlay(msg);
  else if (State.gameId === 'word-duel') syncWdRestartOverlay(msg);
  else if (State.gameId === 'speed-chess') syncScRestartOverlay(msg);
  else if (State.gameId === 'quiz-battle') syncQbRestartOverlay(msg);
  else if (State.gameId === 'ludo') syncLudoRestartOverlay(msg);
  else if (State.gameId === 'draw-guess') syncDgRestartOverlay(msg);
  else if (State.gameId === 'werewolf') syncWwRestartOverlay(msg);
  else if (State.gameId === 'battleship') syncBsRestartOverlay(msg);
  else if (State.gameId === 'checkers') syncCkRestartOverlay(msg);
  else if (State.gameId === 'eight-ball-pool') syncPoolRestartOverlay(State.gameState, [], msg);
  else syncTttRestartOverlay(msg);
});

socket.on('restart-rejected', ({ byName }) => {
  State.status = 'FINISHED';
  State.restartPending = false;
  State.restartRequestedBy = '';
  State.iAskedRestart = false;
  const msg = byName ? `${byName} declined the rematch.` : 'Rematch declined.';
  if (State.gameId === 'uno') syncUnoRestartOverlay(State.gameState?.phase === 'match-finished', msg);
  else if (State.gameId === 'connect-4') syncC4RestartOverlay(msg);
  else if (State.gameId === 'word-duel') syncWdRestartOverlay(msg);
  else if (State.gameId === 'speed-chess') syncScRestartOverlay(msg);
  else if (State.gameId === 'quiz-battle') syncQbRestartOverlay(msg);
  else if (State.gameId === 'ludo') syncLudoRestartOverlay(msg);
  else if (State.gameId === 'draw-guess') syncDgRestartOverlay(msg);
  else if (State.gameId === 'werewolf') syncWwRestartOverlay(msg);
  else if (State.gameId === 'battleship') syncBsRestartOverlay(msg);
  else if (State.gameId === 'checkers') syncCkRestartOverlay(msg);
  else if (State.gameId === 'eight-ball-pool') syncPoolRestartOverlay(State.gameState, [], msg);
  else syncTttRestartOverlay(msg);
});

socket.on('restart-error', ({ message }) => {
  if (State.gameId === 'uno') setUnoError(message);
  else if (State.gameId === 'connect-4') setC4Feedback(message, true);
  else if (State.gameId === 'word-duel') setWdFeedback(message, true);
  else if (State.gameId === 'speed-chess') setScFeedback(message, true);
  else if (State.gameId === 'quiz-battle') setQbFeedback(message, true);
  else if (State.gameId === 'ludo') setLudoFeedback(message, true);
  else if (State.gameId === 'draw-guess') setDgFeedback(message, true);
  else if (State.gameId === 'werewolf') setWwFeedback(message, true);
  else if (State.gameId === 'battleship') setBsFeedback(message, true);
  else if (State.gameId === 'checkers') setCkFeedback(message, true);
  else if (State.gameId === 'eight-ball-pool') setPoolFeedback(message, true);
  else setTttFeedback(message, true);
});

// ── Disconnect / Leave / Closed ─────────────────
socket.on('opponent-disconnected', ({ name, gracePeriodMs } = {}) => {
  State.opponentConnected = false;
  const seconds = Math.max(1, Math.round((gracePeriodMs || 60000) / 1000));
  const msg = `${name || 'Opponent'} disconnected — waiting up to ${seconds}s for reconnection…`;
  if (State.gameId === 'uno') {
    setUnoError(msg);
  } else if (State.gameId === 'connect-4') {
    setC4Feedback(msg);
  } else {
    setTttFeedback(msg);
  }
});

socket.on('opponent-reconnected', ({ state }) => {
  State.opponentConnected = true;
  if (state) applySnapshot(state);
});

socket.on('room-closed', ({ reason, message } = {}) => {
  const fallback = reason === 'expired'
    ? 'Waiting room expired due to inactivity.'
    : 'This room has been closed.';
  const msg = message || fallback;
  if (State.activeScreen === 'lobby' || State.activeScreen === 'home') {
    handleSessionLost(msg);
    return;
  }
  const title = reason === 'opponent_left' ? 'Opponent Left' : 'Room Closed';
  resetState();
  if (State.gameId === 'uno') showUnoClosedOverlay(title, msg);
  else if (State.gameId === 'connect-4') showC4ClosedOverlay(title, msg);
  else if (State.gameId === 'word-duel') showWdClosedOverlay(title, msg);
  else if (State.gameId === 'speed-chess') showScClosedOverlay(title, msg);
  else if (State.gameId === 'quiz-battle') showQbClosedOverlay(title, msg);
  else if (State.gameId === 'ludo') showLudoClosedOverlay(title, msg);
  else if (State.gameId === 'draw-guess') showDgClosedOverlay(title, msg);
  else if (State.gameId === 'werewolf') showWwClosedOverlay(title, msg);
  else if (State.gameId === 'battleship') showBsClosedOverlay(title, msg);
  else if (State.gameId === 'checkers') showCkClosedOverlay(title, msg);
  else if (State.gameId === 'eight-ball-pool') showPoolClosedOverlay(msg);
  else showTttClosedOverlay(title, msg);
});

socket.on('bot-thinking', ({ botName, avatar, difficulty } = {}) => {
  syncBotStatusBanner(`${botName || 'AI Opponent'} is thinking…`, { thinking: true, avatar, difficulty });
});

socket.on('bot-action', ({ botName, avatar, difficulty, actionText } = {}) => {
  syncBotStatusBanner(actionText || `${botName || 'AI Opponent'} made a move.`, { thinking: false, avatar, difficulty });
});
