import {chromium,expect} from '@playwright/test';import fs from 'node:fs/promises';
import {QUESTION_BANK} from '../src/room-questions.js';
import {EVENTS} from '../src/content.js';import {createGame,setDiceCount,roll,advance,answerRoom,resolveEvent,endTurn,SAVE_KEY} from '../src/engine.js';import {ROOMS,ROOM_MAP,ROUTE} from '../src/data.js';
const out=process.env.QA_OUT||'qa/v4';await fs.mkdir(out,{recursive:true});const url=process.env.QA_URL||'http://127.0.0.1:4173/';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']});
const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{const Old=Audio;window.qaAudio=[];window.Audio=function(...args){const a=new Old(...args);window.qaAudio.push(a);return a;};window.qaRandom=0;Object.defineProperty(crypto,'getRandomValues',{value:a=>{a.fill(window.qaRandom);return a;}});});
const state=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),SAVE_KEY);
await page.goto(url,{waitUntil:'networkidle'});await page.locator('[data-count="4"]').click();await page.locator('#start-game').click();await expect(page.locator('[data-hero]')).toHaveCount(12);await page.locator('[data-hero="kendo-captain"]').click();await page.screenshot({path:`${out}/character-selection.png`,fullPage:true});await page.locator('#launch-game').click();
await expect(page.locator('#board')).toHaveAttribute('data-view','follow');expect((await state()).players.length).toBe(4);expect((await state()).players[0].heroId).toBe('kendo-captain');
const fullscreen=await page.evaluate(()=>Boolean(document.fullscreenElement));expect(fullscreen).toBe(true);
await expect.poll(()=>page.evaluate(()=>window.qaAudio.find(a=>a.src.includes('kindness-parade'))?.currentTime||0),{timeout:10000}).toBeGreaterThan(.5);
await page.waitForTimeout(700);await page.screenshot({path:`${out}/third-person.png`,fullPage:true});await page.locator('#home-view').click();await expect(page.locator('#board')).toHaveAttribute('data-view','bird');await page.waitForTimeout(400);await page.screenshot({path:`${out}/campus-overview.png`,fullPage:true});await page.locator('#focus-btn').click();await expect(page.locator('#board')).toHaveAttribute('data-view','follow');
await page.locator('#settings-btn').click();await page.locator('#motion-setting').check();await page.locator('#music-volume-setting').fill('0.35');await page.locator('#volume-setting').fill('0.25');await page.locator('#close-modal').click();
// Import a valid fixture immediately before a real classroom landing, through the user-facing control.
const fixture=createGame(2),room=ROOMS[0],roomIndex=ROUTE.findIndex(t=>t.roomId===room.id);fixture.players[0].position=roomIndex-1;
await fs.writeFile(`${out}/before-room.json`,JSON.stringify(fixture));await page.locator('#settings-btn').click();await page.locator('#import-save').setInputFiles(`${out}/before-room.json`);await expect.poll(async()=> (await state()).players.length).toBe(2);
async function resolveQuestion(g,testWrong=false){
 const r=g.phase==='room'?ROOM_MAP[ROUTE[g.players[g.current].position].roomId]:null,e=r?{zone:r.zone,eventIndex:(g.players[g.current].position+g.current+g.turn)%2}:g.queue[0];
 await expect(page.locator('#modal')).toBeVisible();
 if(e.kind&&e.kind!=='quest'){await page.locator('#accept-card').click();return 'card';}
 await expect.poll(async()=>(await state()).questionState?.active?.id).toBeTruthy();const drawn=await state();const event=[...QUESTION_BANK,...Object.values(EVENTS).flat()].find(q=>q.id===drawn.questionState.active.id);if(!event)throw Error('Missing active question');
 if(event.id==='admin-door'){if(testWrong){await page.locator('#close-door').click();await expect(page.locator('#answer-feedback')).toContainText('再試一次');}await page.locator('#door-force').fill('10');await page.locator('#close-door').click();}
 else if(event.id==='tech-report'){if(testWrong){await page.locator('[data-step="2"]').click();await expect(page.locator('#answer-feedback')).toContainText('再想一下');}for(let i=0;i<3;i++)await page.locator(`[data-step="${i}"]`).click();}
 else{if(testWrong){const before=(await state()).players[g.current].coins;await page.getByRole('button',{name:event.options.find(o=>!o.good).text,exact:false}).click();await expect(page.locator('#answer-feedback')).not.toBeEmpty();expect((await state()).players[g.current].coins).toBe(before);}await page.getByRole('button',{name:event.options.find(o=>o.good).text,exact:false}).click();}
 await page.locator('#collect-reward').click();return r?'room':'quest';
}
await page.locator('#roll-btn').click();await expect.poll(async()=> (await state()).phase).toBe('room');await resolveQuestion(await state(),true);await expect(page.locator('#purchase-room')).toBeVisible();await page.locator('#purchase-room').click();await page.locator('[data-decor="garden"]').click();await page.locator('[data-decor="library"]').click();expect((await state()).properties[room.id]).toEqual({owner:0,level:2,style:'library'});await page.screenshot({path:`${out}/room-property.png`,fullPage:true});await page.locator('#land-focus').click();await page.waitForTimeout(600);await page.screenshot({path:`${out}/decorated-classrooms.png`,fullPage:true});
const owned=(await state()).properties;await page.reload({waitUntil:'networkidle'});await page.locator('#resume-game').click();expect((await state()).properties).toEqual(owned);await expect(page.locator('#board')).toHaveAttribute('data-view','follow');await page.locator('#home-view').click();await page.locator('#roll-btn').click();await expect(page.locator('#board')).toHaveAttribute('data-view','follow');expect((await state()).current).toBe(1);
await page.locator('#sound-btn').click();expect(await page.evaluate(()=>window.qaAudio.filter(a=>a.src.includes('kindness-parade')).every(a=>a.paused))).toBe(true);await page.locator('#sound-btn').click();await expect.poll(()=>page.evaluate(()=>window.qaAudio.find(a=>a.src.includes('kindness-parade'))?.paused)).toBe(false);
// Full two-player double-dice game through normal controls, deterministic sixes for repeatability.
await page.evaluate(()=>{window.qaRandom=5;});await page.locator('#settings-btn').click();await page.locator('#restart-btn').click();await page.locator('#start-game').click();await page.locator('#launch-game').click();
await page.locator('[data-dice-count="2"]').click();await expect(page.locator('#dice-second')).toBeVisible();expect((await state()).diceCount).toBe(2);
let counts={room:0,quest:0,card:0,bought:0,turns:0};
for(let i=0;i<900;i++){
 const g=await state();if(g.phase==='finished')break;
 if(g.phase==='roll'){await page.locator('#roll-btn').click();await expect.poll(async()=>['room','event','end','finished'].includes((await state()).phase),{timeout:20000}).toBe(true);}
 else if(g.phase==='room'||g.phase==='event'){const type=await resolveQuestion(g);counts[type]++;if(type==='room'){if(await page.locator('#purchase-room').count()){await page.locator('#purchase-room').click();counts.bought++;if(await page.locator('[data-decor="garden"]').isEnabled())await page.locator('[data-decor="garden"]').click();}await page.locator('#land-done').click();}}
 else if(g.phase==='end'){await page.locator('#roll-btn').click();counts.turns++;}
 else throw Error(`Unexpected phase ${g.phase}`);
 if(i%70===0)console.log('progress',i,g.phase,g.players.map(p=>p.position));
}
const final=await state();expect(final.phase).toBe('finished');for(const p of final.players){expect(p.visited.length).toBe(12);expect(p.trackComplete).toBe(true);expect(p.position).toBe(ROUTE.length-1);}await page.screenshot({path:`${out}/completed-journey.png`,fullPage:true});await page.locator('#finish-map').click();
await page.locator('#fullscreen-btn').click();await page.setViewportSize({width:390,height:844});await page.locator('#focus-btn').click();await page.screenshot({path:`${out}/mobile-follow.png`,fullPage:true});await page.locator('#home-view').click();await page.screenshot({path:`${out}/mobile-overview.png`,fullPage:true});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
await page.locator('#settings-btn').click();await expect(page.locator('#music-volume-setting')).toHaveValue('0.35');await page.locator('#close-modal').click();await page.locator('#journey-btn').click();await page.locator('#properties-btn').click();await page.locator('#property-filter').fill('701');await expect(page.locator('[data-property="701"]')).toBeVisible();await page.locator('#close-modal').click();
expect(errors).toEqual([]);const report={url,errors,fullscreenRequestSucceeded:fullscreen,realBgmPlayback:true,bgmMuteResume:true,heroCount:12,fourPlayerSelection:true,thirdPersonDefault:true,birdToggle:true,turnResetsFollow:true,wrongAnswerRetry:true,buyThenDecorate:true,propertySaveRestore:true,mobileOverflow:false,rooms:ROOMS.length,routeTiles:ROUTE.length,doubleDice:true,fullGame:counts,players:final.players.map(p=>({name:p.name,position:p.position,visited:p.visited.length,trackComplete:p.trackComplete}))};
await fs.writeFile(`${out}/browser-report.json`,JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));await browser.close();
