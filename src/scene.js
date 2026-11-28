import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {ZONES,ZONE_MAP,ROOM_MAP,ROOMS,ROUTE,STADIUM,MAP_SCALE} from './data.js';
import {createCharacter,animateCharacter,HEROES} from './characters.js';
const materials=new Map(),boxGeo=new RoundedBoxGeometry(1,1,1,2,.08),sphereGeo=new T.SphereGeometry(1,10,7),cylGeo=new T.CylinderGeometry(1,1,1,12),coneGeo=new T.ConeGeometry(1,1,10);
const material=c=>{if(!materials.has(c))materials.set(c,new T.MeshStandardMaterial({color:c,roughness:.78}));return materials.get(c);};
function obj(parent,geo,color,x,y,z,sx,sy,sz){const m=new T.Mesh(geo,material(color));m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
const box=(p,c,x,y,z,w,h,d)=>obj(p,boxGeo,c,x,y,z,w,h,d);
const ball=(p,c,x,y,z,r)=>obj(p,sphereGeo,c,x,y,z,r,r,r);
const cyl=(p,c,x,y,z,r,h)=>obj(p,cylGeo,c,x,y,z,r,h,r);
const cone=(p,c,x,y,z,r,h)=>obj(p,coneGeo,c,x,y,z,r,h,r);
function canvasTexture(draw,w=768,h=256){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;}
function sign(text,sub,color,width=24){
 const tex=canvasTexture((ctx,w,h)=>{ctx.fillStyle='#fffdf2';ctx.beginPath();ctx.roundRect(5,5,w-10,h-10,35);ctx.fill();ctx.strokeStyle=color;ctx.lineWidth=10;ctx.stroke();ctx.textAlign='center';ctx.fillStyle=color;ctx.font='900 64px "Microsoft JhengHei"';ctx.fillText(text,w/2,107);ctx.fillStyle='#4b6c65';ctx.font='bold 39px "Microsoft JhengHei"';ctx.fillText(sub,w/2,185);});
 const s=new T.Sprite(new T.SpriteMaterial({map:tex,depthTest:false,toneMapped:false}));s.scale.set(width,width/3,1);s.renderOrder=4;return s;
}
function tree(p,x,z,color='#5eac80',s=1){const g=new T.Group();g.position.set(x,1,z);g.scale.setScalar(s);p.add(g);cyl(g,'#a27a51',0,2.4,0,.4,4.8);ball(g,color,0,6,0,2.6);ball(g,color,1.4,5.1,.6,1.8);return g;}
function line(parent,coords,color,width=.12){const path=new T.CatmullRomCurve3(coords.map(p=>new T.Vector3(p.x,p.y||.9,p.z)),false,'catmullrom',.02);const m=new T.Mesh(new T.TubeGeometry(path,Math.max(8,coords.length*3),width,4,false),material(color));parent.add(m);return m;}
function classroomTexture(room,zone){return canvasTexture((ctx,w,h)=>{ctx.fillStyle='#fff7df';ctx.fillRect(0,0,w,h);ctx.fillStyle=zone.color;ctx.fillRect(0,0,w,24);ctx.fillStyle=zone.dark;ctx.font='900 65px "Microsoft JhengHei"';ctx.textAlign='center';const name=room.name.replace(/（.*?）/g,'');const chars=Array.from(name);if(chars.length>9){ctx.font='900 49px "Microsoft JhengHei"';ctx.fillText(chars.slice(0,9).join(''),w/2,112);ctx.fillText(chars.slice(9,18).join(''),w/2,174);}else ctx.fillText(name,w/2,143);ctx.font='bold 32px "Microsoft JhengHei"';ctx.fillStyle='#64817a';ctx.fillText(`${room.floor}F · ${room.code}`,w/2,225);},768,256);}
export function createScene(canvas,onSelect,settings){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));renderer.setClearColor('#b4e1e7');renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.03;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const scene=new T.Scene();scene.fog=new T.Fog('#c3e6df',220,640);scene.add(new T.HemisphereLight('#fff8e8','#6d9c82',2));const sun=new T.DirectionalLight('#fff2d7',2.5);sun.position.set(-120,240,140);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-280,right:280,top:250,bottom:-250,near:5,far:650});sun.shadow.normalBias=.12;scene.add(sun);
 const bird=new T.OrthographicCamera(-300,300,220,-220,.1,1600);bird.position.set(-220,410,420);const follow=new T.PerspectiveCamera(48,1,.1,1000);let camera=bird,mode='bird',active=0,currentGame=null,snapCamera=true,followDistance=24,disposed=false,frame;
 const controls=new OrbitControls(bird,canvas);controls.target.set(-25,0,10);controls.enableDamping=true;controls.minZoom=.5;controls.maxZoom=5;controls.maxPolarAngle=Math.PI*.43;controls.minPolarAngle=.15;controls.update();
 const world=new T.Group();scene.add(world);box(world,'#82ba9a',-25,-3,8,500,6,365);box(world,'#b4d192',-25,.2,8,494,1,359);
 // Road and gate preserve the original campus' south entrance and east internal road.
 box(world,'#dca083',-65,.8,145,355,.15,15);box(world,'#dca083',88,.8,20,16,.15,265);
 for(let i=0;i<22;i++)box(world,'#fff2cd',-215+i*15,1,145,7,.04,.35);
 for(let i=0;i<16;i++)box(world,'#fff2cd',88,1,-110+i*16,.35,.04,7);
 for(let s of [-1,1]){box(world,'#f5e8cb',-65+s*13,7,151,2,14,3);cone(world,'#527e75',-65+s*13,15,151,2.5,3);}
 box(world,'#284f49',-65,12,151,28,3,2);const gate=sign('大溪國中','品德奇旅・校園大富翁','#376d61',30);gate.position.set(-65,22,151);world.add(gate);
 // Sports areas match the original west-side stadium and northeast courts.
 const stadium=new T.Group();stadium.position.set(STADIUM.x,1,STADIUM.z);world.add(stadium);
 const ellipse=(rx,rz,color)=>{const sh=new T.Shape();sh.absellipse(0,0,rx,rz,0,Math.PI*2,false,0);const m=new T.Mesh(new T.ShapeGeometry(sh,80),material(color));m.rotation.x=-Math.PI/2;stadium.add(m);return m;};
 ellipse(STADIUM.straight+STADIUM.radius-5,STADIUM.radius-4,'#cf765e');const grass=ellipse(STADIUM.straight+STADIUM.radius-15,STADIUM.radius-14,'#79b48b');grass.position.y=.15;
 for(let lane=0;lane<5;lane++){const a=STADIUM.straight+STADIUM.radius-5-lane*2,b=STADIUM.radius-4-lane*2;line(stadium,Array.from({length:81},(_,i)=>({x:Math.cos(i/80*Math.PI*2)*a,z:Math.sin(i/80*Math.PI*2)*b,y:.2})),'#fff6e0',.16);}
 for(let s of [-1,1]){box(stadium,'#fff5d5',s*50,1.8,0,.4,3.5,12);box(stadium,'#fff5d5',s*50,3.6,0,.4,.4,12.3);}
 const trackSign=sign('操場環遊一圈','冰雪・叢林・太空・海洋','#8a5749',40);trackSign.position.set(STADIUM.x,3,STADIUM.z);world.add(trackSign);
 for(let i=0;i<4;i++){const x=15+(i%2)*24,z=-91+Math.floor(i/2)*32;box(world,'#679fbd',x,1,z,20,.3,27);box(world,'#e28e70',x,1.2,z,15,.1,23);box(world,'#fff2d6',x,1.3,z,.2,.04,23);}
 cyl(world,'#8ed9d2',-4,1,-119,13,.5);for(let i=0;i<6;i++)ball(world,'#b0df91',-10+i*2.4,1.4,-120,1);
 const pond=sign('蘭亭・訓平池','一起照顧校園環境','#458b87',23);pond.position.set(-4,7,-120);world.add(pond);
 const clickable=[],roomGroups={},decorationGroups={},districtSigns=[];
 for(const z of ZONES.filter(z=>z.building)){
  const g=new T.Group();g.position.set(z.x,1,z.z);g.userData.zone=z.id;world.add(g);
  const pale=new T.Color(z.color).lerp(new T.Color('#f6f6d9'),.72).getStyle();box(g,pale,0,.25,0,z.width,.5,z.depth);
  // Low edges and floor bands flatten the building without losing its identity.
  for(const side of [-1,1])box(g,z.color,side*z.width/2,1,0,.45,1.5,z.depth);
  const title=sign(z.name,z.theme,z.dark,Math.max(22,z.width*.82));title.position.set(z.x,12,z.z-z.depth/2-4);world.add(title);districtSigns.push(title);
  for(const roomId of z.rooms){const r=ROOM_MAP[roomId],rg=new T.Group();rg.position.set(r.x,1.35,r.z);rg.userData.roomId=roomId;world.add(rg);roomGroups[roomId]=rg;
   box(rg,z.dark,0,0,0,5.65,.55,5.65);box(rg,'#fff8e5',0,.32,0,5.35,.2,5.35);
   const label=new T.Mesh(new T.PlaneGeometry(5.1,1.7),new T.MeshBasicMaterial({map:classroomTexture(r,z),toneMapped:false}));label.rotation.x=-Math.PI/2;label.position.set(0,.45,.6);rg.add(label);
   // Miniature furniture leaves the main walking centre clear.
   box(rg,'#b98a58',-1.6,.8,-1.6,1.1,.65,.8);box(rg,'#efe0bd',-1.6,1.2,-1.6,1.35,.17,1);box(rg,z.dark,1.5,1,-2.2,1.8,1.1,.15);
   clickable.push(rg);
  }
 }
 const tileMats={};function outdoorMat(type){if(tileMats[type])return tileMats[type];const tex=canvasTexture((ctx,w,h)=>{const colors={chance:'#edba50',destiny:'#a688cc',quest:'#62a8b3',coin:'#d9bb61',finish:'#df987f',start:'#3a8f7c'};ctx.fillStyle=colors[type]||colors.coin;ctx.fillRect(0,0,w,h);ctx.strokeStyle='#fff6d7';ctx.lineWidth=18;ctx.strokeRect(30,30,w-60,h-60);ctx.fillStyle='#fff9e9';ctx.textAlign='center';ctx.font='900 150px sans-serif';ctx.fillText({chance:'?',destiny:'!',quest:'♥',coin:'＄',finish:'★',start:'GO'}[type]||'·',w/2,190);},256,256);return tileMats[type]=new T.MeshStandardMaterial({map:tex,roughness:.8});}
 for(const p of ROUTE){if(p.roomId)continue;const m=new T.Mesh(boxGeo,outdoorMat(p.type));m.position.set(p.x,1.35,p.z);m.scale.set(4.8,.6,4.8);m.receiveShadow=true;world.add(m);}
 const routeLine=line(world,ROUTE.map(p=>({x:p.x,z:p.z,y:1.17})),'#ffe5a7',.2);
 // Native-themed perimeter scenery: large palms, garden shrubs, fences and festive pennants.
 for(let i=0;i<52;i++){const x=-250+(i%26)*18,z=i<26?-153:178;tree(world,x,z,i%3===0?'#7ab887':'#5b9d78',.7+(i%4)*.17);}
 for(let i=0;i<18;i++)tree(world,-265, -135+i*18,'#659f79',.8);
 for(let i=0;i<16;i++)tree(world,205,-135+i*20,'#6aad83',.8);
 for(let i=0;i<13;i++){const x=-239+i*13;box(world,'#cfb99a',x,2,-142,11,.9,.55);cyl(world,'#a87f5e',x,2,-142,.3,4);}
 for(let i=0;i<8;i++)tree(world,-75+i*13,113,'#6fb38a',.7);
 const decorations=[{x:STADIUM.x-106,z:STADIUM.z,name:'冰雪彎道',color:'#9bdcea'},{x:STADIUM.x,z:STADIUM.z-62,name:'叢林接力',color:'#81b879'},{x:STADIUM.x+106,z:STADIUM.z,name:'太空補給',color:'#a6a4df'},{x:STADIUM.x,z:STADIUM.z+62,name:'海洋加油',color:'#78c9c4'}];
 decorations.forEach((d,i)=>{const s=sign(d.name,'每一份努力都值得',ZONE_MAP.track.dark,24);s.position.set(d.x,9,d.z);world.add(s);if(i===0){for(let j=-1;j<=1;j++){ball(world,'#e9f7fc',d.x+j*4,2,d.z,2);cone(world,'#c5e8f0',d.x+j*4,5,d.z,1.5,4);}}else if(i===1){for(let j=-1;j<=1;j++)tree(world,d.x+j*5,d.z,'#7eae61',.7);}else if(i===2){cyl(world,'#dbe9f6',d.x,4,d.z,2,7);cone(world,'#ea9a85',d.x,9,d.z,2.3,3);ball(world,'#8f89ce',d.x+5,7,d.z,1.6);}else{ball(world,'#bf93b7',d.x,3,d.z,2.5);for(let j=0;j<8;j++){const a=j/8*Math.PI*2;ball(world,'#bf93b7',d.x+Math.cos(a)*3,1,d.z+Math.sin(a)*3,1);}}});
 const end=ROUTE.at(-1),finish=sign('友善校園慶典','每位夥伴・一起完成','#93703f',36);finish.position.set(end.x,16,end.z);world.add(finish);
 let tokens=[],lastHeroes='',lastCurrent=-1;
 const halo=new T.Mesh(new T.TorusGeometry(2,.11,8,40),new T.MeshBasicMaterial({color:'#fff3a3'}));halo.rotation.x=Math.PI/2;world.add(halo);
 function syncTokens(g){const key=g.players.map(p=>p.heroId).join(',');if(key===lastHeroes)return;for(const t of tokens)world.remove(t);tokens=g.players.map(p=>{const t=createCharacter(p.heroId);const pos=ROUTE[p.position];t.position.set(pos.x,1.85,pos.z);world.add(t);return t;});lastHeroes=key;}
 function propertyVisual(id,prop,g){
  const r=ROOM_MAP[id],group=new T.Group();group.position.set(r.x,1.85,r.z);world.add(group);const hero=HEROES.find(h=>h.id===g.players[prop.owner].heroId);for(const s of [-1,1]){box(group,hero.color,s*2.85,0,0,.17,.12,5.85);box(group,hero.color,0,0,s*2.85,5.85,.12,.17);}cyl(group,hero.color,2.5,1.6,-2.5,.09,3.2);box(group,hero.color,3,2.6,-2.5,1,.7,.15);
  if(prop.style==='garden'){tree(group,1.6,-1,'#79b27c',.28);for(let i=0;i<prop.level+1;i++){cyl(group,'#d5a273',-2+i*.75,.3,1.9,.3,.5);ball(group,['#f5ad9f','#f3cc78','#a593cb'][i%3],-2+i*.75,.85,1.9,.4);}}
  if(prop.style==='library'){box(group,'#a77e54',1.8,1.3,0,.7,2.5,2.7);for(let i=0;i<prop.level+2;i++)box(group,['#e3a876','#7db3c8','#97ba85'][i%3],1.35,.55+i*.35,0,.25,.26,2.2);box(group,'#debb7b',-1.8,.6,1.6,1.2,.8,.8);}
  if(prop.style==='studio'){box(group,'#b79269',1.5,.8,-.7,.12,1.6,.2);box(group,'#fff3d6',1.5,1.6,-.7,1.3,1.3,.12);ball(group,'#f4a08f',1.5,1.6,-.55,.4);for(let i=0;i<prop.level;i++)box(group,['#bca5dc','#79bcb7','#f0bd72'][i],-1.9+i*.6,.7,1.8,.5,1.2,.5);}
  group.userData.signature=JSON.stringify(prop)+'|'+g.players[prop.owner].heroId;return group;
 }
 function update(g){currentGame=g;active=g.current;syncTokens(g);if(lastCurrent!==active){lastCurrent=active;if(g.phase!=='finished')setMode('follow',true);}
  for(const[id,group]of Object.entries(decorationGroups))if(!Object.hasOwn(g.properties,id)||group.userData.signature!==JSON.stringify(g.properties[id])+'|'+g.players[g.properties[id].owner].heroId){world.remove(group);delete decorationGroups[id];}
  for(const[id,prop]of Object.entries(g.properties))if(!decorationGroups[id])decorationGroups[id]=propertyVisual(id,prop,g);
 }
 function setMode(next,snap=false){mode=next;camera=mode==='follow'?follow:bird;scene.fog=mode==='bird'?null:new T.Fog('#c3e6df',220,640);controls.enabled=mode==='bird';snapCamera=snap||mode==='follow';canvas.dataset.view=mode;world.traverse(o=>{if(o.isSprite)o.visible=mode==='bird';});canvas.dispatchEvent(new CustomEvent('viewchange',{detail:mode}));}
 function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);const aspect=w/h,span=Math.max(160,265/aspect);bird.left=-span*aspect;bird.right=span*aspect;bird.top=span;bird.bottom=-span;bird.updateProjectionMatrix();follow.aspect=aspect;follow.updateProjectionMatrix();}
 const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
 let last=0;const pvec=new T.Vector3(),camTarget=new T.Vector3(),lookTarget=new T.Vector3();
 function draw(t){if(disposed)return;frame=requestAnimationFrame(draw);if(t-last<30)return;const dt=Math.min(100,t-last);last=t;if(currentGame){
  tokens.forEach((token,i)=>{const p=currentGame.players[i],at=ROUTE[p.position],next=ROUTE[Math.min(p.position+1,ROUTE.length-1)],previous=ROUTE[Math.max(0,p.position-1)];const offset=i===active?0:(i%2?-1:1)*(3.8+i*.6);
   pvec.set(at.x+offset,1.85,at.z+offset);const moving=token.position.distanceTo(pvec)>.12;token.position.lerp(pvec,settings.reduced?1:Math.min(1,dt*.012));let dx=next.x-at.x,dz=next.z-at.z;if(Math.hypot(dx,dz)<.1){dx=at.x-previous.x;dz=at.z-previous.z;}const angle=Math.atan2(dx,dz);const diff=Math.atan2(Math.sin(angle-token.rotation.y),Math.cos(angle-token.rotation.y));token.rotation.y+=diff*(settings.reduced?1:.18);animateCharacter(token,t,moving,settings.reduced);
  });
  const token=tokens[active];halo.position.set(token.position.x,1.83,token.position.z);
  if(mode==='follow'){const angle=token.rotation.y;const side=4;camTarget.set(token.position.x-Math.sin(angle)*followDistance+Math.cos(angle)*side,token.position.y+15,token.position.z-Math.cos(angle)*followDistance-Math.sin(angle)*side);lookTarget.set(token.position.x+Math.sin(angle)*4,token.position.y+2.5,token.position.z+Math.cos(angle)*4);
   follow.position.lerp(camTarget,snapCamera||settings.reduced?1:Math.min(1,dt*.004));follow.lookAt(lookTarget);snapCamera=false;
  }
 }controls.update();renderer.render(scene,camera);}
 frame=requestAnimationFrame(draw);
 const ray=new T.Raycaster(),pointer=new T.Vector2();let down;canvas.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];});canvas.addEventListener('pointerup',e=>{if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>7)return;const rect=canvas.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);ray.setFromCamera(pointer,camera);const hit=ray.intersectObjects(clickable,true)[0];if(hit){let o=hit.object;while(o&&!o.userData.roomId)o=o.parent;if(o)onSelect(o.userData.roomId);}});
 return {update,setMode,getMode:()=>mode,focus(id){if(ROOM_MAP[id]){const r=ROOM_MAP[id];controls.target.set(r.x,0,r.z);bird.position.set(r.x-35,70,r.z+65);bird.zoom=3;bird.updateProjectionMatrix();setMode('bird');}else{const z=ZONE_MAP[id];if(z){controls.target.set(z.x,0,z.z);bird.position.set(z.x-40,100,z.z+100);bird.zoom=2.5;bird.updateProjectionMatrix();setMode('bird');}}},home(){controls.target.set(-25,0,10);bird.position.set(-220,410,420);bird.zoom=1;bird.updateProjectionMatrix();setMode('bird');},zoom(delta){if(mode==='bird'){bird.zoom=T.MathUtils.clamp(bird.zoom+delta,.5,5);bird.updateProjectionMatrix();}else followDistance=T.MathUtils.clamp(followDistance-delta*15,15,45);},dispose(){disposed=true;cancelAnimationFrame(frame);observer.disconnect();controls.dispose();renderer.dispose();}};
}
