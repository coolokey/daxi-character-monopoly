// 真正 WebGL 載入、同步重繪、退出釋放與模型失敗替代畫面。
import {chromium,expect} from '@playwright/test';
const base=process.env.QA_URL||'http://127.0.0.1:5173/';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 for(const mode of ['tug','tank']){
  const page=await browser.newPage({viewport:{width:390,height:844}});const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base);await page.locator(`#practice-${mode}-solo`).click();
  await expect(page.locator('.mini-3d-host')).toHaveAttribute('data-ready','true',{timeout:30000});
  await page.evaluate(()=>window.savedCanvas=document.querySelector('.mini-3d-host canvas'));
  await expect.poll(()=>page.evaluate(()=>Number(document.querySelector('.mini-3d-host').dataset.frames))).toBeGreaterThan(0);
  await page.locator('#duel-leave').click();
  await expect(page.locator('.duel-overlay')).toHaveCount(0);
  await expect.poll(()=>page.evaluate(()=>window.savedCanvas.getContext('webgl2').isContextLost())).toBe(true);
  await page.locator(`#practice-${mode}-solo`).click();
  await expect(page.locator('.mini-3d-host')).toHaveAttribute('data-ready','true',{timeout:30000});
  expect(await page.evaluate(()=>window.savedCanvas!==document.querySelector('.mini-3d-host canvas'))).toBe(true);
  await page.locator('#duel-leave').click();
  await page.route('**/models/duel/*.glb',route=>route.abort());
  await page.locator(`#practice-${mode}-solo`).click();
  // Cached assets may satisfy this session, so test the fallback in a fresh page below.
  await page.close();
  const fallback=await browser.newPage();fallback.on('pageerror',e=>errors.push(e.message));
  await fallback.route('**/models/duel/*.glb',route=>route.abort());
  await fallback.goto(base);await fallback.locator(`#practice-${mode}-solo`).click();
  await expect(fallback.locator('.mini-3d-host')).toHaveAttribute('data-ready','error',{timeout:30000});
  await expect(fallback.locator(mode==='tug'?'.mini-puller':'.mini-tank').first()).toBeVisible();
  await expect(fallback.locator('.duel-choices button').first()).toBeEnabled();
  await fallback.locator('#duel-leave').click();
  expect(errors).toEqual([]);console.log(JSON.stringify({mode,resourceDisposal:true,reentry:true,fallback:true,pageErrors:errors.length}));await fallback.close();
 }
}finally{await browser.close();}
