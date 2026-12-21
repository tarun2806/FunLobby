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

const executablePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));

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
    createPerSocketLimit: 50,
  });
  await new Promise((resolve) => appCtx.server.listen(0, resolve));
  baseUrl = `http://127.0.0.1:${appCtx.server.address().port}`;
  browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
  });
});

after(async () => {
  if (browser) await browser.close();
  if (appCtx) await appCtx.shutdown('BOT_E2E_DONE');
});

async function openPlayerPage(context) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.goto(`${baseUrl}/`);
  await page.waitForSelector('#conn-status.connected');
  return { page, errors };
}

async function launchBotGame(page, createBtnSelector, viewSelector, { botCount = '1', difficulty = 'medium' } = {}) {
  await page.waitForSelector('#home-screen.active');
  await page.click('#mode-bots-btn');
  await page.waitForSelector('#bot-setup-bar:not(.hidden)');
  await page.selectOption('#bot-difficulty-select', difficulty);
  await page.selectOption('#bot-count-select', botCount);
  await page.click(createBtnSelector);
  await page.waitForSelector(`${viewSelector}:not(.hidden)`);
  assert.equal(await page.locator('.game-view:not(.hidden)').count(), 1);
}

async function exitGameToHome(page, returnLobbySelector) {
  await page.click(returnLobbySelector);
  await page.waitForSelector('#lobby-screen.active');
  assert.equal(await page.locator('.game-view:not(.hidden)').count(), 0);
  await page.click('#cancel-lobby-btn');
  await page.waitForSelector('#home-screen.active');
  assert.equal(await page.locator('.game-view:not(.hidden)').count(), 0);
}

