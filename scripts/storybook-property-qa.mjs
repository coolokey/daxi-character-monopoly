import {chromium,expect} from '@playwright/test';
import fs from 'node:fs/promises';
import {createGame,SAVE_KEY} from '../src/engine.js';
import {ROOMS,ROUTE} from '../src/data.js';

const url=process.env.QA_URL||'http://127.0.0.1:4173/',out=process.env.QA_OUT||'qa/storybook-final';await fs.mkdir(out,{recursive:true});
const room=ROOMS.find(r=>r.id==='701')||ROOMS[0],index=ROUTE.findIndex(p=>p.roomId===room.id);
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(()=>localStorage.setItem('daxi-settings',JSON.stringify({muted:true,reduced:true})));
 await page.goto(url,{waitUntil:'networkidle'});await page.locator('#start-game').click();await page.locator('#launch-game').click();
 const state=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SAVE_KEY),styles=[];
 for(const style of ['garden','library','studio']){
  // Synthetic, isolated-browser fixture imported through the real backup control.
  const game=createGame(2);game.players[0].position=index;game.phase='end';game.properties[room.id]={owner:0,level:1,style};
  const path=`${out}/property-fixture-${style}.json`;await fs.writeFile(path,JSON.stringify(game));
  await page.locator('#settings-btn').click();await page.locator('#import-save').setInputFiles(path);await expect.poll(async()=>(await state()).properties[room.id]?.style).toBe(style);
  await page.locator('#journey-btn').click();await page.locator('#properties-btn').click();await page.locator(`[data-property="${room.id}"]`).click();
  const before=(await state()).players[0].coins;
  for(let level=2;level<=3;level++){await page.locator(`[data-decor="${style}"]`).click();await expect.poll(async()=>(await state()).properties[room.id]?.level).toBe(level);}
  expect((await state()).players[0].coins).toBe(before-80);await expect(page.locator(`[data-decor="${style}"]`)).toBeDisabled();await page.locator('#land-focus').click();await page.waitForTimeout(200);await page.screenshot({path:`${out}/property-${style}.png`});styles.push(style);
 }
 const saved=(await state()).properties;await page.reload({waitUntil:'networkidle'});await page.locator('#resume-game').click();expect((await state()).properties).toEqual(saved);expect(errors).toEqual([]);
 const report={url,syntheticFixtures:true,roomId:room.id,styles,upgradesThroughRealControls:true,level3Limit:true,coinsDeducted:true,saveResumePreserved:true,errors};await fs.writeFile(`${out}/property-report.json`,JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{await browser.close();}
