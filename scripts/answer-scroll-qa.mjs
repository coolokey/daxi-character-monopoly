import { chromium } from '@playwright/test';

const url = process.env.QA_URL || 'http://127.0.0.1:5182/';
const browser = await chromium.launch({ channel: 'chrome', headless: true });

try {
  for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 568 }, { width: 844, height: 390 }]) {
    const page = await browser.newPage({ viewport, hasTouch: true, isMobile: true });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.locator('#modal').waitFor({ state: 'visible' });
    await page.evaluate(() => {
      const dialog = document.querySelector('#modal');
      dialog.classList.remove('home-dialog');
      dialog.classList.add('event-reveal', 'event-challenge');
      document.querySelector('#modal-content').innerHTML = `<div class="modal-body">
        <div class="modal-top"><span class="eyebrow">友善行動</span></div>
        <h2 id="modal-title">你會怎麼做？</h2>
        <span class="intro-badge">教室・答對取得購地資格</span>
        <div class="speaker">同學的邀請</div>
        <p class="story">看見同學需要幫助，你決定先聽聽他的想法。</p>
        <p class="action-prompt">選擇友善的行動</p>
        <div class="options">${Array.from({ length: 4 }, (_, i) => `<button class="option">${i + 1}．先聆聽並一起討論，找到大家都能接受的方法。</button>`).join('')}</div>
        <div class="feedback success">答對了！你尊重了同學的想法。</div>
        <div id="event-continue"><p class="reflection">想一想：下一次你還可以怎麼做？</p>
          <div class="reward"><span>行動星 ＋1</span><span>金幣 ＋60</span></div>
          <button id="collect-reward" class="primary" onclick="window.rewardClicked = true">答對了，前往購地與布置</button></div>
        <p class="fineprint">品德教育・核心素養 C2</p>
      </div>`;
    });
    await page.waitForTimeout(800);
    const before = await page.locator('#modal').evaluate(el => ({ overflow: getComputedStyle(el).overflowY, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight, scrollTop: el.scrollTop }));
    await page.locator('#modal').hover();
    await page.mouse.wheel(0, 1400);
    await page.waitForTimeout(100);
    const after = await page.locator('#modal').evaluate(el => el.scrollTop);
    const button = await page.locator('#collect-reward').boundingBox();
    const visible = button && button.y >= 0 && button.y + button.height <= viewport.height;
    console.log(JSON.stringify({ viewport, before, after, buttonVisible: visible }));
    if (!visible || after <= before.scrollTop) throw new Error(`答對後按鈕無法捲動至可見範圍：${viewport.width}×${viewport.height}`);
    await page.locator('#collect-reward').click();
    if (!await page.evaluate(() => window.rewardClicked === true)) throw new Error(`答對後按鈕無法點擊：${viewport.width}×${viewport.height}`);
    await page.close();
  }

  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await page.addInitScript(() => localStorage.setItem('daxi-settings', JSON.stringify({ muted: true, reduced: true })));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    const { createPracticeGame, SAVE_KEY } = await import('/src/engine.js');
    const { ROUTE } = await import('/src/data.js');
    const game = createPracticeGame();
    game.players[0].position = ROUTE.findIndex(tile => tile.type === 'room' && tile.zone !== 'admin');
    game.phase = 'room';
    localStorage.setItem(SAVE_KEY, JSON.stringify(game));
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#resume-game').click();
  await page.locator('[data-choice]').first().waitFor();
  for (const choice of await page.locator('[data-choice]').all()) {
    if (await page.locator('#collect-reward').count()) break;
    await choice.click();
  }
  await page.locator('#collect-reward').waitFor();
  const reward = await page.locator('#collect-reward').boundingBox();
  if (!reward || reward.y < 0 || reward.y + reward.height > 844) throw new Error('真實答題流程中，繼續按鈕未自動出現在螢幕內');
  await page.locator('#collect-reward').click();
  await page.locator('#purchase-room').waitFor();
  console.log(JSON.stringify({ actualQuestionFlow: '答對→繼續→購地按鈕可操作', rewardVisible: true }));
  await page.close();
} finally {
  await browser.close();
}
