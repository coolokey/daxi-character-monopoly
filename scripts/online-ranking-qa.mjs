import { chromium, expect } from '@playwright/test';
import fs from 'node:fs/promises';

const url = process.env.QA_URL || 'http://127.0.0.1:4173/';
const out = process.env.QA_OUT || 'qa/dev-015-online';
await fs.mkdir(out, { recursive: true });

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});

const errors = [];
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('pageerror', e => errors.push(e.message));

await page.addInitScript(() => {
  localStorage.setItem('daxi-settings', JSON.stringify({ reduced: true, muted: true }));
  localStorage.removeItem('daxi-online-v1');
});

await page.goto(url, { waitUntil: 'networkidle' });
await page.locator('#start-game').click();
await page.locator('#launch-game').click();

// 1. Class+Seat+PIN dual-track login
await expect(page.locator('#account-btn')).toContainText('登入');
await expect(page.locator('#blitz-dot')).toContainText('0/3');
await page.locator('#account-btn').click();
await expect(page.locator('#pin-class')).toBeVisible();
await page.locator('#pin-class').fill('803');
await page.locator('#pin-seat').fill('12');
await page.locator('#pin-code').fill('2468');
await page.locator('#pin-nick').fill('溪羽神算');
await page.locator('#pin-submit-btn').click();
await expect(page.locator('#account-btn')).toContainText('803・溪羽神算');
await expect(page.locator('.profile-card')).toContainText('溪羽神算');
await page.screenshot({ path: `${out}/desktop-account.png`, fullPage: true });
await page.locator('#close-modal').click();

// 2. Daily 3-Question Blitz with reading-time check (< 1.5s nudge) and completion
await page.locator('#blitz-btn').click();
await expect(page.locator('#blitz-options .option').first()).toBeVisible();
await page.locator('#blitz-options .option').first().click();
await expect(page.locator('.blitz-read-nudge')).toBeVisible();

for (let i = 0; i < 3; i++) {
  await page.waitForTimeout(1600);
  const count = await page.locator('#blitz-options .option').count();
  for (let j = 0; j < count; j++) {
    const btn = page.locator('#blitz-options .option').nth(j);
    if (!(await btn.isDisabled())) {
      await btn.click();
      if (await page.locator('#blitz-next-btn').isVisible()) break;
    }
  }
  await expect(page.locator('#blitz-next-btn')).toBeVisible();
  await page.locator('#blitz-next-btn').click();
}

await expect(page.locator('.blitz-summary')).toContainText('連勝火苗：1 天');
await expect(page.locator('#blitz-btn')).toHaveClass(/done/);
await page.screenshot({ path: `${out}/desktop-blitz-done.png`, fullPage: true });

// 3. Open 4-tab Honor Leaderboard directly from completion card
await page.locator('#blitz-done-rank').click();
await expect(page.locator('.rank-row').first()).toBeVisible();
await expect(page.locator('.rank-summary-bar')).toContainText('803・溪羽神算');
await page.screenshot({ path: `${out}/desktop-leaderboard-class.png`, fullPage: true });

for (const tab of ['league', 'helper', 'explorer']) {
  await page.locator(`[data-rank-tab="${tab}"]`).click();
  await expect(page.locator('.rank-row.is-me')).toBeVisible();
}
await page.locator('[data-rank-tab="league"]').click();
await page.screenshot({ path: `${out}/desktop-leaderboard-league.png`, fullPage: true });
await page.locator('#rank-close').click();

// 4. Mobile 390x844 viewport responsiveness check
await page.setViewportSize({ width: 390, height: 844 });
const mainMobileNoOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
expect(mainMobileNoOverflow).toBe(true);
await expect(page.locator('#blitz-btn')).toBeVisible();
await expect(page.locator('#rank-btn')).toBeVisible();
await expect(page.locator('#account-btn')).toBeVisible();

await page.locator('#rank-btn').click();
const modalMobileNoOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
expect(modalMobileNoOverflow).toBe(true);
await page.screenshot({ path: `${out}/mobile-topbar-rank.png`, fullPage: true });
await page.locator('#rank-close').click();

await browser.close();
expect(errors).toEqual([]);
const report = {
  url,
  classPinLoginVerified: true,
  dailyBlitzReadingNudgeAndCompletion: true,
  allFourLeaderboardTabsVerified: true,
  mobileNoOverflow: mainMobileNoOverflow && modalMobileNoOverflow,
  errors,
};
await fs.writeFile(`${out}/report.json`, JSON.stringify(report, null, 2));
console.log(report);
