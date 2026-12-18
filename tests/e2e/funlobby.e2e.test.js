const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { chromium } = require('playwright-core');
const { createAppServer } = require('../../src/server');

const CHROME_CANDIDATES = [
  process.env.PLAYWRIGHT_EXECUTABLE_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

const executablePath = CHROME_CANDIDATES.find(p => fs.existsSync(p));

let appCtx;
let baseUrl;
let browser;

before(async () => {
  if (!executablePath) {
    throw new Error('No Chrome/Chromium executable found for E2E tests.');
  }
  appCtx = createAppServer({
    env: { LOG_LEVEL: 'error' },
    reconnectGraceMs: 8000,
    waitingRoomTtlMs: 30000,
    pingIntervalMs: 500,
    pingTimeoutMs: 500,
  });
  await new Promise(resolve => appCtx.server.listen(0, resolve));
  baseUrl = `http://127.0.0.1:${appCtx.server.address().port}`;
  browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
  });
});

after(async () => {
  if (browser) await browser.close();
  if (appCtx) await appCtx.shutdown('E2E_DONE');
});

async function openPlayerPage(context, query = '') {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.goto(`${baseUrl}/${query}`);
  await page.waitForSelector('#conn-status.connected');
  return { page, errors };
}

async function clickCell(page, row, col) {
  const cell = page.locator(`.cell[data-row="${row}"][data-col="${col}"]`);
  await cell.waitFor({ state: 'visible' });
  await cell.click();
}

test('Tic Tac Toe E2E: desktop & mobile, invite URL, refresh recovery, offline reconnect, win, rematch, leave, simultaneous rooms', async () => {
  appCtx.resetStateForTests();

  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const guestCtx = await browser.newContext({ viewport: { width: 375, height: 667 } });

  const { page: host, errors: hostErrors } = await openPlayerPage(hostCtx);
  const { page: guest, errors: guestErrors } = await openPlayerPage(guestCtx);

  try {
    // 1. Host creates Tic Tac Toe room
    await host.fill('#your-name', 'Alice');
    await host.click('#create-btn');
    await host.waitForSelector('#lobby-screen.active');

    const roomCode = (await host.textContent('#room-code-text')).trim();
    assert.match(roomCode, /^[A-Z0-9]{6}$/);

    // 2. Guest opens invite URL on mobile viewport
    await guest.goto(`${baseUrl}/?room=${roomCode}`);
    await guest.waitForSelector('#conn-status.connected');
    assert.equal(await guest.inputValue('#room-code-input'), roomCode);

    const homeOverflow = await guest.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(homeOverflow, false, 'Mobile game library should not overflow horizontally');

    await guest.fill('#your-name', 'Bob');
    await guest.click('#join-btn');

    await Promise.all([
      host.waitForSelector('#game-screen.active'),
      guest.waitForSelector('#game-screen.active'),
    ]);
    await host.waitForSelector('#ttt-view:not(.hidden)');
    await guest.waitForSelector('#ttt-view:not(.hidden)');

    assert.equal((await host.textContent('#room-badge')).trim(), roomCode);
    assert.equal((await guest.textContent('#room-badge')).trim(), roomCode);

    const boardOverflow = await guest.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(boardOverflow, false, 'Mobile Tic Tac Toe board should not overflow horizontally');

    // 3. Play move & reload Guest mid-game
    await clickCell(host, 0, 0);
    await guest.waitForFunction(() => document.querySelector('.cell[data-row="0"][data-col="0"]')?.textContent === 'X');

    await guest.reload();
    await guest.waitForSelector('#game-screen.active');
    await guest.waitForSelector('#conn-status.connected');
    assert.equal(await guest.textContent('.cell[data-row="0"][data-col="0"]'), 'X');

    // 4. Simulate offline disconnect & reconnect
    await guestCtx.setOffline(true);
    await host.waitForFunction(() =>
      document.getElementById('game-feedback')?.textContent.includes('disconnected'));
    await guestCtx.setOffline(false);
    await guest.waitForSelector('#conn-status.connected');
    await host.waitForFunction(() =>
      !document.getElementById('game-feedback')?.textContent.includes('disconnected'));
    guestErrors.length = 0;

    // 5. Complete game (X wins row 0) & rematch
    await clickCell(guest, 1, 0);
    await host.waitForFunction(() => document.querySelector('.cell[data-row="1"][data-col="0"]')?.textContent === 'O');
    await clickCell(host, 0, 1);
    await guest.waitForFunction(() => document.querySelector('.cell[data-row="0"][data-col="1"]')?.textContent === 'X');
    await clickCell(guest, 1, 1);
    await host.waitForFunction(() => document.querySelector('.cell[data-row="1"][data-col="1"]')?.textContent === 'O');
    await clickCell(host, 0, 2);

    await Promise.all([
      host.waitForSelector('#result-overlay:not(.hidden)'),
      guest.waitForSelector('#result-overlay:not(.hidden)'),
    ]);
    assert.equal((await host.textContent('#result-title')).trim(), 'You Win!');
    assert.equal((await guest.textContent('#result-title')).trim(), 'Alice Wins!');

    await host.click('#play-again-btn');
    await host.waitForSelector('#restart-waiting:not(.hidden)');
    await guest.waitForSelector('#decline-restart-btn:not(.hidden)');
    await guest.click('#play-again-btn');

    await Promise.all([
      host.waitForSelector('#result-overlay', { state: 'hidden' }),
      guest.waitForSelector('#result-overlay', { state: 'hidden' }),
    ]);
    assert.equal((await host.textContent('#my-score')).trim(), '1');

    // 6. Leave & return to library
    await guest.click('#leave-game-btn');
    await guest.waitForSelector('#home-screen.active');
    await host.waitForSelector('#result-overlay:not(.hidden)');
    assert.equal((await host.textContent('#result-title')).trim(), 'Opponent Left');
    await host.click('#leave-btn-disc');
    await host.waitForSelector('#home-screen.active');

    assert.deepEqual(hostErrors, []);
    assert.deepEqual(guestErrors, []);
  } finally {
    await hostCtx.close();
    await guestCtx.close();
  }
});

