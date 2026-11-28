import {chromium,expect} from '@playwright/test';
import fs from 'node:fs/promises';
import {createGame,SAVE_KEY} from '../src/engine.js';
import {ROUTE} from '../src/data.js';

const url=process.env.QA_URL||'http://127.0.0.1:4173/';
const out=process.env.QA_OUT||'qa/dev-004-walk';
await fs.mkdir(out,{recursive:true});

function quatAngleDeg(a,b){
 const dot=Math.min(1,Math.abs(a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3]));
 return 2*Math.acos(dot)*180/Math.PI;
}

function summarize(samples){
 const follow=samples.filter(s=>s?.mode==='follow');
 if(follow.length<2)throw Error(`Expected >=2 follow telemetry samples, got ${follow.length}`);
 const h0=follow[0].heading,y0=follow[0].position[1];
 let maxHeadingDelta=0,maxCamYDelta=0,maxQuatStepDeg=0,maxLag=0;
 let minTokenRot=follow[0].tokenRotationY,maxTokenRot=follow[0].tokenRotationY;
 for(let i=0;i<follow.length;i++){
  const s=follow[i];
  const hd=Math.abs(Math.atan2(Math.sin(s.heading-h0),Math.cos(s.heading-h0)));
  if(hd>maxHeadingDelta)maxHeadingDelta=hd;
  const yd=Math.abs(s.position[1]-y0);
  if(yd>maxCamYDelta)maxCamYDelta=yd;
  if(i>0){
   const qd=quatAngleDeg(follow[i-1].quaternion,s.quaternion);
   if(qd>maxQuatStepDeg)maxQuatStepDeg=qd;
  }
  const dist=s.distance,horiz=dist*Math.cos(s.pitch),ang=s.heading+s.yaw;
  const expectedTargetX=s.position[0]+Math.sin(ang)*horiz,expectedTargetZ=s.position[2]+Math.cos(ang)*horiz;
  const lag=Math.hypot(expectedTargetX-s.tokenPosition[0],expectedTargetZ-s.tokenPosition[2]);
  if(lag>maxLag)maxLag=lag;
  if(s.tokenRotationY<minTokenRot)minTokenRot=s.tokenRotationY;
  if(s.tokenRotationY>maxTokenRot)maxTokenRot=s.tokenRotationY;
 }
 const tokenAngles=follow.map(s=>s.tokenRotationY);
 let tokenHeadingSpan=0;
 for(let i=1;i<tokenAngles.length;i++){
  const span=Math.abs(Math.atan2(Math.sin(tokenAngles[i]-tokenAngles[0]),Math.cos(tokenAngles[i]-tokenAngles[0])));
  if(span>tokenHeadingSpan)tokenHeadingSpan=span;
 }
 return {
  frames:follow.length,
  maxHeadingDelta:+maxHeadingDelta.toFixed(6),
  maxCamYDelta:+maxCamYDelta.toFixed(6),
  maxQuatStepDeg:+maxQuatStepDeg.toFixed(4),
  maxLag:+maxLag.toFixed(3),
  tokenHeadingSpan:+tokenHeadingSpan.toFixed(3),
  startTile:follow[0].routeIndex,
  endTile:follow.at(-1).routeIndex,
 };
}

