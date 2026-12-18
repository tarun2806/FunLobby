'use strict';

function createBotScheduler() {
  const roomTimers = new Map(); // roomCode -> Map<key, { timer, token }>

  function schedule(roomCode, key, delayMs, fn) {
    if (!roomCode || !key || typeof fn !== 'function') return null;

    let map = roomTimers.get(roomCode);
    if (!map) {
      map = new Map();
      roomTimers.set(roomCode, map);
    }

    const prev = map.get(key);
    if (prev?.timer) {
      clearTimeout(prev.timer);
    }

    const token = Symbol('bot-task');
    const timer = setTimeout(() => {
      const currentMap = roomTimers.get(roomCode);
      const currentEntry = currentMap?.get(key);
      if (!currentEntry || currentEntry.token !== token) return;
      currentMap.delete(key);
      if (currentMap.size === 0) roomTimers.delete(roomCode);
      fn();
    }, Math.max(0, Number(delayMs) || 0));

    if (typeof timer.unref === 'function') timer.unref();
    map.set(key, { timer, token });
    return token;
  }

  function cancelKey(roomCode, key) {
    const map = roomTimers.get(roomCode);
    if (!map) return;
    const entry = map.get(key);
    if (entry?.timer) clearTimeout(entry.timer);
    map.delete(key);
    if (map.size === 0) roomTimers.delete(roomCode);
  }

  function cancelRoom(roomCode) {
    const map = roomTimers.get(roomCode);
    if (!map) return;
    for (const entry of map.values()) {
      if (entry?.timer) clearTimeout(entry.timer);
    }
    map.clear();
    roomTimers.delete(roomCode);
  }

  function cancelAll() {
    for (const roomCode of Array.from(roomTimers.keys())) {
      cancelRoom(roomCode);
    }
  }

  function hasPending(roomCode) {
    const map = roomTimers.get(roomCode);
    return Boolean(map && map.size > 0);
  }

  return {
    schedule,
    cancelKey,
    cancelRoom,
    cancelAll,
    hasPending,
  };
}

module.exports = {
  createBotScheduler,
};
