const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function createMockDocument(viewIds) {
  const elements = new Map();
  for (const id of viewIds) {
    const classes = new Set(['game-view', 'hidden']);
    elements.set(id, {
      id,
      classList: {
        add(cls) { classes.add(cls); },
        remove(cls) { classes.delete(cls); },
        toggle(cls, force) {
          if (force === undefined) {
            if (classes.has(cls)) classes.delete(cls);
            else classes.add(cls);
          } else if (force) {
            classes.add(cls);
          } else {
            classes.delete(cls);
          }
        },
        contains(cls) { return classes.has(cls); },
      },
    });
  }

  return {
    getElementById(id) {
      return elements.get(id) || null;
    },
    querySelectorAll(selector) {
      if (selector === '.game-view') {
        return Array.from(elements.values());
      }
      return [];
    },
  };
}

async function loadLifecycle() {
  const filePath = path.resolve(__dirname, '../../../public/scripts/core/game-lifecycle.js');
  const src = fs.readFileSync(filePath, 'utf8').replace(/\bexport\s+function\s+createGameLifecycleManager/, 'function createGameLifecycleManager');
  const factory = new Function(`${src}\nreturn { createGameLifecycleManager };`);
  return factory();
}

test('game-lifecycle: deactivateAll calls deactivate once on active game only', async () => {
  const prevDocument = global.document;
  global.document = createMockDocument(['ttt-view', 'uno-view', 'pool-view']);
  try {
    const { createGameLifecycleManager } = await loadLifecycle();
    const mgr = createGameLifecycleManager();
    const counts = { ttt: 0, uno: 0, pool: 0 };

    mgr.register('tic-tac-toe', {
      viewId: 'ttt-view',
      activate() { global.document.getElementById('ttt-view').classList.remove('hidden'); },
      deactivate() { counts.ttt += 1; global.document.getElementById('ttt-view').classList.add('hidden'); },
    });
    mgr.register('uno', {
      viewId: 'uno-view',
      activate() { global.document.getElementById('uno-view').classList.remove('hidden'); },
      deactivate() { counts.uno += 1; global.document.getElementById('uno-view').classList.add('hidden'); },
    });
    mgr.register('eight-ball-pool', {
      viewId: 'pool-view',
      activate() { global.document.getElementById('pool-view').classList.remove('hidden'); },
      deactivate() { counts.pool += 1; global.document.getElementById('pool-view').classList.add('hidden'); },
    });

    mgr.activateGame('uno', {});
    assert.equal(mgr.getActiveGameId(), 'uno');
    assert.equal(global.document.getElementById('uno-view').classList.contains('hidden'), false);

    mgr.deactivateAll();
    mgr.deactivateAll(); // second call should be a no-op
    assert.deepEqual(counts, { ttt: 0, uno: 1, pool: 0 });
    assert.equal(mgr.getActiveGameId(), null);
    assert.equal(global.document.getElementById('uno-view').classList.contains('hidden'), true);
  } finally {
    global.document = prevDocument;
  }
});

test('game-lifecycle: throwing deactivate does not block switching or hiding views', async () => {
  const prevDocument = global.document;
  global.document = createMockDocument(['broken-view', 'ok-view']);
  try {
    const { createGameLifecycleManager } = await loadLifecycle();
    const mgr = createGameLifecycleManager();
    let okActivated = false;

    mgr.register('broken', {
      viewId: 'broken-view',
      activate() { global.document.getElementById('broken-view').classList.remove('hidden'); },
      deactivate() { throw new Error('cleanup failure'); },
    });
    mgr.register('ok', {
      viewId: 'ok-view',
      activate() {
        okActivated = true;
        global.document.getElementById('ok-view').classList.remove('hidden');
      },
      deactivate() { global.document.getElementById('ok-view').classList.add('hidden'); },
    });

    mgr.activateGame('broken', {});
    const res = mgr.activateGame('ok', {});
    assert.equal(res.ok, true);
    assert.equal(okActivated, true);
    assert.equal(mgr.getActiveGameId(), 'ok');
    assert.equal(global.document.getElementById('broken-view').classList.contains('hidden'), true);
    assert.equal(global.document.getElementById('ok-view').classList.contains('hidden'), false);
  } finally {
    global.document = prevDocument;
  }
});

test('game-lifecycle: unsupported gameId returns error and hides all views; updateActiveGame guards active game', async () => {
  const prevDocument = global.document;
  global.document = createMockDocument(['ttt-view']);
  try {
    const { createGameLifecycleManager } = await loadLifecycle();
    const mgr = createGameLifecycleManager();
    let updates = 0;

    mgr.register('tic-tac-toe', {
      viewId: 'ttt-view',
      activate() { global.document.getElementById('ttt-view').classList.remove('hidden'); },
      update() { updates += 1; },
      deactivate() { global.document.getElementById('ttt-view').classList.add('hidden'); },
    });

    mgr.activateGame('tic-tac-toe', {});
    assert.equal(mgr.updateActiveGame('uno', {}, 'game-update'), false);
    assert.equal(mgr.updateActiveGame('tic-tac-toe', {}, 'game-update'), true);
    assert.equal(updates, 1);

    const bad = mgr.activateGame('unknown-game', {});
    assert.equal(bad.ok, false);
    assert.equal(mgr.getActiveGameId(), null);
    assert.equal(global.document.getElementById('ttt-view').classList.contains('hidden'), true);
  } finally {
    global.document = prevDocument;
  }
});

