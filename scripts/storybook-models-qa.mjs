import {chromium,expect} from '@playwright/test';
import fs from 'node:fs/promises';
import {SAVE_KEY} from '../src/engine.js';

const url=process.env.QA_URL||'http://127.0.0.1:4173/',out=process.env.QA_OUT||'qa/storybook';
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']});
const errors=[],report={url,galleryThemes:[],scenery:[],errors};
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',e=>errors.push(e.message));
 await page.goto(new URL('models.html',url).href,{waitUntil:'networkidle'});
 await expect(page.locator('#webgl-fallback')).toBeHidden();await expect(page.locator('.comparison-card')).toHaveCount(3);
 for(const [preset,file]of [['grades','grades'],['offices','offices'],['special','specialists']]){
  await page.locator(`[data-preset="${preset}"]`).click();await page.waitForTimeout(140);await page.locator('#models-canvas').screenshot({path:`${out}/${file}.png`});
 }
 const themes=await page.locator('#theme-select option').evaluateAll(options=>options.map(o=>({id:o.value,label:o.textContent})));
 for(const theme of themes){
  await page.locator('#theme-select').selectOption(theme.id);await page.locator('#show-single').click();await page.waitForTimeout(60);
  await expect(page.locator('.comparison-card')).toHaveCount(1);await page.locator('#models-canvas').screenshot({path:`${out}/building-${theme.id}.png`});report.galleryThemes.push(theme.id);
 }
 expect(themes.length).toBe(34);
 // Inspect a back angle with the same pointer gestures the gallery exposes.
 await page.locator('#theme-select').selectOption('grade8');await page.locator('#show-single').click();
 const canvas=await page.locator('#models-canvas').boundingBox();await page.mouse.move(canvas.x+canvas.width*.5,canvas.y+canvas.height*.5);await page.mouse.down();await page.mouse.move(canvas.x+canvas.width*.5+canvas.height*.48,canvas.y+canvas.height*.5,{steps:16});await page.mouse.up();await page.waitForTimeout(200);await page.locator('#models-canvas').screenshot({path:`${out}/grade8-rear.png`});
 await page.setViewportSize({width:390,height:844});await page.locator('#restore-three').click();await page.screenshot({path:`${out}/mobile-gallery.png`,fullPage:true});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);report.mobileGallery=true;
 await page.close();

 const game=await browser.newPage({viewport:{width:1440,height:1000}});game.on('pageerror',e=>errors.push(e.message));await game.addInitScript(()=>localStorage.setItem('daxi-settings',JSON.stringify({muted:true,reduced:true})));
 await game.goto(url,{waitUntil:'networkidle'});await game.locator('#start-game').click();await game.locator('#launch-game').click();
 const state=()=>game.evaluate(key=>JSON.parse(localStorage.getItem(key)),SAVE_KEY),initial=await state();
 await expect(game.locator('#fallback')).toBeHidden();await game.waitForTimeout(300);await game.screenshot({path:`${out}/campus-follow.png`});
 async function focus(type){await game.locator('#journey-btn').click();await game.locator('#atlas-btn').click();await expect(game.locator('[data-attraction]')).toHaveCount(14);await game.locator(`[data-attraction="${type}"]`).click();await game.locator('#attraction-focus').click();await game.waitForTimeout(130);}
 const types=await game.evaluate(async()=>{const {SCENERY_TYPES}=await import('/src/scenery-props.js');return SCENERY_TYPES.map(t=>t.id);});
 for(const type of types){await focus(type);await game.screenshot({path:`${out}/scenery-${type}.png`});expect(await state()).toEqual(initial);report.scenery.push(type);}
 await game.locator('#home-view').click();await game.waitForTimeout(200);await game.screenshot({path:`${out}/campus-bird.png`});
 await game.locator('#fullscreen-btn').click();await game.setViewportSize({width:390,height:844});await focus('corn');await game.screenshot({path:`${out}/mobile-game.png`});expect(await game.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await expect(game.locator('#roll-btn')).toBeInViewport();expect(await state()).toEqual(initial);
 await game.locator('[data-dice-count="2"]').click();await game.locator('#roll-btn').click();await expect.poll(async()=>(await state()).phase,{timeout:15000}).not.toBe('moving');await expect.poll(async()=>['room','event','end'].includes((await state()).phase),{timeout:15000}).toBe(true);const after=await state();expect(after.players[0].position).toBeGreaterThan(initial.players[0].position);report.twoDiceMovement=true;report.focusPreservesGame=true;report.mobileGame=true;
 await game.close();
 const fallback=await browser.newPage({viewport:{width:390,height:844}});fallback.on('pageerror',e=>errors.push(e.message));await fallback.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type.includes('webgl')?null:original.call(this,type,...args);};localStorage.setItem('daxi-settings',JSON.stringify({muted:true,reduced:true}));});
 await fallback.goto(url,{waitUntil:'networkidle'});await fallback.locator('#start-game').click();await fallback.locator('#launch-game').click();await expect(fallback.locator('#fallback')).toBeVisible();await expect(fallback.locator('#route-list button')).toHaveCount(12);report.webglFallback=true;await fallback.close();
 expect(errors).toEqual([]);await fs.writeFile(`${out}/report.json`,JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{await browser.close();}
