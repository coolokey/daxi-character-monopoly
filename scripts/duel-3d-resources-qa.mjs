// 2.5D 繪本式小遊戲舞台載入、Canvas 特效繪製、退出釋放與重複進入驗證。
import {chromium,expect} from '@playwright/test';
const base=process.env.QA_URL||'http://127.0.0.1:5173/';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 for(const mode of ['tug','tank']){
  const page=await browser.newPage({viewport:{width:390,height:844}});const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base);await page.locator(`#practice-${mode}-solo`).click();
  await expect(page.locator('.mini-fx-host')).toHaveAttribute('data-ready','true',{timeout:30000});
  await page.evaluate(()=>window.savedCanvas=document.querySelector('.mini-fx-host canvas'));
  await expect.poll(()=>page.evaluate(()=>Number(document.querySelector('.mini-fx-host')?.dataset.frames||0))).toBeGreaterThan(0);
  await expect(page.locator(mode==='tug'?'.mini-puller':'.mini-tank').first()).toBeVisible();
  await expect(page.locator('.duel-choices button').first()).toBeEnabled();
  await page.locator('#duel-leave').click();
  await expect(page.locator('.duel-overlay')).toHaveCount(0);
  expect(await page.evaluate(()=>window.savedCanvas?.isConnected===false)).toBe(true);
  await page.locator(`#practice-${mode}-solo`).click();
  await expect(page.locator('.mini-fx-host')).toHaveAttribute('data-ready','true',{timeout:30000});
  expect(await page.evaluate(()=>window.savedCanvas!==document.querySelector('.mini-fx-host canvas'))).toBe(true);
  await page.locator('#duel-leave').click();
  expect(errors).toEqual([]);
  console.log(JSON.stringify({mode,stage:'2.5d-storybook',resourceDisposal:true,reentry:true,pageErrors:errors.length}));
  await page.close();
 }
}finally{await browser.close();}
