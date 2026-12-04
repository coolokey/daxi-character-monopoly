import { chromium, expect } from '@playwright/test';
import { createGame, restore, roll } from '../src/engine.js';
import { ROUTE } from '../src/data.js';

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
    await expect(page.locator('#rescue-btn')).toBeVisible();
    await page.locator('#roll-btn').click();
    await expect(page.locator('#modal')).toBeVisible({ timeout: 30000 });
    await expect(page.locator('#modal-rescue-btn')).toBeVisible();
    await page.locator('#modal-rescue-btn').click();
    await expect(page.locator('#modal')).toBeHidden();
    await expect(page.locator('#phase-label')).toHaveText('準備擲骰');
    const saved = JSON.parse(await page.evaluate(() => localStorage.getItem('daxi-kindness-v4')));
    expect(saved.phase).toBe('roll');
    expect(saved.queue).toEqual([]);
    expect(saved.current).toBe(1);
    await page.locator('#rescue-btn').click();
    const again = JSON.parse(await page.evaluate(() => localStorage.getItem('daxi-kindness-v4')));
    expect(again.current).toBe(1);
    expect(again.turn).toBe(saved.turn);
    await page.locator('#roll-btn').click();
    await expect(page.locator('#phase-label')).not.toHaveText('準備擲骰');
    expect(errors).toEqual([]);
    console.log(JSON.stringify({ viewport, recoveredToRoll: true, nextPlayer: saved.current, errors }));
    await page.close();

    for (const kind of (process.env.QA_KIND ? [process.env.QA_KIND] : ['minigame', 'marble', 'chance', 'room', 'moving'])) {
      const fixture = createGame(2);
      if (kind === 'room') {
        fixture.phase = 'room';
        fixture.players[0].position = ROUTE.findIndex(tile => tile.roomId);
      } else if (kind === 'moving') {
        roll(fixture, 6);
      } else {
        fixture.phase = 'event';
        fixture.queue = [{ kind, zone: ROUTE[0].zone, id: `rescue-${kind}`, ...(kind === 'minigame' ? { gameId: 'b08', tileIndex: 0 } : {}) }];
      }
      expect(restore(JSON.stringify(fixture))).toBeTruthy();
      const scenario = await browser.newPage({ viewport });
      const scenarioErrors = [];
      scenario.on('pageerror', error => scenarioErrors.push(error.message));
      await scenario.addInitScript(({ savedGame, reduced }) => {
        localStorage.setItem('daxi-settings', JSON.stringify({ reduced, muted: true }));
        localStorage.setItem('daxi-kindness-v4', savedGame);
      }, { savedGame: JSON.stringify(fixture), reduced: kind !== 'moving' });
      await scenario.goto(url, { waitUntil: 'networkidle' });
      await scenario.locator('#resume-game').click();
      const overlay = kind === 'minigame' ? '#minigame-host' : kind === 'marble' ? '#marble-overlay' : '#modal';
      if (kind !== 'moving') await expect(scenario.locator(overlay)).toBeVisible({ timeout: 30000 });
      const button = kind === 'moving' || kind === 'minigame' || kind === 'marble' ? '#rescue-btn' : '#modal-rescue-btn';
      await expect(scenario.locator(button)).toBeVisible();
      await scenario.locator(button).click();
      if (kind !== 'moving') await expect(scenario.locator(overlay)).toBeHidden();
      await expect(scenario.locator('#phase-label')).toHaveText('準備擲骰');
      const recovered = JSON.parse(await scenario.evaluate(() => localStorage.getItem('daxi-kindness-v4')));
      expect(restore(JSON.stringify(recovered))).toBeTruthy();
      expect(recovered.current).toBe(1);
      expect(recovered.permit).toBeNull();
      if (kind === 'moving') expect(recovered.players[0].position).toBeGreaterThan(0);
      expect(scenarioErrors).toEqual([]);
      console.log(JSON.stringify({ viewport, kind, recoveredToRoll: true, errors: scenarioErrors }));
      await scenario.close();
    }
  }
} finally {
  await browser.close();
}