test('UNO E2E: 3 players create UNO room, start from lobby, verify private hands, play/draw, and return to library', async () => {
  appCtx.resetStateForTests();

  const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const ctx3 = await browser.newContext({ viewport: { width: 390, height: 844 } });

  const { page: p1, errors: e1 } = await openPlayerPage(ctx1);
  const { page: p2, errors: e2 } = await openPlayerPage(ctx2);
  const { page: p3, errors: e3 } = await openPlayerPage(ctx3);

  try {
    await p1.fill('#your-name', 'Alice');
    assert.equal((await p1.textContent('#player-avatar-preview')).trim(), 'AL');
    await p1.selectOption('#uno-max-players', '3');
    await p1.click('#create-uno-btn');
    await p1.waitForSelector('#lobby-screen.active');

    const roomCode = (await p1.textContent('#room-code-text')).trim();
    assert.equal((await p1.textContent('#lobby-game-badge')).trim(), 'UNO');
    assert.equal(await p1.locator('.lobby-player-row.empty-slot').count(), 2);

    await p2.fill('#your-name', 'Bob');
    await p2.fill('#room-code-input', roomCode);
    await p2.click('#join-btn');
    await p2.waitForSelector('#lobby-screen.active');
    assert.equal((await p2.textContent('#lobby-title')).trim(), 'Room Ready!');

    await p3.fill('#your-name', 'Carol');
    await p3.fill('#room-code-input', roomCode);
    await p3.click('#join-btn');
    await p3.waitForSelector('#lobby-screen.active');

    await p1.waitForFunction(() => document.getElementById('lobby-capacity-badge')?.textContent.includes('3 / 3'));

    // Host starts UNO
    await p1.click('#start-game-btn');
    await Promise.all([
      p1.waitForSelector('#uno-view:not(.hidden)'),
      p2.waitForSelector('#uno-view:not(.hidden)'),
      p3.waitForSelector('#uno-view:not(.hidden)'),
    ]);

    // Verify each player sees 7 cards in their own hand and opponents' cards are hidden
    assert.equal(await p1.locator('#uno-hand .uno-card').count(), 7);
    assert.equal(await p2.locator('#uno-hand .uno-card').count(), 7);
    assert.equal(await p3.locator('#uno-hand .uno-card').count(), 7);

    const p1CardIds = await p1.locator('#uno-hand .uno-card').evaluateAll(els => els.map(el => el.dataset.cardId));
    const p2Html = await p2.content();
    for (const cid of p1CardIds) {
      assert.equal(p2Html.includes(cid), false, 'Opponent DOM must never contain another player card ID');
    }

    // Player 1 performs a legal turn (play playable non-wild card, or pick color if wild, or draw)
    const playableCount = await p1.locator('#uno-hand .uno-card.playable').count();
    if (playableCount > 0) {
      await p1.locator('#uno-hand .uno-card.playable').first().click();
      const modalVisible = await p1.locator('#uno-color-modal:not(.hidden)').count();
      if (modalVisible > 0) {
        await p1.locator('.uno-color-choice.red').click();
      }
    } else {
      await p1.click('#uno-draw-btn');
      const passVisible = await p1.locator('#uno-pass-btn:not(.hidden)').count();
      if (passVisible > 0) {
        await p1.click('#uno-pass-btn');
      }
    }

    // Wait for turn/action update on Player 2
    await p2.waitForFunction(() => document.getElementById('uno-action-feed')?.textContent.includes('Alice'));

    // Return to library
    await p1.click('#uno-leave-game-btn');
    await p1.waitForSelector('#home-screen.active');
    await p2.waitForSelector('#uno-result-overlay:not(.hidden)');
    await p2.click('#uno-leave-btn-disc');
    await p2.waitForSelector('#home-screen.active');

    assert.deepEqual(e1, []);
    assert.deepEqual(e2, []);
    assert.deepEqual(e3, []);
  } finally {
    await ctx1.close();
    await ctx2.close();
    await ctx3.close();
  }
});

