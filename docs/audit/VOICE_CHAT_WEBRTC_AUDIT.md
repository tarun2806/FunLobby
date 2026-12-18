# FunLobby — Voice Chat & WebRTC Audit

**Repository:** `https://github.com/tarun2806/FunLobby`  
**Branch / Commit Audited:** `main` (`0808fc4`)  
**Files Inspected:** `public/scripts/services/voice.service.js`, `src/realtime/handlers/voice.handler.js`, `src/config/environment.js`, `src/app/app.js`, `public/scripts/main.js`

---

## 1. Architecture Overview

- **Signaling**: `src/realtime/handlers/voice.handler.js` maintains an in-memory `voiceRegistry` (`rooms` Map + `socketIndex`), relaying `voice-join`, `voice-leave`, `voice-signal` (SDP offer/answer + ICE candidates), and `voice-state` (`muted`, `deafened`) strictly to members of the same `roomCode`.
- **Client Media & Mesh**: `public/scripts/services/voice.service.js` establishes a full-mesh `RTCPeerConnection` per peer, applies `echoCancellation`, `noiseSuppression`, `autoGainControl`, and runs a `130ms` `AudioContext` `AnalyserNode` Voice Activity Detection (VAD) loop.
- **Permissions Policy**: `src/app/app.js` sets `Permissions-Policy: camera=(), microphone=(self), geolocation=()`.

---

## 2. Confirmed Voice Chat & WebRTC Defects

| ID | Severity | File Path | Symbol / Selector | Evidence | User Impact | Technical Impact | Recommended Fix | Dependencies | Verification |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **VOICE-01** | **High** | `public/scripts/services/voice.service.js` | `joinVoice` (L254-265) | `joinVoice()` sets `inVoice = true`, `isMuted = false`, `isDeafened = false`, and starts the VAD loop *before* `await emitWithAck('voice-join', ...)` resolves. | If `voice-join` fails or times out (e.g., server rejects `NOT_IN_ROOM` or network hiccup), the local UI still shows `inVoice = true` with an active microphone stream. | State desync between client HUD and server `voiceRegistry`. | Only set `inVoice = true` and start VAD after `res.ok` from `voice-join`; stop `localStream` tracks if `res.ok` is false. | None | Unit/browser test simulating `voice-join` rejection. |
| **VOICE-02** | **High** | `public/scripts/main.js` | `socket.on('room-closed')` (L810-834) | `room-closed` calls `handleSessionLost` (which calls `leaveVoice({ silent: true })`) ONLY when `activeScreen` is `'lobby'` or `'home'`. When `activeScreen === 'game'`, it resets state and shows the closed overlay *without* calling `leaveVoice()`. | When a room closes mid-game (disconnect timeout or opponent left), WebRTC peer audio remains connected and microphone stays active until the user clicks Leave. | Leaked `MediaStream` tracks and `RTCPeerConnection`s after room closure. | Always call `leaveVoice({ silent: true })` in `socket.on('room-closed')`. | None | E2E test verifying mic tracks stop on `room-closed`. |
| **VOICE-03** | **Medium** | `src/config/environment.js`<br>`public/scripts/services/voice.service.js` | `STUN_URL`, `TURN_URL` | `environment.js` supports optional `TURN_URL`/`TURN_USERNAME`/`TURN_CREDENTIAL`, defaulting to public STUN only when `TURN_URL` is unset. | Users behind symmetric NATs or strict corporate/university firewalls will fail ICE negotiation without a configured TURN server. | `RTCPeerConnection` transitions to `failed` and silently drops peer (`removePeer` at L192-193). | Provision TURN credentials in production deployment env and surface an ICE-failure banner instead of silently removing the peer. | Deployment env | Multi-network WebRTC test behind symmetric NAT. |
| **VOICE-04** | **Medium** | `public/scripts/services/voice.service.js` | Full-mesh topology (`peers` Map) | Each participant creates $N-1$ `RTCPeerConnection`s and $N-1$ `AnalyserNode`s. | In 8-player Quiz Battle / Draw & Guess or 12-player Werewolf, full-mesh audio (11 simultaneous peer uplinks/downlinks) strains mobile CPU and bandwidth. | $O(N^2)$ connection scaling. | Add a soft warning or push-to-talk / SFU upgrade path for rooms with > 6 voice participants. | Infrastructure (SFU) | Load test with 8–12 simulated peers. |
| **VOICE-05** | **Low** | `public/scripts/services/voice.service.js` | `pc.onconnectionstatechange` (L191-195) | On `pc.connectionState === 'failed'`, `removePeer(peerId)` immediately tears down the peer without attempting `pc.restartIce()` or notifying the user. | Transient network switches drop voice with a peer permanently until they leave and rejoin voice. | No ICE restart recovery. | Attempt `restartIce()` once on `'failed'` before tearing down, and show reconnect indicator. | None | Network toggle test. |
