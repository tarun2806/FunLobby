const runtimeConfig = window.__FUNLOBBY_CONFIG__ || {};
const socketUrl = typeof runtimeConfig.socketUrl === 'string' && runtimeConfig.socketUrl.trim()
  ? runtimeConfig.socketUrl.trim()
  : undefined;

export const socket = socketUrl ? window.io(socketUrl) : window.io();

export function emitWithAck(event, payload = {}, timeoutMs = 8000) {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve({ ok: false, message: 'Request timed out. Please try again.' });
    }, timeoutMs);

    socket.emit(event, payload, (response) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(response || { ok: true });
    });
  });
}
