import { State } from '../../scripts/state/store.js';
import { emitWithAck } from '../../scripts/services/socket.service.js';
import { launchConfetti, stopConfetti } from '../../scripts/core/confetti.js';
import { $ } from '../../scripts/core/dom.js';
import { createQb3DController } from './quiz-battle.3d.js';

const qbView = $('qb-view');
const qbStage3d = $('qb-3d-stage');
const qbRoundPill = $('qb-round-pill');
const qbTimerFill = $('qb-timer-fill');
const qbTimerText = $('qb-timer-text');
const qbStreakPill = $('qb-streak-pill');
const qbAvatarRail = $('qb-avatar-rail');
const qbStageBody = $('qb-stage-body');
const qbFeedback = $('qb-feedback');
const qbRoomBadge = $('qb-room-badge');
const qbReturnLobbyBtn = $('qb-return-lobby-btn');
const qbLeaveGameBtn = $('qb-leave-game-btn');

const qbResultOverlay = $('qb-result-overlay');
const qbResultEmoji = $('qb-result-emoji');
const qbResultTitle = $('qb-result-title');
const qbResultSubtitle = $('qb-result-subtitle');
const qbStandingsList = $('qb-standings-list');
const qbRestartActions = $('qb-restart-actions');
const qbPlayAgainBtn = $('qb-play-again-btn');
const qbResultLobbyBtn = $('qb-result-lobby-btn');
const qbDeclineRestartBtn = $('qb-decline-restart-btn');
const qbRestartWaiting = $('qb-restart-waiting');
const qbCancelRestartBtn = $('qb-cancel-restart-btn');
const qbDisconnectActions = $('qb-disconnect-actions');
const qbLeaveBtn = $('qb-leave-btn');
const qbLeaveBtnDisc = $('qb-leave-btn-disc');

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
let qbTimerInterval = null;
let lastConfettiRound = -1;
let qb3d = null;
let qbUse3d = false;

async function ensureQb3D() {
  if (!qbStage3d) return;
  if (!qb3d) {
    qb3d = createQb3DController({
      container: qbStage3d,
      onFallback: () => {
        qbUse3d = false;
        qbStage3d.classList.add('hidden');
      },
    });
  }
  if (!qb3d.isReady()) {
    await qb3d.init();
    if (qb3d.isReady()) {
      qbUse3d = true;
      qbStage3d.classList.remove('hidden');
      if (State.gameState) qb3d.syncState(State.gameState);
    }
  }
}

export function showQbView(visible) {
  if (!qbView) return;
  qbView.classList.toggle('hidden', !visible);
  if (visible) {
    ensureQb3D();
    qb3d?.start();
  } else {
    qb3d?.stop();
    if (qbTimerInterval) {
      clearInterval(qbTimerInterval);
      qbTimerInterval = null;
    }
  }
}

export function setQbFeedback(message, isError = false) {
  if (!qbFeedback) return;
  qbFeedback.textContent = message || '';
  qbFeedback.classList.toggle('error', Boolean(isError));
}

function getStreakMultLabel(streak) {
  if (streak >= 5) return '2.0x';
  if (streak === 4) return '1.8x';
  if (streak === 3) return '1.5x';
  if (streak === 2) return '1.2x';
  return '1.0x';
}

function startCountdownTick(gs) {
  if (qbTimerInterval) {
    clearInterval(qbTimerInterval);
    qbTimerInterval = null;
  }
  const totalMs = gs.phaseDurationMs || Math.max(1000, gs.timeLeftMs || 12000);
  const endsAt = Date.now() + (gs.timeLeftMs || 0);

  const tick = () => {
    const rem = Math.max(0, endsAt - Date.now());
    const secs = Math.ceil(rem / 1000);
    if (qbTimerText) qbTimerText.textContent = `${secs}s`;
    if (qbTimerFill) {
      const pct = gs.phase === 'ANSWERING' ? Math.max(0, Math.min(100, (rem / totalMs) * 100)) : 100;
      qbTimerFill.style.width = `${pct}%`;
      qbTimerFill.classList.toggle('urgent', gs.phase === 'ANSWERING' && rem <= 3000);
    }
    if (rem <= 0 && qbTimerInterval) {
      clearInterval(qbTimerInterval);
      qbTimerInterval = null;
    }
  };
  tick();
  qbTimerInterval = setInterval(tick, 100);
}

function renderAvatarRail(players) {
  if (!qbAvatarRail) return;
  qbAvatarRail.innerHTML = '';
  players.forEach((p) => {
    const chip = document.createElement('div');
    chip.className = `qb-avatar-chip${p.hasAnswered ? ' answered' : ''}${p.isYou ? ' you' : ''}`;

    const badge = document.createElement('div');
    badge.className = 'qb-avatar-badge';
    badge.textContent = (p.name || 'P').slice(0, 2).toUpperCase();

    const meta = document.createElement('div');
    meta.className = 'qb-avatar-meta';
    const nameEl = document.createElement('span');
    nameEl.className = 'qb-avatar-name';
    nameEl.textContent = p.isYou ? `${p.name} (You)` : p.name;
    const scoreEl = document.createElement('span');
    scoreEl.className = 'qb-avatar-score';
    scoreEl.textContent = `${p.score} pts`;
    meta.append(nameEl, scoreEl);

    chip.append(badge, meta);
    if (p.hasAnswered) {
      const chk = document.createElement('span');
      chk.className = 'qb-check-badge';
      chk.textContent = '✓';
      chip.appendChild(chk);
    }
    qbAvatarRail.appendChild(chip);
  });
}

