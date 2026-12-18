/**
 * Centralized Game Lifecycle Manager.
 * Enforces the strict invariant:
 * - Home / Lobby active => 0 visible .game-view elements
 * - Game active         => 1 visible .game-view element
 */
export function createGameLifecycleManager() {
  const registry = new Map(); // gameId -> { viewId, activate, update, deactivate, dispose }
  let activeGameId = null;

  function register(gameId, adapter) {
    if (!gameId || !adapter) {
      throw new Error(`Invalid game lifecycle registration for "${gameId}".`);
    }
    registry.set(gameId, adapter);
  }

  function hideAllViewsExcept(keepGameId = null) {
    for (const [id, adapter] of registry.entries()) {
      if (id === keepGameId) continue;
      const el = adapter.viewId ? document.getElementById(adapter.viewId) : null;
      if (el) el.classList.add('hidden');
    }
    // Defensive sweep over any .game-view in the DOM
    document.querySelectorAll('.game-view').forEach((el) => {
      const keepEl = keepGameId && registry.get(keepGameId)?.viewId === el.id;
      if (!keepEl) el.classList.add('hidden');
    });
  }

  function deactivateAll() {
    if (activeGameId && registry.has(activeGameId)) {
      try {
        registry.get(activeGameId).deactivate?.();
      } catch {
        // Ensure all views still hide even if a game's deactivate throws
      }
    }
    for (const adapter of registry.values()) {
      try {
        adapter.deactivate?.();
      } catch {
        // Ignore
      }
    }
    hideAllViewsExcept(null);
    activeGameId = null;
  }

  function activateGame(gameId, payload, opts = {}) {
    const adapter = registry.get(gameId);
    if (!adapter) {
      deactivateAll();
      return { ok: false, error: `Unsupported game view: ${gameId}` };
    }

    if (activeGameId && activeGameId !== gameId) {
      const prev = registry.get(activeGameId);
      prev?.deactivate?.();
    }

    hideAllViewsExcept(gameId);
    activeGameId = gameId;
    adapter.activate?.(payload, opts);
    return { ok: true, gameId };
  }

  function updateActiveGame(gameId, payload, eventType = 'update') {
    if (!activeGameId || activeGameId !== gameId) return false;
    const adapter = registry.get(gameId);
    if (!adapter) return false;
    adapter.update?.(payload, eventType);
    return true;
  }

  function disposeAll() {
    deactivateAll();
    for (const adapter of registry.values()) {
      try {
        adapter.dispose?.();
      } catch {
        // Ignore
      }
    }
  }

  function getActiveGameId() {
    return activeGameId;
  }

  return {
    register,
    activateGame,
    updateActiveGame,
    deactivateAll,
    disposeAll,
    getActiveGameId,
  };
}
