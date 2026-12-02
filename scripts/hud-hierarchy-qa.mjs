import { chromium, expect } from '@playwright/test';
import fs from 'node:fs/promises';

const url = process.env.QA_URL || 'http://127.0.0.1:4188/';
const out = process.env.QA_OUT || 'qa/dev-046-hud';
await fs.mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
const errors = [];

async function startLocalGame(page, count) {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.locator(`[data-count="${count}"]`).click();
  await page.locator('#start-game').click();
  await page.locator('#launch-game').click();
  await expect(page.locator('#board')).toBeVisible();
  await expect(page.locator('body')).toHaveClass(/local-turn/);
  await expect(page.locator('#active-player h2')).toHaveText('玩家 1');
  await expect(page.locator('#players-bar .player-card')).toHaveCount(count);
  await expect(page.locator('#top-tools > button')).toHaveCount(1);
  await expect(page.locator('#menu-online-actions > button')).toHaveCount(3);
}

async function checkViewport(page, width, height, label) {
  await page.setViewportSize({ width, height });
  const result = await page.evaluate(() => {
    const rect = selector => document.querySelector(selector).getBoundingClientRect();
    const players = rect('#players-bar'), dock = rect('.action-dock');
    const overlap = players.left < dock.right && players.right > dock.left && players.top < dock.bottom && players.bottom > dock.top;
    const active = rect('#active-player'), menu = rect('#journey-btn');
    return {
      noHorizontalOverflow: document.documentElement.scrollWidth <= innerWidth,
      playersDockClear: !overlap,
      activeVisible: active.left >= 0 && active.right <= innerWidth && active.top >= 0 && active.bottom <= innerHeight,
      menuVisible: menu.left >= 0 && menu.right <= innerWidth && menu.top >= 0 && menu.bottom <= innerHeight,
      activeBorder: getComputedStyle(document.querySelector('#active-player')).borderTopColor,
      glass: getComputedStyle(document.querySelector('#players-bar')).backdropFilter,
    };
  });
  console.log(label, result);
  expect(result.noHorizontalOverflow).toBe(true);
  expect(result.playersDockClear).toBe(true);
  expect(result.activeVisible).toBe(true);
  expect(result.menuVisible).toBe(true);
  expect(result.glass).toContain('blur');
  await page.screenshot({ path: `${out}/${label}.png` });
}

try {
  const home = await browser.newPage({ viewport: { width: 390, height: 844 } });
  home.on('pageerror', e => errors.push(e.message));
  await home.goto(url, { waitUntil: 'networkidle' });
  await expect(home.locator('#top-tools > button')).toHaveCount(4);
  expect(await home.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await home.screenshot({ path: `${out}/home-mobile.png` });
  await home.close();

  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('daxi-settings', JSON.stringify({ reduced: true, muted: true })));
  await startLocalGame(page, 2);
  await checkViewport(page, 1440, 900, 'two-desktop');

  await page.locator('#journey-btn').click();
  await expect(page.locator('#journey-drawer')).toBeVisible();
  for (const id of ['sound-btn', 'fullscreen-btn', 'settings-btn', 'guide-btn', 'learning-btn', 'account-btn', 'rank-btn', 'blitz-btn']) {
    await expect(page.locator(`#${id}`)).toBeVisible();
  }
  await page.locator('#sound-btn').click();
  await expect(page.locator('#sound-btn')).toHaveText('音樂：開');
  await page.locator('#settings-btn').click();
  await expect(page.locator('#music-volume-setting')).toBeVisible();
  await page.locator('#close-modal').click();
  await page.locator('#journey-btn').click();
  await page.locator('#learning-btn').click();
  await expect(page.locator('#modal')).toBeVisible();
  await page.locator('#close-modal').click();
  await page.locator('#journey-btn').click();
  await page.locator('#journey-close').click();
  await expect(page.locator('#journey-drawer')).toBeHidden();
  await page.locator('#bag-btn').click();
  await expect(page.locator('#modal')).toBeVisible();
  await page.locator('#close-modal').click();
  await page.locator('#home-view').click();
  await page.locator('#focus-btn').click();
  await page.locator('[data-dice-count="2"]').click();
  await expect(page.locator('#dice-second')).toBeVisible();

  await checkViewport(page, 390, 844, 'two-mobile');
  const firstTurnBorder = await page.locator('#active-player').evaluate(el => getComputedStyle(el).borderTopColor);
  await page.locator('#journey-btn').click();
  await expect(page.locator('#journey-drawer')).toBeVisible();
  await expect(page.locator('#sound-btn')).toBeVisible();
  await page.screenshot({ path: `${out}/mobile-menu.png` });
  await page.locator('#journey-close').click();
  await checkViewport(page, 320, 568, 'two-narrow');
  await checkViewport(page, 844, 390, 'two-landscape');
  await page.addInitScript(() => {
    const key = 'daxi-kindness-v4';
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved) {
      saved.current = 1;
      saved.turn = 2;
      localStorage.setItem(key, JSON.stringify(saved));
    }
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#resume-game').click();
  await expect(page.locator('#active-player h2')).toHaveText('玩家 2');
  const secondTurnBorder = await page.locator('#active-player').evaluate(el => getComputedStyle(el).borderTopColor);
  expect(secondTurnBorder).not.toBe(firstTurnBorder);
  await expect(page.locator('#players-bar .player-card.active')).toContainText('玩家 2');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${out}/second-player-mobile.png` });
  await page.close();

  const four = await browser.newPage({ viewport: { width: 390, height: 844 } });
  four.on('pageerror', e => errors.push(e.message));
  await four.addInitScript(() => localStorage.setItem('daxi-settings', JSON.stringify({ reduced: true, muted: true })));
  await startLocalGame(four, 4);
  await checkViewport(four, 390, 844, 'four-mobile');
  await four.locator('#journey-btn').click();
  await expect(four.locator('#settings-btn')).toBeVisible();
  await four.locator('#journey-close').click();
  expect(errors).toEqual([]);
  console.log({ localTwoPlayers: true, localFourPlayers: true, menuActions: true, coreActions: true, errors });
} finally {
  await browser.close();
}
