import { State } from '../../scripts/state/store.js';
import { emitWithAck } from '../../scripts/services/socket.service.js';
import { launchConfetti, stopConfetti } from '../../scripts/core/confetti.js';
import { $ } from '../../scripts/core/dom.js';

const wwView = $('ww-view');
const wwBanner = $('ww-banner');
const wwPhaseTitle = $('ww-phase-title');
const wwAliveMeta = $('ww-alive-meta');
const wwTimer = $('ww-timer');
const wwPlayersGrid = $('ww-players-grid');
const wwRoleCard = $('ww-role-card');
const wwRoleText = $('ww-role-text');
const wwSeerBanner = $('ww-seer-banner');
const wwEventLog = $('ww-event-log');
const wwChatLog = $('ww-chat-log');
const wwChatForm = $('ww-chat-form');
const wwChatInput = $('ww-chat-input');
const wwChatSubmit = $('ww-chat-submit');
const wwTabChat = $('ww-tab-chat');
const wwTabEvents = $('ww-tab-events');
const wwChatPanel = $('ww-chat-panel');
const wwEventsPanel = $('ww-events-panel');
const wwActionPrompt = $('ww-action-prompt');
const wwActionButtons = $('ww-action-buttons');
const wwFeedback = $('ww-feedback');
const wwRoomBadge = $('ww-room-badge');
const wwReturnLobbyBtn = $('ww-return-lobby-btn');
const wwLeaveGameBtn = $('ww-leave-game-btn');

const wwResultOverlay = $('ww-result-overlay');
const wwResultEmoji = $('ww-result-emoji');
const wwResultTitle = $('ww-result-title');
const wwResultSubtitle = $('ww-result-subtitle');
const wwRestartActions = $('ww-restart-actions');
const wwPlayAgainBtn = $('ww-play-again-btn');
const wwResultLobbyBtn = $('ww-result-lobby-btn');
const wwDeclineRestartBtn = $('ww-decline-restart-btn');
const wwRestartWaiting = $('ww-restart-waiting');
const wwCancelRestartBtn = $('ww-cancel-restart-btn');
const wwDisconnectActions = $('ww-disconnect-actions');
const wwLeaveBtn = $('ww-leave-btn');
const wwLeaveBtnDisc = $('ww-leave-btn-disc');

let selectedTargetId = null;
let wwTimerInterval = null;
let lastPhase = null;
let lastWinVersion = -1;

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return String(name || 'P').slice(0, 2).toUpperCase();
}

function formatWwError(res, fallback = 'Action failed.') {
  if (!res) return fallback;
  if (typeof res.message === 'string' && res.message) return res.message;
  if (typeof res.error === 'string' && res.error) return res.error;
  if (typeof res.error?.message === 'string' && res.error.message) return res.error.message;
  return fallback;
}

export function showWwView(visible) {
  if (!wwView) return;
  wwView.classList.toggle('hidden', !visible);
  if (!visible) {
    selectedTargetId = null;
    if (wwTimerInterval) {
      clearInterval(wwTimerInterval);
      wwTimerInterval = null;
    }
  }
}

export function setWwFeedback(message, isError = false) {
  if (!wwFeedback) return;
  wwFeedback.textContent = message || '';
  wwFeedback.classList.toggle('error', Boolean(isError));
}

function startCountdown(gs) {
  if (wwTimerInterval) {
    clearInterval(wwTimerInterval);
    wwTimerInterval = null;
  }
  const endsAt = Date.now() + (gs.timeLeftMs || 0);
  const tick = () => {
    const rem = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
    const mins = String(Math.floor(rem / 60)).padStart(2, '0');
    const secs = String(rem % 60).padStart(2, '0');
    if (wwTimer) wwTimer.textContent = `${mins}:${secs}`;
    if (rem <= 0 && wwTimerInterval) {
      clearInterval(wwTimerInterval);
      wwTimerInterval = null;
    }
  };
  tick();
  wwTimerInterval = setInterval(tick, 250);
}

