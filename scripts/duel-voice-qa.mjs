import { chromium, expect } from '@playwright/test';
const base = process.env.QA_URL || 'http://127.0.0.1:5173/';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem('daxi-settings', JSON.stringify({ muted: false, volume: .2 }));
    window.voicePlays = [];
    const original = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { window.voicePlays.push(this.src); return original.call(this); };
  });
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.locator('#practice-duel-solo').click();
  const text = await page.locator('.duel-question h2').innerText();
  const parts = text.match(/(\d+)\s*([×＋])\s*(\d+)/);
  const answer = parts[2] === '×' ? +parts[1] * +parts[3] : +parts[1] + +parts[3];
  await page.locator('.duel-choices button').filter({ hasText: new RegExp(`^${answer}$`) }).click();
  await expect.poll(() => page.evaluate(() => window.voicePlays.some(src => src.endsWith('/track-sprinter/hurt.mp3')))).toBe(true);
  const media = await page.evaluate(() => window.voicePlays.filter(src => /\/(special|hurt)\.mp3$/.test(src)));
  if (!media.some(src => src.endsWith('/basketball-ace/special.mp3'))) throw Error('攻擊語音未播放');
  for (const url of media) {
    const response = await page.request.get(url);
    if (response.status() !== 200) throw Error('音檔載入失敗');
  }
  await page.locator('#duel-leave').click();
  await expect(page.locator('.duel-overlay')).toHaveCount(0);
  expect(errors).toEqual([]);
  console.log(JSON.stringify({ status: 'passed', attack: 'basketball-ace', hurt: 'track-sprinter', audioFilesHttp: 200, pageErrors: errors.length }));
} finally { await browser.close(); }
