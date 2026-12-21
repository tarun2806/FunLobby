import { $ } from './core/dom.js';
import { stopConfetti } from './core/confetti.js';
import { createGameLifecycleManager } from './core/game-lifecycle.js';
import { State, saveGameSession, restoreSavedSession, resetState } from './state/store.js';
import { recordGamePlayed, recordRoomHosted, recordMatchOutcome } from './state/session-stats.js';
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
  disposePool3D,
} from '../games/eight-ball-pool/eight-ball-pool.ui.js';

const gameLifecycle = createGameLifecycleManager();

gameLifecycle.register('tic-tac-toe', {
  viewId: 'ttt-view',
  activate(payload, { isRestart } = {}) {
    showTttView(true);
    renderTttFull(payload, { isRestart });
  },
  update(payload, eventType) {
    if (eventType === 'game-over') renderTttGameOver(payload);
    else renderTttUpdate(payload);
  },
  setFeedback(message, { isError = false, reason = 'info' } = {}) {
    if (reason === 'move-error') {
      renderTttBoard();
      updateTttTurnUI();
    }
    setTttFeedback(message, isError);
  },
  deactivate() {
    showTttView(false);
  },
  dispose() {
    showTttView(false);
    resetTttControls();
  },
});

gameLifecycle.register('uno', {
  viewId: 'uno-view',
  activate(_payload, { isRestart } = {}) {
    showUnoView(true);
    if (isRestart) stopConfetti();
    renderUno();
  },
  update() {
    renderUno();
  },
  setFeedback(message, { reason = 'info' } = {}) {
    setUnoError(message);
    if (reason === 'move-error') renderUno();
  },
  deactivate() {
    hideUnoResult();
    showUnoView(false);
  },
  dispose() {
    hideUnoResult();
    showUnoView(false);
  },
});

gameLifecycle.register('connect-4', {
  viewId: 'c4-view',
  activate(payload, { isRestart } = {}) {
    showC4View(true);
    renderC4Full(payload, { isRestart });
  },
  update(payload, eventType) {
    if (eventType === 'game-over') renderC4GameOver(payload);
    else renderC4Update(payload);
  },
  setFeedback(message, { isError = false, reason = 'info' } = {}) {
    if (reason === 'move-error') renderC4Board();
    setC4Feedback(message, isError);
  },
  deactivate() {
    hideC4Result();
    showC4View(false);
  },
  dispose() {
    hideC4Result();
    showC4View(false);
    resetC4Controls();
  },
});

gameLifecycle.register('word-duel', {
  viewId: 'wd-view',
  activate(_payload, { isRestart } = {}) {
    showWdView(true);
    if (isRestart) stopConfetti();
    renderWd();
  },
  update() {
    renderWd();
  },
  setFeedback(message, { isError = false } = {}) {
    setWdFeedback(message, isError);
  },
  deactivate() {
    hideWdResult();
    showWdView(false);
  },
  dispose() {
    hideWdResult();
    showWdView(false);
  },
});

gameLifecycle.register('speed-chess', {
  viewId: 'sc-view',
  activate(_payload, { isRestart } = {}) {
    showScView(true);
    if (isRestart) stopConfetti();
    renderSc();
  },
  update() {
    renderSc();
  },
  setFeedback(message, { isError = false } = {}) {
    setScFeedback(message, isError);
  },
  deactivate() {
    hideScResult();
    showScView(false);
  },
  dispose() {
    hideScResult();
    showScView(false);
  },
});

gameLifecycle.register('quiz-battle', {
  viewId: 'qb-view',
  activate(_payload, { isRestart } = {}) {
    showQbView(true);
    if (isRestart) stopConfetti();
    renderQb();
  },
  update() {
    renderQb();
  },
  setFeedback(message, { isError = false } = {}) {
    setQbFeedback(message, isError);
  },
  deactivate() {
    showQbView(false);
  },
  dispose() {
    showQbView(false);
  },
});

