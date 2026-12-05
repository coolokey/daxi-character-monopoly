import { chromium, expect } from '@playwright/test';

const baseUrl = process.env.QA_URL || 'http://127.0.0.1:5173/';
const players = [
  { classCode: process.env.QA_HOST_CLASS, seat: process.env.QA_HOST_SEAT, pin: process.env.QA_HOST_PIN },
  { classCode: process.env.QA_GUEST_CLASS, seat: process.env.QA_GUEST_SEAT, pin: process.env.QA_GUEST_PIN },
];
if (players.some(player => !player.classCode || !player.seat || !player.pin)) {
  throw new Error('請設定 QA_HOST／QA_GUEST 的 CLASS、SEAT、PIN 環境變數');
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const contexts = [];
async function createPlayer(profile) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  contexts.push(context);
  await context.addInitScript(() => localStorage.setItem('daxi-settings', JSON.stringify({ muted: true, reduced: true })));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.locator('#welcome-login-btn, #welcome-switch-account').click();
  await page.locator('#pin-class').fill(profile.classCode);
  await page.locator('#pin-seat').fill(profile.seat);
  await page.locator('#pin-code').fill(profile.pin);
  await page.locator('#pin-nick').fill(`驗證${profile.seat}`);
  await page.locator('#pin-submit-btn').click();
  await expect(page.locator('#acct-logout')).toBeVisible();
  await page.locator('#close-modal').click();
  return { page, errors };
}

try {
  const host = await createPlayer(players[0]);
  const guest = await createPlayer(players[1]);
  await host.page.locator('#practice-duel-create').click();
  await expect(host.page.locator('.duel-waiting')).toBeVisible();
  const waitingText = await host.page.locator('.duel-waiting').innerText();
  const code = waitingText.match(/[A-F0-9]{6}/)?.[0];
  if (!code) throw new Error('找不到練習房號');
  await guest.page.locator('#practice-duel-join').click();
  await guest.page.locator('#duel-practice-code').fill(code);
  await guest.page.locator('#duel-practice-join').click();
  await expect(host.page.locator('.duel-question')).toBeVisible({ timeout: 15000 });
  await expect(guest.page.locator('.duel-question')).toBeVisible({ timeout: 15000 });
  for (let index = 0; index < 5; index++) {
    const prompt = await host.page.locator('.duel-question h2').innerText();
    await expect(guest.page.locator('.duel-question h2')).toHaveText(prompt);
    const parts = prompt.match(/(\d+)\s*([×＋])\s*(\d+)/);
    if (!parts) throw new Error(`無法辨識題目：${prompt}`);
    const answer = parts[2] === '×' ? Number(parts[1]) * Number(parts[3]) : Number(parts[1]) + Number(parts[3]);
    await host.page.locator('.duel-choices button', { hasText: String(answer) }).filter({ hasText: new RegExp(`^${answer}$`) }).click();
    if (index < 4) {
      await expect(host.page.locator('.duel-question span').first()).toHaveText(`第 ${index + 2}／5 題`);
      await expect(guest.page.locator('.duel-question span').first()).toHaveText(`第 ${index + 2}／5 題`);
    }
  }
  await expect(host.page.locator('.duel-result h2')).toHaveText('你贏了！');
  await expect(guest.page.locator('.duel-result h2')).toContainText('對手勝出');
  await host.page.locator('#duel-done').click();
  await guest.page.locator('#duel-done').click();
  await expect(host.page.locator('#practice-duel-solo')).toBeVisible();
  await expect(guest.page.locator('#practice-duel-solo')).toBeVisible();
  expect(host.errors).toEqual([]);
  expect(guest.errors).toEqual([]);
  console.log(JSON.stringify({ status: 'passed', rounds: 5, hostErrors: host.errors.length, guestErrors: guest.errors.length }));
} finally {
  await Promise.all(contexts.map(context => context.close()));
  await browser.close();
}
