import { State } from '../../scripts/state/store.js';
import { emitWithAck } from '../../scripts/services/socket.service.js';
import { launchConfetti, stopConfetti } from '../../scripts/core/confetti.js';
import { $ } from '../../scripts/core/dom.js';

const bsView = $('bs-view');
const bsStage3d = $('bs-3d-stage');
const bsPhaseBadge = $('bs-phase-badge');
const bsTimer = $('bs-timer');
const bsEnemyGrid = $('bs-enemy-grid');
const bsFriendlyGrid = $('bs-friendly-grid');
const bsEnemyCard = $('bs-enemy-card');
const bsFriendlyCard = $('bs-friendly-card');
const bsFleetDock = $('bs-fleet-dock');
const bsPlacementControls = $('bs-placement-controls');
const bsRotateBtn = $('bs-rotate-btn');
const bsRandomizeBtn = $('bs-randomize-btn');
const bsLockFleetBtn = $('bs-lock-fleet-btn');
const bsBattleLog = $('bs-battle-log');
const bsFeedback = $('bs-feedback');
const bsRoomBadge = $('bs-room-badge');
const bsReturnLobbyBtn = $('bs-return-lobby-btn');
const bsLeaveGameBtn = $('bs-leave-game-btn');

const bsResultOverlay = $('bs-result-overlay');
const bsResultEmoji = $('bs-result-emoji');
const bsResultTitle = $('bs-result-title');
const bsResultSubtitle = $('bs-result-subtitle');
const bsRestartActions = $('bs-restart-actions');
const bsPlayAgainBtn = $('bs-play-again-btn');
const bsResultLobbyBtn = $('bs-result-lobby-btn');
const bsDeclineRestartBtn = $('bs-decline-restart-btn');
const bsRestartWaiting = $('bs-restart-waiting');
const bsCancelRestartBtn = $('bs-cancel-restart-btn');
const bsDisconnectActions = $('bs-disconnect-actions');
const bsLeaveBtn = $('bs-leave-btn');
const bsLeaveBtnDisc = $('bs-leave-btn-disc');

const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
const FLEET_SPEC = [
  { id: 'CARRIER', name: 'Carrier', size: 5 },
  { id: 'BATTLESHIP', name: 'Battleship', size: 4 },
  { id: 'CRUISER', name: 'Cruiser', size: 3 },
  { id: 'SUBMARINE', name: 'Submarine', size: 3 },
  { id: 'DESTROYER', name: 'Destroyer', size: 2 },
];

let draftShips = [];
let selectedShipId = 'CARRIER';
let orientation = 'H';
let hoverCoord = null;
let bsTimerInterval = null;
let lastWinVersion = -1;

let bsListenersAttached = false;

const handleBsKeydown = (e) => {
  if (bsView && !bsView.classList.contains('hidden') && (e.key === 'r' || e.key === 'R')) {
    orientation = orientation === 'H' ? 'V' : 'H';
    renderBs();
  }
};

function attachBsWindowListeners() {
  if (bsListenersAttached) return;
  window.addEventListener('keydown', handleBsKeydown);
  bsListenersAttached = true;
}

function detachBsWindowListeners() {
  if (!bsListenersAttached) return;
  window.removeEventListener('keydown', handleBsKeydown);
  bsListenersAttached = false;
}

export function showBsView(visible) {
  if (!bsView) return;
  bsView.classList.toggle('hidden', !visible);
  if (visible) {
    attachBsWindowListeners();
  } else {
    detachBsWindowListeners();
    hoverCoord = null;
    lastWinVersion = -1;
    stopConfetti();
    if (bsTimerInterval) {
      clearInterval(bsTimerInterval);
      bsTimerInterval = null;
    }
  }
}

function formatBsError(res, fallback = 'Action failed.') {
  if (!res) return fallback;
  if (typeof res.message === 'string' && res.message) return res.message;
  if (typeof res.error === 'string' && res.error) return res.error;
  if (typeof res.error?.message === 'string' && res.error.message) return res.error.message;
  return fallback;
}

export function setBsFeedback(message, isError = false) {
  if (!bsFeedback) return;
  bsFeedback.textContent = message || '';
  bsFeedback.classList.toggle('error', Boolean(isError));
}

