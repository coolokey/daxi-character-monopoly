import { chromium, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import { ROUTE, ROOMS } from '../src/data.js';
import { createGame, grantItem, SAVE_KEY } from '../src/engine.js';

const url = process.env.QA_URL || 'http://127.0.0.1:4173/';
const out = process.env.QA_OUT || 'qa/dev-006-items';
await fs.mkdir(out, { recursive: true });

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});

const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));

await page.addInitScript(() => {
  localStorage.setItem('daxi-settings', JSON.stringify({ reduced: true, muted: true }));
});

await page.goto(url, { waitUntil: 'networkidle' });
await page.locator('#start-game').click();
await page.locator('#launch-game').click();

// 1. Verify bag button and initial state on desktop.
await expect(page.locator('#bag-btn')).toBeVisible();
await expect(page.locator('#bag-btn')).toBeInViewport();
await expect(page.locator('#bag-count')).toHaveText('0／3');

// 2. Open co-op shop, buy remote-dice, and roll exact 1 step onto chance card.
await page.locator('#bag-btn').click();
await expect(page.locator('#modal')).toBeVisible();
await page.locator('[data-bag-tab="shop"]').click();
await page.screenshot({ path: `${out}/desktop-shop.png`, fullPage: true });
await page.locator('[data-buy-item="remote-dice"]').click();
await expect(page.locator('#bag-count')).toHaveText('1／3');

await page.locator('[data-bag-tab="bag"]').click();
await page.locator('[data-use-idx="0"]').click();
await page.locator('[data-remote-step="1"]').click();

// Chance card opens after 1 step.
await expect(page.locator('#accept-card')).toBeVisible();
await page.locator('#accept-card').click();
await expect(page.locator('#modal')).toBeHidden();

// End turn to player 2, buy and activate umbrella shield.
await page.locator('#roll-btn').click();
await page.locator('#bag-btn').click();
await page.locator('[data-bag-tab="shop"]').click();
await page.locator('[data-buy-item="umbrella"]').click();
await page.locator('[data-bag-tab="bag"]').click();
await page.locator('[data-use-idx="0"]').click();
await expect(page.locator('.active-buffs .buff-tag.shield')).toBeVisible();
await page.locator('#bag-close').click();
await page.screenshot({ path: `${out}/desktop-buff-hud.png`, fullPage: true });

// 3. Seed a save right before a non-checkpoint room with magnifier, chicken-soup, megaphone, and toolkit.
const seeded = createGame(2);
const roomIndex = ROUTE.findIndex(t => t.roomId === ROOMS[1].id);
seeded.players[0].position = roomIndex - 1;
seeded.players[0].coins = 800;
grantItem(seeded, 0, 'magnifier');
grantItem(seeded, 0, 'chicken-soup');
grantItem(seeded, 0, 'megaphone');

const page2 = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page2.on('pageerror', e => errors.push(e.message));
await page2.addInitScript(
  ([key, raw]) => {
    localStorage.setItem('daxi-settings', JSON.stringify({ reduced: true, muted: true }));
    localStorage.setItem(key, raw);
  },
  [SAVE_KEY, JSON.stringify(seeded)],
);
await page2.goto(url, { waitUntil: 'networkidle' });
await page2.locator('#resume-game').click();

// Use megaphone to cheer player 2, then buy toolkit.
await page2.locator('#bag-btn').click();
await page2.locator('[data-use-idx="2"]').click();
await page2.locator('[data-cheer-target="1"]').click();
await expect(page2.locator('#bag-count')).toHaveText('2／3');

await page2.locator('[data-bag-tab="shop"]').click();
await page2.locator('[data-buy-item="toolkit"]').click();
await page2.locator('#bag-close').click();
await page.close();

// 3b. Open a fresh page seeded at roomIndex - 1 with remote-dice, chicken-soup, magnifier to verify in-question assists.
const seededRoom = createGame(2);
seededRoom.players[0].position = roomIndex - 1;
seededRoom.players[0].coins = 800;
seededRoom.players[0].items = ['remote-dice', 'chicken-soup', 'magnifier'];

const page3 = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page3.on('pageerror', e => errors.push(e.message));
await page3.addInitScript(
  ([key, raw]) => {
    localStorage.setItem('daxi-settings', JSON.stringify({ reduced: true, muted: true }));
    localStorage.setItem(key, raw);
  },
  [SAVE_KEY, JSON.stringify(seededRoom)],
);
await page3.goto(url, { waitUntil: 'networkidle' });
await page3.locator('#resume-game').click();
await page3.locator('#bag-btn').click();
await page3.locator('[data-use-idx="0"]').click();
await page3.locator('[data-remote-step="1"]').click();

// Wait for room question modal, test chicken-soup and magnifier!
await expect(page3.locator('#use-soup-btn')).toBeVisible();
await page3.locator('#use-soup-btn').click();
await expect(page3.locator('#use-magnifier-btn')).toBeVisible();
await page3.locator('#use-magnifier-btn').click();
await page3.screenshot({ path: `${out}/desktop-room-assist.png`, fullPage: true });

// Answer the remaining enabled choice until correct.
const choiceButtons = page3.locator('[data-choice]:not([disabled])');
const choiceCount = await choiceButtons.count();
for (let i = 0; i < choiceCount; i++) {
  if (await page3.locator('#collect-reward').isVisible()) break;
  const btn = choiceButtons.nth(i);
  if (await btn.isEnabled()) await btn.click();
}
await expect(page3.locator('#collect-reward')).toBeVisible();
await page3.locator('#collect-reward').click();

// Now at showLand(ROOMS[1].id) after answering correctly: buy the classroom!
await expect(page3.locator('#purchase-room')).toBeVisible();
await page3.locator('#purchase-room').click();
await page3.locator('#land-done').click();
await page2.close();

// 4. Mobile 390x844 layout & bag modal checks.
await page3.setViewportSize({ width: 390, height: 844 });
const noOverflow = await page3.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
expect(noOverflow).toBe(true);
await expect(page3.locator('#bag-btn')).toBeInViewport();
await expect(page3.locator('#roll-btn')).toBeInViewport();
await page3.screenshot({ path: `${out}/mobile-hud.png`, fullPage: true });

await page3.locator('#bag-btn').click();
await page3.locator('[data-bag-tab="shop"]').click();
const modalNoOverflow = await page3.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
expect(modalNoOverflow).toBe(true);
await page3.screenshot({ path: `${out}/mobile-shop.png`, fullPage: true });
await page3.locator('#bag-close').click();

expect(errors).toEqual([]);
const report = {
  url,
  desktopShopAndRemoteDice: true,
  umbrellaShieldBadge: true,
  megaphoneCheer: true,
  roomChickenSoupAndMagnifier: true,
  mobileNoOverflow: noOverflow && modalNoOverflow,
  errors,
};
await fs.writeFile(`${out}/report.json`, JSON.stringify(report, null, 2));
console.log(report);
await browser.close();
