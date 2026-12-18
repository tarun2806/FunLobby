import { $ } from '../core/dom.js';
import { State } from '../state/store.js';
import { socket, emitWithAck } from './socket.service.js';

const DEFAULT_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

const voiceHud = $('voice-hud');
const voiceJoinBtn = $('voice-join-btn');
const voiceActiveControls = $('voice-active-controls');
const voiceMuteBtn = $('voice-mute-btn');
const voiceDeafenBtn = $('voice-deafen-btn');
const voiceLeaveBtn = $('voice-leave-btn');
const voiceCountEl = $('voice-count');
const voiceErrorEl = $('voice-error');

const peers = new Map(); // playerId -> { pc, audioEl, pendingCandidates, muted, deafened, analyser, dataArray }
let localStream = null;
let audioCtx = null;
let localAnalyser = null;
let localDataArray = null;
let vadTimer = null;
let inVoice = false;
let isMuted = false;
let isDeafened = false;
let wasInVoiceBeforeDisconnect = false;
let serverIceServers = null;

function getIceServers() {
  if (Array.isArray(serverIceServers) && serverIceServers.length) return serverIceServers;
  const custom = window.__FUNLOBBY_CONFIG__?.iceServers;
  return Array.isArray(custom) && custom.length ? custom : DEFAULT_ICE_SERVERS;
}

function setVoiceError(msg = '') {
  if (!voiceErrorEl) return;
  voiceErrorEl.textContent = msg;
  voiceErrorEl.classList.toggle('hidden', !msg);
}

function renderVoiceHud() {
  if (!voiceHud) return;
  const inRoom = Boolean(State.roomCode) && State.activeScreen !== 'home';
  voiceHud.classList.toggle('hidden', !inRoom);
  if (!inRoom) return;

  voiceJoinBtn?.classList.toggle('hidden', inVoice);
  voiceActiveControls?.classList.toggle('hidden', !inVoice);

  if (voiceMuteBtn) {
    voiceMuteBtn.classList.toggle('active-off', isMuted);
    voiceMuteBtn.setAttribute('aria-pressed', String(isMuted));
    voiceMuteBtn.title = isMuted ? 'Unmute Mic' : 'Mute Mic';
    const label = voiceMuteBtn.querySelector('.voice-btn-text');
    if (label) label.textContent = isMuted ? 'Muted' : 'Mic On';
  }

  if (voiceDeafenBtn) {
    voiceDeafenBtn.classList.toggle('active-off', isDeafened);
    voiceDeafenBtn.setAttribute('aria-pressed', String(isDeafened));
    voiceDeafenBtn.title = isDeafened ? 'Undeafen' : 'Deafen';
    const label = voiceDeafenBtn.querySelector('.voice-btn-text');
    if (label) label.textContent = isDeafened ? 'Deafened' : 'Audio';
  }

  if (voiceCountEl) {
    if (!inVoice) {
      voiceCountEl.textContent = '0';
    } else {
      const totalPeers = peers.size;
      let establishedPeers = 0;
      peers.forEach((entry) => {
        if (entry.connected) establishedPeers += 1;
      });
      if (establishedPeers > 0) {
        voiceCountEl.textContent = `Live · ${establishedPeers + 1}`;
      } else if (totalPeers > 0) {
        voiceCountEl.textContent = 'Connecting…';
      } else {
        voiceCountEl.textContent = 'Mic Ready';
      }
      voiceHud.classList.toggle('voice-live', establishedPeers > 0);
      voiceHud.classList.toggle('voice-connecting', totalPeers > 0 && establishedPeers === 0);
    }
  }
}

function setSpeakingClass(playerId, speaking) {
  if (!playerId) return;
  document.querySelectorAll(`[data-player-id="${CSS.escape(playerId)}"]`).forEach((el) => {
    el.classList.toggle('speaking', speaking);
  });
}

function startVadLoop() {
  if (vadTimer) return;
  const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextCtor) return;

  if (!audioCtx) audioCtx = new AudioContextCtor();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }

  if (localStream && !localAnalyser) {
    try {
      const src = audioCtx.createMediaStreamSource(localStream);
      localAnalyser = audioCtx.createAnalyser();
      localAnalyser.fftSize = 256;
      src.connect(localAnalyser);
      localDataArray = new Uint8Array(localAnalyser.frequencyBinCount);
    } catch {
      localAnalyser = null;
    }
  }

  vadTimer = setInterval(() => {
    if (!inVoice) return;
    if (localAnalyser && localDataArray && !isMuted) {
      localAnalyser.getByteFrequencyData(localDataArray);
      const avg = localDataArray.reduce((a, b) => a + b, 0) / localDataArray.length;
      const speaking = avg > 16;
      voiceHud?.classList.toggle('speaking', speaking);
      setSpeakingClass(State.playerId, speaking);
    } else {
      voiceHud?.classList.remove('speaking');
      setSpeakingClass(State.playerId, false);
    }

    peers.forEach((entry, peerId) => {
      if (entry.analyser && entry.dataArray && !entry.muted && !isDeafened) {
        entry.analyser.getByteFrequencyData(entry.dataArray);
        const avg = entry.dataArray.reduce((a, b) => a + b, 0) / entry.dataArray.length;
        setSpeakingClass(peerId, avg > 14);
      } else {
        setSpeakingClass(peerId, false);
      }
    });
  }, 130);
}

