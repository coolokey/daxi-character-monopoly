import {chromium,expect} from '@playwright/test';
import fs from 'node:fs/promises';
import {createGame,SAVE_KEY} from '../src/engine.js';
import {ROUTE,ROOM_MAP} from '../src/data.js';
import {QUESTION_BANK} from '../src/room-questions.js';
const url=process.env.QA_URL||'http://127.0.0.1:4174/',out=process.env.QA_OUT||'qa/carnival';await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']});
const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{localStorage.setItem('daxi-settings',JSON.stringify({muted:false,reduced:false,volume:.3,musicVolume:.25}));Object.defineProperty(crypto,'getRandomValues',{value:a=>{a.fill(4);return a;}});const Old=Audio;window.qaAudio=[];window.Audio=function(...args){const a=new Old(...args);window.qaAudio.push(a);return a;};});
await page.addInitScript(key=>{window.qaDiceResult=null;document.addEventListener('DOMContentLoaded',()=>new MutationObserver(()=>{const stage=document.querySelector('.dice-stage[data-phase="result"]');if(stage){const g=JSON.parse(localStorage.getItem(key));window.qaDiceResult={text:stage.querySelector('strong').textContent,position:g.players[g.current].position};}}).observe(document.body,{subtree:true,attributes:true,attributeFilter:['data-phase']}));},SAVE_KEY);
const state=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),SAVE_KEY);
try{
 await page.goto(url,{waitUntil:'networkidle'});await page.locator('#start-game').click();await page.locator('#launch-game').click();await page.locator('[data-dice-count="2"]').click();await page.locator('#roll-btn').click();
 await expect(page.locator('.dice-stage')).toBeVisible();expect((await state()).players[0].position).toBe(0);await expect(page.locator('[data-dice-count="1"]')).toBeDisabled();
 await expect.poll(()=>page.evaluate(()=>window.qaDiceResult?.text),{timeout:10000}).toContain('5 ＋ 5 ＝ 10');expect(await page.evaluate(()=>window.qaDiceResult.position)).toBe(0);await expect(page.locator('.dice-stage')).toBeHidden();await expect.poll(async()=>(await state()).players[0].position).toBeGreaterThan(0);await expect.poll(async()=>['end','room','event'].includes((await state()).phase),{timeout:15000}).toBe(true);
 await expect.poll(()=>page.evaluate(()=>window.qaAudio.find(a=>a.src.includes('kindness-parade'))?.currentTime||0)).toBeGreaterThan(.1);expect(await page.evaluate(()=>window.qaAudio.some(a=>a.src.includes('casper/land')))).toBe(true);
 // Bring each player to the same classroom through the normal backup import control.
 const roomId='701',roomIndex=ROUTE.findIndex(t=>t.roomId===roomId);expect(roomIndex).toBeGreaterThan(0);let fixture=createGame(4);fixture.players.forEach(p=>p.position=roomIndex);fixture.phase='room';const drawn=[];
 async function importFixture(g){await fs.writeFile(out+'/question-fixture.json',JSON.stringify(g));if(await page.locator('#close-modal').isVisible())await page.locator('#close-modal').click();if(await page.locator('#land-done').isVisible())await page.locator('#land-done').click();if(await page.locator('#accept-card').isVisible())await page.locator('#accept-card').click();await page.locator('#settings-btn').click();await page.locator('#import-save').setInputFiles(out+'/question-fixture.json');await expect(page.locator('[data-choice]')).toHaveCount(3);}
 for(let i=0;i<4;i++){
  if(i){fixture=await state();fixture.current=i;fixture.turn=i+1;fixture.phase='room';fixture.queue=[];fixture.permit=null;fixture.players[i].position=roomIndex;}
  await importFixture(fixture);let g=await state();const id=g.questionState.active.id;drawn.push(id);expect(new Set(drawn).size).toBe(drawn.length);
  if(i===0){await page.reload({waitUntil:'networkidle'});await page.locator('#resume-game').click();expect((await state()).questionState.active.id).toBe(id);await page.screenshot({path:out+'/question.png'});}
  const q=QUESTION_BANK.find(q=>q.id===id);expect(q).toBeTruthy();await page.getByRole('button',{name:q.options.find(o=>o.good).text,exact:false}).click();await page.locator('#collect-reward').click();await page.locator('#land-done').click();
 }
 const final=await state();expect(final.questionState.recent.length).toBe(4);await page.locator('#journey-btn').click();await page.locator('#properties-btn').click();await page.locator('#property-filter').fill('701');await page.locator('[data-property="701"]').click();await page.locator('#land-focus').click();await page.waitForTimeout(200);await page.screenshot({path:out+'/campus-street.png'});
 expect(errors).toEqual([]);const report={url,diceBeforeMovement:true,correctDoubleResult:true,diceCountLocked:true,realBgmAndCasperLand:true,fourPlayersDifferentSameRoom:true,activeQuestionSurvivesReload:true,questions:drawn,errors};await fs.writeFile(out+'/report.json',JSON.stringify(report,null,2));console.log(report);
}finally{await browser.close();}
