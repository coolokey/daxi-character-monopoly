import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from '@playwright/test';
import {ROOMS} from '../src/data.js';
import {createGame,SAVE_KEY} from '../src/engine.js';

const url=process.env.QA_URL||'http://127.0.0.1:4194/';
const out=process.env.QA_OUT||'qa/dev-044-scene-polish';
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']});
const report=[];
async function inspect(width,height,owned){
 const game=createGame(2);game.phase='end';
 for(let i=0;i<owned;i++)game.properties[ROOMS[i].id]={owner:i%2,level:i===0?3:0,style:i===0?'garden':null};
 const page=await browser.newPage({viewport:{width,height}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(([key,raw])=>{localStorage.setItem('daxi-settings',JSON.stringify({muted:true,reduced:true}));localStorage.setItem(key,raw);},[SAVE_KEY,JSON.stringify(game)]);
 try{
  await page.goto(url,{waitUntil:'networkidle'});
  await page.locator('#resume-game').click();
  await page.waitForFunction(()=>Boolean(document.querySelector('#board')?._renderStats),undefined,{timeout:25000});
  await page.waitForTimeout(400);
  const followStats=await page.locator('#board').evaluate(el=>el._renderStats);
  if(owned===0)await page.screenshot({path:`${out}/${width}-unowned.png`});
  if(owned===2){
   await page.screenshot({path:`${out}/${width}-follow.png`});
   await page.locator('#journey-btn').click();await page.locator('#properties-btn').click();
   await page.locator(`[data-property="${ROOMS[0].id}"]`).click();await page.locator('#land-focus').click();
   await page.waitForTimeout(450);await page.screenshot({path:`${out}/${width}-owned.png`});
  }
  if(owned===95){
   await page.locator('#journey-btn').click();await page.locator('#properties-btn').click();
   await page.locator(`[data-property="${ROOMS[0].id}"]`).click();await page.locator('#land-focus').click();
   for(let i=0;i<3;i++)await page.locator('#zoom-out').click();
   await page.waitForTimeout(350);await page.screenshot({path:`${out}/${width}-all-owned.png`});
  }
  const result={width,height,owned,followStats,errors,overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),savedCoins:(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SAVE_KEY)).players.map(p=>p.coins)};
  assert.deepEqual(errors,[]);assert.equal(result.overflow,false);assert.deepEqual(result.savedCoins,game.players.map(p=>p.coins));
  report.push(result);
 }finally{await page.close();}
}
try{
 await inspect(1280,800,0);
 await inspect(1280,800,2);
 await inspect(1280,800,95);
 await inspect(390,844,2);
 const empty=report[0].followStats.calls,full=report[2].followStats.calls;
 assert.ok(full-empty<30,`95 parcel markers should add fewer than 30 draw calls; got ${full-empty}`);
 await fs.writeFile(`${out}/report.json`,JSON.stringify(report,null,2));
 console.log(JSON.stringify({report,drawCallIncreaseFor95:full-empty}));
}finally{await browser.close();}
