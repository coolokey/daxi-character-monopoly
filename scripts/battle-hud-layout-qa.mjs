import { chromium, expect } from '@playwright/test';
import fs from 'node:fs/promises';

const url = process.env.QA_URL || 'http://127.0.0.1:5173/';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.addInitScript(() => localStorage.setItem('daxi-settings', JSON.stringify({ reduced: true, muted: true })));

try {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.locator('#start-game').click();
  await page.locator('#launch-game').click();

  for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 568 }, { width: 844, height: 390 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(viewport);
    // Reproduce the longest turn-based HUD without creating an online test account.
    await page.locator('#battle-hud').evaluate(hud => {
      hud.innerHTML = '<span>房號 <b>CMD3Z</b> · 6 人</span><span class="battle-timer">輪次 10/20 · ⏳ 30s</span><span>第 30 名 · 9999 分</span><button type="button" id="battle-standings-btn">📊 戰況</button>';
      hud.hidden = false;
      hud.querySelector('button').onclick = () => { hud.dataset.standingsClicked = 'true'; };
    });
    const layout = await page.evaluate(() => {
      const hud = document.querySelector('#battle-hud');
      const dock = document.querySelector('.action-dock');
      const rect = element => element.getBoundingClientRect();
      const h = rect(hud), d = rect(dock);
      const children = [...hud.children].map(rect);
      const inside = children.every(c => c.left >= h.left - 1 && c.right <= h.right + 1 && c.top >= h.top - 1 && c.bottom <= h.bottom + 1);
      const overlap = h.left < d.right && h.right > d.left && h.top < d.bottom && h.bottom > d.top;
      const button = rect(document.querySelector('#battle-standings-btn'));
      return { inside, overlap, buttonInViewport: button.left >= 0 && button.right <= innerWidth && button.top >= 0 && button.bottom <= innerHeight, noHorizontalOverflow: document.documentElement.scrollWidth <= innerWidth, hud: { x: h.x, y: h.y, width: h.width, height: h.height }, dock: { x: d.x, y: d.y, width: d.width, height: d.height } };
    });
    console.log(`${viewport.width}×${viewport.height}`, layout);
    if (process.env.QA_OUT) {
      await fs.mkdir(process.env.QA_OUT, { recursive: true });
      await page.screenshot({ path: `${process.env.QA_OUT}/battle-hud-${viewport.width}x${viewport.height}.png` });
    }
    expect(layout.inside, 'All HUD contents should fit inside the HUD').toBe(true);
    expect(layout.overlap, 'HUD should not overlap the action dock').toBe(false);
    expect(layout.buttonInViewport, 'Standings button should remain visible').toBe(true);
    expect(layout.noHorizontalOverflow).toBe(true);
    await page.locator('#battle-standings-btn').click();
    await expect(page.locator('#battle-hud')).toHaveAttribute('data-standings-clicked', 'true');
  }
  expect(errors).toEqual([]);
} finally {
  await browser.close();
}
