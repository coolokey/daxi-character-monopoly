import { chromium, expect } from '@playwright/test';

const baseUrl = process.env.QA_URL || 'http://127.0.0.1:5181/';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const errors = [];
const pin = String(1000 + Math.floor(Math.random() * 9000));
await context.addInitScript(() => localStorage.setItem('daxi-settings', JSON.stringify({ reduced: true, muted: true })));

async function signIn(page, classCode, nickname) {
  await page.locator('#welcome-login-btn, #welcome-switch-account').click();
  await page.locator('#pin-class').fill(classCode);
  await page.locator('#pin-seat').fill('45');
  await page.locator('#pin-code').fill(pin);
  await page.locator('#pin-nick').fill(nickname);
  await page.locator('#pin-submit-btn').click();
  await expect(page.locator('#acct-logout')).toBeVisible();
  await page.locator('#close-modal').click();
}

try {
  const host = await context.newPage();
  host.on('pageerror', error => errors.push(`host: ${error.message}`));
  await host.goto(baseUrl, { waitUntil: 'networkidle' });
  await signIn(host, '999', '測試房主');
  await host.locator('#open-create-room-btn').click();
  await host.locator('#create-room-submit').click();
  const code = (await host.locator('#lobby-room-code').innerText()).trim();

  const guest = await context.newPage();
  guest.on('pageerror', error => errors.push(`guest: ${error.message}`));
  await guest.setViewportSize({ width: 1280, height: 800 });
  await guest.goto(baseUrl, { waitUntil: 'networkidle' });
  await signIn(guest, '998', '測試房客');
  await guest.locator('#open-join-room-btn').click();
  await guest.locator('#join-room-code').fill(code);
  await guest.locator('#join-room-submit').click();
  await expect(host.locator('#modal-title')).toContainText('2／12');
  await host.locator('#lobby-start-btn').click();
  await expect(host.locator('html')).not.toHaveClass(/loading-scene/, { timeout: 60000 });
  await expect(host.locator('#battle-hud')).toBeVisible();
  await expect(guest.locator('html')).not.toHaveClass(/loading-scene/, { timeout: 60000 });
  await expect(guest.locator('#battle-hud')).toBeVisible();

  await host.locator('#journey-btn').click();
  await host.locator('#settings-btn').click();
  await expect(host.locator('#settings-end-battle')).toBeVisible();
  await expect(host.locator('#restart-btn')).toHaveText('離開對戰畫面');
  await host.locator('#close-modal').click();
  await host.locator('#journey-btn').click();
  await expect(host.locator('#end-battle-btn')).toBeVisible();
  await guest.locator('#journey-btn').click();
  await expect(guest.locator('#end-battle-btn')).toBeHidden();
  await host.locator('#end-battle-btn').click();
  await expect(host.locator('#modal-title')).toContainText('結束本場');
  await host.locator('#cancel-end-battle').click();
  await expect(host.locator('#battle-hud')).toBeVisible();
  await expect(guest.locator('#battle-hud')).toBeVisible();

  await host.locator('#journey-btn').click();
  await host.locator('#end-battle-btn').click();
  await host.locator('#confirm-end-battle').click();
  await expect(host.locator('#modal-title')).toContainText('結算頒獎臺');
  await expect(guest.locator('#modal-title')).toContainText('結算頒獎臺');
  const mobileOverflow = await host.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect(mobileOverflow).toBe(false);
  expect(errors).toEqual([]);
  console.log(JSON.stringify({ code, hostEnded: true, guestReceivedResults: true, mobileOverflow, errors }));
} finally {
  await browser.close();
}