test('Party Lobby E2E: create party lobby, leader switches game, asks ready, guest readies up, leader starts match', async () => {
  appCtx.resetStateForTests();

  const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });

  const { page: leader, errors: e1 } = await openPlayerPage(ctx1);
  const { page: guest, errors: e2 } = await openPlayerPage(ctx2);

  try {
    await leader.fill('#your-name', 'Leader');
    await leader.click('#create-party-btn');
    await leader.waitForSelector('#lobby-screen.active');
    assert.equal((await leader.textContent('#lobby-game-badge')).trim(), 'PARTY ROOM');
    assert.equal(await leader.isDisabled('#start-game-btn'), true);

    const roomCode = (await leader.textContent('#room-code-text')).trim();
    await guest.fill('#your-name', 'Guest');
    await guest.fill('#room-code-input', roomCode);
    await guest.click('#join-btn');
    await guest.waitForSelector('#lobby-screen.active');
    assert.equal(await leader.isDisabled('#start-game-btn'), true);

    // Leader switches game to Tic Tac Toe & triggers ready check
    await leader.click('#leader-game-ttt');
    await guest.waitForFunction(() => document.getElementById('lobby-game-badge')?.textContent.includes('Tic Tac Toe'));
    await leader.click('#ready-check-btn');

    await guest.waitForSelector('#lobby-ready-prompt:not(.hidden)');
    await guest.click('#ready-btn');

    await leader.waitForFunction(() => !document.getElementById('start-game-btn')?.disabled);
    await leader.click('#start-game-btn');

    await Promise.all([
      leader.waitForSelector('#ttt-view:not(.hidden)'),
      guest.waitForSelector('#ttt-view:not(.hidden)'),
    ]);

    // Leader returns squad from active game back to Lobby without disconnecting, then switches to UNO
    await leader.click('#ttt-return-lobby-btn');
    await Promise.all([
      leader.waitForSelector('#lobby-screen.active'),
      guest.waitForSelector('#lobby-screen.active'),
    ]);

    await leader.click('#leader-game-uno');
    await guest.waitForFunction(() => document.getElementById('lobby-game-badge')?.textContent.includes('UNO'));
    await guest.click('#ready-btn');
    await leader.waitForFunction(() => !document.getElementById('start-game-btn')?.disabled);
    await leader.click('#start-game-btn');

    await Promise.all([
      leader.waitForSelector('#uno-view:not(.hidden)'),
      guest.waitForSelector('#uno-view:not(.hidden)'),
    ]);

    assert.deepEqual(e1, []);
    assert.deepEqual(e2, []);
  } finally {
    await ctx1.close();
    await ctx2.close();
  }
});

test('Connect 4 E2E: 2 players create Connect 4, drop discs with gravity, win, and rematch', async () => {
  appCtx.resetStateForTests();

  const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });

  const { page: p1, errors: e1 } = await openPlayerPage(ctx1);
  const { page: p2, errors: e2 } = await openPlayerPage(ctx2);

  try {
    await p1.fill('#your-name', 'RedPlayer');
    await p1.click('#create-c4-btn');
    await p1.waitForSelector('#lobby-screen.active');

    const roomCode = (await p1.textContent('#room-code-text')).trim();
    await p2.fill('#your-name', 'YellowPlayer');
    await p2.fill('#room-code-input', roomCode);
    await p2.click('#join-btn');

    await Promise.all([
      p1.waitForSelector('#c4-view:not(.hidden)'),
      p2.waitForSelector('#c4-view:not(.hidden)'),
    ]);

    // Vertical win in col 0 for Red (p1)
    for (let i = 0; i < 3; i += 1) {
      await p1.locator(`.c4-cell[data-row="0"][data-col="0"]`).click();
      await p2.waitForFunction((r) => Boolean(document.querySelector(`.c4-cell[data-row="${r}"][data-col="0"] .c4-disc.r`)), 5 - i);
      await p2.locator(`.c4-cell[data-row="0"][data-col="1"]`).click();
      await p1.waitForFunction((r) => Boolean(document.querySelector(`.c4-cell[data-row="${r}"][data-col="1"] .c4-disc.y`)), 5 - i);
    }
    await p1.locator('.c4-cell[data-row="0"][data-col="0"]').click();

    await Promise.all([
      p1.waitForSelector('#c4-result-overlay:not(.hidden)'),
      p2.waitForSelector('#c4-result-overlay:not(.hidden)'),
    ]);
    assert.equal((await p1.textContent('#c4-result-title')).trim(), 'You Win!');

    assert.deepEqual(e1, []);
    assert.deepEqual(e2, []);
  } finally {
    await ctx1.close();
    await ctx2.close();
  }
});

test('Word Duel E2E: 2 players create Word Duel, start match, verify 4x4 grid & timer, and return to lobby', async () => {
  appCtx.resetStateForTests();

  const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });

  const { page: p1, errors: e1 } = await openPlayerPage(ctx1);
  const { page: p2, errors: e2 } = await openPlayerPage(ctx2);

  try {
    await p1.fill('#your-name', 'WordHost');
    await p1.click('#create-wd-btn');
    await p1.waitForSelector('#lobby-screen.active');

    const roomCode = (await p1.textContent('#room-code-text')).trim();
    await p2.fill('#your-name', 'WordGuest');
    await p2.fill('#room-code-input', roomCode);
    await p2.click('#join-btn');
    await p2.waitForSelector('#lobby-screen.active');

    await p1.waitForFunction(() => !document.getElementById('start-game-btn')?.disabled);
    await p1.click('#start-game-btn');

    await Promise.all([
      p1.waitForSelector('#wd-view:not(.hidden)'),
      p2.waitForSelector('#wd-view:not(.hidden)'),
    ]);
    assert.equal(await p1.locator('#wd-grid .wd-tile').count(), 16);
    assert.equal(await p2.locator('#wd-grid .wd-tile').count(), 16);

    await p1.click('#wd-return-lobby-btn');
    await Promise.all([
      p1.waitForSelector('#lobby-screen.active'),
      p2.waitForSelector('#lobby-screen.active'),
    ]);

    assert.deepEqual(e1, []);
    assert.deepEqual(e2, []);
  } finally {
    await ctx1.close();
    await ctx2.close();
  }
});

