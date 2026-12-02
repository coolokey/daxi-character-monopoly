import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { createPracticeGame, SAVE_KEY } from '../src/engine.js';
import { HEROES } from '../src/characters.js';
import { ROUTE } from '../src/data.js';
import { CARNIVAL_BOOTH_TILES } from '../src/minigames/booth-tiles.js';

const base = process.env.QA_URL || 'http://127.0.0.1:4190/';
const built = process.env.QA_BUILT === '1';
const browser = await chromium.launch({ channel: 'chrome', headless: true });

try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const boothRequests = [];
  const errors = [];
  page.on('request', request => {
    if ((built ? /\/assets\/(host|registry)-[^/]+\.js(?:\?|$)/ : /\/src\/minigames\/(host|registry|adapters\/[^/]+)\.js(?:\?|$)/).test(request.url())) {
      boothRequests.push(request.url());
    }
  });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base, { waitUntil: 'networkidle' });
  assert.deepEqual(errors, [], '首頁不應有頁面錯誤');
  assert.deepEqual(boothRequests, [], '首頁不應預先下載攤位宿主與轉接器');

  if (!built) {
    const loaded = await page.evaluate(async () => {
      const [{ mountBoothMinigame }, { getMinigameAdapter }] = await Promise.all([
        import('/src/minigames/host.js'),
        import('/src/minigames/registry.js'),
      ]);
      return typeof mountBoothMinigame === 'function' && Boolean(getMinigameAdapter('b05'));
    });
    assert.equal(loaded, true, '進入攤位時應能載入宿主與轉接器');
    assert.ok(boothRequests.length > 0, '進入攤位後應下載攤位程式');
  }

  const game = createPracticeGame(HEROES[0].id);
  const tileIndex = CARNIVAL_BOOTH_TILES[0];
  game.players[0].position = tileIndex;
  game.phase = 'event';
  game.queue = [{ kind: 'minigame', id: 'qa-booth-b05', gameId: 'b05', tileIndex, zone: ROUTE[tileIndex].zone }];
  const playPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const playErrors = [];
  const playBoothRequests = [];
  playPage.on('pageerror', error => playErrors.push(error.message));
  playPage.on('request', request => {
    if ((built ? /\/assets\/(host|registry)-[^/]+\.js(?:\?|$)/ : /\/src\/minigames\/(host|registry|adapters\/[^/]+)\.js(?:\?|$)/).test(request.url())) playBoothRequests.push(request.url());
  });
  await playPage.addInitScript(([key, value]) => localStorage.setItem(key, value), [SAVE_KEY, JSON.stringify(game)]);
  await playPage.goto(base, { waitUntil: 'networkidle' });
  await playPage.click('#resume-game');
  await playPage.waitForSelector('#minigame-host [data-mg-q="0"]', { timeout: 10000 });
  await playPage.click('#minigame-host [data-mg-q="0"]');
  await playPage.click('#mg-start-btn');
  assert.equal(await playPage.locator('#minigame-host canvas').isVisible(), true, '續玩應能進入攤位遊戲');
  assert.deepEqual(playErrors, [], '攤位進場不應有頁面錯誤');
  assert.ok(playBoothRequests.length > 0, '進入攤位後應下載攤位程式');

  if (!built) {
    const retryPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await retryPage.addInitScript(([key, value]) => localStorage.setItem(key, value), [SAVE_KEY, JSON.stringify(game)]);
    await retryPage.route('**/src/minigames/host.js', route => route.abort());
    await retryPage.goto(base, { waitUntil: 'networkidle' });
    await retryPage.click('#resume-game');
    await retryPage.waitForSelector('#retry-minigame');
    await retryPage.unroute('**/src/minigames/host.js');
    await retryPage.click('#retry-minigame');
    await retryPage.waitForSelector('#resume-game', { timeout: 6000 });
  }

  console.log(JSON.stringify({ built, firstScreenBoothRequests: 0, onDemandBoothRequests: playBoothRequests.length, resumedBoothVisible: true, failedLoadCanResume: !built, errors: [...errors, ...playErrors] }));
} finally {
  await browser.close();
}
