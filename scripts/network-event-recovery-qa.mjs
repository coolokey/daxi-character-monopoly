import { chromium, expect } from '@playwright/test';

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
const baseUrl = process.env.QA_URL || 'http://127.0.0.1:5173/';

async function signIn(page, classCode, seatNo) {
  await page.locator('#welcome-login-btn, #welcome-switch-account').click();
  await page.locator('#pin-class').fill(classCode);
  await page.locator('#pin-seat').fill(seatNo);
  await page.locator('#pin-code').fill('2468');
  await page.locator('#pin-nick').fill(`測試${seatNo}`);
  await page.locator('#pin-submit-btn').click();
  await expect(page.locator('#acct-logout')).toBeVisible();
  await page.locator('#close-modal').click();
}

try {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }, { width: 320, height: 568 }, { width: 844, height: 390 }]) {
    const context = await browser.newContext({ viewport });
    await context.addInitScript(() => localStorage.setItem('daxi-settings', JSON.stringify({ reduced: true, muted: true })));
    const errors = [];
    const host = await context.newPage();
    host.on('pageerror', error => errors.push(`host: ${error.message}`));
    await host.goto(baseUrl, { waitUntil: 'networkidle' });
    await signIn(host, '999', '44');
    await host.locator('#open-create-room-btn').click();
    await host.locator('#create-room-submit').click();
    const code = (await host.locator('#lobby-room-code').innerText()).trim();

    const guest = await context.newPage();
    guest.on('pageerror', error => errors.push(`guest: ${error.message}`));
    await guest.goto(baseUrl, { waitUntil: 'networkidle' });
    await signIn(guest, '998', '43');
    await guest.locator('#open-join-room-btn').click();
    await guest.locator('#join-room-code').fill(code);
    await guest.locator('#join-room-submit').click();
    await expect(host.locator('#modal-title')).toContainText('2／12');
    await host.locator('#lobby-start-btn').click();
    await expect(guest.locator('#battle-hud')).toBeVisible({ timeout: 30000 });
    await guest.locator('#roll-btn').click();
    await expect(guest.locator('#modal')).toBeVisible({ timeout: 30000 });
    const phase = await guest.locator('#phase-label').innerText();
    const eventTitle = await guest.locator('#modal-title').innerText();
    await guest.locator('#board-peek-btn').click();
    await expect(guest.locator('#modal')).toBeHidden();
    await expect(guest.locator('#roll-label')).toContainText(/繼續事件|挑戰生活情境/);
    await guest.locator('#roll-btn').click();
    await expect(guest.locator('#modal')).toBeVisible();
    await guest.locator('#modal').evaluate(element => { element.scrollTop = element.scrollHeight; });
    await expect(guest.locator('#modal-rescue-btn')).toBeInViewport();
    await guest.locator('#board-peek-btn').click();
    const position = await guest.evaluate(() => {
      const rescue = document.querySelector('#rescue-btn').getBoundingClientRect();
      const menu = document.querySelector('#journey-btn').getBoundingClientRect();
      const mini = document.querySelector('#minimap').getBoundingClientRect();
      const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      return { rescue: { left: rescue.left, right: rescue.right, top: rescue.top, bottom: rescue.bottom }, menu: { left: menu.left, right: menu.right, bottom: menu.bottom }, minimap: { left: mini.left, right: mini.right, top: mini.top, bottom: mini.bottom }, overlapsMinimap: overlaps(rescue, mini) };
    });
    expect(position.rescue.top).toBeGreaterThanOrEqual(position.menu.bottom - 2);
    expect(position.rescue.top).toBeLessThanOrEqual(position.menu.bottom + 35);
    expect(position.rescue.right).toBeLessThanOrEqual(position.menu.right + 10);
    expect(position.overlapsMinimap).toBe(false);
    await guest.locator('#rescue-btn').click();
    await expect(guest.locator('#phase-label')).toHaveText('準備擲骰');
    await expect(guest.locator('#roll-label')).toHaveText('擲骰出發');
    expect(errors).toEqual([]);
    console.log(JSON.stringify({ viewport, phase, eventTitle, position, recovery: 'roll', errors }));
    await context.close();
  }
} finally {
  await browser.close();
}
