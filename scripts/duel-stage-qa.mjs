import { chromium, expect } from '@playwright/test';

const baseUrl = process.env.QA_URL || 'http://127.0.0.1:5173/';
const browser = await chromium.launch({ channel: 'chrome', headless: true });

try {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.evaluate(async () => {
      document.querySelector('#modal')?.close();
      const { createDuelView } = await import('/src/duel/view.js');
      const state = {
        kind: 'practice', status: 'playing', challenger: { id: 'a', name: '玩家甲', hero: 'basketball-ace' },
        opponent: { id: 'b', name: '玩家乙', hero: 'track-sprinter' },
        health: [50, 50], scores: [0, 0], eligible: ['a', 'b'], questionIndex: 0,
        question: { prompt: '7 × 8 = ?', choices: ['54', '55', '56', '57'] }, eventSeq: 0,
      };
      window.__duelQa = { state, view: createDuelView({ onCancel: () => { window.__duelCancelled = true; } }) };
      window.__duelQa.view.update(state, 'a');
    });
    await expect(page.locator('.duel-arena')).toBeVisible();
    await expect(page.locator('.duel-fighter img')).toHaveCount(2);
    await expect.poll(() => page.locator('.duel-fighter img').evaluateAll(images => images.every(image => image.complete && image.naturalWidth > 0))).toBe(true);
    const scene = await page.locator('.duel-arena').evaluate(element => getComputedStyle(element).backgroundImage);
    if (!scene.includes('daxi-gate')) throw new Error('對決舞台並非校門口');
    const sceneUrl = scene.match(/url\("?([^"\)]+)/)?.[1];
    const sceneStatus = await page.evaluate(url => fetch(url).then(response => response.status), sceneUrl);
    if (sceneStatus !== 200) throw new Error(`校門口背景圖片載入失敗：${sceneStatus}`);
    await page.evaluate(() => {
      const { state, view } = window.__duelQa;
      state.eventSeq = 1;
      state.lastEvent = { seq: 1, player: 'a', correct: true };
      state.health = [50, 40];
      state.scores = [1, 0];
      state.questionIndex = 1;
      view.update(state, 'a');
    });
    await expect(page.locator('.duel-fighter-left img')).toHaveAttribute('src', /basketball-ace\/attack\.webp/);
    await expect(page.locator('.duel-effect-hit')).toBeVisible();
    await expect(page.locator('.duel-effect-hit b')).toHaveText('灌籃光波');
    await expect(page.locator('.duel-fighter-right .duel-health')).toHaveAttribute('aria-label', '生命值 40');
    const stableOnPoll = await page.evaluate(() => {
      const image = document.querySelector('.duel-fighter-left img');
      window.__duelQa.view.update(window.__duelQa.state, 'a');
      return image === document.querySelector('.duel-fighter-left img');
    });
    if (!stableOnPoll) throw new Error('輪詢同步打斷角色攻擊動畫');
    await page.screenshot({ path: `qa/duel-stage-${viewport.width}.png`, fullPage: true });
    await expect(page.locator('.duel-fighter-left img')).toHaveAttribute('src', /basketball-ace\/idle\.webp/, { timeout: 3000 });
    await page.evaluate(() => {
      const { state, view } = window.__duelQa;
      state.eventSeq = 2;
      state.lastEvent = { seq: 2, player: 'b', correct: false };
      view.update(state, 'a');
    });
    await expect(page.locator('.duel-fighter-right img')).toHaveAttribute('src', /track-sprinter\/attack\.webp/);
    await expect(page.locator('.duel-effect-miss')).toBeVisible();
    const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    if (horizontalOverflow) throw new Error('對決畫面水平溢位');
    await page.locator('#duel-leave').click();
    const cancelled = await page.evaluate(() => window.__duelCancelled);
    if (!cancelled) throw new Error('認輸返回沒有回呼');
    expect(errors).toEqual([]);
    await page.close();
  }
  const practice = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const practiceErrors = [];
  practice.on('pageerror', error => practiceErrors.push(error.message));
  await practice.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await practice.locator('#practice-duel-solo').click();
  await expect(practice.locator('.duel-arena')).toBeVisible();
  await expect(practice.locator('.duel-question')).toBeVisible();
  const gameScene = await practice.locator('.duel-arena').evaluate(element => getComputedStyle(element).backgroundImage);
  if (!gameScene.includes('daxi-gate')) throw new Error('實際練習入口未進入校門口舞台');
  await practice.locator('#duel-leave').click();
  await expect(practice.locator('.duel-overlay')).toHaveCount(0);
  expect(practiceErrors).toEqual([]);
  await practice.close();
  console.log('DD2P 校門口舞台：桌機／手機角色、攻擊、HP 與畫面驗收通過');
} finally {
  await browser.close();
}
