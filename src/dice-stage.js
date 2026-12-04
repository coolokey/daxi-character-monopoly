import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

/** A conventional die: opposite faces add to seven. Final selected face points +Y. */
export const DICE_FACE_NORMALS=Object.freeze({1:[0,1,0],2:[0,0,1],3:[1,0,0],4:[-1,0,0],5:[0,0,-1],6:[0,-1,0]});
export const DICE_PIPS=Object.freeze({1:[4],2:[0,8],3:[0,4,8],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8]});
const UP=new T.Vector3(0,1,0),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function validateDiceValues(values){
 if(!Array.isArray(values)||values.length<1||values.length>2||Array.from(values).some(v=>!Number.isInteger(v)||v<1||v>6))throw new TypeError('骰子需要 1 或 2 個介於 1～6 的點數。');
 return [...values];
}
export function getDiceOrientation(value){
 if(!DICE_FACE_NORMALS[value])throw new TypeError('骰子點數必須介於 1～6。');
 const align=new T.Quaternion().setFromUnitVectors(new T.Vector3(...DICE_FACE_NORMALS[value]),UP);
 return new T.Quaternion().setFromAxisAngle(UP,Math.PI/7).multiply(align);
}
/** Deterministic visual trajectory only; never generates or changes a game result. */
export function getDiePose(value,index,count,progress){
 const t=clamp(Number.isFinite(progress)?progress:0,0,1),left=index===0?-1:1,rest=count===1?0:left*1.65;
 const travel=1-Math.pow(1-t,3),decay=Math.pow(1-t,2),spin=new T.Quaternion().setFromEuler(new T.Euler(decay*Math.PI*(8+index*2),decay*Math.PI*(6-index),decay*Math.PI*(4+index)*left));
 const orientation=getDiceOrientation(value).multiply(spin);
 const hop=t<.58?Math.sin(Math.PI*t/.58)*5.4:Math.abs(Math.sin((t-.58)/.42*Math.PI*2))*(1-t)*3.1;
 return {position:[rest+(1-travel)*left*4.6,1.18+Math.max(0,hop),Math.sin(t*Math.PI)*(index===0?-1.1:1.1)],quaternion:orientation.toArray()};
}
function pipMarkup(value){return `<span class="stage-dom-die" aria-label="${value} 點">${DICE_PIPS[value].map(n=>`<i style="--px:${n%3};--py:${Math.floor(n/3)}"></i>`).join('')}</span>`;}