gameLifecycle.register('ludo', {
  viewId: 'ludo-view',
  activate(_payload, { isRestart } = {}) {
    showLudoView(true);
    if (isRestart) stopConfetti();
    renderLudo();
  },
  update() {
    renderLudo();
  },
  setFeedback(message, { isError = false } = {}) {
    setLudoFeedback(message, isError);
  },
  deactivate() {
    showLudoView(false);
  },
  dispose() {
    showLudoView(false);
  },
});

gameLifecycle.register('draw-guess', {
  viewId: 'dg-view',
  activate(_payload, { isRestart } = {}) {
    showDgView(true);
    if (isRestart) stopConfetti();
    renderDg();
  },
  update() {
    renderDg();
  },
  setFeedback(message, { isError = false } = {}) {
    setDgFeedback(message, isError);
  },
  deactivate() {
    showDgView(false);
  },
  dispose() {
    showDgView(false);
  },
});

gameLifecycle.register('werewolf', {
  viewId: 'ww-view',
  activate(_payload, { isRestart } = {}) {
    showWwView(true);
    if (isRestart) stopConfetti();
    renderWw();
  },
  update() {
    renderWw();
  },
  setFeedback(message, { isError = false } = {}) {
    setWwFeedback(message, isError);
  },
  deactivate() {
    showWwView(false);
  },
  dispose() {
    showWwView(false);
  },
});

gameLifecycle.register('battleship', {
  viewId: 'bs-view',
  activate(_payload, { isRestart } = {}) {
    showBsView(true);
    if (isRestart) stopConfetti();
    renderBs();
  },
  update() {
    renderBs();
  },
  setFeedback(message, { isError = false } = {}) {
    setBsFeedback(message, isError);
  },
  deactivate() {
    showBsView(false);
  },
  dispose() {
    showBsView(false);
  },
});

gameLifecycle.register('checkers', {
  viewId: 'ck-view',
  activate(_payload, { isRestart } = {}) {
    showCkView(true);
    if (isRestart) stopConfetti();
    renderCk();
  },
  update() {
    renderCk();
  },
  setFeedback(message, { isError = false } = {}) {
    setCkFeedback(message, isError);
  },
  deactivate() {
    showCkView(false);
  },
  dispose() {
    showCkView(false);
  },
});

gameLifecycle.register('eight-ball-pool', {
  viewId: 'pool-view',
  activate(_payload, { isRestart } = {}) {
    showPoolView(true);
    if (isRestart) stopConfetti();
    renderPool(State.gameState);
    syncPoolRestartOverlay(State.gameState, State.iAskedRestart ? [State.playerId] : []);
  },
  update(_payload, eventType) {
    renderPool(State.gameState);
    if (eventType === 'game-over') syncPoolRestartOverlay(State.gameState, []);
  },
  setFeedback(message, { isError = false } = {}) {
    setPoolFeedback(message, isError);
  },
  deactivate() {
    showPoolView(false);
  },
  dispose() {
    showPoolView(false);
    disposePool3D();
  },
});

const screens = {
  home: $('home-screen'),
  lobby: $('lobby-screen'),
  game: $('game-screen'),
};
const topbarBrand = $('topbar-brand');