function hasOccupiedOrTouch(occupied, x, y, noTouchRule) {
  if (!noTouchRule) return occupied.has(`${x},${y}`);
  for (let dx = -1; dx <= 1; dx += 1) {
    for (let dy = -1; dy <= 1; dy += 1) {
      if (occupied.has(`${x + dx},${y + dy}`)) return true;
    }
  }
  return false;
}

function generateRandomDraft(noTouchRule = Boolean(State.gameState?.noTouchRule)) {
  const occupied = new Set();
  const ships = [];
  for (const spec of FLEET_SPEC) {
    let placed = false;
    for (let attempt = 0; attempt < 250 && !placed; attempt += 1) {
      const horiz = Math.random() < 0.5;
      const sx = Math.floor(Math.random() * (horiz ? 10 - spec.size + 1 : 10));
      const sy = Math.floor(Math.random() * (horiz ? 10 : 10 - spec.size + 1));
      const coords = [];
      let ok = true;
      for (let i = 0; i < spec.size; i += 1) {
        const x = horiz ? sx + i : sx;
        const y = horiz ? sy : sy + i;
        if (hasOccupiedOrTouch(occupied, x, y, noTouchRule)) {
          ok = false;
          break;
        }
        coords.push({ x, y });
      }
      if (ok) {
        coords.forEach(c => occupied.add(`${c.x},${c.y}`));
        ships.push({ id: spec.id, name: spec.name, size: spec.size, coordinates: coords });
        placed = true;
      }
    }
  }
  return ships;
}

function computeGhostPreview(noTouchRule = Boolean(State.gameState?.noTouchRule)) {
  if (!hoverCoord || !selectedShipId) return null;
  const spec = FLEET_SPEC.find(s => s.id === selectedShipId);
  if (!spec) return null;
  const coords = [];
  let valid = true;
  const occupied = new Set();
  draftShips.filter(s => s.id !== selectedShipId).forEach((s) => {
    s.coordinates.forEach(c => occupied.add(`${c.x},${c.y}`));
  });
  for (let i = 0; i < spec.size; i += 1) {
    const x = orientation === 'H' ? hoverCoord.x + i : hoverCoord.x;
    const y = orientation === 'H' ? hoverCoord.y : hoverCoord.y + i;
    if (x < 0 || x >= 10 || y < 0 || y >= 10 || hasOccupiedOrTouch(occupied, x, y, noTouchRule)) {
      valid = false;
    }
    coords.push({ x, y });
  }
  return { coords, isValid: valid };
}

function updatePlacementGhostOverlay() {
  if (!bsFriendlyGrid) return;
  const ghost = computeGhostPreview();
  const ghostMap = new Map();
  if (ghost) {
    ghost.coords.forEach(c => ghostMap.set(`${c.x},${c.y}`, ghost.isValid));
  }
  bsFriendlyGrid.querySelectorAll('.bs-cell').forEach((cell) => {
    const k = `${cell.dataset.x},${cell.dataset.y}`;
    cell.classList.remove('ghost-valid', 'ghost-invalid');
    if (ghostMap.has(k)) {
      cell.classList.add(ghostMap.get(k) ? 'ghost-valid' : 'ghost-invalid');
    }
  });
}

function placeDraftShip(x, y) {
  const ghost = computeGhostPreview();
  if (!ghost || !ghost.isValid) {
    setBsFeedback('Invalid ship placement (out of bounds or overlapping).', true);
    return;
  }
  setBsFeedback('');
  const spec = FLEET_SPEC.find(s => s.id === selectedShipId);
  draftShips = draftShips.filter(s => s.id !== selectedShipId);
  draftShips.push({ id: spec.id, name: spec.name, size: spec.size, coordinates: ghost.coords });
  const nextUnplaced = FLEET_SPEC.find(s => !draftShips.some(d => d.id === s.id));
  selectedShipId = nextUnplaced ? nextUnplaced.id : null;
  renderBs();
}