test('game-lifecycle: activation failure hides views, resets activeGameId, and returns error', async () => {
  const prevDocument = global.document;
  global.document = createMockDocument(['crash-view']);
  try {
    const { createGameLifecycleManager } = await loadLifecycle();
    const mgr = createGameLifecycleManager();
    let deactivated = false;

    mgr.register('crash-game', {
      viewId: 'crash-view',
      activate() {
        global.document.getElementById('crash-view').classList.remove('hidden');
        throw new Error('render boom');
      },
      deactivate() {
        deactivated = true;
        global.document.getElementById('crash-view').classList.add('hidden');
      },
    });

    const res = mgr.activateGame('crash-game', {});
    assert.equal(res.ok, false);
    assert.equal(res.error, 'render boom');
    assert.equal(deactivated, true);
    assert.equal(mgr.getActiveGameId(), null);
    assert.equal(global.document.getElementById('crash-view').classList.contains('hidden'), true);
  } finally {
    global.document = prevDocument;
  }
});

test('game-lifecycle: notifyFeedback routes to per-game setFeedback adapter', async () => {
  const prevDocument = global.document;
  global.document = createMockDocument(['pool-view', 'ludo-view']);
  try {
    const { createGameLifecycleManager } = await loadLifecycle();
    const mgr = createGameLifecycleManager();
    const received = [];

    mgr.register('eight-ball-pool', {
      viewId: 'pool-view',
      setFeedback(message, options) {
        received.push({ game: 'eight-ball-pool', message, options });
      },
    });
    mgr.register('ludo', {
      viewId: 'ludo-view',
      setFeedback(message, options) {
        received.push({ game: 'ludo', message, options });
      },
    });

    assert.equal(mgr.notifyFeedback('eight-ball-pool', 'Invalid shot', { isError: true, reason: 'move-error' }), true);
    assert.equal(mgr.notifyFeedback('ludo', 'Opponent disconnected', { isError: false, reason: 'opponent-disconnected' }), true);
    assert.equal(mgr.notifyFeedback('missing', 'Nope'), false);
    assert.deepEqual(received, [
      { game: 'eight-ball-pool', message: 'Invalid shot', options: { isError: true, reason: 'move-error' } },
      { game: 'ludo', message: 'Opponent disconnected', options: { isError: false, reason: 'opponent-disconnected' } },
    ]);
  } finally {
    global.document = prevDocument;
  }
});

test('store: resetState restores all room-scoped fields while preserving myName', () => {
  const prevWindow = global.window;
  const prevStorage = global.sessionStorage;
  global.window = {};
  global.sessionStorage = {
    getItem() { return null; },
    setItem() {},
    removeItem() {},
  };

  try {
    const storePath = path.resolve(__dirname, '../../../public/scripts/state/store.js');
    const src = fs.readFileSync(storePath, 'utf8')
      .replace(/\bexport\s+function\s+/g, 'function ')
      .replace(/\bexport\s+const\s+/g, 'const ');
    const factory = new Function(`${src}\nreturn { State, resetState };`);
    const { State, resetState } = factory();

    State.myName = 'Tarun';
    State.gameId = 'eight-ball-pool';
    State.gameName = '8-Ball Pool';
    State.roomCode = 'AB12CD';
    State.roomStatus = 'PLAYING';
    State.minPlayers = 3;
    State.maxPlayers = 8;
    State.hasBots = true;
    State.autoStart = true;
    State.readyCheckAt = 123456789;
    State.isHost = true;

    resetState();

    assert.equal(State.myName, 'Tarun');
    assert.equal(State.gameId, 'tic-tac-toe');
    assert.equal(State.gameName, 'Tic Tac Toe');
    assert.equal(State.roomCode, '');
    assert.equal(State.roomStatus, 'IDLE');
    assert.equal(State.minPlayers, 2);
    assert.equal(State.maxPlayers, 2);
    assert.equal(State.hasBots, false);
    assert.equal(State.autoStart, false);
    assert.equal(State.readyCheckAt, null);
    assert.equal(State.isHost, false);
  } finally {
    global.window = prevWindow;
    global.sessionStorage = prevStorage;
  }
});

test('game-lifecycle: updateActiveGame catches adapter exceptions without crashing', async () => {
  const prevDocument = global.document;
  global.document = createMockDocument(['pool-view']);
  try {
    const { createGameLifecycleManager } = await loadLifecycle();
    const mgr = createGameLifecycleManager();

    mgr.register('eight-ball-pool', {
      viewId: 'pool-view',
      activate() { global.document.getElementById('pool-view').classList.remove('hidden'); },
      update() { throw new Error('render crash'); },
      deactivate() { global.document.getElementById('pool-view').classList.add('hidden'); },
    });

    mgr.activateGame('eight-ball-pool', {});
    assert.equal(mgr.updateActiveGame('eight-ball-pool', {}, 'game-update'), false);
    assert.equal(mgr.getActiveGameId(), 'eight-ball-pool');
  } finally {
    global.document = prevDocument;
  }
});