async function submitVote(category) {
  const res = await emitWithAck('make-move', { type: 'vote', category });
  if (!res?.ok) setQbFeedback(res?.error?.message || 'Could not cast vote.', true);
}

async function submitAnswer(optionIndex) {
  const res = await emitWithAck('make-move', { type: 'answer', optionIndex });
  if (!res?.ok) setQbFeedback(res?.error?.message || 'Could not submit answer.', true);
}

export function renderQb() {
  const gs = State.gameState;
  if (!gs || !qbView) return;

  if (qbRoomBadge) qbRoomBadge.textContent = State.roomCode || '------';
  if (qbReturnLobbyBtn) {
    qbReturnLobbyBtn.classList.toggle('hidden', !State.isHost);
  }
  if (qbUse3d && qb3d?.isReady()) qb3d.syncState(gs);

  const me = gs.players.find(p => p.isYou) || gs.players[0];
  if (qbRoundPill) {
    qbRoundPill.textContent = gs.round > 0 ? `Round ${gs.round}/${gs.totalRounds}` : 'Category Vote';
  }
  if (qbStreakPill && me) {
    qbStreakPill.textContent = `🔥 ${me.streak} (${getStreakMultLabel(me.streak)})`;
  }

  renderAvatarRail(gs.players);
  startCountdownTick(gs);

  if (qbStageBody) {
    qbStageBody.innerHTML = '';

    if (gs.phase === 'VOTING') {
      const heading = document.createElement('h2');
      heading.className = 'qb-question-text';
      heading.textContent = 'Vote for Today’s Trivia Category';
      const grid = document.createElement('div');
      grid.className = 'qb-vote-grid';
      (gs.voteCategories || []).forEach((cat) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `qb-vote-card${me?.voteCategory === cat ? ' selected' : ''}`;
        const title = document.createElement('span');
        title.textContent = cat;
        const count = document.createElement('span');
        count.className = 'badge-pill';
        count.textContent = `${gs.voteCounts?.[cat] || 0} votes`;
        btn.append(title, count);
        btn.addEventListener('click', () => submitVote(cat));
        grid.appendChild(btn);
      });
      qbStageBody.append(heading, grid);
    } else if (gs.phase === 'ROUND_INTRO') {
      const banner = document.createElement('div');
      banner.className = 'qb-intro-banner';
      const catBadge = document.createElement('span');
      catBadge.className = 'badge-pill';
      catBadge.textContent = `${gs.question?.category || gs.selectedCategory || 'Trivia'} · ${gs.question?.difficulty || 'Medium'}`;
      const h2 = document.createElement('h2');
      h2.textContent = `Round ${gs.round} of ${gs.totalRounds}`;
      banner.append(catBadge, h2);
      if (gs.roundMultiplier > 1) {
        const mult = document.createElement('span');
        mult.className = 'qb-mult-badge';
        mult.textContent = `${gs.roundMultiplier}x Points Multiplier!`;
        banner.appendChild(mult);
      }
      qbStageBody.appendChild(banner);
    } else if (gs.question) {
      const qHead = document.createElement('div');
      qHead.className = 'qb-question-header';
      const catTag = document.createElement('span');
      catTag.className = 'badge-pill';
      catTag.textContent = `${gs.question.category} · ${gs.question.difficulty}`;
      const phaseTag = document.createElement('span');
      phaseTag.className = 'badge-pill';
      phaseTag.textContent = gs.phase === 'READING' ? 'Read Question...' : gs.phase === 'ANSWERING' ? 'Select Answer!' : 'Round Results';
      qHead.append(catTag, phaseTag);

      const qText = document.createElement('h2');
      qText.className = 'qb-question-text';
      qText.textContent = gs.question.text;

      const optGrid = document.createElement('div');
      optGrid.className = 'qb-options-grid';

      const isLocked = gs.phase === 'READING';
      const isResults = gs.phase === 'RESULTS' || gs.phase === 'PODIUM';
      const myChoice = me?.selectedOption;

      gs.question.options.forEach((optText, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'qb-option-btn';
        if (isLocked) {
          btn.classList.add('locked');
          btn.disabled = true;
        } else if (gs.phase === 'ANSWERING') {
          if (me?.hasAnswered) btn.disabled = true;
          if (myChoice === idx) btn.classList.add('selected');
        } else if (isResults) {
          btn.disabled = true;
          if (idx === gs.question.correctOptionIndex) {
            btn.classList.add('correct');
          } else if (myChoice === idx) {
            btn.classList.add('wrong');
          }
        }

        const letter = document.createElement('span');
        letter.className = 'qb-option-letter';
        letter.textContent = OPTION_LETTERS[idx];
        const label = document.createElement('span');
        label.textContent = optText;
        btn.append(letter, label);
        btn.addEventListener('click', () => submitAnswer(idx));
        optGrid.appendChild(btn);
      });

      qbStageBody.append(qHead, qText, optGrid);

      if (isResults && gs.question.explanation) {
        const exp = document.createElement('div');
        exp.className = 'qb-explanation';
        exp.textContent = gs.question.explanation;
        qbStageBody.appendChild(exp);
      }

      if (isResults) {
        const lb = document.createElement('div');
        lb.className = 'qb-leaderboard-list';
        [...gs.players].sort((a, b) => b.score - a.score).forEach((p, idx) => {
          const row = document.createElement('div');
          row.className = 'qb-lb-row';
          row.innerHTML = `<span>#${idx + 1}</span><span>${p.isYou ? `${p.name} (You)` : p.name}</span><span class="qb-lb-delta">${p.lastRoundDelta > 0 ? `+${p.lastRoundDelta}` : '+0'}</span><strong>${p.score}</strong>`;
          lb.appendChild(row);
        });
        qbStageBody.appendChild(lb);
      }
    }
  }

  // Podium / Result Overlay
  if (gs.status === 'finished' || gs.phase === 'PODIUM') {
    const isWinner = gs.winnerPlayerId === me?.playerId;
    if (qbResultEmoji) qbResultEmoji.textContent = isWinner ? '🏆' : '🎯';
    if (qbResultTitle) qbResultTitle.textContent = isWinner ? 'Quiz Champion!' : `${gs.winnerName || 'Winner'} Wins!`;
    if (qbResultSubtitle) qbResultSubtitle.textContent = 'Final Podium & Match Accuracy';
    if (qbStandingsList && Array.isArray(gs.standings)) {
      qbStandingsList.innerHTML = '';
      gs.standings.forEach((s) => {
        const row = document.createElement('div');
        row.className = 'qb-lb-row';
        row.innerHTML = `<span>#${s.rank}</span><span>${s.name}</span><span>${s.accuracyPct}% · 🔥${s.longestStreak}</span><strong>${s.score} pts</strong>`;
        qbStandingsList.appendChild(row);
      });
    }
    if (qbResultOverlay) qbResultOverlay.classList.remove('hidden');
    if (isWinner && lastConfettiRound !== gs.version) {
      lastConfettiRound = gs.version;
      launchConfetti();
    }
    syncQbRestartOverlay();
  } else if (qbResultOverlay) {
    qbResultOverlay.classList.add('hidden');
  }
}