function startCountdown(gs) {
  if (bsTimerInterval) {
    clearInterval(bsTimerInterval);
    bsTimerInterval = null;
  }
  if (gs.phase !== 'COMBAT') {
    if (bsTimer) bsTimer.textContent = '--:--';
    return;
  }
  const endsAt = Date.now() + (gs.timeLeftMs || 0);
  const tick = () => {
    const rem = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
    if (bsTimer) bsTimer.textContent = `00:${String(rem).padStart(2, '0')}`;
    if (rem <= 0 && bsTimerInterval) {
      clearInterval(bsTimerInterval);
      bsTimerInterval = null;
    }
  };
  tick();
  bsTimerInterval = setInterval(tick, 250);
}

function buildGrid(container, { isEnemy, interactive, ships, shots, ghostPreview, onCellClick, onCellHover }) {
  if (!container) return;
  container.innerHTML = '';

  const shotMap = new Map();
  (shots || []).forEach(s => shotMap.set(`${s.x},${s.y}`, s));

  const sunkCoords = new Set();
  const shipCoords = new Set();
  (ships || []).forEach((s) => {
    (s.coordinates || []).forEach((c) => {
      const k = `${c.x},${c.y}`;
      shipCoords.add(k);
      if (s.isSunk) sunkCoords.add(k);
    });
  });

  const ghostMap = new Map();
  if (ghostPreview) {
    ghostPreview.coords.forEach(c => ghostMap.set(`${c.x},${c.y}`, ghostPreview.isValid));
  }

  // Origin
  const origin = document.createElement('div');
  origin.className = 'bs-coord';
  origin.textContent = '⌖';
  container.appendChild(origin);

  // Columns A-J
  COLS.forEach((col) => {
    const el = document.createElement('div');
    el.className = 'bs-coord';
    el.textContent = col;
    container.appendChild(el);
  });

  // Rows 1-10
  for (let y = 0; y < 10; y += 1) {
    const rEl = document.createElement('div');
    rEl.className = 'bs-coord';
    rEl.textContent = String(y + 1);
    container.appendChild(rEl);

    for (let x = 0; x < 10; x += 1) {
      const key = `${x},${y}`;
      const shot = shotMap.get(key);
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'bs-cell';
      cell.dataset.x = String(x);
      cell.dataset.y = String(y);
      let stateDesc = 'open water';
      if (sunkCoords.has(key)) {
        cell.classList.add('cell-sunk');
        stateDesc = 'sunk ship';
      } else if (shot?.result === 'HIT' || shot?.result === 'SUNK') {
        cell.classList.add('cell-hit');
        stateDesc = 'hit';
      } else if (shot?.result === 'MISS') {
        cell.classList.add('cell-miss');
        stateDesc = 'miss';
      } else if (shipCoords.has(key)) {
        cell.classList.add('cell-ship');
        stateDesc = 'your ship';
      }
      cell.setAttribute('aria-label', `${COLS[x]}${y + 1}, ${stateDesc}`);

      if (ghostMap.has(key)) {
        cell.classList.add(ghostMap.get(key) ? 'ghost-valid' : 'ghost-invalid');
      }

      const canClick = interactive && (!isEnemy || !shot);
      cell.disabled = !canClick;
      if (canClick) {
        cell.classList.add('interactive');
        cell.addEventListener('click', () => onCellClick(x, y));
        if (onCellHover) {
          cell.addEventListener('mouseenter', () => onCellHover(x, y));
        }
      }
      container.appendChild(cell);
    }
  }
}

