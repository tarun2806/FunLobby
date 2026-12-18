'use strict';

function createBotRegistry() {
  const policies = new Map();

  function register(policy) {
    if (!policy || typeof policy.gameId !== 'string' || !policy.gameId.trim()) {
      throw new Error('Bot policy must include a valid gameId.');
    }
    if (policy.supported !== false && typeof policy.chooseAction !== 'function') {
      throw new Error(`Bot policy for "${policy.gameId}" must define chooseAction(ctx).`);
    }
    policies.set(policy.gameId, {
      supported: policy.supported !== false,
      supportsMultipleBots: Boolean(policy.supportsMultipleBots),
      reason: policy.reason || null,
      ...policy,
    });
  }

  function get(gameId) {
    return policies.get(gameId) || null;
  }

  function isSupported(gameId) {
    const entry = policies.get(gameId);
    return Boolean(entry && entry.supported);
  }

  function list() {
    return Array.from(policies.values()).map((p) => ({
      gameId: p.gameId,
      supported: p.supported,
      supportsMultipleBots: p.supportsMultipleBots,
      reason: p.reason,
    }));
  }

  return {
    register,
    get,
    isSupported,
    list,
  };
}

module.exports = {
  createBotRegistry,
};