export function renderWw() {
  const gs = State.gameState;
  if (!gs || !wwView) return;

  if (lastPhase !== gs.phase) {
    lastPhase = gs.phase;
    selectedTargetId = null;
  }

  if (wwRoomBadge) wwRoomBadge.textContent = State.roomCode || '------';
  if (wwReturnLobbyBtn) wwReturnLobbyBtn.classList.toggle('hidden', !State.isHost);

  const aliveCount = gs.players.filter(p => p.isAlive).length;
  const phaseLabel = gs.phase === 'NIGHT'
    ? `Night ${gs.dayCount}`
    : gs.phase === 'DAY'
      ? `Day ${gs.dayCount} · Discussion`
      : gs.phase === 'VOTING'
        ? `Day ${gs.dayCount} · Village Vote`
        : `${gs.phase.replace('_', ' ')} · Day ${gs.dayCount}`;
  if (wwPhaseTitle) wwPhaseTitle.textContent = phaseLabel;
  if (wwAliveMeta) wwAliveMeta.textContent = `${aliveCount} / ${gs.players.length} Players Alive`;
  if (wwBanner) wwBanner.classList.toggle('day-mode', gs.phase === 'DAY' || gs.phase === 'VOTING');

  startCountdown(gs);

  if (wwSeerBanner) {
    if (gs.seerResult) {
      wwSeerBanner.classList.remove('hidden');
      wwSeerBanner.textContent = `🔮 Seer Vision: ${gs.seerResult.targetName} is ${gs.seerResult.isWerewolf ? 'A WEREWOLF!' : 'NOT a Werewolf.'}`;
    } else {
      wwSeerBanner.classList.add('hidden');
    }
  }

  // Players grid
  if (wwPlayersGrid) {
    wwPlayersGrid.innerHTML = '';
    gs.players.forEach((p) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `ww-player-card${!p.isAlive ? ' dead' : ''}${selectedTargetId === p.playerId ? ' selected' : ''}`;
      card.disabled = !p.isAlive || !gs.me?.isAlive;
      card.setAttribute('aria-pressed', selectedTargetId === p.playerId ? 'true' : 'false');
      if (p.voteCount > 0) {
        const pill = document.createElement('span');
        pill.className = 'ww-vote-pill';
        pill.textContent = `${p.voteCount} ${p.voteCount === 1 ? 'vote' : 'votes'}`;
        card.appendChild(pill);
      }
      const avatarEl = document.createElement('span');
      avatarEl.className = 'ww-player-avatar';
      avatarEl.setAttribute('aria-hidden', 'true');
      avatarEl.textContent = getInitials(p.name);

      const nameEl = document.createElement('div');
      nameEl.className = 'ww-player-name';
      nameEl.textContent = p.isYou ? `${p.name} (You)` : p.name;

      const metaRow = document.createElement('div');
      metaRow.className = 'ww-player-meta-row';
      const statusChip = document.createElement('span');
      statusChip.className = 'ww-status-chip';
      statusChip.textContent = p.isAlive ? 'Alive' : 'Eliminated';
      metaRow.appendChild(statusChip);

      if (p.isBot) {
        const botChip = document.createElement('span');
        botChip.className = 'ww-bot-chip';
        botChip.textContent = 'BOT';
        metaRow.appendChild(botChip);
      }

      const roleEl = document.createElement('div');
      roleEl.className = `ww-role-tag${p.role !== 'UNKNOWN' ? ` ${p.faction}` : ''}`;
      roleEl.textContent = p.role !== 'UNKNOWN' ? p.role : 'HIDDEN';
      card.append(avatarEl, nameEl, metaRow, roleEl);
      card.addEventListener('click', () => {
        if (!p.isAlive || !gs.me?.isAlive) return;
        selectedTargetId = selectedTargetId === p.playerId ? null : p.playerId;
        renderWw();
      });
      wwPlayersGrid.appendChild(card);
    });
  }

  // Chat availability by alive state and phase
  if (wwChatInput && wwChatSubmit) {
    const canChat = Boolean(gs.me?.isAlive) && (gs.phase !== 'NIGHT' || gs.me?.role === 'WEREWOLF') && gs.phase !== 'GAME_OVER';
    wwChatInput.disabled = !canChat;
    wwChatSubmit.disabled = !canChat;
    if (!gs.me?.isAlive) {
      wwChatInput.placeholder = 'Eliminated — spectating…';
    } else if (gs.phase === 'NIGHT' && gs.me?.role !== 'WEREWOLF') {
      wwChatInput.placeholder = 'Village sleeps during Night…';
    } else if (gs.phase === 'NIGHT' && gs.me?.role === 'WEREWOLF') {
      wwChatInput.placeholder = 'Wolf Pack private chat…';
    } else {
      wwChatInput.placeholder = 'Discuss with the village…';
    }
  }

  // Logs & chat
  if (wwEventLog) {
    wwEventLog.innerHTML = '';
    (gs.eventLog || []).forEach((msg) => {
      const div = document.createElement('div');
      div.textContent = `• ${msg}`;
      wwEventLog.appendChild(div);
    });
  }
  if (wwChatLog) {
    wwChatLog.innerHTML = '';
    (gs.chatLog || []).forEach((m) => {
      const div = document.createElement('div');
      if (m.isWolf) div.className = 'ww-wolf-msg';
      div.textContent = `${m.isWolf ? '[WOLF] ' : ''}${m.sender}: ${m.text}`;
      wwChatLog.appendChild(div);
    });
    wwChatLog.scrollTop = wwChatLog.scrollHeight;
  }

  // Action Drawer
  if (wwActionPrompt && wwActionButtons) {
    wwActionButtons.innerHTML = '';
    const me = gs.me;
    if (!me?.isAlive) {
      wwActionPrompt.textContent = 'You have been eliminated. Spectating...';
    } else if (gs.phase === 'HUNTER_SHOT') {
      if (gs.pendingHunterId === me.playerId) {
        wwActionPrompt.textContent = 'Select a player for your final Hunter shot!';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-primary';
        btn.textContent = 'Fire Shot';
        btn.disabled = !selectedTargetId;
        btn.addEventListener('click', async () => {
          await emitWithAck('make-move', { type: 'hunter-shot', targetId: selectedTargetId });
        });
        wwActionButtons.appendChild(btn);
      } else {
        wwActionPrompt.textContent = 'The Hunter is aiming their final shot...';
      }
    } else if (gs.phase === 'NIGHT') {
      if (['WEREWOLF', 'BODYGUARD', 'DOCTOR', 'SEER'].includes(me.role)) {
        wwActionPrompt.textContent = `Night (${me.role}): Select a target and confirm.`;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-primary';
        btn.textContent = 'Confirm Target';
        btn.disabled = !selectedTargetId;
        btn.addEventListener('click', async () => {
          const res = await emitWithAck('make-move', { type: 'night-action', targetId: selectedTargetId });
          if (!res?.ok) setWwFeedback(res?.error?.message || 'Action failed.', true);
          else wwActionPrompt.textContent = 'Action submitted. Waiting for dawn...';
        });
        wwActionButtons.appendChild(btn);
      } else if (me.role === 'WITCH') {
        wwActionPrompt.textContent = 'Witch: Use Life/Death potion or wait.';
        if (!me.roleState?.lifeUsed) {
          const saveBtn = document.createElement('button');
          saveBtn.type = 'button';
          saveBtn.className = 'btn btn-secondary';
          saveBtn.textContent = 'Use Life Potion';
          saveBtn.addEventListener('click', async () => {
            await emitWithAck('make-move', { type: 'night-action', action: 'SAVE' });
          });
          wwActionButtons.appendChild(saveBtn);
        }
        if (!me.roleState?.deathUsed) {
          const poisonBtn = document.createElement('button');
          poisonBtn.type = 'button';
          poisonBtn.className = 'btn btn-primary';
          poisonBtn.textContent = 'Poison Selected';
          poisonBtn.disabled = !selectedTargetId;
          poisonBtn.addEventListener('click', async () => {
            await emitWithAck('make-move', { type: 'night-action', action: 'POISON', targetId: selectedTargetId });
          });
          wwActionButtons.appendChild(poisonBtn);
        }
      } else {
        wwActionPrompt.textContent = 'Nighttime: You are asleep. Wait for dawn...';
      }
    } else if (gs.phase === 'DAY') {
      wwActionPrompt.textContent = 'Day Discussion: Debate who the Werewolves are.';
      if (State.isHost) {
        const voteNow = document.createElement('button');
        voteNow.type = 'button';
        voteNow.className = 'btn btn-primary';
        voteNow.textContent = 'Proceed to Vote';
        voteNow.addEventListener('click', async () => {
          await emitWithAck('make-move', { type: 'skip-day' });
        });
        wwActionButtons.appendChild(voteNow);
      }
    } else if (gs.phase === 'VOTING') {
      wwActionPrompt.textContent = 'Select a suspect to vote for execution, or Skip Vote.';
      const voteBtn = document.createElement('button');
      voteBtn.type = 'button';
      voteBtn.className = 'btn btn-primary';
      voteBtn.textContent = 'Cast Vote';
      voteBtn.disabled = !selectedTargetId;
      voteBtn.addEventListener('click', async () => {
        const res = await emitWithAck('make-move', { type: 'day-vote', targetId: selectedTargetId });
        if (!res?.ok) setWwFeedback(formatWwError(res, 'Vote failed.'), true);
      });
      const skipVoteBtn = document.createElement('button');
      skipVoteBtn.type = 'button';
      skipVoteBtn.className = 'btn btn-secondary';
      skipVoteBtn.textContent = 'Skip Vote';
      skipVoteBtn.addEventListener('click', async () => {
        const res = await emitWithAck('make-move', { type: 'day-vote', targetId: 'SKIP' });
        if (!res?.ok) setWwFeedback(formatWwError(res, 'Skip vote failed.'), true);
      });
      wwActionButtons.append(voteBtn, skipVoteBtn);
    }
  }

  // Game Over overlay
  if (gs.status === 'finished' || gs.phase === 'GAME_OVER') {
    if (wwResultEmoji) wwResultEmoji.textContent = gs.winningFaction === 'MAFIA' ? '🐺' : gs.winningFaction === 'NEUTRAL' ? '🃏' : '🏡';
    if (wwResultTitle) wwResultTitle.textContent = `${gs.winningFaction || 'TOWN'} Wins!`;
    if (wwResultSubtitle) wwResultSubtitle.textContent = gs.winnerName || 'Match Over.';
    if (wwResultOverlay) wwResultOverlay.classList.remove('hidden');
    if (lastWinVersion !== gs.version) {
      lastWinVersion = gs.version;
      launchConfetti();
    }
    syncWwRestartOverlay();
  } else if (wwResultOverlay) {
    wwResultOverlay.classList.add('hidden');
  }
}