export function syncQbRestartOverlay(customMsg) {
  if (!qbRestartActions || !qbRestartWaiting || !qbDisconnectActions) return;
  qbDisconnectActions.classList.add('hidden');
  if (State.iAskedRestart) {
    qbRestartActions.classList.add('hidden');
    qbRestartWaiting.classList.remove('hidden');
    return;
  }
  qbRestartWaiting.classList.add('hidden');
  qbRestartActions.classList.remove('hidden');
  if (qbResultLobbyBtn) qbResultLobbyBtn.classList.toggle('hidden', !State.isHost);
  if (qbDeclineRestartBtn) qbDeclineRestartBtn.classList.toggle('hidden', !State.restartPending);
  if (customMsg && qbResultSubtitle) qbResultSubtitle.textContent = customMsg;
}

export function showQbClosedOverlay(title, msg) {
  if (!qbResultOverlay) return;
  if (qbResultEmoji) qbResultEmoji.textContent = '🚪';
  if (qbResultTitle) qbResultTitle.textContent = title || 'Room Closed';
  if (qbResultSubtitle) qbResultSubtitle.textContent = msg || 'A player left the match.';
  if (qbRestartActions) qbRestartActions.classList.add('hidden');
  if (qbRestartWaiting) qbRestartWaiting.classList.add('hidden');
  if (qbDisconnectActions) qbDisconnectActions.classList.remove('hidden');
  qbResultOverlay.classList.remove('hidden');
}

export function initQbUI({ onLeaveRoom, onReturnToLobby }) {
  qbPlayAgainBtn?.addEventListener('click', async () => {
    State.iAskedRestart = true;
    syncQbRestartOverlay();
    await emitWithAck('request-rematch', {});
  });
  qbCancelRestartBtn?.addEventListener('click', async () => {
    State.iAskedRestart = false;
    syncQbRestartOverlay();
    await emitWithAck('cancel-rematch', {});
  });
  qbDeclineRestartBtn?.addEventListener('click', async () => {
    await emitWithAck('decline-rematch', {});
  });
  qbReturnLobbyBtn?.addEventListener('click', onReturnToLobby);
  qbResultLobbyBtn?.addEventListener('click', onReturnToLobby);
  qbLeaveGameBtn?.addEventListener('click', () => { stopConfetti(); onLeaveRoom(); });
  qbLeaveBtn?.addEventListener('click', () => { stopConfetti(); onLeaveRoom(); });
  qbLeaveBtnDisc?.addEventListener('click', () => { stopConfetti(); onLeaveRoom(); });
}
