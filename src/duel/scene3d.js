import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {tugPosition} from './modes.js';
const base=import.meta.env.BASE_URL;
const loader=new GLTFLoader(),assets=new Map();
function model(file){if(!assets.has(file))assets.set(file,loader.loadAsync(`${base}models/duel/${file}`).catch(e=>{assets.delete(file);throw e;}));return assets.get(file);}
const V=(x,y,z)=>new THREE.Vector3(x,y,z);

export function createDuelScene(host,mode,heroes,{reduced=false}={}){
 const scene=new THREE.Scene();scene.background=new THREE.Color('#b8e5ed');scene.fog=new THREE.Fog('#c9e7e5',20,42);
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
 renderer.domElement.setAttribute('aria-label',mode==='tug'?'立體校園拔河舞台':'立體校門坦克舞台');host.append(renderer.domElement);
 const camera=new THREE.OrthographicCamera(-8,8,5,-5,.1,70);
 camera.position.set(2.4,4.5,12.1);camera.lookAt(0,1.8,0);
 scene.add(new THREE.HemisphereLight('#d9f5ff','#a2ac74',2.1));
 const sun=new THREE.DirectionalLight('#fff1cf',3.4);sun.position.set(-5,10,7);sun.castShadow=true;
 Object.assign(sun.shadow.camera,{left:-10,right:10,top:9,bottom:-7,near:.5,far:30});sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.025;scene.add(sun);
 const rim=new THREE.DirectionalLight('#b6dfff',1.1);rim.position.set(5,4,-5);scene.add(rim);
 const owned=new Set();let disposed=false,raf=0,snapshot=null,lastSeq=-1,rosterKey='',rosterToken=0,aimAngle=45,aimPower=45;
 let pull=0,pullTarget=0,shot=null;const fighters=[null,null],tankRoots=[null,null],barrels=[null,null];
 const dynamic=new THREE.Group(),modelRoots=new Set();scene.add(dynamic);
 const material=(color,rough=.75,metalness=0)=>{const m=new THREE.MeshStandardMaterial({color,roughness:rough,metalness});owned.add(m);return m;};
 const cream=material('#fff0cb'),stone=material('#7a9ea9'),gold=material('#e6b749',.35,.45),green=material('#6ca94d'),dark=material('#214b59');
 function mesh(geo,mat,x,y,z,parent=scene){const o=new THREE.Mesh(geo,mat);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
 const box=(w,h,d,m,x,y,z,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
 const ball=(r,m,x,y,z,p)=>mesh(new THREE.SphereGeometry(r,20,12),m,x,y,z,p);
 function line(a,b,r,mat,parent=scene){const delta=b.clone().sub(a);const o=mesh(new THREE.CylinderGeometry(r,r,delta.length(),12),mat,0,0,0,parent);o.position.copy(a).add(b).multiplyScalar(.5);o.quaternion.setFromUnitVectors(V(0,1,0),delta.normalize());return o;}
 function sign(text,x,y,z,w=3.0){const c=document.createElement('canvas');c.width=512;c.height=128;const ctx=c.getContext('2d');ctx.fillStyle='#143f53';ctx.fillRect(0,0,512,128);ctx.strokeStyle='#f2d598';ctx.lineWidth=10;ctx.strokeRect(6,6,500,116);ctx.fillStyle='#fff5cc';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 48px "Noto Sans TC",sans-serif';ctx.fillText(text,256,66);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const m=new THREE.MeshBasicMaterial({map:t});owned.add(m);mesh(new THREE.PlaneGeometry(w,w/4),m,x,y,z);}
 // A small, authored-feeling campus stage: gate silhouette, terraces and planted edges.
 box(18,.28,11,material(mode==='tug'?'#83b967':'#d5b67d'),0,-.18,0);
 box(17,.12,2.5,stone,0,-.03,-3.7);
 for(const x of [-5.2,5.2]){box(.8,3.5,.85,cream,x,1.65,-3.2);box(.93,.18,.98,gold,x,3.45,-3.2);ball(.39,gold,x,3.92,-3.2);box(.5,1.8,.08,stone,x,1.8,-2.73);}
 box(9.7,.25,.45,dark,0,3.3,-3.3);sign('大溪國中',0,3.64,-3.02,3.2);
 for(let j=0;j<2;j++){const x=j?-7.5:7.5;box(3.1,3.2,2.1,cream,x,1.45,-5.4);box(3.5,.26,2.5,material('#c87961'),x,3.12,-5.4);for(let k=-1;k<=1;k++){box(.55,.82,.06,material('#5586a0',.3),x+k*.83,1.8,-4.31);box(.55,.82,.06,dark,x+k*.83,.6,-4.31);}}
 for(let i=0;i<10;i++){const x=-8+i*1.8;line(V(x,3.1,-2.8),V(x+1.8,3.1,-2.8),.018,cream);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([x+.2,3.08,-2.8,x+1.1,3.08,-2.8,x+.65,2.5,-2.8],3));g.setIndex([0,1,2]);g.computeVertexNormals();const m=material(['#e97557','#f6cb5f','#5eafa4'][i%3]);m.side=THREE.DoubleSide;mesh(g,m,0,0,0);}
 for(const side of [-1,1])for(let i=0;i<3;i++){const x=side*(6.8+i*.7),z=-1.8-i*1.2;line(V(x,0,z),V(x,2.4,z),.13,material('#8e6a45'));ball(.9,green,x,2.5,z);ball(.65,material('#8fbb57'),x-.3,3.1,z);}
 for(const side of [-1,1]){box(.9,.3,6,material('#53786d'),side*7.5,0,1);for(let i=0;i<6;i++)ball(.32,material(i%2?'#edb95e':'#6ea873'),side*7.5,.42,-1.3+i*.95);}
 const lane=material(mode==='tug'?'#bdc993':'#e1c996');box(12,.025,3,lane,0,.015,0);
 for(const z of [-1.45,1.45])line(V(-6,.035,z),V(6,.035,z),.025,cream);
 for(let x=-5.5;x<6;x+=.5)line(V(x,.035,0),V(x+.2,.035,0),.025,cream);
 for(const x of [-6.1,6.1])for(const z of [-1.4,1.4]){mesh(new THREE.ConeGeometry(.17,.42,16),material('#e78241'),x,.21,z);box(.43,.07,.43,dark,x,.035,z);}
 const ropeRoot=new THREE.Group();scene.add(ropeRoot);
 if(mode==='tug'){
  const rope=material('#d1a15a');line(V(-4.4,1.18,0),V(4.4,1.18,0),.035,rope,ropeRoot);
  for(let i=0;i<40;i++){const o=mesh(new THREE.TorusGeometry(.038,.008,5,9),cream,-4.3+i*.22,1.18,0,ropeRoot);o.rotation.y=Math.PI/2;}
  const flagmat=material('#e64a4e');flagmat.side=THREE.DoubleSide;const flag=mesh(new THREE.PlaneGeometry(.42,.54,6,6),flagmat,.1,.91,.025,ropeRoot);const a=flag.geometry.attributes.position;for(let i=0;i<a.count;i++)a.setZ(i,Math.sin(a.getX(i)*9)*.04);a.needsUpdate=true;
  line(V(0,.04,-1.6),V(0,.04,1.6),.04,material('#e8dfac'));
 }
 const projectile=ball(.09,material('#ffd37c',.2,.2),0,-10,0);
 let previewLine=null,impactMarker=null;
 const sparks=Array.from({length:18},(_,i)=>{const o=ball(.045,material(i%2?'#ffb757':'#fff0a9'),0,-10,0);o.visible=false;return o;});
 function resize(){if(disposed)return;const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);const aspect=w/h;const halfW=aspect<1.5?6.4:8.0;camera.left=-halfW;camera.right=halfW;camera.top=halfW/aspect;camera.bottom=-halfW/aspect;camera.updateProjectionMatrix();request();}
 const observer=new ResizeObserver(resize);observer.observe(host);
 function request(){if(!disposed&&!raf)raf=requestAnimationFrame(frame);}
 function frame(now){raf=0;if(disposed)return;let moving=false;
  const diff=pullTarget-pull;pull+=reduced?diff:diff*.18;if(Math.abs(diff)>.002)moving=true;else pull=pullTarget;
  if(mode==='tug'){ropeRoot.position.x=pull;fighters.forEach((f,i)=>{if(f)f.position.x=(i?2.95:-2.95)+pull;});}
  if(shot){const t=Math.min(1,(now-shot.start)/(reduced?60:900)),s=shot.side;const x=shot.origin.x+s*shot.travel*t,y=shot.origin.y+4*shot.height*t*(1-t);projectile.position.set(x,y,shot.origin.z);projectile.visible=t<.91;
   if(t>.72){sparks.forEach((o,i)=>{const age=(t-.72)/.28;o.visible=shot.damage>0;o.position.set(shot.origin.x+s*shot.travel+Math.cos(i*2.4)*age*.65,shot.origin.y+Math.sin(i*1.7)*age*.55,shot.origin.z+Math.sin(i*2.4)*age*.5);o.scale.setScalar(1-age*.8);});}
   if(t>=1){shot=null;projectile.visible=false;sparks.forEach(o=>o.visible=false);}else moving=true;
  }
  renderer.render(scene,camera);host.dataset.frames=String((Number(host.dataset.frames)||0)+1);if(moving)request();
 }
 async function loadRoster(state){const key=[state.challenger?.hero,state.opponent?.hero].join(':');if(key===rosterKey)return;rosterKey=key;const token=++rosterToken;
  host.dataset.ready='loading';
  try{const loaded=await Promise.all([state.challenger,state.opponent].map(async(p,i)=>{
   if(!p)return null;const hero=heroes.find(h=>h.id===p.hero)||heroes[0];
   const human=(await model(`${hero.id}-${mode==='tug'?'tug':'seated'}.glb`)).scene.clone(true);
   const root=new THREE.Group();let tank=null,barrel=null;root.scale.x=i?-1:1;modelRoots.add(root);
   if(mode==='tank'){tank=(await model('party-tank.glb')).scene.clone(true);tank.traverse(o=>{if(o.isMesh){o.material=o.material.clone();owned.add(o.material);if(o.material.name==='TankPaint')o.material.color.set(hero.color);}});root.add(tank);human.scale.setScalar(.65);tank.getObjectByName('PilotAnchor').add(human);barrel=tank.getObjectByName('BarrelPitch');}
   else root.add(human);
   root.position.set(i?(mode==='tank'?3.7:2.95):-(mode==='tank'?3.7:2.95),0,0);root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});return {root,tank,barrel};
  }));
  if(disposed||token!==rosterToken)return;
  for(let i=0;i<2;i++){if(fighters[i])dynamic.remove(fighters[i]);fighters[i]=loaded[i]?.root||null;tankRoots[i]=loaded[i]?.tank||null;barrels[i]=loaded[i]?.barrel||null;if(fighters[i])dynamic.add(fighters[i]);}
  host.dataset.ready='true';host.dispatchEvent(new CustomEvent('scene-ready',{bubbles:true}));setAim(aimAngle,aimPower);request();
  }catch(e){if(!disposed){host.dataset.ready='error';host.dispatchEvent(new CustomEvent('scene-error',{detail:e.message,bubbles:true}));}}
 }
 function setAim(angle,power){aimAngle=angle;aimPower=power;if(mode!=='tank'||!snapshot)return;const index=snapshot.pendingShot?.player===snapshot.opponent?.id?1:0;
  barrels.forEach((b,i)=>{if(b){const fired=snapshot.lastEvent?.kind==='shot'&&snapshot.lastEvent.player===[snapshot.challenger?.id,snapshot.opponent?.id][i];b.rotation.z=i===index&&snapshot.pendingShot?THREE.MathUtils.degToRad(angle):fired?THREE.MathUtils.degToRad(snapshot.lastEvent.angle||45):.22;}});
  if(previewLine){scene.remove(previewLine);previewLine.geometry.dispose();previewLine.material.dispose();previewLine=null;}
  if(impactMarker){scene.remove(impactMarker);impactMarker.geometry.dispose();impactMarker.material.dispose();impactMarker=null;}
  if(snapshot.pendingShot && tankRoots[index]){
   const path=shotPath(index,angle,power,240+(snapshot.questionIndex%3)*30);
   const pts=Array.from({length:35},(_,i)=>{const t=i/34;return V(path.origin.x+path.side*path.travel*t,path.origin.y+4*path.height*t*(1-t),path.origin.z);});
   previewLine=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineDashedMaterial({color:'#fff1af',dashSize:.15,gapSize:.1}));previewLine.computeLineDistances();scene.add(previewLine);
   impactMarker=mesh(new THREE.TorusGeometry(.18,.035,6,24),material('#de6550'),pts.at(-1).x,.065,pts.at(-1).z);impactMarker.rotation.x=Math.PI/2;
  }request();
 }
 // The muzzle transform is authoritative for the visual path; range and damage stay server-owned.
 function shotPath(index,angle,power,distance){
  scene.updateMatrixWorld(true);
  const origin=tankRoots[index]?.getObjectByName('MuzzleRing')?.getWorldPosition(new THREE.Vector3())||V(index?2.8:-2.8,1.75,0);
  const target=fighters[1-index]?.position.x??(index?-3.7:3.7),side=index?-1:1;
  const scale=Math.abs(target-origin.x)/distance,rad=THREE.MathUtils.degToRad(angle);
  return {origin,side,travel:power*power*Math.sin(2*rad)/9.8*scale,height:Math.min(1.8,power*power*Math.sin(rad)**2/19.6*scale)};
 }
 function update(state){snapshot=state;void loadRoster(state);pullTarget=tugPosition(state.scores)*.045;
  const event=state.lastEvent,seq=Number(state.eventSeq)||0;
  if(seq>lastSeq&&lastSeq>=0&&event&&event.kind==='shot'){
   const index=event.player===state.challenger?.id?0:1;
   if(barrels[index])barrels[index].rotation.z=THREE.MathUtils.degToRad(event.angle||45);
   shot={...shotPath(index,event.angle||45,event.power||50,event.distance||240),damage:event.damage||0,start:performance.now()};
  }
  lastSeq=Math.max(lastSeq,seq);setAim(aimAngle,aimPower);request();
 }
 renderer.domElement.addEventListener('webglcontextlost',event=>{if(!disposed){event.preventDefault();host.dataset.ready='error';host.dispatchEvent(new CustomEvent('scene-error',{bubbles:true}));}});
 resize();
 return {update,setAim,dispose(){disposed=true;rosterToken++;observer.disconnect();cancelAnimationFrame(raf);const free=o=>{o.geometry?.dispose();};scene.traverse(free);modelRoots.forEach(root=>root.traverse(free));owned.forEach(m=>{m.map?.dispose();m.dispose();});renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();host.dataset.ready='disposed';}};
}