export function syncWwRestartOverlay(customMsg) {
  if (!wwRestartActions || !wwRestartWaiting || !wwDisconnectActions) return;
  wwDisconnectActions.classList.add('hidden');
  if (State.iAskedRestart) {
    wwRestartActions.classList.add('hidden');
    wwRestartWaiting.classList.remove('hidden');
    return;
  }
  wwRestartWaiting.classList.add('hidden');
  wwRestartActions.classList.remove('hidden');
  if (wwResultLobbyBtn) wwResultLobbyBtn.classList.toggle('hidden', !State.isHost);
  if (wwDeclineRestartBtn) wwDeclineRestartBtn.classList.toggle('hidden', !State.restartPending);
  if (customMsg && wwResultSubtitle) wwResultSubtitle.textContent = customMsg;
}

export function showWwClosedOverlay(title, msg) {
  if (!wwResultOverlay) return;
  if (wwResultEmoji) wwResultEmoji.textContent = '🚪';
  if (wwResultTitle) wwResultTitle.textContent = title || 'Room Closed';
  if (wwResultSubtitle) wwResultSubtitle.textContent = msg || 'A player left the match.';
  if (wwRestartActions) wwRestartActions.classList.add('hidden');
  if (wwRestartWaiting) wwRestartWaiting.classList.add('hidden');
  if (wwDisconnectActions) wwDisconnectActions.classList.remove('hidden');
  wwResultOverlay.classList.remove('hidden');
}

