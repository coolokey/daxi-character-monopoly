import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const base = process.env.QA_URL || 'http://127.0.0.1:4190/';
const built = process.env.QA_BUILT === '1';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
const isSceneRequest = url => (built ? /\/assets\/scene-[^/]+\.js(?:\?|$)/ : /\/src\/scene\.js(?:\?|$)/).test(url);

async function startPractice(page) {
  await page.click('#start-practice-btn');
  await page.click('#launch-practice');
}

try {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport });
    const sceneRequests = [];
    const errors = [];
    page.on('request', request => { if (isSceneRequest(request.url())) sceneRequests.push(request.url()); });
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base, { waitUntil: 'networkidle' });
    assert.deepEqual(sceneRequests, [], '首頁不應預先下載校園場景程式');
    await startPractice(page);
    await page.waitForSelector('#board', { state: 'visible', timeout: 20000 });
    await page.waitForFunction(() => Boolean(document.querySelector('#board')?._cameraTelemetry), undefined, { timeout: 20000 });
    assert.ok(sceneRequests.length > 0, '開始遊戲後應下載校園場景程式');
    assert.deepEqual(errors, [], '進入校園 3D 場景不應有頁面錯誤');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, '頁面不應水平溢位');
    console.log(JSON.stringify({ viewport, firstScreenSceneRequests: 0, onDemandSceneRequests: sceneRequests.length, boardVisible: true, errors }));
    await page.close();
  }

  const fallbackPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await fallbackPage.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      return kind === 'webgl' || kind === 'webgl2' ? null : getContext.call(this, kind, ...args);
    };
  });
  await fallbackPage.goto(base, { waitUntil: 'networkidle' });
  await startPractice(fallbackPage);
  await fallbackPage.waitForSelector('#fallback', { state: 'visible', timeout: 20000 });
  console.log(JSON.stringify({ webglFallbackVisible: true }));
} finally {
  await browser.close();
}
