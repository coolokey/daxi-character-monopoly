import { chromium } from '@playwright/test';
import fs from 'node:fs/promises';

const base = process.env.QA_URL || 'http://127.0.0.1:5173/';
const out = process.env.QA_OUT || 'qa/race-preview';
const playerCount = Math.max(2, Math.min(30, Number(process.env.QA_PLAYERS) || 6));
await fs.mkdir(out, { recursive: true });
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});

try {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.evaluate(async count => {
      document.querySelector('#modal')?.close();
      const { HEROES } = await import('/src/characters.js');
      const { createRaceView } = await import('/src/race-ui.js');
      const players = Array.from({ length: count }, (_, i) => {
        const hero = HEROES[i % HEROES.length];
        return {
          userId: `u${i}`,
          nickname: `${hero.name} ${i + 1}`,
          heroId: hero.id,
        };
      });
      const view = createRaceView(players, 'u0', () => {}, () => {});
      window.__raceQaView = view;
      view.update({
        status: 'running',
        progress: Object.fromEntries(players.map((p, i) => [p.userId, { step: Math.max(0, 8 - (i % 5) * 2) }])),
      });
      view.showQuestion({
        id: 1,
        prompt: '走廊有人跌倒，先怎麼做？',
        choices: ['停下並確認狀況，必要時找老師', '從旁邊跳過去', '拍照取笑', '裝作沒看見'],
      });
    }, playerCount);
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${out}/race-${viewport.width}x${viewport.height}.png` });
    console.log(JSON.stringify({
      viewport,
      errors,
      overflow: await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      raceVisible: await page.locator('#race-overlay').isVisible(),
      bgLoaded: await page.evaluate(() => {
        const img = document.querySelector('.race-bg-art');
        return Boolean(img && img.complete && img.naturalWidth > 0);
      }),
    }));
    await page.evaluate(() => window.__raceQaView.update({
      status: 'finished',
      winner: 'u0',
      runnerUp: 'u1',
      roster: ['u0', 'u1'],
      progress: { u0: { step: 10 }, u1: { step: 8 } },
    }));
    if (!(await page.locator('.race-return').isVisible())) throw new Error('競速結算返回按鈕未顯示');
    await page.close();
  }
} finally {
  await browser.close();
}
