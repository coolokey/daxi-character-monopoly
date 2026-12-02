import { chromium } from '@playwright/test';
import fs from 'node:fs/promises';

const base = process.env.QA_URL || 'http://127.0.0.1:5173/';
const out = process.env.QA_OUT || 'qa/k13-marble-preview';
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

    await page.evaluate(async () => {
      document.querySelector('#modal')?.close();
      const { createMarbleView } = await import('/src/marble-ui.js');
      const { HEROES } = await import('/src/characters.js');
      const view = createMarbleView({
        playerName: '溪羽',
        hero: HEROES[0],
        question: {
          title: '走廊秩序',
          action: '走廊有人跌倒時，最恰當的反應是？',
          options: [
            { text: '先停下關懷並視情況找師長協助', good: true, feedback: '熱心又冷靜，太讚了！' },
            { text: '拍照取笑再快跑離開', good: false, feedback: '這樣會讓受傷同學更難過喔。' },
            { text: '假裝沒看到直接跨過去', good: false, feedback: '多一分關懷，校園會更溫暖！' },
          ],
        },
        reducedMotion: false,
      });
      window.__marbleQaView = view;
    });

    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}/marble-prep-${viewport.width}x${viewport.height}.png` });

    // Answer right -> unlock shield -> launch!
    await page.click('#marble-overlay [data-marble-q="0"]');
    await page.waitForSelector('#marble-launch-btn', { timeout: 5000 });
    await page.click('#marble-launch-btn');
    await page.waitForSelector('#marble-nudge-left', { timeout: 5000 });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${out}/marble-rolling-${viewport.width}x${viewport.height}.png` });

    // Wait for marble to land cleanly in bottom slot (max 18s)
    await page.waitForSelector('#marble-collect-btn', { timeout: 18000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/marble-done-${viewport.width}x${viewport.height}.png` });

    console.log(JSON.stringify({
      viewport,
      errors,
      overflow: await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      marbleVisible: await page.locator('#marble-overlay').isVisible(),
      doneText: await page.locator('.marble-prize-text').textContent(),
    }));
    await page.close();
  }
} finally {
  await browser.close();
}