test('Complete Browser Automation & Bot Testing across all 12 games + 390x844 mobile', async () => {
  appCtx.resetStateForTests();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const { page, errors } = await openPlayerPage(ctx);

  try {
    // 1. Verify Obsidian Gaming Universe background & Bot Mode setup
    const { bodyBg, tokenBg } = await page.evaluate(() => {
      const token = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
      const probe = document.createElement('div');
      probe.style.backgroundColor = token;
      document.body.appendChild(probe);
      const tokenBg = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return { bodyBg: getComputedStyle(document.body).backgroundColor, tokenBg };
    });
    assert.equal(bodyBg, tokenBg);

    await page.fill('#your-name', 'BotTester');
    await page.click('#mode-bots-btn');
    await page.waitForSelector('#bot-setup-bar:not(.hidden)');
    assert.equal(await page.isDisabled('#create-dg-btn'), true);

    // 2. Tic Tac Toe vs Bot
    await launchBotGame(page, '#create-btn', '#ttt-view');
    await page.locator('#board .cell[data-row="0"][data-col="0"]').click();
    await page.waitForFunction(() => document.querySelectorAll('#board .cell.o').length >= 1);
    assert.ok((await page.locator('#board .cell.x svg.ttt-mark-svg').count()) >= 1);
    await exitGameToHome(page, '#ttt-return-lobby-btn');

    // 3. Connect 4 vs Bot
    await launchBotGame(page, '#create-c4-btn', '#c4-view');
    await page.locator('#c4-board .c4-cell[data-col="3"]').first().click();
    await page.waitForFunction(() => document.querySelectorAll('#c4-board .c4-disc.y').length >= 1);
    await exitGameToHome(page, '#c4-return-lobby-btn');

    // 4. Checkers vs Bot (verify actual board change, bot reply, and turn return to Red)
    await launchBotGame(page, '#create-ck-btn', '#ck-view');
    await page.locator('#ck-board .ck-piece.movable').first().click();
    await page.locator('#ck-board .ck-sq.valid-target').first().click();
    await page.waitForFunction(() => {
      const rows = document.querySelectorAll('#ck-history > div');
      const redActive = document.getElementById('ck-red-card')?.classList.contains('active');
      return rows.length >= 2 && Boolean(redActive);
    });
    await exitGameToHome(page, '#ck-return-lobby-btn');

    // 5. Speed Chess vs Bot (verify e4, bot Black reply, and White active turn)
    await launchBotGame(page, '#create-sc-btn', '#sc-view');
    await page.locator('#sc-board .sc-square[data-r="6"][data-c="4"]').click();
    await page.locator('#sc-board .sc-square[data-r="4"][data-c="4"]').click();
    await page.waitForFunction(() => {
      const row = document.querySelector('#sc-history .sc-move-row');
      const spans = row ? row.querySelectorAll('span') : [];
      const whiteReplyReady = document.getElementById('sc-bar-bottom')?.classList.contains('active');
      return spans.length >= 3 && spans[1]?.textContent?.includes('e4') && Boolean(spans[2]?.textContent?.trim()) && Boolean(whiteReplyReady);
    });
    await exitGameToHome(page, '#sc-return-lobby-btn');

    // 6. Battleship vs Bot
    await launchBotGame(page, '#create-bs-btn', '#bs-view');
    await page.click('#bs-randomize-btn');
    await page.click('#bs-lock-fleet-btn');
    await page.waitForFunction(() => document.querySelectorAll('#bs-enemy-grid .bs-cell.interactive').length > 0);
    await page.locator('#bs-enemy-grid .bs-cell.interactive').first().click();
    await page.waitForFunction(() => document.querySelectorAll('#bs-enemy-grid .bs-cell.cell-hit, #bs-enemy-grid .bs-cell.cell-miss').length >= 1);
    await exitGameToHome(page, '#bs-return-lobby-btn');

    // 7. UNO vs Bot
    await launchBotGame(page, '#create-uno-btn', '#uno-view');
    const playableCount = await page.locator('#uno-hand .uno-card.playable').count();
    if (playableCount > 0) {
      await page.locator('#uno-hand .uno-card.playable').first().click();
      if (await page.locator('#uno-color-modal:not(.hidden)').count()) {
        await page.locator('.uno-color-choice').first().click();
      }
    } else {
      await page.click('#uno-draw-btn');
      if (await page.locator('#uno-pass-btn:not(.hidden)').count()) {
        await page.click('#uno-pass-btn');
      }
    }
    await page.waitForTimeout(700);
    await exitGameToHome(page, '#uno-return-lobby-btn');

    // 8. Ludo vs Bot
    await launchBotGame(page, '#create-ludo-btn', '#ludo-view');
    await page.click('#ludo-roll-btn');
    await page.waitForTimeout(800);
    await exitGameToHome(page, '#ludo-return-lobby-btn');

    // 9. Word Duel vs Bot
    await launchBotGame(page, '#create-wd-btn', '#wd-view');
    assert.equal(await page.locator('#wd-grid .wd-tile').count(), 16);
    await page.locator('#wd-grid .wd-tile').first().click();
    await exitGameToHome(page, '#wd-return-lobby-btn');

    // 10. Quiz Battle vs Bot
    await launchBotGame(page, '#create-qb-btn', '#qb-view');
    await page.locator('.qb-vote-card').first().click();
    await page.waitForSelector('.qb-question-text', { timeout: 8000 });
    await exitGameToHome(page, '#qb-return-lobby-btn');

    // 11. Werewolf vs 4 Bots (min 5 players)
    await launchBotGame(page, '#create-ww-btn', '#ww-view', { botCount: '4' });
    assert.ok((await page.locator('#ww-players-grid .ww-player-card').count()) >= 5);
    await exitGameToHome(page, '#ww-return-lobby-btn');

    // 12. 8-Ball Pool vs Bot
    await launchBotGame(page, '#create-pool-btn', '#pool-view');
    await page.waitForFunction(() => !document.getElementById('pool-shoot-btn')?.disabled);
    await page.click('#pool-shoot-btn');
    await page.waitForFunction(() => {
      const status = document.getElementById('pool-status-text')?.textContent || '';
      return status.length > 0 && !status.includes('Place cue ball and break!');
    });
    await exitGameToHome(page, '#pool-return-lobby-btn');

    // 13. Draw & Guess in Play with Friends mode (Lobby check)
    await page.click('#mode-friends-btn');
    await page.click('#create-dg-btn');
    await page.waitForSelector('#lobby-screen.active');
    assert.equal((await page.textContent('#lobby-capacity-badge')).trim(), '1 / 8 Players');
    await page.click('#cancel-lobby-btn');
    await page.waitForSelector('#home-screen.active');

    // 14. Mobile 390x844 responsive check + Tic Tac Toe vs Bot
    await page.setViewportSize({ width: 390, height: 844 });
    const homeMetrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    assert.ok(homeMetrics.scrollWidth <= homeMetrics.innerWidth, `Mobile home overflow: ${JSON.stringify(homeMetrics)}`);

    await launchBotGame(page, '#create-btn', '#ttt-view');
    await page.locator('#board .cell[data-row="1"][data-col="1"]').click();
    await page.waitForFunction(() => document.querySelectorAll('#board .cell.o').length >= 1);
    const tttMetrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    assert.ok(tttMetrics.scrollWidth <= tttMetrics.innerWidth, `Mobile TTT overflow: ${JSON.stringify(tttMetrics)}`);

    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
});