function stopVadLoop() {
  if (vadTimer) {
    clearInterval(vadTimer);
    vadTimer = null;
  }
  localAnalyser = null;
  localDataArray = null;
  voiceHud?.classList.remove('speaking');
  document.querySelectorAll('.speaking').forEach(el => el.classList.remove('speaking'));
}

function createPeerEntry(peerId, meta = {}) {
  if (peers.has(peerId)) return peers.get(peerId);

  const pc = new RTCPeerConnection({ iceServers: getIceServers() });
  const audioEl = document.createElement('audio');
  audioEl.autoplay = true;
  audioEl.playsInline = true;
  audioEl.muted = isDeafened;

  const entry = {
    pc,
    audioEl,
    pendingCandidates: [],
    muted: Boolean(meta.muted),
    deafened: Boolean(meta.deafened),
    connected: false,
    analyser: null,
    dataArray: null,
  };

  if (localStream) {
    localStream.getTracks().forEach(track => pc.addTrack(track, localStream));
  }

  pc.onicecandidate = (event) => {
    if (event.candidate) {
      socket.emit('voice-signal', {
        targetPlayerId: peerId,
        signal: { type: 'candidate', candidate: event.candidate },
      });
    }
  };

  pc.ontrack = (event) => {
    const [remoteStream] = event.streams;
    if (!remoteStream) return;
    audioEl.srcObject = remoteStream;
    audioEl.play().catch(() => {});

    if (audioCtx) {
      try {
        const src = audioCtx.createMediaStreamSource(remoteStream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        entry.analyser = analyser;
        entry.dataArray = new Uint8Array(analyser.frequencyBinCount);
      } catch {
        // Ignore VAD setup errors on remote stream
      }
    }
  };

  pc.onconnectionstatechange = () => {
    const state = pc.connectionState;
    if (state === 'connected') {
      entry.connected = true;
      setVoiceError('');
      renderVoiceHud();
    } else if (state === 'connecting' || state === 'new') {
      entry.connected = false;
      renderVoiceHud();
    } else if (state === 'disconnected') {
      entry.connected = false;
      setVoiceError('Voice peer disconnected — attempting recovery…');
      renderVoiceHud();
    } else if (state === 'failed' || state === 'closed') {
      entry.connected = false;
      removePeer(peerId);
    }
  };

  pc.oniceconnectionstatechange = () => {
    const ice = pc.iceConnectionState;
    if (ice === 'connected' || ice === 'completed') {
      entry.connected = true;
      setVoiceError('');
      renderVoiceHud();
    } else if (ice === 'disconnected') {
      entry.connected = false;
      renderVoiceHud();
    } else if (ice === 'failed') {
      entry.connected = false;
      setVoiceError('Voice connection failed (NAT/firewall).');
      removePeer(peerId);
    }
  };

  peers.set(peerId, entry);
  renderVoiceHud();
  return entry;
}

function removePeer(peerId) {
  const entry = peers.get(peerId);
  if (!entry) return;
  try {
    entry.pc.close();
  } catch {
    // Ignore
  }
  if (entry.audioEl) {
    entry.audioEl.srcObject = null;
    entry.audioEl.remove();
  }
  setSpeakingClass(peerId, false);
  peers.delete(peerId);
  renderVoiceHud();
}

async function createAndSendOffer(peerId, meta = {}) {
  const entry = createPeerEntry(peerId, meta);
  try {
    const offer = await entry.pc.createOffer();
    await entry.pc.setLocalDescription(offer);
    socket.emit('voice-signal', {
      targetPlayerId: peerId,
      signal: { type: 'offer', sdp: entry.pc.localDescription },
    });
  } catch {
    // Ignore transient offer errors
  }
}

export async function joinVoice() {
  if (inVoice || !State.roomCode || !socket.connected) return;
  setVoiceError('');

  if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
    setVoiceError('Voice chat is not supported in this browser.');
    return;
  }

  if (voiceJoinBtn) voiceJoinBtn.disabled = true;
  try {
    localStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: false,
    });
  } catch (err) {
    if (voiceJoinBtn) voiceJoinBtn.disabled = false;
    const name = err?.name || '';
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      setVoiceError('No microphone found — connect a mic and try again.');
    } else if (name === 'NotReadableError' || name === 'TrackStartError') {
      setVoiceError('Microphone is in use by another app.');
    } else if (name === 'SecurityError') {
      setVoiceError('Voice chat requires HTTPS or localhost.');
    } else {
      setVoiceError('Microphone permission denied — allow mic access to join voice.');
    }
    return;
  }

  inVoice = false;
  if (voiceJoinBtn) voiceJoinBtn.disabled = true;
  const res = await emitWithAck('voice-join', { muted: isMuted, deafened: isDeafened });
  if (voiceJoinBtn) voiceJoinBtn.disabled = false;
  if (!res.ok) {
    await leaveVoice({ silent: true });
    setVoiceError(res.message || 'Could not join voice chat.');
    return;
  }

  inVoice = true;
  isMuted = false;
  isDeafened = false;
  if (Array.isArray(res.iceServers) && res.iceServers.length) {
    serverIceServers = res.iceServers;
  }
  startVadLoop();
  renderVoiceHud();

  if (Array.isArray(res.peers)) {
    for (const p of res.peers) {
      await createAndSendOffer(p.playerId, p);
    }
  }
}

