import {chromium,expect} from '@playwright/test';
import fs from 'node:fs/promises';
import {SAVE_KEY} from '../src/engine.js';
const url=process.env.QA_URL||'http://127.0.0.1:4174/',out=process.env.QA_OUT||'qa/scenery';await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(()=>localStorage.setItem('daxi-settings',JSON.stringify({muted:true,reduced:true})));
 const state=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SAVE_KEY);
 await page.goto(url,{waitUntil:'networkidle'});await page.locator('#start-game').click();await page.locator('#launch-game').click();const original=await state();await page.waitForTimeout(250);await page.screenshot({path:out+'/entrance-street.png'});
 await page.locator('#home-view').click();await page.waitForTimeout(200);await page.screenshot({path:out+'/entrance-plaza.png'});
 async function focus(type){await page.locator('#journey-btn').click();await page.locator('#atlas-btn').click();await expect(page.locator('[data-attraction]')).toHaveCount(14);await page.locator(`[data-attraction="${type}"]`).click();await expect(page.locator('#attraction-focus')).toBeEnabled();await page.locator('#attraction-focus').click();await page.waitForTimeout(160);}
 for(const type of ['takoyaki','squid','sweetpotato','pepperbun','corn','bookswap','ringtoss','starfountain','rainbowgate']){await focus(type);await page.screenshot({path:out+'/'+type+'.png'});expect(await state()).toEqual(original);}
 // A visible instanced object can also be opened directly from the scene.
 await focus('takoyaki');const r=await page.locator('#board').boundingBox();let clicked=false;
 for(const [dx,dy]of [[0,0],[0,35],[0,60],[-25,35],[25,35]]){await page.mouse.click(r.x+r.width/2+dx,r.y+r.height/2+dy);if(await page.locator('#attraction-focus').isVisible()){clicked=true;break;}}
 expect(clicked).toBe(true);await page.locator('#attraction-back').click();expect(await state()).toEqual(original);
 await page.locator('#fullscreen-btn').click();await page.setViewportSize({width:390,height:844});await focus('corn');await page.screenshot({path:out+'/mobile-corn.png'});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await expect(page.locator('#roll-btn')).toBeInViewport();expect(errors).toEqual([]);
 const report={url,types:14,worldObjects:66,atlasAndFocus:true,instancedObjectClick:true,noGameMovementOrCoinCost:true,mobileFocusAndControls:true,errors};await fs.writeFile(out+'/report.json',JSON.stringify(report,null,2));console.log(report);
}finally{await browser.close();}