export function initWwUI({ onLeave, onReturnToLobby }) {
  let roleRevealedByKey = false;
  const showRole = () => {
    const me = State.gameState?.me;
    if (!me || !wwRoleText) return;
    wwRoleText.textContent = `${me.role} — ${me.roleDesc}`;
    wwRoleCard?.setAttribute('aria-pressed', 'true');
  };
  const hideRole = () => {
    roleRevealedByKey = false;
    if (wwRoleText) wwRoleText.textContent = '••••••••';
    wwRoleCard?.setAttribute('aria-pressed', 'false');
  };
  wwRoleCard?.addEventListener('mousedown', showRole);
  wwRoleCard?.addEventListener('mouseup', hideRole);
  wwRoleCard?.addEventListener('mouseleave', hideRole);
  wwRoleCard?.addEventListener('touchstart', (e) => { e.preventDefault(); showRole(); });
  wwRoleCard?.addEventListener('touchend', hideRole);
  wwRoleCard?.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      roleRevealedByKey = !roleRevealedByKey;
      if (roleRevealedByKey) showRole();
      else hideRole();
    }
  });
  wwRoleCard?.addEventListener('blur', hideRole);

  const switchSidebarTab = (tab) => {
    const showChat = tab === 'chat';
    wwTabChat?.classList.toggle('active', showChat);
    wwTabChat?.setAttribute('aria-selected', showChat ? 'true' : 'false');
    wwTabEvents?.classList.toggle('active', !showChat);
    wwTabEvents?.setAttribute('aria-selected', !showChat ? 'true' : 'false');
    wwChatPanel?.classList.toggle('hidden', !showChat);
    wwEventsPanel?.classList.toggle('hidden', showChat);
  };
  wwTabChat?.addEventListener('click', () => switchSidebarTab('chat'));
  wwTabEvents?.addEventListener('click', () => switchSidebarTab('events'));

  wwChatForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = wwChatInput?.value.trim();
    if (!text) return;
    wwChatInput.value = '';
    const res = await emitWithAck('make-move', { type: 'chat', text });
    if (!res?.ok) setWwFeedback(formatWwError(res, 'Cannot chat right now.'), true);
    else setWwFeedback('');
  });

  wwPlayAgainBtn?.addEventListener('click', async () => {
    State.iAskedRestart = true;
    syncWwRestartOverlay();
    await emitWithAck('request-rematch', {});
  });
  wwCancelRestartBtn?.addEventListener('click', async () => {
    State.iAskedRestart = false;
    syncWwRestartOverlay();
    await emitWithAck('cancel-restart', {});
  });
  wwDeclineRestartBtn?.addEventListener('click', async () => {
    await emitWithAck('reject-restart', {});
  });
  wwReturnLobbyBtn?.addEventListener('click', onReturnToLobby);
  wwResultLobbyBtn?.addEventListener('click', onReturnToLobby);
  wwLeaveGameBtn?.addEventListener('click', () => { stopConfetti(); onLeave(); });
  wwLeaveBtn?.addEventListener('click', () => { stopConfetti(); onLeave(); });
  wwLeaveBtnDisc?.addEventListener('click', () => { stopConfetti(); onLeave(); });
}