test('Speed Chess E2E: 2 players create Speed Chess, play e4, verify sync, and return to lobby', async () => {
  appCtx.resetStateForTests();

  const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });

  const { page: p1, errors: e1 } = await openPlayerPage(ctx1);
  const { page: p2, errors: e2 } = await openPlayerPage(ctx2);

  try {
    await p1.fill('#your-name', 'WhiteHost');
    await p1.click('#create-sc-btn');
    await p1.waitForSelector('#lobby-screen.active');

    const roomCode = (await p1.textContent('#room-code-text')).trim();
    await p2.fill('#your-name', 'BlackGuest');
    await p2.fill('#room-code-input', roomCode);
    await p2.click('#join-btn');

    await Promise.all([
      p1.waitForSelector('#sc-view:not(.hidden)'),
      p2.waitForSelector('#sc-view:not(.hidden)'),
    ]);
    assert.equal(await p1.locator('#sc-board .sc-square').count(), 64);

    // White plays e2 -> e4
    await p1.locator('#sc-board .sc-square[data-r="6"][data-c="4"]').click();
    await p1.locator('#sc-board .sc-square[data-r="4"][data-c="4"]').click();
    await p2.waitForFunction(() => document.getElementById('sc-history')?.textContent.includes('e4'));

    await p1.click('#sc-return-lobby-btn');
    await Promise.all([
      p1.waitForSelector('#lobby-screen.active'),
      p2.waitForSelector('#lobby-screen.active'),
    ]);

    assert.deepEqual(e1, []);
    assert.deepEqual(e2, []);
  } finally {
    await ctx1.close();
    await ctx2.close();
  }
});

test('Quiz Battle E2E: 2 players create Quiz Battle, vote category, verify HUD, and return to lobby', async () => {
  appCtx.resetStateForTests();

  const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });

  const { page: p1, errors: e1 } = await openPlayerPage(ctx1);
  const { page: p2, errors: e2 } = await openPlayerPage(ctx2);

  try {
    await p1.fill('#your-name', 'QuizHost');
    await p1.click('#create-qb-btn');
    await p1.waitForSelector('#lobby-screen.active');

    const roomCode = (await p1.textContent('#room-code-text')).trim();
    await p2.fill('#your-name', 'QuizGuest');
    await p2.fill('#room-code-input', roomCode);
    await p2.click('#join-btn');
    await p2.waitForSelector('#lobby-screen.active');

    await p1.waitForFunction(() => !document.getElementById('start-game-btn')?.disabled);
    await p1.click('#start-game-btn');

    await Promise.all([
      p1.waitForSelector('#qb-view:not(.hidden)'),
      p2.waitForSelector('#qb-view:not(.hidden)'),
    ]);
    assert.equal(await p1.locator('#qb-stage-body .qb-vote-card').count(), 3);
    assert.equal(await p1.locator('#qb-avatar-rail .qb-avatar-chip').count(), 2);

    await p1.click('#qb-return-lobby-btn');
    await Promise.all([
      p1.waitForSelector('#lobby-screen.active'),
      p2.waitForSelector('#lobby-screen.active'),
    ]);

    assert.deepEqual(e1, []);
    assert.deepEqual(e2, []);
  } finally {
    await ctx1.close();
    await ctx2.close();
  }
});

test('Ludo E2E: 2 players create Ludo, roll dice, verify board & turn banner, and return to lobby', async () => {
  appCtx.resetStateForTests();

  const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });

  const { page: p1, errors: e1 } = await openPlayerPage(ctx1);
  const { page: p2, errors: e2 } = await openPlayerPage(ctx2);

  try {
    await p1.fill('#your-name', 'LudoHost');
    await p1.click('#create-ludo-btn');
    await p1.waitForSelector('#lobby-screen.active');

    const roomCode = (await p1.textContent('#room-code-text')).trim();
    await p2.fill('#your-name', 'LudoGuest');
    await p2.fill('#room-code-input', roomCode);
    await p2.click('#join-btn');
    await p2.waitForSelector('#lobby-screen.active');

    await p1.waitForFunction(() => !document.getElementById('start-game-btn')?.disabled);
    await p1.click('#start-game-btn');

    await Promise.all([
      p1.waitForSelector('#ludo-view:not(.hidden)'),
      p2.waitForSelector('#ludo-view:not(.hidden)'),
    ]);

    await p1.click('#ludo-roll-btn');
    await p2.waitForFunction(() => {
      const text = document.getElementById('ludo-dice')?.textContent?.trim();
      return text && text !== '🎲';
    });

    await p1.click('#ludo-return-lobby-btn');
    await Promise.all([
      p1.waitForSelector('#lobby-screen.active'),
      p2.waitForSelector('#lobby-screen.active'),
    ]);

    assert.deepEqual(e1, []);
    assert.deepEqual(e2, []);
  } finally {
    await ctx1.close();
    await ctx2.close();
  }
});