export async function leaveVoice({ silent = false } = {}) {
  if (inVoice && !silent && socket.connected) {
    socket.emit('voice-leave', {});
  }
  inVoice = false;
  isMuted = false;
  isDeafened = false;
  stopVadLoop();

  Array.from(peers.keys()).forEach(removePeer);

  if (localStream) {
    localStream.getTracks().forEach(t => t.stop());
    localStream = null;
  }
  if (audioCtx) {
    audioCtx.close().catch(() => {});
    audioCtx = null;
  }
  setVoiceError('');
  renderVoiceHud();
}

export function toggleMute() {
  if (!inVoice || !localStream) return;
  isMuted = !isMuted;
  localStream.getAudioTracks().forEach((track) => {
    track.enabled = !isMuted;
  });
  socket.emit('voice-state', { muted: isMuted, deafened: isDeafened });
  renderVoiceHud();
}

export function toggleDeafen() {
  if (!inVoice) return;
  isDeafened = !isDeafened;
  peers.forEach((entry) => {
    entry.audioEl.muted = isDeafened;
  });
  socket.emit('voice-state', { muted: isMuted, deafened: isDeafened });
  renderVoiceHud();
}

export function syncVoiceHudVisibility() {
  renderVoiceHud();
}

export function initVoiceService() {
  voiceJoinBtn?.addEventListener('click', () => joinVoice());
  voiceMuteBtn?.addEventListener('click', () => toggleMute());
  voiceDeafenBtn?.addEventListener('click', () => toggleDeafen());
  voiceLeaveBtn?.addEventListener('click', () => leaveVoice());

  socket.on('voice-peers', () => {
    // Offers are initiated after voice-join ack sets serverIceServers (MP-09)
  });

  socket.on('voice-peer-joined', ({ peer } = {}) => {
    if (!inVoice || !peer?.playerId) return;
    createPeerEntry(peer.playerId, peer);
  });

  socket.on('voice-peer-left', ({ playerId } = {}) => {
    if (!playerId) return;
    removePeer(playerId);
  });

  socket.on('voice-peer-state', ({ playerId, muted, deafened } = {}) => {
    const entry = peers.get(playerId);
    if (!entry) return;
    if (typeof muted === 'boolean') entry.muted = muted;
    if (typeof deafened === 'boolean') entry.deafened = deafened;
  });

  socket.on('voice-signal', async ({ fromPlayerId, signal } = {}) => {
    if (!inVoice || !fromPlayerId || !signal) return;
    const entry = createPeerEntry(fromPlayerId);
    const { pc } = entry;

    try {
      if (signal.type === 'offer' && signal.sdp) {
        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        for (const c of entry.pendingCandidates) {
          await pc.addIceCandidate(new RTCIceCandidate(c));
        }
        entry.pendingCandidates = [];
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('voice-signal', {
          targetPlayerId: fromPlayerId,
          signal: { type: 'answer', sdp: pc.localDescription },
        });
      } else if (signal.type === 'answer' && signal.sdp) {
        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        for (const c of entry.pendingCandidates) {
          await pc.addIceCandidate(new RTCIceCandidate(c));
        }
        entry.pendingCandidates = [];
      } else if (signal.type === 'candidate' && signal.candidate) {
        if (pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
        } else {
          entry.pendingCandidates.push(signal.candidate);
        }
      }
    } catch {
      // Ignore malformed/stale signaling packets
    }
  });

  socket.on('disconnect', () => {
    if (inVoice) {
      wasInVoiceBeforeDisconnect = true;
      leaveVoice({ silent: true });
      setVoiceError('Connection lost — voice will rejoin on reconnect.');
    }
  });

  socket.on('session-recovered', () => {
    if (wasInVoiceBeforeDisconnect) {
      wasInVoiceBeforeDisconnect = false;
      setVoiceError('Reconnecting voice…');
      joinVoice();
    }
  });
}
