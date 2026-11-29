import {chromium,expect} from '@playwright/test';
import fs from 'node:fs/promises';
import * as THREE from 'three';
import {HEROES,createCharacter} from '../src/characters.js';

const url=process.env.QA_URL||'http://127.0.0.1:4173/';
const out=process.env.QA_OUT||'qa/dev-005-characters';
await fs.mkdir(out,{recursive:true});

const boundsReport=HEROES.map(h=>{
 const c=createCharacter(h.id);c.updateMatrixWorld(true);
 const box=new THREE.Box3().setFromObject(c),size=box.getSize(new THREE.Vector3());
 return {id:h.id,minY:+box.min.y.toFixed(3),width:+size.x.toFixed(3),height:+size.y.toFixed(3),depth:+size.z.toFixed(3)};
});

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']});
const errors=[];
try{
 const page=await browser.newPage({viewport:{width:1440,height:960}});
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(new URL('models.html',url).href,{waitUntil:'networkidle'});
 await page.evaluate(async()=>{
  const src=await (await fetch('/src/characters.js')).text();
  const threeUrl=src.match(/from\s+["']([^"']*three[^"']*)["']/)?.[1]||'/node_modules/three/build/three.module.js';
  const T=await import(threeUrl);
  const {HEROES,createCharacter,animateCharacter}=await import('/src/characters.js');
  document.body.innerHTML='<canvas id="showcase" style="width:1440px;height:960px;display:block"></canvas>';
  const canvas=document.getElementById('showcase');
  const renderer=new T.WebGLRenderer({canvas,antialias:true});
  renderer.setSize(1440,960,false);
  renderer.setClearColor('#e7f3f2');
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.0;
  renderer.shadowMap.enabled=true;
  const scene=new T.Scene();
  scene.add(new T.HemisphereLight('#fff9ee','#7da896',1.4));
  const key=new T.DirectionalLight('#fff2d7',2.0);key.position.set(12,26,18);key.castShadow=true;scene.add(key);
  const fill=new T.DirectionalLight('#cce7ff',.8);fill.position.set(-14,12,-14);scene.add(fill);
  const floor=new T.Mesh(new T.PlaneGeometry(40,30),new T.MeshStandardMaterial({color:'#dcece6',roughness:.9}));
  floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
  const group=new T.Group();scene.add(group);
  const chars=HEROES.map((h,i)=>{
   const c=createCharacter(h.id);
   c.position.set((i%4-1.5)*4.6,0,(Math.floor(i/4)-1)*5.2);
   animateCharacter(c,1500,i%2===0,false);
   group.add(c);return c;
  });
  const cam=new T.PerspectiveCamera(34,1440/960,.1,200);
  window.__renderView=(mode)=>{
   chars.forEach((c,i)=>{c.visible=true;c.position.set((i%4-1.5)*4.6,0,(Math.floor(i/4)-1)*5.2);});
   if(mode==='front'){cam.position.set(4.5,11.5,24);cam.lookAt(0,2.3,0);}
   else if(mode==='rear'){cam.position.set(-4.5,11.5,-24);cam.lookAt(0,2.3,0);}
   else if(mode==='closeup'){
    const ids=['basketball-ace','street-dancer','kendo-captain','astronomy-observer'];
    const picks=chars.filter(c=>ids.includes(c.userData.heroId));
    chars.forEach(c=>{c.visible=false;});
    picks.forEach((c,j)=>{c.visible=true;c.position.set((j-1.5)*3.4,0,0);});
    cam.position.set(1.2,4.5,12.5);cam.lookAt(0,2.4,0);
   }else if(mode==='references-front'||mode==='references-rear'){
    const ids=['basketball-ace','chess-tactician','nature-researcher'];
    chars.forEach(c=>{c.visible=false;});
    ids.forEach((id,j)=>{const c=chars.find(char=>char.userData.heroId===id);c.visible=true;c.position.set((j-1)*3.7,0,0);});
    cam.position.set(mode==='references-front'?1.0:-1.0,4.8,mode==='references-front'?12.5:-12.5);
    cam.lookAt(0,2.5,0);
   }else if(mode==='batch1-front'||mode==='batch1-rear'){
    const ids=['track-sprinter','street-dancer','kendo-captain','science-maker','code-maker'];
    chars.forEach(c=>{c.visible=false;});
    ids.forEach((id,j)=>{const c=chars.find(char=>char.userData.heroId===id);c.visible=true;c.position.set((j-2)*3.5,0,0);});
    cam.position.set(mode==='batch1-front'?1.1:-1.1,5.2,mode==='batch1-front'?17.5:-17.5);
    cam.lookAt(0,2.5,0);
   }else if(mode==='batch2-front'||mode==='batch2-rear'){
    const ids=['math-strategist','astronomy-observer','puzzle-detective','language-magician'];
    chars.forEach(c=>{c.visible=false;});
    ids.forEach((id,j)=>{const c=chars.find(char=>char.userData.heroId===id);c.visible=true;c.position.set((j-1.5)*3.6,0,0);});
    cam.position.set(mode==='batch2-front'?1.1:-1.1,5.0,mode==='batch2-front'?15.2:-15.2);
    cam.lookAt(0,2.5,0);
   }
   renderer.render(scene,cam);
  };
 });

 for(const [mode,file]of [['front','heroes-front.png'],['rear','heroes-rear.png'],['closeup','heroes-closeup.png'],['references-front','references-front.png'],['references-rear','references-rear.png'],['batch1-front','batch1-front.png'],['batch1-rear','batch1-rear.png'],['batch2-front','batch2-front.png'],['batch2-rear','batch2-rear.png']]){
  await page.evaluate(m=>window.__renderView(m),mode);
  await page.waitForTimeout(80);
  await page.locator('#showcase').screenshot({path:`${out}/${file}`});
 }
 expect(errors).toEqual([]);
 const report={url,heroCount:HEROES.length,bounds:boundsReport,errors};
 await fs.writeFile(`${out}/report.json`,JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
}finally{
 await browser.close();
}
