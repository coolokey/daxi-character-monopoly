import { chromium, expect } from '@playwright/test';

const VALID_MODES = ['duel', 'tug', 'tank'];
const baseUrl = process.env.QA_URL || 'http://127.0.0.1:5173/';
const players = [
  { classCode: process.env.QA_HOST_CLASS, seat: process.env.QA_HOST_SEAT, pin: process.env.QA_HOST_PIN, viewport: { width: 1280, height: 800 } },
  { classCode: process.env.QA_GUEST_CLASS, seat: process.env.QA_GUEST_SEAT, pin: process.env.QA_GUEST_PIN, viewport: { width: 390, height: 844 } },
];
if (players.some(player => !player.classCode || !player.seat || !player.pin)) {
  throw new Error('請設定 QA_HOST／QA_GUEST 的 CLASS、SEAT、PIN 環境變數');
}

const modes = (process.env.QA_MODES || 'duel,tug,tank')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);
if (!modes.length || modes.some(mode => !VALID_MODES.includes(mode))) {
  throw new Error(`QA_MODES 僅接受 ${VALID_MODES.join(',')}，收到：${process.env.QA_MODES || '(空值)'}`);
}

/** Parse arithmetic prompt into its exact numeric answer. */
function solvePrompt(prompt) {
  const parts = prompt.match(/(\d+)\s*([×＋－-])\s*(\d+)/);
  if (!parts) throw new Error(`無法辨識題目：${prompt}`);
  const left = Number(parts[1]);
  const right = Number(parts[3]);
  if (parts[2] === '×') return left * right;
  if (parts[2] === '＋') return left + right;
  return left - right;
}

/** Ensure no unintended horizontal overflow on desktop or mobile viewports. */
async function assertNoHorizontalOverflow(page, label) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  if (overflow) throw new Error(`${label} 畫面出現水平溢位`);
}

/** Launch an isolated context and sign in a test account via class code + PIN. */
async function createPlayer(browser, contexts, profile) {
  const context = await browser.newContext({ viewport: profile.viewport });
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

/** Verify one full 5-round online practice match including cross-card join, 3D stage, and cleanup. */
async function runModeMatch(host, guest, mode) {
  await host.page.locator(`#practice-${mode}-create`).click();
  await expect(host.page.locator('.duel-waiting')).toBeVisible();
  const waitingText = await host.page.locator('.duel-waiting').innerText();
  const code = waitingText.match(/[A-F0-9]{6}/)?.[0];
  if (!code) throw new Error(`找不到 ${mode} 練習房號`);

  const joinCardMode = mode === 'duel' ? 'tank' : 'duel';
  await guest.page.locator(`#practice-${joinCardMode}-join`).click();
  await guest.page.locator('#duel-practice-code').fill(code);
  await guest.page.locator('#duel-practice-join').click();

  await expect(host.page.locator('.duel-question')).toBeVisible({ timeout: 15000 });
  await expect(guest.page.locator('.duel-question')).toBeVisible({ timeout: 15000 });
  await expect(host.page.locator(`.duel-overlay[data-game-mode="${mode}"]`)).toBeVisible();
  await expect(guest.page.locator(`.duel-overlay[data-game-mode="${mode}"]`)).toBeVisible();

  if (mode !== 'duel') {
    await expect(host.page.locator('.mini-fx-host')).toHaveAttribute('data-ready', 'true', { timeout: 15000 });
    await expect(guest.page.locator('.mini-fx-host')).toHaveAttribute('data-ready', 'true', { timeout: 15000 });
    await expect(host.page.locator('.mini-fx-host canvas')).toBeVisible();
    await expect(guest.page.locator('.mini-fx-host canvas')).toBeVisible();
    await host.page.evaluate(() => {
      window.qaCanvas = document.querySelector('.mini-fx-host canvas');
    });
  }

  for (let index = 0; index < 5; index++) {
    const prompt = await host.page.locator('.duel-question h2').innerText();
    await expect(guest.page.locator('.duel-question h2')).toHaveText(prompt);
    const answer = solvePrompt(prompt);
    await host.page.locator('.duel-choices button').filter({ hasText: new RegExp(`^${answer}$`) }).click();

    if (mode === 'tank') {
      await expect(host.page.locator('#tank-fire')).toBeVisible();
      await expect(guest.page.locator('#tank-fire')).toHaveCount(0);
      const power = Math.round(Math.sqrt((240 + (index % 3) * 30) * 9.8));
      await host.page.locator('#tank-power').fill(String(power));
      await host.page.locator('#tank-fire').click();
    }

    if (index < 4) {
      await expect(host.page.locator('.duel-question span').first()).toHaveText(`第 ${index + 2}／5 題`, { timeout: 15000 });
      await expect(guest.page.locator('.duel-question span').first()).toHaveText(`第 ${index + 2}／5 題`, { timeout: 15000 });
    }
  }

  await expect(host.page.locator('.duel-result h2')).toHaveText('你贏了！', { timeout: 15000 });
  await expect(guest.page.locator('.duel-result h2')).toContainText('對手勝出', { timeout: 15000 });

  if (mode !== 'duel') {
    expect(await host.page.evaluate(() => window.qaCanvas === document.querySelector('.mini-fx-host canvas'))).toBe(true);
    await expect(host.page.locator('.mini-fx-host canvas')).toHaveCount(1);
  }

  await assertNoHorizontalOverflow(host.page, `host(${mode})`);
  await assertNoHorizontalOverflow(guest.page, `guest(${mode})`);

  await host.page.locator('#duel-done').click();
  await guest.page.locator('#duel-done').click();
  await expect(host.page.locator(`#practice-${mode}-solo`)).toBeVisible();
  await expect(guest.page.locator(`#practice-${mode}-solo`)).toBeVisible();

  if (mode !== 'duel') {
    await expect(host.page.locator('.mini-fx-host canvas')).toHaveCount(0);
    await expect(guest.page.locator('.mini-fx-host canvas')).toHaveCount(0);
  }
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const contexts = [];

try {
  const host = await createPlayer(browser, contexts, players[0]);
  const guest = await createPlayer(browser, contexts, players[1]);

  for (const mode of modes) {
    await runModeMatch(host, guest, mode);
  }

  const lastMode = modes[modes.length - 1];
  await host.page.locator(`#practice-${lastMode}-create`).click();
  await expect(host.page.locator('.duel-waiting')).toBeVisible();
  await host.page.locator('#duel-leave').click();
  await expect(host.page.locator(`#practice-${lastMode}-create`)).toBeVisible();
  await expect(host.page.locator('.duel-overlay')).toHaveCount(0);

  expect(host.errors).toEqual([]);
  expect(guest.errors).toEqual([]);
  console.log(JSON.stringify({
    status: 'passed',
    url: baseUrl,
    modes,
    roundsPerMode: 5,
    hostErrors: host.errors.length,
    guestErrors: guest.errors.length,
  }));
} finally {
  await Promise.all(contexts.map(context => context.close()));
  await browser.close();
}
