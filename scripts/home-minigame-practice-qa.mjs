import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const url = process.env.QA_URL || 'http://127.0.0.1:5183/';
const ids = ['k13', 'b05', 'k08', 'b23', 'b08', 'b20', 'b21', 'b02'];
const browser = await chromium.launch({ channel: 'chrome', headless: true });

function solveMathPrompt(prompt) {
  const match = prompt.match(/(\d+)\s*([×＋－])\s*(\d+)/);
  if (!match) throw new Error(`練習障礙賽未顯示數學題：${prompt}`);
  const left = Number(match[1]), right = Number(match[3]);
  return match[2] === '×' ? left * right : match[2] === '＋' ? left + right : left - right;
}

async function answerMath(page, promptSelector, choiceSelector) {
  const answer = solveMathPrompt(await page.locator(promptSelector).innerText());
  const choices = await page.locator(choiceSelector).allInnerTexts();
  const index = choices.findIndex(text => Number(text.replace(/^\d+\s*/, '')) === answer);
  if (index < 0) throw new Error(`數學題缺少正確答案：${answer}`);
  await page.locator(choiceSelector).nth(index).click();
}

try {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => localStorage.setItem('daxi-settings', JSON.stringify({ muted: true, reduced: true })));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.locator('#start-practice-btn').waitFor();
    if (process.env.QA_CAPTURE) {
      mkdirSync(process.env.QA_CAPTURE, { recursive: true });
      await page.screenshot({ path: `${process.env.QA_CAPTURE}/home-${viewport.width}.png` });
    }
    await page.locator('#jump-practice-arcade').click();
    if (!await page.locator('.home-practice-arcade').isVisible()) throw new Error('首頁捷徑無法帶到小遊戲練習場');
    if (process.env.QA_CAPTURE) await page.screenshot({ path: `${process.env.QA_CAPTURE}/arcade-${viewport.width}.png` });
    const before = await page.evaluate(() => localStorage.getItem('daxi-kindness-v4'));
    const buttons = page.locator('[data-practice-game]');
    if (await buttons.count() !== ids.length) throw new Error(`首頁練習入口不足 8 款：${viewport.width}px`);

    for (const id of ids) {
      await page.locator(`[data-practice-game="${id}"]`).click();
      const overlay = id === 'b02' ? '#race-overlay' : id === 'k13' ? '#marble-overlay' : '#minigame-host';
      await page.locator(overlay).waitFor();
      if (id !== 'b02') {
        const prompt = id === 'k13' ? '.marble-card h3' : '.mg-card h3';
        solveMathPrompt(await page.locator(prompt).innerText());
      }
      if (process.env.QA_CAPTURE && id === 'b02') await page.screenshot({ path: `${process.env.QA_CAPTURE}/race-${viewport.width}.png` });
      await page.locator('#practice-exit').click();
      await page.locator('#start-practice-btn').waitFor();
      if (await page.locator(overlay).count()) throw new Error(`${id} 練習離開後舞台仍存在`);
    }

    await page.locator('[data-practice-game="b02"]').click();
    await page.locator('[data-race-choice]').first().waitFor();
    await page.locator('[data-race-choice]').first().click();
    await page.locator('#race-feedback').filter({ hasText: /答對|再想想/ }).waitFor();
    await page.locator('#practice-exit').click();

    await page.locator('[data-practice-game="b08"]').click();
    await answerMath(page, '.mg-card h3', '[data-mg-q]');
    await page.locator('#mg-quick-btn').click();
    await page.locator('#mg-collect-btn').waitFor();
    if (!/練習分；不加入對戰/.test(await page.locator('.mg-prize-text').innerText())) throw new Error('攤位練習結算誤顯示正式獎勵');
    await page.locator('#mg-collect-btn').click();
    await page.locator('#start-practice-btn').waitFor();

    await page.locator('[data-practice-game="k13"]').click();
    await answerMath(page, '.marble-card h3', '[data-marble-q]');
    await page.locator('#marble-launch-btn').click();
    await page.locator('#marble-collect-btn').waitFor();
    if (!/練習分；不加入對戰/.test(await page.locator('.marble-prize-text').innerText())) throw new Error('彈珠練習結算誤顯示正式獎勵');
    await page.locator('#marble-collect-btn').click();
    await page.locator('#start-practice-btn').waitFor();

    await page.locator('[data-practice-game="b02"]').click();
    for (let i = 0; i < 5; i++) {
      const questionId = await page.locator('#race-prompt').getAttribute('data-question-id');
      await answerMath(page, '#race-prompt', '[data-race-choice]');
      await page.waitForFunction(previous => {
        const prompt = document.querySelector('#race-prompt');
        return prompt?.textContent?.includes('頒獎時間') || prompt?.dataset.questionId !== previous;
      }, questionId);
    }
    await page.locator('.race-return').waitFor();
    if (!/不加入對戰金幣或排行榜/.test(await page.locator('#race-feedback').innerText())) throw new Error('障礙賽練習結算誤顯示正式獎勵');
    await page.locator('.race-return').click();
    await page.locator('#start-practice-btn').waitFor();
    const after = await page.evaluate(() => localStorage.getItem('daxi-kindness-v4'));
    if (before !== after) throw new Error('小遊戲練習改動了棋盤存檔');
    const pageOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    if (pageOverflow) throw new Error('首頁出現水平溢位');
    if (errors.length) throw new Error(`頁面錯誤：${errors.join('; ')}`);
    console.log(JSON.stringify({ viewport, gamesOpenedAndExited: ids, raceAnswered: true, practiceResults: ['b08', 'k13', 'b02'], savedGameUnchanged: true, pageErrors: 0 }));
    await page.close();
  }
} finally {
  await browser.close();
}