export function renderBs() {
  const gs = State.gameState;
  if (!gs || !bsView) return;

  if (bsRoomBadge) bsRoomBadge.textContent = State.roomCode || '------';
  if (bsReturnLobbyBtn) bsReturnLobbyBtn.classList.toggle('hidden', !State.isHost);

  const me = gs.players.find(p => p.isYou) || gs.players[0];
  const opp = gs.players.find(p => !p.isYou) || gs.players[1];
  const isMyTurn = gs.phase === 'COMBAT' && gs.currentPlayerId === me.playerId;

  if (gs.phase === 'PLACEMENT' && draftShips.length === 0 && !me.isReady) {
    draftShips = generateRandomDraft();
    selectedShipId = null;
  }

  if (bsPhaseBadge) {
    bsPhaseBadge.classList.toggle('your-turn', isMyTurn);
    bsPhaseBadge.textContent = gs.phase === 'PLACEMENT'
      ? (me.isReady ? 'WAITING FOR ENEMY FLEET' : 'DEPLOY SECRET FLEET')
      : gs.phase === 'GAME_OVER'
        ? 'ENGAGEMENT COMPLETE'
        : isMyTurn ? 'YOUR TURN — FIRE!' : 'INCOMING — ENEMY TURN';
  }

  startCountdown(gs);

  const placementActive = gs.phase === 'PLACEMENT' && !me.isReady;
  if (bsEnemyCard) bsEnemyCard.classList.toggle('active-target', isMyTurn);
  if (bsFriendlyCard) {
    bsFriendlyCard.classList.toggle('active-target', placementActive);
    bsFriendlyCard.classList.toggle('bs-placement-focus', placementActive);
  }

  const enemyAfloat = Math.max(0, 5 - (opp.ships || []).filter(s => s.isSunk).length);
  const enemyPill = bsEnemyCard?.querySelector('.badge-pill');
  if (enemyPill) {
    enemyPill.textContent = gs.phase === 'PLACEMENT' ? 'Enemy Waters' : `${enemyAfloat} / 5 Afloat`;
  }

  buildGrid(bsEnemyGrid, {
    isEnemy: true,
    interactive: isMyTurn,
    ships: opp.ships,
    shots: me.shotsFired,
    onCellClick: async (x, y) => {
      const res = await emitWithAck('make-move', { type: 'fire', x, y });
      if (!res?.ok) setBsFeedback(formatBsError(res, 'Shot rejected.'), true);
      else setBsFeedback('');
    },
  });

  buildGrid(bsFriendlyGrid, {
    isEnemy: false,
    interactive: placementActive,
    ships: placementActive ? draftShips : me.ships,
    shots: me.shotsReceived,
    ghostPreview: placementActive ? computeGhostPreview() : null,
    onCellClick: (x, y) => placeDraftShip(x, y),
    onCellHover: (x, y) => {
      if (hoverCoord?.x !== x || hoverCoord?.y !== y) {
        hoverCoord = { x, y };
        updatePlacementGhostOverlay();
      }
    },
  });

  if (bsPlacementControls) bsPlacementControls.classList.toggle('hidden', !placementActive);
  if (bsRotateBtn) bsRotateBtn.textContent = `Rotate (${orientation === 'H' ? 'H' : 'V'}) [R]`;
  if (bsLockFleetBtn) bsLockFleetBtn.disabled = draftShips.length !== 5;

  // Fleet status dock (Enemy fleet in combat, Draft fleet in placement)
  if (bsFleetDock) {
    bsFleetDock.innerHTML = '';
    const sourceShips = placementActive ? draftShips : opp.ships;
    FLEET_SPEC.forEach((spec) => {
      const rec = (sourceShips || []).find(s => s.id === spec.id);
      const isSunk = Boolean(rec?.isSunk);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `bs-ship-btn${selectedShipId === spec.id && placementActive ? ' selected' : ''}${isSunk ? ' sunk' : ''}`;
      btn.disabled = !placementActive;
      const label = document.createElement('span');
      label.textContent = `${spec.name}${placementActive && rec ? ' ✓' : ''}`;
      const pips = document.createElement('div');
      pips.className = 'bs-pips';
      for (let i = 0; i < spec.size; i += 1) {
        const pip = document.createElement('span');
        pip.className = `bs-pip${isSunk ? ' sunk' : rec ? ' placed' : ''}`;
        pips.appendChild(pip);
      }
      btn.append(label, pips);
      btn.addEventListener('click', () => {
        if (!placementActive) return;
        selectedShipId = spec.id;
        renderBs();
      });
      bsFleetDock.appendChild(btn);
    });
  }

  if (bsBattleLog) {
    bsBattleLog.innerHTML = '';
    (gs.battleLog || []).forEach((line) => {
      const div = document.createElement('div');
      div.textContent = line;
      bsBattleLog.appendChild(div);
    });
    bsBattleLog.scrollTop = bsBattleLog.scrollHeight;
  }

  // Result overlay
  if (gs.status === 'finished' || gs.phase === 'GAME_OVER') {
    const won = gs.winnerPlayerId === me.playerId;
    if (bsResultEmoji) bsResultEmoji.textContent = won ? '⚓' : '💥';
    if (bsResultTitle) bsResultTitle.textContent = won ? 'Victory at Sea!' : `${gs.winnerName || 'Enemy'} Wins!`;
    if (bsResultSubtitle) bsResultSubtitle.textContent = 'All 5 enemy warships destroyed.';
    if (bsResultOverlay) bsResultOverlay.classList.remove('hidden');
    if (won && lastWinVersion !== gs.version) {
      lastWinVersion = gs.version;
      launchConfetti();
    }
    syncBsRestartOverlay();
  } else if (bsResultOverlay) {
    bsResultOverlay.classList.add('hidden');
  }
}