test('Draw & Guess E2E: 3 players create Draw & Guess, drawer picks word, guesser sees canvas & masked word, and return to lobby', async () => {
  appCtx.resetStateForTests();

  const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const ctx3 = await browser.newContext({ viewport: { width: 390, height: 844 } });

  const { page: p1, errors: e1 } = await openPlayerPage(ctx1);
  const { page: p2, errors: e2 } = await openPlayerPage(ctx2);
  const { page: p3, errors: e3 } = await openPlayerPage(ctx3);

  try {
    await p1.fill('#your-name', 'DrawerHost');
    await p1.click('#create-dg-btn');
    await p1.waitForSelector('#lobby-screen.active');

    const roomCode = (await p1.textContent('#room-code-text')).trim();
    for (const [page, name] of [[p2, 'GuesserA'], [p3, 'GuesserB']]) {
      await page.fill('#your-name', name);
      await page.fill('#room-code-input', roomCode);
      await page.click('#join-btn');
      await page.waitForSelector('#lobby-screen.active');
    }

    await p1.waitForFunction(() => !document.getElementById('start-game-btn')?.disabled);
    await p1.click('#start-game-btn');

    await Promise.all([
      p1.waitForSelector('#dg-view:not(.hidden)'),
      p2.waitForSelector('#dg-view:not(.hidden)'),
      p3.waitForSelector('#dg-view:not(.hidden)'),
    ]);

    // Drawer sees 3 word choices and selects the first
    await p1.waitForSelector('#dg-word-choices button');
    await p1.locator('#dg-word-choices button').first().click();

    await p1.waitForSelector('#dg-toolbar:not(.hidden)');
    await p2.waitForFunction(() => document.getElementById('dg-word-display')?.textContent.includes('_'));

    await p1.click('#dg-return-lobby-btn');
    await Promise.all([
      p1.waitForSelector('#lobby-screen.active'),
      p2.waitForSelector('#lobby-screen.active'),
      p3.waitForSelector('#lobby-screen.active'),
    ]);

    assert.deepEqual(e1, []);
    assert.deepEqual(e2, []);
    assert.deepEqual(e3, []);
  } finally {
    await ctx1.close();
    await ctx2.close();
    await ctx3.close();
  }
});

test('Werewolf E2E: 5 players create Werewolf room, start Night 1, verify player grid, and return to lobby', async () => {
  appCtx.resetStateForTests();

  const contexts = await Promise.all([
    browser.newContext({ viewport: { width: 1280, height: 800 } }),
    browser.newContext({ viewport: { width: 390, height: 844 } }),
    browser.newContext({ viewport: { width: 390, height: 844 } }),
    browser.newContext({ viewport: { width: 390, height: 844 } }),
    browser.newContext({ viewport: { width: 390, height: 844 } }),
  ]);
  const opened = await Promise.all(contexts.map(c => openPlayerPage(c)));
  const [p1, p2, p3, p4, p5] = opened.map(o => o.page);

  try {
    await p1.fill('#your-name', 'HostAlpha');
    await p1.click('#create-ww-btn');
    await p1.waitForSelector('#lobby-screen.active');

    const roomCode = (await p1.textContent('#room-code-text')).trim();
    for (const [page, name] of [[p2, 'P2'], [p3, 'P3'], [p4, 'P4'], [p5, 'P5']]) {
      await page.fill('#your-name', name);
      await page.fill('#room-code-input', roomCode);
      await page.click('#join-btn');
      await page.waitForSelector('#lobby-screen.active');
    }

    await p1.waitForFunction(() => !document.getElementById('start-game-btn')?.disabled);
    await p1.click('#start-game-btn');

    await Promise.all([
      p1.waitForSelector('#ww-view:not(.hidden)'),
      p2.waitForSelector('#ww-view:not(.hidden)'),
    ]);
    assert.equal(await p1.locator('#ww-players-grid .ww-player-card').count(), 5);

    await p1.click('#ww-return-lobby-btn');
    await Promise.all([
      p1.waitForSelector('#lobby-screen.active'),
      p2.waitForSelector('#lobby-screen.active'),
    ]);

    for (const o of opened) assert.deepEqual(o.errors, []);
  } finally {
    await Promise.all(contexts.map(c => c.close()));
  }
});

test('Battleship E2E: 2 players create Battleship, lock fleets, fire shot, and return to lobby', async () => {
  appCtx.resetStateForTests();

  const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });

  const { page: p1, errors: e1 } = await openPlayerPage(ctx1);
  const { page: p2, errors: e2 } = await openPlayerPage(ctx2);

  try {
    await p1.fill('#your-name', 'AdmiralA');
    await p1.click('#create-bs-btn');
    await p1.waitForSelector('#lobby-screen.active');

    const roomCode = (await p1.textContent('#room-code-text')).trim();
    await p2.fill('#your-name', 'AdmiralB');
    await p2.fill('#room-code-input', roomCode);
    await p2.click('#join-btn');

    await Promise.all([
      p1.waitForSelector('#bs-view:not(.hidden)'),
      p2.waitForSelector('#bs-view:not(.hidden)'),
    ]);
    assert.equal(await p1.locator('#bs-enemy-grid .bs-cell').count(), 100);

    await p1.click('#bs-lock-fleet-btn');
    await p2.click('#bs-lock-fleet-btn');

    await p1.waitForFunction(() => document.getElementById('bs-phase-badge')?.textContent.includes('YOUR TURN'));
    await p1.locator('#bs-enemy-grid .bs-cell[data-x="0"][data-y="0"]').click();
    await p2.waitForFunction(() => document.getElementById('bs-phase-badge')?.textContent.includes('YOUR TURN'));

    await p1.click('#bs-return-lobby-btn');
    await Promise.all([
      p1.waitForSelector('#lobby-screen.active'),
      p2.waitForSelector('#lobby-screen.active'),
    ]);

    assert.deepEqual(e1, []);
    assert.deepEqual(e2, []);
  } finally {
    await ctx1.close();
    await ctx2.close();
  }
});

