import {chromium,expect} from '@playwright/test';
import fs from 'node:fs/promises';
import {EVENTS} from '../src/content.js';
import {createGame,roll,advance,resolveEvent,endTurn,SAVE_KEY} from '../src/engine.js';
import {ROUTE} from '../src/data.js';

await fs.mkdir('qa',{recursive:true});const url=process.env.QA_URL||'http://127.0.0.1:4173/';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']});
const page=await browser.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:1});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{Object.defineProperty(crypto,'getRandomValues',{value:array=>{array.fill(5);return array;}});localStorage.setItem('daxi-settings',JSON.stringify({muted:true,reduced:true,volume:0}));});
await page.goto(url,{waitUntil:'networkidle'});await page.locator('#start-game').click();
let wrongTested=false,closeTested=false,sequenceTested=false,cards=0,quests=0,builds=0,reloads=0;
async function state(){return page.evaluate(k=>JSON.parse(localStorage.getItem(k)),SAVE_KEY);}
for(let i=0;i<500;i++){
 const g=await state();
 if(g.phase==='finished')break;
 if(g.phase==='roll'){
  await page.locator('#roll-btn').click();
  await expect.poll(async()=> ['event','end','finished'].includes((await state()).phase),{timeout:10000}).toBe(true);
 }else if(g.phase==='event'){
  await expect(page.locator('#modal')).toBeVisible();const event=g.queue[0];
  if(event.kind!=='quest'){
   await expect(page.locator('#accept-card')).toBeVisible();await page.locator('#accept-card').click();cards++;
  }else{
   if(event.zone==='admin'&&event.eventIndex===0){
    await page.locator('#close-door').click();await expect(page.locator('#answer-feedback')).toContainText('再試一次');
    await page.locator('#door-force').fill('10');await page.locator('#close-door').click();closeTested=true;
   }else if(event.zone==='tech'&&event.eventIndex===0){
    await page.locator('[data-step="2"]').click();await expect(page.locator('#answer-feedback')).toContainText('再想一下');
    for(let j=0;j<3;j++)await page.locator(`[data-step="${j}"]`).click();sequenceTested=true;
   }else{
    const data=EVENTS[event.zone][event.eventIndex];
    if(!wrongTested){const bad=data.options.find(o=>!o.good);await page.getByRole('button',{name:bad.text,exact:false}).click();await expect(page.locator('#answer-feedback')).toContainText(bad.feedback);wrongTested=true;}
    await page.getByRole('button',{name:data.options.find(o=>o.good).text,exact:false}).click();
   }
   await page.locator('#collect-reward').click();quests++;
  }
 }else if(g.phase==='end'){
  if(await page.locator('#build-btn').isVisible()&&await page.locator('#build-btn').isEnabled()){await page.locator('#build-btn').click();builds++;}
  if(reloads===0){const before=await state();await page.reload({waitUntil:'networkidle'});await page.locator('#resume-game').click();expect((await state()).players).toEqual(before.players);reloads++;}
  await page.locator('#roll-btn').click();
 }else throw Error(`Unexpected ${g.phase}`);
}
const finished=await state();expect(finished.phase).toBe('finished');for(const p of finished.players){expect(p.position).toBe(ROUTE.length-1);expect(p.trackComplete).toBe(true);expect(p.visited.length).toBe(12);}
await page.screenshot({path:'qa/completed-journey.png',fullPage:true});
await page.locator('#finish-map').click();await page.screenshot({path:'qa/celebration-board.png',fullPage:true});
await page.locator('#settings-btn').click();await expect(page.locator('#volume-setting')).toHaveValue('0');
await page.locator('#restart-btn').click();await page.locator('[data-count="4"]').click();await page.locator('#start-game').click();expect((await state()).players.length).toBe(4);expect(Object.keys((await state()).facilities)).toHaveLength(0);
await page.screenshot({path:'qa/fresh-four-player-board.png',fullPage:true});
await page.setViewportSize({width:390,height:844});await page.screenshot({path:'qa/mobile-board.png',fullPage:true});
expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
await page.locator('#settings-btn').click();await expect(page.locator('#motion-setting')).toBeChecked();await page.locator('#close-modal').click();
// Re-import a near-finish two-player backup through the real file control.
const backup=createGame(2);while(backup.players.some(p=>p.position<ROUTE.length-4)){if(backup.phase==='roll')roll(backup,6);while(backup.phase==='moving')advance(backup);while(backup.phase==='event')resolveEvent(backup);if(backup.phase==='end')endTurn(backup);if(backup.phase==='finished')break;}
await fs.writeFile('qa/near-finish-backup.json',JSON.stringify(backup));await page.locator('#settings-btn').click();await page.locator('#import-save').setInputFiles('qa/near-finish-backup.json');await expect.poll(async()=> (await state()).players.length).toBe(2);
expect(errors).toEqual([]);
// Verify fully playable WebGL-unavailable fallback on a fresh context.
const fallback=await browser.newPage({viewport:{width:390,height:844}});const fallbackErrors=[];fallback.on('pageerror',e=>fallbackErrors.push(e.message));
await fallback.addInitScript(()=>{const orig=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type.includes('webgl')?null:orig.call(this,type,...args);};localStorage.setItem('daxi-settings',JSON.stringify({muted:true,reduced:true,volume:0}));});
await fallback.goto(url,{waitUntil:'networkidle'});await fallback.locator('#start-game').click();await expect(fallback.locator('#fallback')).toBeVisible();await expect(fallback.locator('#route-list button')).toHaveCount(12);await fallback.locator('#roll-btn').click();await expect.poll(()=>fallback.evaluate(()=>JSON.parse(localStorage.getItem('daxi-kindness-v1')).phase)).not.toBe('moving');expect(fallbackErrors).toEqual([]);
await fallback.screenshot({path:'qa/mobile-fallback.png',fullPage:true});
const report={url,errors,fallbackErrors,wrongTested,closeTested,sequenceTested,cards,quests,builds,reloads,players:finished.players.map(p=>({name:p.name,position:p.position,visited:p.visited,trackComplete:p.trackComplete})),mobileOverflow:false,zeroVolumePreserved:true,backupImport:true,fourPlayerStart:true,webglFallback:true};
await fs.writeFile('qa/full-browser-report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));await browser.close();