function showScreen(name) {
  const changed = State.activeScreen !== name;
  State.activeScreen = name;
  if (name !== 'game') {
    gameLifecycle.deactivateAll();
  }
  if (changed && typeof window.scrollTo === 'function') {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  if (topbarBrand) {
    const showBrand = name !== 'home';
    topbarBrand.classList.toggle('visible', showBrand);
    topbarBrand.setAttribute('aria-hidden', showBrand ? 'false' : 'true');
  }
  Object.entries(screens).forEach(([key, el]) => {
    const isActive = key === name;
    el.classList.toggle('active', isActive);
    if (isActive) {
      el.removeAttribute('inert');
      el.removeAttribute('aria-hidden');
    } else {
      if (document.activeElement && el.contains(document.activeElement)) {
        document.activeElement.blur();
      }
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
  State.gameConfig = payload.gameConfig && typeof payload.gameConfig === 'object' ? payload.gameConfig : {};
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
    renderLobby();
    showScreen('lobby');
    syncBotStatusBanner();
    return;
  }

  const activation = gameLifecycle.activateGame(State.gameId || 'tic-tac-toe', payload, { isRestart });
  if (!activation.ok) {
    stopConfetti();
    if (State.roomCode) {
      renderLobby();
      showScreen('lobby');
      syncBotStatusBanner();
    } else {
      handleSessionLost(activation.error || 'Unsupported game.');
    }
    return;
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
  gameLifecycle.disposeAll();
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
  gameLifecycle.disposeAll();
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

let pendingReturnToLobby = false;

async function returnToLobby(triggerBtn = null) {
  if (!State.roomCode || !State.isHost) return;
  if (!socket.connected) {
    pendingReturnToLobby = true;
    gameLifecycle.notifyFeedback(State.gameId, 'Reconnecting — returning to lobby…', {
      isError: false,
      reason: 'return-to-lobby-queued',
    });
    return;
  }
  pendingReturnToLobby = false;
  if (triggerBtn) triggerBtn.disabled = true;
  const res = await emitWithAck('return-to-lobby', {});
  if (triggerBtn) triggerBtn.disabled = false;
  if (!res?.ok) {
    gameLifecycle.notifyFeedback(State.gameId, res?.message || 'Could not return to lobby.', {
      isError: true,
      reason: 'return-to-lobby-error',
    });
  }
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
      pendingReturnToLobby = false;
      handleSessionLost(res.message || 'Room is no longer available.');
    } else if (pendingReturnToLobby && State.isHost && State.roomCode) {
      pendingReturnToLobby = false;
      await returnToLobby();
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
  if (State.activeScreen === 'game' && State.gameId) {
    gameLifecycle.notifyFeedback(State.gameId, 'Connection lost — attempting to reconnect…', {
      isError: true,
      reason: 'disconnect',
    });
  } else if (State.activeScreen === 'lobby') {
    const lobbyErr = $('lobby-error');
    if (lobbyErr) lobbyErr.textContent = 'Connection lost — attempting to reconnect…';
  }
});

socket.io.on('reconnect_attempt', () => {
  setConnectionStatus('reconnecting', 'Reconnecting…');
});

// ── Room & Lobby Events ─────────────────────────
socket.on('room-created', (payload) => {
  recordRoomHosted();
  applySnapshot(payload);
  focusLobbyCopy();
});

socket.on('room-joined', (payload) => applySnapshot(payload));
socket.on('room-updated', (payload) => applySnapshot(payload));
socket.on('ready-check-requested', () => {
  renderLobby();
});
socket.on('game-started', (payload) => {
  recordGamePlayed(payload?.gameId);
  applySnapshot(payload);
});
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
  if (State.activeScreen !== 'game') return;
  if (payload.gameId && payload.gameId !== State.gameId) return;
  State.version = Number.isInteger(payload.version) ? payload.version : State.version;

  const activeGameId = State.gameId || 'tic-tac-toe';
  if (activeGameId === 'tic-tac-toe' || activeGameId === 'connect-4') {
    State.board = payload.board;
    State.currentTurn = payload.currentTurn;
    if (payload.scores) {
      State.scores = { my: payload.scores.my ?? 0, opp: payload.scores.opp ?? 0, draw: payload.scores.draw ?? 0 };
    }
  } else {
    State.gameState = payload.gameState || State.gameState;
  }

  gameLifecycle.updateActiveGame(activeGameId, payload, 'game-update');
});

socket.on('game-over', (payload) => {
  State.status = 'FINISHED';
  State.pendingMove = false;
  State.iAskedRestart = false;
  State.restartPending = false;
  State.restartRequestedBy = '';
  if (State.activeScreen !== 'game') return;
  if (payload.gameId && payload.gameId !== State.gameId) return;
  State.version = Number.isInteger(payload.version) ? payload.version : State.version;

  const activeGameId = State.gameId || 'tic-tac-toe';
  if (activeGameId === 'tic-tac-toe' || activeGameId === 'connect-4') {
    State.board = payload.board;
    State.winCells = payload.winCells || [];
    if (payload.scores) {
      State.scores = { my: payload.scores.my ?? 0, opp: payload.scores.opp ?? 0, draw: payload.scores.draw ?? 0 };
    }
  } else {
    State.gameState = payload.gameState || State.gameState;
  }

  gameLifecycle.updateActiveGame(activeGameId, payload, 'game-over');
  const won = Boolean(
    (payload.winnerPlayerId && payload.winnerPlayerId === State.playerId) ||
    (payload.gameState?.winnerPlayerId && payload.gameState.winnerPlayerId === State.playerId) ||
    (payload.winner && payload.winner === State.myMark)
  );
  recordMatchOutcome({ gameId: activeGameId, won });
});

socket.on('move-error', ({ message }) => {
  State.pendingMove = false;
  const fallback = State.gameId === 'uno' ? 'Invalid action.' : 'Invalid move.';
  gameLifecycle.notifyFeedback(State.gameId || 'tic-tac-toe', message || fallback, {
    isError: true,
    reason: 'move-error',
  });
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
  gameLifecycle.notifyFeedback(State.gameId || 'tic-tac-toe', message, {
    isError: true,
    reason: 'restart-error',
  });
});

// ── Disconnect / Leave / Closed ─────────────────
socket.on('opponent-disconnected', ({ name, gracePeriodMs } = {}) => {
  State.opponentConnected = false;
  const seconds = Math.max(1, Math.round((gracePeriodMs || 60000) / 1000));
  const msg = `${name || 'Opponent'} disconnected — waiting up to ${seconds}s for reconnection…`;
  gameLifecycle.notifyFeedback(State.gameId || 'tic-tac-toe', msg, {
    isError: false,
    reason: 'opponent-disconnected',
  });
});

socket.on('opponent-reconnected', ({ state }) => {
  State.opponentConnected = true;
  if (state) applySnapshot(state);
});

socket.on('room-closed', ({ reason, message } = {}) => {
  leaveVoice({ silent: true });
  const fallback = reason === 'expired'
    ? 'Waiting room expired due to inactivity.'
    : 'This room has been closed.';
  const msg = message || fallback;
  if (State.activeScreen === 'lobby' || State.activeScreen === 'home') {
    handleSessionLost(msg);
    return;
  }
  const title = reason === 'opponent_left' ? 'Opponent Left' : 'Room Closed';
  const closedGameId = State.gameId;
  resetState();
  if (closedGameId === 'uno') showUnoClosedOverlay(title, msg);
  else if (closedGameId === 'connect-4') showC4ClosedOverlay(title, msg);
  else if (closedGameId === 'word-duel') showWdClosedOverlay(title, msg);
  else if (closedGameId === 'speed-chess') showScClosedOverlay(title, msg);
  else if (closedGameId === 'quiz-battle') showQbClosedOverlay(title, msg);
  else if (closedGameId === 'ludo') showLudoClosedOverlay(title, msg);
  else if (closedGameId === 'draw-guess') showDgClosedOverlay(title, msg);
  else if (closedGameId === 'werewolf') showWwClosedOverlay(title, msg);
  else if (closedGameId === 'battleship') showBsClosedOverlay(title, msg);
  else if (closedGameId === 'checkers') showCkClosedOverlay(title, msg);
  else if (closedGameId === 'eight-ball-pool') showPoolClosedOverlay(msg);
  else showTttClosedOverlay(title, msg);
});

socket.on('bot-thinking', ({ botName, avatar, difficulty } = {}) => {
  syncBotStatusBanner(`${botName || 'AI Opponent'} is thinking…`, { thinking: true, avatar, difficulty });
});

socket.on('bot-action', ({ botName, avatar, difficulty, actionText } = {}) => {
  syncBotStatusBanner(actionText || `${botName || 'AI Opponent'} made a move.`, { thinking: false, avatar, difficulty });
});
