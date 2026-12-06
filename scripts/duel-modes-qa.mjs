import { chromium, expect } from '@playwright/test';
import fs from 'node:fs';
const base = process.env.QA_URL || 'http://127.0.0.1:5173/';
const browser = await chromium.launch({channel:'chrome',headless:true});
fs.mkdirSync('qa/dev058',{recursive:true});
try {
  for (const width of [1280,390]) for (const mode of ['tug','tank']) {
    const page = await browser.newPage({viewport:{width,height:844}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      localStorage.setItem('daxi-settings',JSON.stringify({muted:false,volume:.15}));
      window.playedEffects=[];
      const original=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(){window.playedEffects.push(this.src);return original.call(this);};
    });
    await page.goto(base,{waitUntil:'domcontentloaded'});
    await page.locator(`#practice-${mode}-solo`).click();
    await expect(page.locator(`.duel-overlay[data-game-mode="${mode}"]`)).toBeVisible();
    await expect(page.locator(`.mini-arena-${mode}`)).toBeVisible();
    for(let n=0;n<5;n++){
      const prompt=await page.locator('.duel-question h2').innerText();
      const m=prompt.match(/(\d+)\s*([×＋])\s*(\d+)/);
      const answer=m[2]==='×'?+m[1]*+m[3]:+m[1]+ +m[3];
      await page.locator('.duel-choices button').filter({hasText:new RegExp(`^${answer}$`)}).click();
      if(n===0){
        const cue=mode==='tug'?'tug-pull':'tank-hit';
        await expect.poll(()=>page.evaluate(cue=>window.playedEffects.some(url=>url.endsWith(`/duel/${cue}.wav`)),cue)).toBe(true);
        await page.screenshot({path:`qa/dev058/${mode}-${width}.png`});
      }
    }
    await expect(page.locator('.duel-result h2')).toHaveText('你贏了！');
    if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))throw Error('水平溢位');
    const cues=await page.evaluate(()=>window.playedEffects.filter(url=>url.includes('/audio/duel/')));
    for(const url of new Set(cues)){const r=await page.request.get(url);expect(r.status()).toBe(200);}
    await page.locator('#duel-done').click();
    await expect(page.locator(`#practice-${mode}-solo`)).toBeVisible();
    expect(errors).toEqual([]);
    console.log(JSON.stringify({mode,width,rounds:5,effects:cues.length,pageErrors:errors.length}));
    await page.close();
  }
} finally {await browser.close();}
