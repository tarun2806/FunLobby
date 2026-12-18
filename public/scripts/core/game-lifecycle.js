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
    if (!activeGameId) {
      hideAllViewsExcept(null);
      return;
    }

    const currentId = activeGameId;
    activeGameId = null;

    if (registry.has(currentId)) {
      try {
        registry.get(currentId).deactivate?.();
      } catch {
        // Ensure all views still hide even if the active game's deactivate throws
      }
    }
    hideAllViewsExcept(null);
  }

  function activateGame(gameId, payload, opts = {}) {
    const adapter = registry.get(gameId);
    if (!adapter) {
      deactivateAll();
      return { ok: false, error: `Unsupported game view: ${gameId}` };
    }

    if (activeGameId && activeGameId !== gameId) {
      const prev = registry.get(activeGameId);
      try {
        prev?.deactivate?.();
      } catch {
        // Ensure previous view is still hidden and next game activates
      }
    }

    hideAllViewsExcept(gameId);
    activeGameId = gameId;
    try {
      adapter.activate?.(payload, opts);
      return { ok: true, gameId };
    } catch (err) {
      try {
        adapter.deactivate?.();
      } catch {
        // Ignore cleanup failure after failed activation
      }
      hideAllViewsExcept(null);
      activeGameId = null;
      return { ok: false, error: err?.message || `Failed to activate game: ${gameId}` };
    }
  }

  function updateActiveGame(gameId, payload, eventType = 'update') {
    if (!activeGameId || activeGameId !== gameId) return false;
    const adapter = registry.get(gameId);
    if (!adapter) return false;
    try {
      adapter.update?.(payload, eventType);
      return true;
    } catch (err) {
      console.warn(`[game-lifecycle] update failed for "${gameId}":`, err);
      return false;
    }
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

  function notifyFeedback(gameId, message, options = {}) {
    const targetId = gameId || activeGameId;
    const adapter = targetId ? registry.get(targetId) : null;
    if (!adapter || typeof adapter.setFeedback !== 'function') return false;
    try {
      adapter.setFeedback(message, options);
      return true;
    } catch (err) {
      console.warn(`[game-lifecycle] notifyFeedback failed for "${targetId}":`, err);
      return false;
    }
  }

  return {
    register,
    activateGame,
    updateActiveGame,
    notifyFeedback,
    deactivateAll,
    disposeAll,
    getActiveGameId,
  };
}
