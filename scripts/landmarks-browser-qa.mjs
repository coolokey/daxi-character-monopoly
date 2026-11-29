import { chromium, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import { ROOMS } from '../src/data.js';
import { createGame, grantLandmarkCard, SAVE_KEY } from '../src/engine.js';

const url = process.env.QA_URL || 'http://127.0.0.1:4173/';
const out = process.env.QA_OUT || 'qa/dev-008-landmarks';
await fs.mkdir(out, { recursive: true });

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});

const errors = [];

// 1. Desktop gacha, landmark album, applying 3D landmark & atlas inspection.
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('pageerror', e => errors.push(e.message));
await page.addInitScript(() => {
  localStorage.setItem('daxi-settings', JSON.stringify({ reduced: true, muted: true }));
});
await page.goto(url, { waitUntil: 'networkidle' });
await page.locator('#start-game').click();
await page.locator('#launch-game').click();

await expect(page.locator('#lm-badge')).toBeHidden();
await page.locator('#bag-btn').click();
await page.locator('[data-bag-tab="shop"]').click();
await expect(page.locator('#buy-gacha-btn')).toBeVisible();
await page.locator('#buy-gacha-btn').click();
await expect(page.locator('#lm-badge')).toBeVisible();
await expect(page.locator('#lm-badge')).toContainText('1');
await page.locator('[data-bag-tab="landmarks"]').click();
await expect(page.locator('.item-card')).toHaveCount(1);
await page.screenshot({ path: `${out}/desktop-gacha-landmarks.png`, fullPage: true });
await page.locator('#bag-close').click();
await page.close();

// 2. Seeded save in 'end' phase owning ROOMS[1] with 2 landmark cards to test 3D placement & atlas.
const seeded = createGame(2);
const roomId = ROOMS[1].id;
seeded.phase = 'end';
seeded.players[0].coins = 800;
seeded.properties[roomId] = { owner: 0, level: 1, style: 'garden' };
grantLandmarkCard(seeded, 0, 'wishing-well');
grantLandmarkCard(seeded, 0, 'balloon');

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

// Open properties -> select ROOMS[1] -> apply wishing-well landmark card.
await page2.locator('#journey-btn').click();
await page2.locator('#properties-btn').click();
await page2.locator(`[data-property="${roomId}"]`).click();
await expect(page2.locator('[data-apply-landmark="0"]')).toBeVisible();
await page2.locator('[data-apply-landmark="0"]').click();
await expect(page2.locator('.land-deed')).toContainText('校園許願井');
await page2.locator('#land-focus').click();
await page2.waitForTimeout(350);
await page2.screenshot({ path: `${out}/desktop-land-applied.png`, fullPage: true });

// Open atlas and verify 5 Golden Pa Award landmark entries + unlocked badge.
await page2.locator('#journey-btn').click();
await page2.locator('#atlas-btn').click();
await expect(page2.locator('.landmark-atlas-card')).toHaveCount(5);
await expect(page2.locator('.landmark-atlas-card .lm-status.unlocked')).toHaveCount(2);
await page2.screenshot({ path: `${out}/desktop-atlas.png`, fullPage: true });
await page2.locator('#close-modal').click();

// 3. Mobile 390x844 layout check for 3-tab bag modal.
await page2.setViewportSize({ width: 390, height: 844 });
await page2.locator('#bag-btn').click();
const mobileNoOverflow = await page2.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
expect(mobileNoOverflow).toBe(true);
await page2.screenshot({ path: `${out}/mobile-bag-tabs.png`, fullPage: true });
await page2.locator('#bag-close').click();
await page2.close();

// 4. Model Gallery: landmarks preset + single landmark inspection + mobile check.
const gallery = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
gallery.on('pageerror', e => errors.push(e.message));
await gallery.goto(new URL('models.html', url).href, { waitUntil: 'networkidle' });
await expect(gallery.locator('[data-preset="landmarks"]')).toBeVisible();
await gallery.locator('[data-preset="landmarks"]').click();
await expect(gallery.locator('.comparison-card')).toHaveCount(3);
await expect(gallery.locator('.comparison-card').first()).toContainText('校園許願井');
await expect(gallery.locator('#webgl-fallback')).toBeHidden();
await gallery.screenshot({ path: `${out}/gallery-landmarks.png`, fullPage: true });

await gallery.locator('#theme-select').selectOption('landmark:star-dome');
await gallery.locator('#show-single').click();
await expect(gallery.locator('.comparison-card')).toHaveCount(1);
await expect(gallery.locator('.comparison-card')).toContainText('星光觀測儀');

await gallery.setViewportSize({ width: 390, height: 844 });
const galleryMobileOk = await gallery.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
expect(galleryMobileOk).toBe(true);
await gallery.close();

expect(errors).toEqual([]);
const report = {
  url,
  gachaAndAlbumVerified: true,
  landmarkAppliedTo3DScene: true,
  atlasShows5Landmarks: true,
  galleryLandmarksPresetAndSingle: true,
  mobileNoOverflow: mobileNoOverflow && galleryMobileOk,
  errors,
};
await fs.writeFile(`${out}/report.json`, JSON.stringify(report, null, 2));
console.log(report);
await browser.close();
