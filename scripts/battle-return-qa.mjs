import { chromium, expect } from '@playwright/test';

const url = process.env.QA_URL || 'http://127.0.0.1:5184/';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });

try {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => localStorage.setItem('daxi-settings', JSON.stringify({ reduced: true, muted: true })));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.locator('#start-game').click();
    await page.locator('#launch-game').click();
    await page.locator('#roll-btn').click();
    await expect(page.locator('#modal')).toBeVisible({ timeout: 30000 });
    await expect(page.locator('#board-peek-btn')).toBeVisible();
    const phaseBefore = await page.locator('#phase-label').innerText();
    await page.locator('#board-peek-btn').click();
    await expect(page.locator('#modal')).toBeHidden();
    await expect(page.locator('#phase-label')).toHaveText(phaseBefore);
    await page.locator('#roll-btn').click();
    await expect(page.locator('#modal')).toBeVisible();
    await page.locator('#board-peek-btn').click();

    await page.evaluate(async () => {
      const { mountBoothMinigame } = await import('/src/minigames/host.js');
      const { getMinigameAdapter } = await import('/src/minigames/registry.js');
      window.__qaExits = 0;
      window.__qaView = mountBoothMinigame({
        adapter: getMinigameAdapter('b08'), playerName: '練習', reducedMotion: true,
        onExit: () => { window.__qaExits++; window.__qaView.dispose(); },
      });
    });
    await expect(page.locator('#minigame-host #battle-return-board')).toBeVisible();
    await page.locator('#minigame-host #battle-return-board').click();
    await expect(page.locator('#minigame-host')).toHaveCount(0);
    expect(await page.evaluate(() => window.__qaExits)).toBe(1);
    expect(await page.locator('#app').evaluate(el => el.inert)).toBe(false);

    await page.evaluate(async () => {
      const { createMarbleView } = await import('/src/marble-ui.js');
      window.__qaView = createMarbleView({
        playerName: '練習', reducedMotion: true,
        onExit: () => { window.__qaExits++; window.__qaView.dispose(); },
      });
    });
    await expect(page.locator('#marble-overlay #battle-return-board')).toBeVisible();
    await page.locator('#marble-overlay #battle-return-board').click();
    await expect(page.locator('#marble-overlay')).toHaveCount(0);
    expect(await page.evaluate(() => window.__qaExits)).toBe(2);
    expect(await page.locator('#app').evaluate(el => el.inert)).toBe(false);

    await page.evaluate(async () => {
      const { createRaceView } = await import('/src/race-ui.js');
      window.__qaView = createRaceView(
        [{ userId: 'me', nickname: '測試玩家', heroId: 'basketball-ace' }],
        'me', () => {}, () => {}, true, false,
        () => { window.__qaExits++; window.__qaView.dispose(); },
      );
      window.__qaView.update({ status: 'running', progress: { me: { step: 0 } } });
    });
    await expect(page.locator('#race-overlay #battle-return-board')).toBeVisible();
    await page.locator('#race-overlay #battle-return-board').click();
    await expect(page.locator('#race-overlay')).toHaveCount(0);
    expect(await page.evaluate(() => window.__qaExits)).toBe(3);

    expect(errors).toEqual([]);
    console.log(JSON.stringify({ viewport, returnWithoutSkipping: true, minigameExit: true, marbleExit: true, raceExit: true, errors }));
    await page.close();
  }
} finally {
  await browser.close();
}
