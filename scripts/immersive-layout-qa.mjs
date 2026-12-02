import {chromium,expect} from '@playwright/test';
import fs from 'node:fs/promises';
const url=process.env.QA_URL||'http://127.0.0.1:4173/',out=process.env.QA_OUT||'qa/immersive';await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']});
const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>localStorage.setItem('daxi-settings',JSON.stringify({reduced:true,muted:true})));
await page.goto(url,{waitUntil:'networkidle'});await page.locator('#start-game').click();await page.locator('#launch-game').click();
const r=await page.locator('#board').boundingBox();expect(r.width/1440,'The board should fill the viewport without a permanent sidebar').toBeGreaterThan(.98);expect(r.height/1000).toBeGreaterThan(.95);
await expect(page.locator('#journey-drawer')).toBeHidden();await page.locator('#journey-btn').click();await expect(page.locator('#journey-drawer')).toBeVisible();await expect(page.locator('#recent-log')).toBeVisible();await page.locator('#journey-close').click();await expect(page.locator('#journey-drawer')).toBeHidden();
await page.screenshot({path:out+'/desktop.png',fullPage:true});
for(const count of [1,2]){await page.locator(`[data-dice-count="${count}"]`).click();expect(await page.locator('#dice-second').isVisible()).toBe(count===2);}
await page.locator('#journey-btn').click();await page.locator('#fullscreen-btn').click();await page.locator('#journey-close').click();await page.setViewportSize({width:390,height:844});
expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await expect(page.locator('#roll-btn')).toBeInViewport();await expect(page.locator('#journey-btn')).toBeVisible();await page.screenshot({path:out+'/mobile.png',fullPage:true});
expect((await page.locator('#board').boundingBox()).height/844).toBeGreaterThan(.95);
const picker=await page.locator('.dice-count-picker').boundingBox();for(const n of [1,2]){const b=await page.locator(`[data-dice-count="${n}"]`).boundingBox();expect(b.x).toBeGreaterThanOrEqual(picker.x);expect(b.x+b.width).toBeLessThanOrEqual(picker.x+picker.width);}
await page.locator('#journey-btn').click();await expect(page.locator('#journey-drawer')).toBeVisible();await page.locator('#properties-btn').click();await expect(page.locator('#property-filter')).toBeVisible();await page.locator('#close-modal').click();await expect(page.locator('#journey-drawer')).toBeHidden();
await page.locator('#journey-btn').click();await page.locator('#settings-btn').click();await expect(page.locator('#music-volume-setting')).toBeVisible();await page.locator('#close-modal').click();expect(errors).toEqual([]);
const report={url,fullViewportBoard:true,informationHiddenByDefault:true,drawerOpenClose:true,oneAndTwoDiceVisible:true,mobileControlsInViewport:true,mobileNoOverflow:true,propertyAndSettingsAccessible:true,errors};await fs.writeFile(out+'/report.json',JSON.stringify(report,null,2));console.log(report);await browser.close();