async function startSampler(page){
 await page.evaluate(()=>{
  window.__walkSamples=[];
  window.__sampling=true;
  const step=()=>{
   const t=document.getElementById('board')?._cameraTelemetry;
   if(t)window.__walkSamples.push(structuredClone(t));
   if(window.__sampling)requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
 });
}

async function stopSampler(page){
 return page.evaluate(()=>new Promise(resolve=>{
  window.__sampling=false;
  requestAnimationFrame(()=>resolve(window.__walkSamples||[]));
 }));
}

async function settleModal(page){
 if(!await page.locator('#modal').isVisible())return;
 if(await page.locator('#accept-card').isVisible()){await page.locator('#accept-card').click();return;}
 if(await page.locator('#collect-reward').isVisible()){await page.locator('#collect-reward').click();}
 else if(await page.locator('[data-choice]').count()){
  const choices=page.locator('[data-choice]');const n=await choices.count();
  for(let i=0;i<n;i++){
   if(await page.locator('#collect-reward').isVisible())break;
   await choices.nth(i).click();await page.waitForTimeout(50);
  }
  if(await page.locator('#collect-reward').isVisible())await page.locator('#collect-reward').click();
 }
 if(await page.locator('#land-done').isVisible())await page.locator('#land-done').click();
}

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']});
const errors=[];
const report={url,errors};

try{
 // 1. Desktop: startup stability + straight 2-dice walk (reduced: false).
 const desktop=await browser.newPage({viewport:{width:1440,height:1000}});
 desktop.on('pageerror',e=>errors.push(`desktop: ${e.message}`));
 await desktop.addInitScript(()=>{
  localStorage.setItem('daxi-settings',JSON.stringify({muted:true,reduced:false}));
  Object.defineProperty(crypto,'getRandomValues',{value:a=>{a.fill(5);return a;}});
 });
 await desktop.goto(url,{waitUntil:'networkidle'});
 await desktop.locator('#start-game').click();
 await desktop.locator('#launch-game').click();
 await startSampler(desktop);
 await desktop.waitForTimeout(480);
 const startupStats=summarize(await stopSampler(desktop));
 expect(startupStats.maxHeadingDelta,'Startup must not spin camera heading').toBeLessThan(.001);
 expect(startupStats.maxCamYDelta,'Startup must not bounce camera Y').toBeLessThan(.001);
 expect(startupStats.maxQuatStepDeg,'Startup quaternion must stay steady').toBeLessThan(.05);
 report.startup=startupStats;

 await desktop.locator('[data-dice-count="2"]').click();
 await startSampler(desktop);
 await desktop.locator('#roll-btn').click();
 await desktop.waitForTimeout(2100);
 await desktop.screenshot({path:`${out}/desktop-straight.png`});
 await expect.poll(async()=>JSON.parse(await desktop.evaluate(k=>localStorage.getItem(k),SAVE_KEY)).phase,{timeout:15000}).not.toBe('moving');
 await desktop.waitForTimeout(250);
 const straightStats=summarize(await stopSampler(desktop));
 expect(straightStats.frames).toBeGreaterThanOrEqual(20);
 expect(straightStats.endTile).toBe(12);
 expect(straightStats.maxHeadingDelta,'Straight walk must keep heading locked').toBeLessThan(.001);
 expect(straightStats.maxCamYDelta,'Straight walk must keep camera Y flat').toBeLessThan(.001);
 expect(straightStats.maxQuatStepDeg,'Straight walk must not twitch orientation').toBeLessThan(.05);
 expect(straightStats.maxLag).toBeLessThanOrEqual(4.3);
 report.desktopStraight=straightStats;
 await desktop.close();

 // 2. Desktop: 180-deg serpentine U-turn 2-dice walk (tile 20 -> 30 through 23 & 24), turn switch, manual controls & reduced mode.
 const uturnPage=await browser.newPage({viewport:{width:1440,height:1000}});
 uturnPage.on('pageerror',e=>errors.push(`uturn: ${e.message}`));
 const uturnSave=createGame(2);
 uturnSave.players[0].position=20;
 uturnSave.diceCount=2;
 uturnSave.diceValues=[1,1];
 uturnSave.dice=2;
 await uturnPage.addInitScript(({key,save})=>{
  localStorage.setItem('daxi-settings',JSON.stringify({muted:true,reduced:false}));
  localStorage.setItem(key,JSON.stringify(save));
  Object.defineProperty(crypto,'getRandomValues',{value:a=>{a.fill(4);return a;}});
  window.cameraEvents=[];document.addEventListener('camerachange',e=>window.cameraEvents.push(e.detail));
 },{key:SAVE_KEY,save:uturnSave});
 await uturnPage.goto(url,{waitUntil:'networkidle'});
 await uturnPage.locator('#resume-game').click();
 await uturnPage.waitForTimeout(350);
 await startSampler(uturnPage);
 await uturnPage.locator('#roll-btn').click();
 await uturnPage.waitForTimeout(2200);
 await uturnPage.screenshot({path:`${out}/desktop-uturn.png`});
 await expect.poll(async()=>JSON.parse(await uturnPage.evaluate(k=>localStorage.getItem(k),SAVE_KEY)).phase,{timeout:15000}).not.toBe('moving');
 await uturnPage.waitForTimeout(250);
 const uturnStats=summarize(await stopSampler(uturnPage));
 expect(uturnStats.frames).toBeGreaterThanOrEqual(20);
 expect(uturnStats.endTile).toBe(30);
 expect(uturnStats.tokenHeadingSpan,'Character must physically turn through 180-deg U-turn').toBeGreaterThan(2.5);
 expect(uturnStats.maxHeadingDelta,'U-turn walk must not spin camera heading').toBeLessThan(.001);
 expect(uturnStats.maxCamYDelta,'U-turn walk must keep camera Y flat').toBeLessThan(.001);
 expect(uturnStats.maxQuatStepDeg,'U-turn walk must have zero orientation whip').toBeLessThan(.05);
 expect(uturnStats.maxLag).toBeLessThanOrEqual(4.3);
 report.desktopUTurn=uturnStats;

 // Turn switch -> Player 2 should realign yaw=0 and then hold steady.
 await settleModal(uturnPage);
 await uturnPage.locator('#roll-btn').click();
 await uturnPage.waitForTimeout(80);
 await startSampler(uturnPage);
 await uturnPage.waitForTimeout(350);
 const turnSwitchStats=summarize(await stopSampler(uturnPage));
 expect(turnSwitchStats.maxHeadingDelta).toBeLessThan(.001);
 const afterSwitchState=await uturnPage.evaluate(()=>({
  game:JSON.parse(localStorage.getItem('daxi-kindness-v4')),
  cam:window.cameraEvents.at(-1),
  tel:document.getElementById('board')._cameraTelemetry,
 }));
 expect(afterSwitchState.game.current).toBe(1);
 expect(afterSwitchState.cam.yaw).toBe(0);
 report.turnSwitch={current:afterSwitchState.game.current,yaw:afterSwitchState.cam.yaw,maxHeadingDelta:turnSwitchStats.maxHeadingDelta};

 // Manual orbit, #focus-btn reset, #home-view bird mode, and reduced-motion walk.
 const box=await uturnPage.locator('#board').boundingBox();
 await uturnPage.mouse.move(box.x+box.width*.5,box.y+box.height*.5);
 await uturnPage.mouse.down();
 await uturnPage.mouse.move(box.x+box.width*.5+90,box.y+box.height*.5+20,{steps:8});
 await uturnPage.mouse.up();
 await uturnPage.waitForTimeout(100);
 const orbited=await uturnPage.evaluate(()=>window.cameraEvents.at(-1));
 expect(Math.abs(orbited.yaw)).toBeGreaterThan(.1);
 await uturnPage.locator('#focus-btn').click();
 expect((await uturnPage.evaluate(()=>window.cameraEvents.at(-1))).yaw).toBe(0);
 await uturnPage.locator('#home-view').click();
 await expect(uturnPage.locator('#board')).toHaveAttribute('data-view','bird');
 await uturnPage.locator('#focus-btn').click();
 await expect(uturnPage.locator('#board')).toHaveAttribute('data-view','follow');

 await uturnPage.locator('#journey-btn').click();
 await uturnPage.locator('#settings-btn').click();
 await uturnPage.locator('#motion-setting').check();
 await uturnPage.locator('#close-modal').click();
 await startSampler(uturnPage);
 await uturnPage.locator('#roll-btn').click();
 await expect.poll(async()=>JSON.parse(await uturnPage.evaluate(k=>localStorage.getItem(k),SAVE_KEY)).phase,{timeout:15000}).not.toBe('moving');
 await uturnPage.waitForTimeout(150);
 const reducedStats=summarize(await stopSampler(uturnPage));
 expect(reducedStats.maxHeadingDelta).toBeLessThan(.001);
 report.reducedWalk=reducedStats;
 await uturnPage.close();

 // 3. Mobile 390x844: 2-dice U-turn walk (reduced: false).
 const mobile=await browser.newPage({viewport:{width:390,height:844}});
 mobile.on('pageerror',e=>errors.push(`mobile: ${e.message}`));
 await mobile.addInitScript(({key,save})=>{
  localStorage.setItem('daxi-settings',JSON.stringify({muted:true,reduced:false}));
  localStorage.setItem(key,JSON.stringify(save));
  Object.defineProperty(crypto,'getRandomValues',{value:a=>{a.fill(4);return a;}});
 },{key:SAVE_KEY,save:uturnSave});
 await mobile.goto(url,{waitUntil:'networkidle'});
 await mobile.locator('#resume-game').click();
 await mobile.waitForTimeout(350);
 await startSampler(mobile);
 await mobile.locator('#roll-btn').click();
 await mobile.waitForTimeout(2200);
 await mobile.screenshot({path:`${out}/mobile-uturn.png`});
 await expect.poll(async()=>JSON.parse(await mobile.evaluate(k=>localStorage.getItem(k),SAVE_KEY)).phase,{timeout:15000}).not.toBe('moving');
 await mobile.waitForTimeout(250);
 const mobileStats=summarize(await stopSampler(mobile));
 expect(mobileStats.frames).toBeGreaterThanOrEqual(20);
 expect(mobileStats.endTile).toBe(30);
 expect(mobileStats.tokenHeadingSpan).toBeGreaterThan(2.5);
 expect(mobileStats.maxHeadingDelta).toBeLessThan(.001);
 expect(mobileStats.maxCamYDelta).toBeLessThan(.001);
 expect(mobileStats.maxQuatStepDeg).toBeLessThan(.05);
 expect(mobileStats.maxLag).toBeLessThanOrEqual(4.3);
 expect(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 report.mobileUTurn=mobileStats;
 await mobile.close();

 expect(errors).toEqual([]);
 await fs.writeFile(`${out}/report.json`,JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
}finally{
 await browser.close();
}