export function syncBsRestartOverlay(customMsg) {
  if (!bsRestartActions || !bsRestartWaiting || !bsDisconnectActions) return;
  bsDisconnectActions.classList.add('hidden');
  if (State.iAskedRestart) {
    bsRestartActions.classList.add('hidden');
    bsRestartWaiting.classList.remove('hidden');
    return;
  }
  bsRestartWaiting.classList.add('hidden');
  bsRestartActions.classList.remove('hidden');
  if (bsResultLobbyBtn) bsResultLobbyBtn.classList.toggle('hidden', !State.isHost);
  if (bsDeclineRestartBtn) bsDeclineRestartBtn.classList.toggle('hidden', !State.restartPending);
  if (customMsg && bsResultSubtitle) bsResultSubtitle.textContent = customMsg;
}

export function showBsClosedOverlay(title, msg) {
  if (!bsResultOverlay) return;
  if (bsResultEmoji) bsResultEmoji.textContent = '🚪';
  if (bsResultTitle) bsResultTitle.textContent = title || 'Room Closed';
  if (bsResultSubtitle) bsResultSubtitle.textContent = msg || 'Opponent left the match.';
  if (bsRestartActions) bsRestartActions.classList.add('hidden');
  if (bsRestartWaiting) bsRestartWaiting.classList.add('hidden');
  if (bsDisconnectActions) bsDisconnectActions.classList.remove('hidden');
  bsResultOverlay.classList.remove('hidden');
}

export function initBsUI({ onLeave, onReturnToLobby }) {
  bsRotateBtn?.addEventListener('click', () => {
    orientation = orientation === 'H' ? 'V' : 'H';
    renderBs();
  });

  bsRandomizeBtn?.addEventListener('click', () => {
    draftShips = generateRandomDraft();
    selectedShipId = null;
    setBsFeedback('');
    renderBs();
  });

  bsLockFleetBtn?.addEventListener('click', async () => {
    const res = await emitWithAck('make-move', { type: 'place-fleet', ships: draftShips });
    if (!res?.ok) setBsFeedback(formatBsError(res, 'Invalid fleet.'), true);
    else setBsFeedback('');
  });

  bsPlayAgainBtn?.addEventListener('click', async () => {
    draftShips = [];
    State.iAskedRestart = true;
    syncBsRestartOverlay();
    await emitWithAck('request-rematch', {});
  });
  bsCancelRestartBtn?.addEventListener('click', async () => {
    State.iAskedRestart = false;
    syncBsRestartOverlay();
    await emitWithAck('cancel-restart', {});
  });
  bsDeclineRestartBtn?.addEventListener('click', async () => {
    await emitWithAck('reject-restart', {});
  });
  bsReturnLobbyBtn?.addEventListener('click', () => {
    draftShips = [];
    onReturnToLobby();
  });
  bsResultLobbyBtn?.addEventListener('click', () => {
    draftShips = [];
    onReturnToLobby();
  });
  bsLeaveGameBtn?.addEventListener('click', () => { draftShips = []; stopConfetti(); onLeave(); });
  bsLeaveBtn?.addEventListener('click', () => { draftShips = []; stopConfetti(); onLeave(); });
  bsLeaveBtnDisc?.addEventListener('click', () => { draftShips = []; stopConfetti(); onLeave(); });
}
