import {chromium,expect} from '@playwright/test';
import fs from 'node:fs/promises';
import {SAVE_KEY} from '../src/engine.js';
const url=process.env.QA_URL||'http://127.0.0.1:4173/';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']});
const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{localStorage.setItem('daxi-settings',JSON.stringify({muted:true,reduced:true}));Object.defineProperty(crypto,'getRandomValues',{value:a=>{a.fill(2);return a;}});window.cameraEvents=[];document.addEventListener('camerachange',e=>window.cameraEvents.push(e.detail));});
await page.goto(url,{waitUntil:'networkidle'});await page.locator('#start-game').click();await page.locator('#launch-game').click();await page.waitForTimeout(400);
const canvas=page.locator('#board'),rect=await canvas.boundingBox(),cx=rect.x+rect.width*.48,cy=rect.y+rect.height*.5;
const game=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SAVE_KEY);
const initial=await game(),before=await canvas.screenshot();await page.mouse.move(cx,cy);await page.mouse.wheel(0,650);await page.waitForTimeout(200);
expect((await canvas.screenshot()).equals(before),'Third-person wheel must visibly change camera distance').toBe(false);
const last=()=>page.evaluate(()=>window.cameraEvents.at(-1));
expect((await last()).distance).toBeGreaterThan(28);
async function drag(button,dx,dy,mod){if(mod)await page.keyboard.down(mod);await page.mouse.move(cx,cy);await page.mouse.down({button});await page.mouse.move(cx+dx,cy+dy,{steps:8});await page.mouse.up({button});if(mod)await page.keyboard.up(mod);await page.waitForTimeout(130);return last();}
const rotated=await drag('left',110,55);expect(Math.abs(rotated.yaw)).toBeGreaterThan(.1);expect(rotated.pitch).not.toBe(.2);
const pan=await drag('right',80,-30);expect(Math.abs(pan.panRight)).toBeGreaterThan(.1);
const shifted=await drag('left',-35,40,'Shift');expect(shifted.panRight).not.toBe(pan.panRight);
const middle=await drag('middle',0,-60);expect(middle.distance).toBeLessThan(shifted.distance);
await page.mouse.wheel(0,-100000);expect((await last()).distance).toBe(14);await page.mouse.wheel(0,100000);expect((await last()).distance).toBe(48);
expect(await game()).toEqual(initial);await expect(page.locator('#modal')).not.toBeVisible();
await page.locator('#focus-btn').click();expect((await last()).yaw).toBe(0);expect((await last()).panRight).toBe(0);expect((await last()).distance).toBe(28);
await page.locator('#home-view').click();const birdBefore=await canvas.screenshot();await drag('left',90,20);expect((await canvas.screenshot()).equals(birdBefore)).toBe(false);const birdPanBefore=await canvas.screenshot();await drag('right',65,35);expect((await canvas.screenshot()).equals(birdPanBefore)).toBe(false);const birdZoomBefore=await canvas.screenshot();await page.mouse.wheel(0,-200);await page.waitForTimeout(150);expect((await canvas.screenshot()).equals(birdZoomBefore)).toBe(false);
await expect(page.locator('#modal')).not.toBeVisible();expect(await game()).toEqual(initial);
await page.locator('#focus-btn').click();await drag('left',95,0);await page.locator('#roll-btn').click();await expect.poll(async()=>['event','room','end'].includes((await game()).phase)).toBe(true);
async function settleEventModal(){
 const g=await game();if(g.phase==='end')return;
 if(g.phase!=='event')throw Error('Camera QA initial short roll unexpectedly stopped at: '+g.phase);
 await expect(page.locator('#modal')).toBeVisible();
 if(await page.locator('#accept-card').isVisible()){await page.locator('#accept-card').click();}
 else if(await page.locator('#door-force').isVisible()){await page.locator('#door-force').fill('10');await page.locator('#close-door').click();await page.locator('#collect-reward').click();}
 else if(await page.locator('[data-step]').count()){for(let i=0;i<3;i++)await page.locator(`[data-step="${i}"]`).click();await page.locator('#collect-reward').click();}
 else{const choices=page.locator('[data-choice]');const n=await choices.count();for(let i=0;i<n;i++){if(await page.locator('#collect-reward').isVisible())break;await choices.nth(i).click();}await page.locator('#collect-reward').click();}
 await expect.poll(async()=>(await game()).phase).toBe('end');
}
await settleEventModal();
await page.locator('#roll-btn').click();expect((await game()).current).toBe(1);expect((await last()).yaw).toBe(0);
// Real touch events exercise one-finger orbit and two-finger pinch/pan on the same canvas.
await page.locator('#focus-btn').click();const unchanged=await game(),cdp=await page.context().newCDPSession(page);
const touch=async(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map((p,id)=>({id,x:p[0],y:p[1],radiusX:1,radiusY:1,force:1}))});
await touch('touchStart',[[cx,cy]]);await touch('touchMove',[[cx+70,cy+25]]);await touch('touchEnd',[]);expect(Math.abs((await last()).yaw)).toBeGreaterThan(.1);
await page.locator('#focus-btn').click();await touch('touchStart',[[cx-30,cy],[cx+30,cy]]);await touch('touchMove',[[cx-60,cy+15],[cx+80,cy+15]]);await touch('touchEnd',[]);expect((await last()).distance).toBeLessThan(28);expect(Math.abs((await last()).panUp)).toBeGreaterThan(.1);await expect(page.locator('#modal')).not.toBeVisible();expect(await game()).toEqual(unchanged);
await touch('touchStart',[[cx,cy]]);await touch('touchCancel',[]);await page.locator('#focus-btn').click();expect((await last()).yaw).toBe(0);await cdp.detach();
// A short primary click still opens the intended room after the drag guard.
if(!await page.locator('#properties-btn').isVisible()&&await page.locator('#journey-btn').count())await page.locator('#journey-btn').click();await page.locator('#properties-btn').click();await page.locator('#property-filter').fill('701');await page.locator('[data-property="701"]').click();await page.locator('#land-focus').click();if(await page.locator('#journey-drawer').isVisible())await page.locator('#journey-close').click();await page.waitForTimeout(400);await page.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2);await expect(page.locator('#land-focus')).toBeVisible();await expect(page.locator('#modal-title')).toContainText('701');await page.locator('#land-done').click();
const out=process.env.QA_OUT||'qa/camera';await fs.mkdir(out,{recursive:true});await page.screenshot({path:out+'/mouse-controls.png',fullPage:true});
expect(errors).toEqual([]);const report={url,followWheel:true,followOrbit:true,rightPan:true,shiftPan:true,middleDragZoom:true,zoomLimits:true,noGameMutationFromCamera:true,resetAndTurnReset:true,birdMouseControls:true,noDragOrRightClickLandSelection:true,touchOrbitPinchPan:true,touchCancel:true,primaryLandClick:true,errors};await fs.writeFile(out+'/report.json',JSON.stringify(report,null,2));console.log(report);await browser.close();