/** Import dice-stage.css once in the application's entry point. */
export function createDiceStage(){
 const root=document.createElement('div');root.className='dice-stage';root.hidden=true;root.setAttribute('role','status');root.setAttribute('aria-live','polite');
 root.innerHTML='<div class="dice-stage-content"><div class="dice-stage-heading"><span>YOUR TURN · GOOD THINGS AHEAD</span><b>擲出你的校園奇遇！</b></div><div class="dice-stage-arena"><canvas aria-hidden="true"></canvas><div class="dice-stage-fallback" aria-hidden="true"></div><div class="dice-stage-impact" aria-hidden="true"></div></div><div class="dice-stage-answer"><div class="dice-stage-faces" aria-hidden="true"></div><strong>好運翻滾中</strong><small>停定後，沿著校園路線出發。</small></div></div>';
 document.body.append(root);
 const canvas=root.querySelector('canvas'),arena=root.querySelector('.dice-stage-arena'),fallback=root.querySelector('.dice-stage-fallback'),faces=root.querySelector('.dice-stage-faces'),answer=root.querySelector('.dice-stage-answer strong');
 let renderer,scene,camera,models=[],shadows=[],particles,resizeObserver,current=null,disposed=false,failedWebgl=false;
 const resources=new Set(),own=x=>(resources.add(x),x);
 const intercept=e=>e.preventDefault();root.addEventListener('wheel',intercept,{passive:false});root.addEventListener('contextmenu',intercept);

 function shadowTexture(){const c=document.createElement('canvas');c.width=c.height=96;const ctx=c.getContext('2d'),gradient=ctx.createRadialGradient(48,48,2,48,48,45);gradient.addColorStop(0,'rgba(19,54,78,.45)');gradient.addColorStop(1,'rgba(19,54,78,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,96,96);return own(new T.CanvasTexture(c));}
 function mesh(geometry,material,x=0,y=0,z=0){const m=new T.Mesh(geometry,material);m.position.set(x,y,z);return m;}
 function makeDie(index){
  const group=new T.Group(),bodyMaterial=own(new T.MeshPhysicalMaterial({color:index?'#fff0e6':'#f2fcff',roughness:.22,metalness:.04,clearcoat:.8,clearcoatRoughness:.18})),ink=own(new T.MeshStandardMaterial({color:index?'#cf5966':'#195e8c',roughness:.4}));
  const body=mesh(own(new RoundedBoxGeometry(2.36,2.36,2.36,3,.22)),bodyMaterial);body.castShadow=true;group.add(body);
  const pipGeometry=own(new T.SphereGeometry(.145,12,8));
  for(let value=1;value<=6;value++){
   const face=new T.Group();face.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(...DICE_FACE_NORMALS[value]));
   for(const n of DICE_PIPS[value]){const pip=mesh(pipGeometry,ink,(n%3-1)*.49,(1-Math.floor(n/3))*.49,1.177);pip.scale.z=.17;face.add(pip);}group.add(face);
  }
  scene.add(group);return group;
 }
 function resize(){if(!renderer||!camera)return;const w=arena.clientWidth,h=arena.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.position.set(-3.4,11.7,15.3);camera.fov=w/h<1.1?47:40;camera.updateProjectionMatrix();camera.lookAt(0,1.4,0);}
 function initialize(){
  if(renderer||failedWebgl)return;
  try{
   renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.7));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
   scene=new T.Scene();camera=new T.PerspectiveCamera(40,1,.1,70);scene.add(new T.HemisphereLight('#e6fbff','#5b9da0',2.6));const light=new T.DirectionalLight('#fff2d1',3.8);light.position.set(-5,14,9);light.castShadow=true;light.shadow.mapSize.set(512,512);Object.assign(light.shadow.camera,{left:-9,right:9,top:9,bottom:-9,near:.5,far:35});light.shadow.normalBias=.04;scene.add(light);
   const baseMaterial=own(new T.MeshStandardMaterial({color:'#238ec0',roughness:.5,metalness:.2})),topMaterial=own(new T.MeshStandardMaterial({color:'#64d7dc',roughness:.47,metalness:.12})),gold=own(new T.MeshStandardMaterial({color:'#ffdc7b',emissive:'#b27420',emissiveIntensity:.18,roughness:.35,metalness:.38}));
   scene.add(mesh(own(new T.CylinderGeometry(5.6,5.8,.3,64)),baseMaterial,0,-.29,0));const platform=mesh(own(new T.CylinderGeometry(5.45,5.45,.08,64)),topMaterial,0,-.10,0);platform.receiveShadow=true;scene.add(platform);
   for(const radius of [5.45,4.8]){const ring=mesh(own(new T.TorusGeometry(radius,.045,8,80)),gold,0,-.03,0);ring.rotation.x=Math.PI/2;scene.add(ring);}
   const points=[];for(let i=0;i<28;i++){const a=i/28*Math.PI*2,r=4.0+(i%3)*.85;points.push(Math.cos(a)*r,.4+(i%5)*.6,Math.sin(a)*r);}
   const sparkleGeo=own(new T.BufferGeometry());sparkleGeo.setAttribute('position',new T.Float32BufferAttribute(points,3));particles=new T.Points(sparkleGeo,own(new T.PointsMaterial({color:'#fff4b2',size:.14,transparent:true,opacity:.8,depthWrite:false})));scene.add(particles);
   const texture=shadowTexture();for(let i=0;i<2;i++){const shadow=mesh(own(new T.PlaneGeometry(3.6,3.6)),own(new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false})),0,-.045,0);shadow.rotation.x=-Math.PI/2;scene.add(shadow);shadows.push(shadow);models.push(makeDie(i));}
   resizeObserver=new ResizeObserver(resize);resizeObserver.observe(arena);resize();
  }catch(error){failedWebgl=true;renderer?.dispose();renderer=null;root.classList.add('dice-stage-no-webgl');canvas.hidden=true;console.warn('Dice animation uses the accessible fallback:',error.message);}
 }
 function paint(values,progress){
  if(!renderer)return;models.forEach((die,index)=>{die.visible=index<values.length;shadows[index].visible=die.visible;if(!die.visible)return;const pose=getDiePose(values[index],index,values.length,progress);die.position.fromArray(pose.position);die.quaternion.fromArray(pose.quaternion);shadows[index].position.x=pose.position[0];shadows[index].position.z=pose.position[2];const air=pose.position[1]-1.18;shadows[index].scale.setScalar(1+air*.12);shadows[index].material.opacity=.9/(1+air*.22);});particles.rotation.y=progress*.8;particles.material.opacity=.5+Math.sin(progress*Math.PI)*.3;renderer.render(scene,camera);
 }
 function finish(){if(!current)return;cancelAnimationFrame(current.frame);const done=current.resolve;current=null;root.hidden=true;root.dataset.phase='idle';root.classList.remove('is-settled','is-reduced');done();}
 function reveal(values,onLand){root.dataset.phase='result';root.classList.add('is-settled');faces.innerHTML=values.map(pipMarkup).join('<span class="dice-stage-plus">＋</span>');answer.textContent=values.length===2?`${values[0]} ＋ ${values[1]} ＝ ${values[0]+values[1]} 點`:`${values[0]} 點，出發！`;try{onLand?.();}catch{ /* Optional sound must not stop the game. */ }}
 return {
  async roll(input,{reduced=false,onLand}={}){
   const values=validateDiceValues(input);if(disposed)return;finish();root.hidden=false;root.dataset.phase='rolling';root.classList.toggle('is-reduced',reduced);root.classList.remove('is-settled');faces.innerHTML='';answer.textContent=reduced?'點數準備好了':'好運翻滾中';fallback.innerHTML=values.map(pipMarkup).join('');if(!reduced){initialize();resize();}
   return new Promise(resolve=>{const session={resolve,frame:0};current=session;const duration=reduced?0:failedWebgl?650:1450,hold=reduced?200:800;let start,landedAt=null;
    const tick=now=>{if(current!==session)return;start??=now;const elapsed=now-start,progress=duration===0?1:Math.min(1,elapsed/duration);try{if(!reduced&&landedAt===null)paint(values,progress);}catch{renderer?.dispose();renderer=null;failedWebgl=true;canvas.hidden=true;root.classList.add('dice-stage-no-webgl');}if(progress===1&&landedAt===null){reveal(values,onLand);landedAt=performance.now();}if(landedAt!==null&&performance.now()-landedAt>=hold){finish();return;}session.frame=requestAnimationFrame(tick);};session.frame=requestAnimationFrame(tick);
   });
  },
  cancel(){finish();},
  dispose(){if(disposed)return;disposed=true;finish();resizeObserver?.disconnect();root.removeEventListener('wheel',intercept);root.removeEventListener('contextmenu',intercept);for(const resource of resources)resource.dispose();resources.clear();renderer?.dispose();root.remove();models=[];shadows=[];}
 };
}