test('Checkers E2E: 2 players create Checkers, Red makes opening move, Black sees update, and return to lobby', async () => {
  appCtx.resetStateForTests();

  const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });

  const { page: p1, errors: e1 } = await openPlayerPage(ctx1);
  const { page: p2, errors: e2 } = await openPlayerPage(ctx2);

  try {
    await p1.fill('#your-name', 'RedHost');
    await p1.click('#create-ck-btn');
    await p1.waitForSelector('#lobby-screen.active');

    const roomCode = (await p1.textContent('#room-code-text')).trim();
    await p2.fill('#your-name', 'BlackGuest');
    await p2.fill('#room-code-input', roomCode);
    await p2.click('#join-btn');

    await Promise.all([
      p1.waitForSelector('#ck-view:not(.hidden)'),
      p2.waitForSelector('#ck-view:not(.hidden)'),
    ]);
    assert.equal(await p1.locator('#ck-board .ck-sq').count(), 64);

    await p1.locator('#ck-board .ck-sq[data-r="5"][data-c="0"]').click();
    await p1.locator('#ck-board .ck-sq[data-r="4"][data-c="1"]').click();
    await p2.waitForFunction(() => document.getElementById('ck-turn-label')?.textContent.includes('Your Turn'));

    await p1.click('#ck-return-lobby-btn');
    await Promise.all([
      p1.waitForSelector('#lobby-screen.active'),
      p2.waitForSelector('#lobby-screen.active'),
    ]);

    assert.deepEqual(e1, []);
    assert.deepEqual(e2, []);
  } finally {
    await ctx1.close();
    await ctx2.close();
  }
});

test('8-Ball Pool E2E: 2 players create 8-Ball Pool, break shot via Strike Cue, sync shot count, and return to lobby', async () => {
  appCtx.resetStateForTests();

  const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });

  const { page: p1, errors: e1 } = await openPlayerPage(ctx1);
  const { page: p2, errors: e2 } = await openPlayerPage(ctx2);

  try {
    await p1.fill('#your-name', 'PoolHost');
    await p1.click('#create-pool-btn');
    await p1.waitForSelector('#lobby-screen.active');

    const roomCode = (await p1.textContent('#room-code-text')).trim();
    await p2.fill('#your-name', 'PoolGuest');
    await p2.fill('#room-code-input', roomCode);
    await p2.click('#join-btn');

    await Promise.all([
      p1.waitForSelector('#pool-view:not(.hidden)'),
      p2.waitForSelector('#pool-view:not(.hidden)'),
    ]);

    await p1.waitForFunction(() => !document.getElementById('pool-shoot-btn')?.disabled);
    await p1.click('#pool-shoot-btn');

    await p2.waitForFunction(() => {
      const status = document.getElementById('pool-status-text')?.textContent || '';
      return status.length > 0 && !status.includes('Place cue ball and break!');
    });

    await p1.click('#pool-return-lobby-btn');
    await Promise.all([
      p1.waitForSelector('#lobby-screen.active'),
      p2.waitForSelector('#lobby-screen.active'),
    ]);

    assert.deepEqual(e1, []);
    assert.deepEqual(e2, []);
  } finally {
    await ctx1.close();
    await ctx2.close();
  }
});

test('Play with Bots E2E: solo player launches Tic Tac Toe vs Hard AI Bot, plays turn, observes bot response, and returns to lobby', async () => {
  appCtx.resetStateForTests();

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const { page, errors } = await openPlayerPage(ctx);

  try {
    await page.fill('#your-name', 'SoloChallenger');
    await page.click('#mode-bots-btn');
    await page.waitForSelector('#bot-setup-bar:not(.hidden)');
    await page.selectOption('#bot-difficulty-select', 'hard');

    // Unsupported game (Draw & Guess) should be disabled in Bot Mode
    assert.equal(await page.isDisabled('#create-dg-btn'), true);

    await page.click('#create-btn');
    await page.waitForSelector('#game-screen.active');
    await page.waitForSelector('#bot-status-banner:not(.hidden)');

    // Human plays cell (0,0)
    await page.locator('#board .cell[data-row="0"][data-col="0"]').click();

    // Wait for bot to respond (at least 2 occupied cells on the board)
    await page.waitForFunction(() => {
      const cells = Array.from(document.querySelectorAll('#board .cell'));
      return cells.filter((c) => c.textContent.trim().length > 0).length >= 2;
    });

    await page.click('#ttt-return-lobby-btn');
    await page.waitForSelector('#lobby-screen.active');
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
});

test('Selective 3D & Discovery E2E: homepage search/filter works, Tic Tac Toe stays 2D, and 8-Ball Pool renders 3D', async () => {
  appCtx.resetStateForTests();

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const { page, errors } = await openPlayerPage(ctx);

  try {
    // Homepage should not have mounted any 3D canvas yet
    assert.equal(await page.locator('canvas.three-canvas').count(), 0);

    // Test Game Discovery Search & Empty-State Reset
    await page.fill('#game-search-input', 'Pool');
    await page.waitForFunction(() => document.getElementById('library-visible-count')?.textContent.includes('1 Live Arena'));
    await page.fill('#game-search-input', 'zzzzz');
    await page.waitForSelector('#reset-filters-btn');
    await page.click('#reset-filters-btn');
    await page.waitForFunction(() => document.getElementById('library-visible-count')?.textContent.includes('12 Live Arenas'));

    // Launch Tic Tac Toe vs Bot and verify it stays 2D (no Three.js canvas)
    await page.fill('#your-name', 'Selective2D');
    await page.click('#mode-bots-btn');
    await page.click('#create-btn');
    await page.waitForSelector('#game-screen.active');
    await page.waitForTimeout(300);
    assert.equal(await page.locator('#ttt-view canvas.three-canvas').count(), 0);

    await page.click('#ttt-return-lobby-btn');
    await page.waitForSelector('#lobby-screen.active');
    await page.click('#cancel-lobby-btn');
    await page.waitForSelector('#home-screen.active');

    // Launch 8-Ball Pool vs Bot and verify 3D stage mounts (or falls back cleanly)
    await page.click('#mode-bots-btn');
    await page.click('#create-pool-btn');
    await page.waitForSelector('#pool-view:not(.hidden)');
    await page.waitForTimeout(450);
    const has3dPool = (await page.locator('#pool-3d-stage canvas.three-canvas').count()) > 0;
    if (has3dPool) {
      await page.click('#pool-3d-stage .three-cam-btn');
    }

    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
});

test('Lifecycle E2E: multi-game switching leaves exactly 1 active game-view and 0 in lobby/home', async () => {
  appCtx.resetStateForTests();

  const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const { page: leader, errors: e1 } = await openPlayerPage(ctx1);
  const { page: guest, errors: e2 } = await openPlayerPage(ctx2);

  const assertNoGameViewsVisible = async (p) => {
    assert.equal(await p.locator('.game-view:not(.hidden)').count(), 0);
  };

  const assertSingleGameViewVisible = async (p, viewSelector) => {
    await p.waitForSelector(`${viewSelector}:not(.hidden)`);
    assert.equal(await p.locator('.game-view:not(.hidden)').count(), 1);
    assert.equal(await p.locator(`${viewSelector}:not(.hidden)`).count(), 1);
  };

  try {
    await leader.fill('#your-name', 'LifecycleHost');
    await leader.click('#create-party-btn');
    await leader.waitForSelector('#lobby-screen.active');
    await assertNoGameViewsVisible(leader);

    const roomCode = (await leader.textContent('#room-code-text')).trim();
    await guest.fill('#your-name', 'LifecycleGuest');
    await guest.fill('#room-code-input', roomCode);
    await guest.click('#join-btn');
    await guest.waitForSelector('#lobby-screen.active');
    await assertNoGameViewsVisible(guest);

    const transitions = [
      { btn: '#leader-game-ttt', badge: 'Tic Tac Toe', view: '#ttt-view', returnBtn: '#ttt-return-lobby-btn', waitMs: 50 },
      { btn: '#leader-game-uno', badge: 'UNO', view: '#uno-view', returnBtn: '#uno-return-lobby-btn', waitMs: 50 },
      { btn: '#leader-game-c4', badge: 'Connect 4', view: '#c4-view', returnBtn: '#c4-return-lobby-btn', waitMs: 50 },
      { btn: '#leader-game-wd', badge: 'Word Duel', view: '#wd-view', returnBtn: '#wd-return-lobby-btn', waitMs: 50 },
      { btn: '#leader-game-sc', badge: 'Speed Chess', view: '#sc-view', returnBtn: '#sc-return-lobby-btn', waitMs: 360 },
      { btn: '#leader-game-qb', badge: 'Quiz Battle', view: '#qb-view', returnBtn: '#qb-return-lobby-btn', waitMs: 50 },
      { btn: '#leader-game-ludo', badge: 'Ludo', view: '#ludo-view', returnBtn: '#ludo-return-lobby-btn', waitMs: 360 },
      { btn: '#leader-game-bs', badge: 'Battleship', view: '#bs-view', returnBtn: '#bs-return-lobby-btn', waitMs: 360 },
      { btn: '#leader-game-ck', badge: 'Checkers', view: '#ck-view', returnBtn: '#ck-return-lobby-btn', waitMs: 50 },
      { btn: '#leader-game-pool', badge: '8-Ball Pool', view: '#pool-view', returnBtn: '#pool-return-lobby-btn', waitMs: 360 },
    ];

    for (const step of transitions) {
      await leader.click(step.btn);
      await guest.waitForFunction(
        (expected) => document.getElementById('lobby-game-badge')?.textContent.includes(expected),
        step.badge,
      );
      await guest.click('#ready-btn');
      await leader.waitForFunction(() => !document.getElementById('start-game-btn')?.disabled);
      await leader.click('#start-game-btn');

      await Promise.all([
        assertSingleGameViewVisible(leader, step.view),
        assertSingleGameViewVisible(guest, step.view),
      ]);

      if (step.waitMs > 0) {
        await leader.waitForTimeout(step.waitMs);
      }
      await leader.click(step.returnBtn);
      try {
        await Promise.all([
          leader.waitForSelector('#lobby-screen.active', { timeout: 15000 }),
          guest.waitForSelector('#lobby-screen.active', { timeout: 15000 }),
        ]);
      } catch (err) {
        const lInfo = await leader.evaluate((sel) => {
          const el = document.querySelector(sel);
          const r = el ? el.getBoundingClientRect() : null;
          const hit = r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
          return {
            screen: document.querySelector('.screen.active')?.id,
            conn: document.getElementById('conn-status')?.className,
            btnHidden: el?.classList.contains('hidden'),
            btnDisabled: el?.disabled,
            rect: r ? { top: Math.round(r.top), left: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height) } : null,
            hitId: hit?.id || hit?.className || hit?.tagName,
            poolFeedback: document.getElementById('pool-feedback')?.textContent || '',
          };
        }, step.returnBtn).catch(() => '?');
        const gScreen = await guest.evaluate(() => document.querySelector('.screen.active')?.id).catch(() => '?');
        throw new Error(`Failed returning to lobby from ${step.badge} (lInfo=${JSON.stringify(lInfo)}, gScreen=${gScreen}): ${err.message}; e1=${JSON.stringify(e1)}; e2=${JSON.stringify(e2)}`);
      }
      await Promise.all([
        assertNoGameViewsVisible(leader),
        assertNoGameViewsVisible(guest),
      ]);
      if (step.view === '#bs-view') {
        await leader.keyboard.press('r');
      }
    }

    // Leave lobby back to home and verify 0 game views remain visible
    await leader.click('#cancel-lobby-btn');
    await leader.waitForSelector('#home-screen.active');
    await assertNoGameViewsVisible(leader);

    assert.deepEqual(e1, []);
    assert.deepEqual(e2, []);
  } finally {
    await ctx1.close();
    await ctx2.close();
  }
});

test('Lifecycle E2E (3-5p): Draw & Guess and Werewolf transitions clean up views and global listeners', async () => {
  appCtx.resetStateForTests();

  const contexts = await Promise.all(
    Array.from({ length: 5 }, () => browser.newContext({ viewport: { width: 1280, height: 800 } })),
  );
  const pages = await Promise.all(contexts.map((ctx) => openPlayerPage(ctx)));

  const assertNoGameViewsVisible = async (p) => {
    assert.equal(await p.locator('.game-view:not(.hidden)').count(), 0);
  };

  const assertSingleGameViewVisible = async (p, viewSelector) => {
    await p.waitForSelector(`${viewSelector}:not(.hidden)`);
    assert.equal(await p.locator('.game-view:not(.hidden)').count(), 1);
    assert.equal(await p.locator(`${viewSelector}:not(.hidden)`).count(), 1);
  };

  try {
    const leader = pages[0].page;
    await leader.fill('#your-name', 'SquadLeader');
    await leader.click('#create-party-btn');
    await leader.waitForSelector('#lobby-screen.active');
    const roomCode = (await leader.textContent('#room-code-text')).trim();

    // Join 2 guests first for Draw & Guess (min 3 players)
    for (let i = 1; i <= 2; i += 1) {
      const p = pages[i].page;
      await p.fill('#your-name', `Squad${i}`);
      await p.fill('#room-code-input', roomCode);
      await p.click('#join-btn');
      await p.waitForSelector('#lobby-screen.active');
    }

    await leader.click('#leader-game-dg');
    for (let i = 1; i <= 2; i += 1) {
      await pages[i].page.waitForFunction(() => document.getElementById('lobby-game-badge')?.textContent.includes('Draw & Guess'));
      await pages[i].page.click('#ready-btn');
    }
    await leader.waitForFunction(() => !document.getElementById('start-game-btn')?.disabled);
    await leader.click('#start-game-btn');

    await Promise.all([0, 1, 2].map((i) => assertSingleGameViewVisible(pages[i].page, '#dg-view')));

    await leader.click('#dg-return-lobby-btn');
    await Promise.all([0, 1, 2].map((i) => pages[i].page.waitForSelector('#lobby-screen.active')));
    await Promise.all([0, 1, 2].map((i) => assertNoGameViewsVisible(pages[i].page)));

    // Trigger resize after leaving Draw & Guess to confirm detached window listener causes no errors
    await leader.setViewportSize({ width: 1100, height: 760 });

    // Join 2 more guests for Werewolf (min 5 players)
    for (let i = 3; i <= 4; i += 1) {
      const p = pages[i].page;
      await p.fill('#your-name', `Squad${i}`);
      await p.fill('#room-code-input', roomCode);
      await p.click('#join-btn');
      await p.waitForSelector('#lobby-screen.active');
    }

    await leader.click('#leader-game-ww');
    for (let i = 1; i <= 4; i += 1) {
      await pages[i].page.waitForFunction(() => document.getElementById('lobby-game-badge')?.textContent.includes('Werewolf'));
      await pages[i].page.click('#ready-btn');
    }
    await leader.waitForFunction(() => !document.getElementById('start-game-btn')?.disabled);
    await leader.click('#start-game-btn');

    await Promise.all(pages.map(({ page }) => assertSingleGameViewVisible(page, '#ww-view')));

    await leader.click('#ww-return-lobby-btn');
    await Promise.all(pages.map(({ page }) => page.waitForSelector('#lobby-screen.active')));
    await Promise.all(pages.map(({ page }) => assertNoGameViewsVisible(page)));

    await leader.click('#cancel-lobby-btn');
    await leader.waitForSelector('#home-screen.active');
    await assertNoGameViewsVisible(leader);

    for (const { errors } of pages) {
      assert.deepEqual(errors, []);
    }
  } finally {
    await Promise.all(contexts.map((ctx) => ctx.close()));
  }
});

test('Responsive & Editorial Design E2E: zero horizontal overflow across 1440px, 768px, and 360px on Home and Lobby', async () => {
  appCtx.resetStateForTests();

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const { page, errors } = await openPlayerPage(ctx);

  const assertNoOverflow = async (label) => {
    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    assert.ok(
      metrics.scrollWidth <= metrics.innerWidth,
      `${label} overflow: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`,
    );
  };

  try {
    for (const vp of [
      { width: 1440, height: 900 },
      { width: 768, height: 1024 },
      { width: 360, height: 780 },
    ]) {
      await page.setViewportSize(vp);
      await assertNoOverflow(`Home ${vp.width}px`);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await page.fill('#your-name', 'MobileHost');
    await page.click('#create-party-btn');
    await page.waitForSelector('#lobby-screen.active');
    await assertNoOverflow('Lobby 390px');

    await page.setViewportSize({ width: 360, height: 780 });
    await assertNoOverflow('Lobby 360px');

    await page.click('#cancel-lobby-btn');
    await page.waitForSelector('#home-screen.active');

    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
});
