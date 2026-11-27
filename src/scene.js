import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {ZONES,ROUTE,AVATARS} from './data.js';

const MAT=new Map();
function mat(color){if(!MAT.has(color))MAT.set(color,new T.MeshStandardMaterial({color,roughness:.7}));return MAT.get(color);}
const BOX=new RoundedBoxGeometry(1,1,1,2,.1),SPHERE=new T.SphereGeometry(1,12,8),CYL=new T.CylinderGeometry(1,1,1,16),CONE=new T.ConeGeometry(1,1,12);
function mesh(parent,geo,color,x,y,z,sx=1,sy=1,sz=1){const m=new T.Mesh(geo,mat(color));m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function box(p,c,x,y,z,w,h,d){return mesh(p,BOX,c,x,y,z,w,h,d);}
function ball(p,c,x,y,z,r=1){return mesh(p,SPHERE,c,x,y,z,r,r,r);}
function cyl(p,c,x,y,z,r,h){return mesh(p,CYL,c,x,y,z,r,h,r);}
function cone(p,c,x,y,z,r,h){return mesh(p,CONE,c,x,y,z,r,h,r);}
function label(text,sub,color='#184b48',width=11){
 const c=document.createElement('canvas');c.width=768;c.height=192;const ctx=c.getContext('2d');
 ctx.fillStyle='#ffffffed';ctx.beginPath();ctx.roundRect(4,4,760,184,35);ctx.fill();
 ctx.strokeStyle=color;ctx.lineWidth=7;ctx.stroke();ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.fillStyle=color;ctx.font='900 52px "Microsoft JhengHei",sans-serif';ctx.fillText(text,384,66);
 ctx.fillStyle='#587573';ctx.font='bold 35px "Microsoft JhengHei",sans-serif';ctx.fillText(sub,384,134);
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;const s=new T.Sprite(new T.SpriteMaterial({map:tex,depthTest:false,toneMapped:false}));s.scale.set(width,width/4,1);s.renderOrder=3;return s;
}
function tree(p,x,z,kind='round',color='#6ebc81',scale=1){const g=new T.Group();g.position.set(x,.2,z);g.scale.setScalar(scale);p.add(g);cyl(g,'#b89165',0,1,0,.18,2);
 if(kind==='pine'){cone(g,color,0,2,0,1.1,2.3);cone(g,color,0,3,0,.8,1.8);}else{ball(g,color,0,2.8,0,1.25);ball(g,color,.6,2.3,.2,.85);}
}
function star(p,x,y,z,color='#ffe889',scale=1){
 const sh=new T.Shape();for(let i=0;i<10;i++){const a=Math.PI/2+i*Math.PI/5,r=i%2?.42:1;const px=Math.cos(a)*r,py=Math.sin(a)*r;i?sh.lineTo(px,py):sh.moveTo(px,py);}sh.closePath();
 const m=new T.Mesh(new T.ExtrudeGeometry(sh,{depth:.24,bevelEnabled:true,bevelSize:.05,bevelThickness:.06,bevelSegments:1,steps:1}),mat(color));m.position.set(x,y,z);m.scale.setScalar(scale);p.add(m);return m;
}
function building(parent,z){
 const g=new T.Group();g.position.set(z.x,.35,z.z);g.userData.zone=z.id;parent.add(g);
 const ground=box(g,z.color,0,.05,0,12.1,.45,12);ground.material=mat(new T.Color(z.color).lerp(new T.Color('#ffffff'),.68).getStyle());
 box(g,'#f9fcf1',0,2.2,0,7.6,4.3,5.7);box(g,z.color,0,4.5,0,8.3,.5,6.3);
 box(g,z.dark,0,1.2,3,1.5,2.4,.25);ball(g,'#ffdb76',.45,1.3,3.23,.12);
 for(let i=-1;i<=1;i++)for(let j=0;j<2;j++){
  box(g,z.dark,i*2.2,2.3+j*1.35,2.92,1.35,1.1,.14);box(g,'#c2edee',i*2.2,2.3+j*1.35,3.03,1.04,.86,.1);
 }
 for(let side of [-1,1])for(let j=0;j<2;j++)box(g,'#b9dfdf',side*3.85,2+j*1.4,.5, .1,1,1.4);
 switch(z.style){
  case 'ice':
   for(let s of [-1,1]){cyl(g,'#a9eaf1',s*3.4,3.1,0,1.25,6);cone(g,'#fafcff',s*3.4,6.6,0,1.6,2.4);}
   box(g,'#ffffff',0,4.9,0,7,.5,5);ball(g,'#ffffff',-4,1,4,1.2);ball(g,'#e6fbff',4,1.1,-3,1.3);break;
  case 'candy':
   for(let s of [-1,1]){cyl(g,'#fff1cf',s*4,2,2,.3,4);ball(g,s===1?'#e9a3d5':'#ffc165',s*4,4.3,2,1.25);}
   for(let i=-3;i<=3;i++)box(g,i%2?'#fff2f4':'#e977a9',i,4.9,0,.8,.7,5);ball(g,'#ffdb80',0,6,0,1.25);break;
  case 'jungle':
   for(let s of [-1,1])tree(g,s*4,1,'round','#4b9b68',1.3);
   cone(g,'#408464',0,6,0,5,3);box(g,'#c8e3a0',0,3.4,3.3,5,.4,.4);break;
  case 'castle':
   for(let s of [-1,1]){cyl(g,z.color,s*3.8,3,1,1.35,6);cone(g,z.dark,s*3.8,7,1,1.6,2.5);star(g,s*3.8,8.6,1,'#ffe194',.5);}
   star(g,0,6.2,0,'#ffdf6f',1.25);break;
  case 'rainbow':{
   const colors=['#f49a99','#ffce77','#a8d79d','#80cde0','#b7a2e0'];
   colors.forEach((c,i)=>{const tor=new T.Mesh(new T.TorusGeometry(3.5-i*.38,.22,8,24,Math.PI),mat(c));tor.position.set(0,5,0);g.add(tor);});
   ball(g,'#fffafa',-3.5,5,0,.8);ball(g,'#fffafa',3.5,5,0,.8);break;}
  case 'ocean':
   ball(g,'#8ee1e0',0,4.8,0,3);cyl(g,z.dark,0,5.3,0,.9,1.1);ball(g,'#fff6d8',0,6.2,0,.8);
   for(let i=0;i<4;i++){ball(g,'#c9fcf7',-4+i*2.7,1.4,4.6,.55);cone(g,'#f4aba3',-4+i*2.5,.7,-4,.7,1.5);}break;
  case 'space':{
   ball(g,'#e0edff',0,5,0,2.6);ball(g,'#739cc5',0,6.5,0,1.5);
   cyl(g,'#eef7ff',4.5,3,1,.7,4.3);cone(g,'#f09a83',4.5,5.9,1,.85,1.6);cone(g,'#ffd37c',4.5,.5,1,.5,1.3).rotation.z=Math.PI;
   const ring=new T.Mesh(new T.TorusGeometry(2.2,.13,8,30),mat('#ffcf74'));ring.position.set(-3,6,-1);ring.rotation.x=1;g.add(ring);ball(g,'#b4abed',-3,6,-1,.9);break;}
  case 'music':
   cone(g,z.dark,0,6,0,5,3);for(let s of [-1,1]){cyl(g,'#ffe2a8',s*3.7,4.3,1,.2,3.8);ball(g,z.dark,s*3.7-.55,2.7,1,.65);}box(g,'#fff2da',0,4.8,0,5,.3,4);break;
  case 'magic':
   cyl(g,z.color,0,4,0,2.7,7);cone(g,z.dark,0,8.5,0,3.5,3.5);star(g,0,10.5,0,'#ffe4a2',.8);box(g,'#f5e5c5',0,2,3,2,2.5,.2);
   for(let i=0;i<3;i++)box(g,['#b9d8ca','#f2bb83','#cc9ed0'][i],-4+i*.7,1.8,3.5,.6,3,.9);break;
  case 'forest':
   cone(g,z.dark,0,5.8,0,5.2,2.5);for(let s of [-1,1])tree(g,s*4,-2,'pine','#79a953',1.2);
   for(let i=0;i<3;i++)box(g,['#79b5d3','#eab964','#91bb6b'][i],-2+i*2,1.1,4.1,1.4,1.8,1.3);break;
  case 'sports':{
   box(g,z.color,0,3,0,10,5.5,9);const roof=new T.Mesh(new T.SphereGeometry(1,24,12,0,Math.PI*2,0,Math.PI/2),mat('#fff6dc'));roof.scale.set(5.6,2.8,5.2);roof.position.y=5.6;g.add(roof);
   for(let s of [-1,1])box(g,z.dark,s*3,2,4.6,2,3,.2);star(g,0,7.4,3,'#ffd058',1);break;}
 }
 const sign=label(z.theme,z.name,z.dark,11.4);sign.position.set(0,z.style==='magic'?12:10,0);g.add(sign);
 // Each entrance remains visibly linked to the board route.
 for(let i=0;i<3;i++)box(g,'#f8e9ca',0,.3,4+i*1.2,2,.15,.75);
 const host=avatar(g,z.style==='ice'?'#46777b':z.dark,z.style==='candy'?'rabbit':z.style==='jungle'?'bear':'fox');host.scale.setScalar(.6);host.position.set(-3,.4,4.6);
 return g;
}
function avatar(parent,color,kind){
 const g=new T.Group();parent.add(g);cyl(g,color,0,.35,0,.8,.35);ball(g,color,0,1.15,0,.67);ball(g,'#ffdfbf',0,2.05,.12,.64);
 box(g,color,0,2.46,-.05,1.3,.44,1.14);
 for(let s of [-1,1]){
  if(kind==='rabbit')mesh(g,SPHERE,color,s*.4,3.1,-.1,.18,.67,.25);
  else if(kind==='fox')cone(g,color,s*.44,2.93,-.1,.28,.7);
  else ball(g,color,s*.5,2.8,0,.25);
  ball(g,'#29464b',s*.23,2.08,.68,.075);ball(g,'#eea795',s*.39,1.9,.63,.1);
  box(g,color,s*.72,1.2,0,.28,.65,.3);
 }
 ball(g,'#7e4c40',0,1.91,.75,.09);return g;
}

export function createScene(canvas,onZone,settings){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.6));
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;
 const scene=new T.Scene();scene.fog=new T.Fog('#b6ddd8',155,260);
 const camera=new T.OrthographicCamera(-50,50,40,-40,.1,400);camera.position.set(20,90,100);camera.lookAt(0,0,7);
 const controls=new OrbitControls(camera,canvas);controls.target.set(0,0,7);controls.enableDamping=true;controls.dampingFactor=.08;controls.maxPolarAngle=Math.PI*.42;controls.minPolarAngle=.25;controls.minZoom=.65;controls.maxZoom=2.8;controls.enableRotate=true;
 scene.add(new T.HemisphereLight('#fff7e6','#6b9f98',1.7));const sun=new T.DirectionalLight('#fff3db',2.5);sun.position.set(-35,65,20);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-70,right:70,top:70,bottom:-70,near:1,far:150});sun.shadow.bias=-.001;sun.shadow.normalBias=.12;scene.add(sun);
 const world=new T.Group();scene.add(world);box(world,'#569d91',0,-2,8,86,4,79);box(world,'#d5e7ad',0,.0,8,85,1.5,78);box(world,'#a4c97f',0,.8,8,83,.25,76);
 // Decorative terrace layers ground the miniature island.
 for(let i=0;i<7;i++)box(world,'#77b4a2',-42+i*14,-2.2,46.7,11,1.5,.8);
 const base=new T.Group();base.position.y=.85;world.add(base);
 const buildings=ZONES.filter(z=>z.building).map(z=>building(base,z));
 // Stadium: all forty perimeter steps remain on the outside of the lane bands.
 for(let i=0;i<4;i++){
  const curve=new T.EllipseCurve(8,27,18.5-i*.68,8.8-i*.68,0,Math.PI*2,false,0);const pts=curve.getPoints(96).map(p=>new T.Vector3(p.x,0.1,p.y));
  const path=new T.CatmullRomCurve3(pts,true);const m=new T.Mesh(new T.TubeGeometry(path,96,.3,5,true),mat(i%2?'#ffe5c7':'#dc8c78'));base.add(m);
 }
 const turf=cyl(base,'#75b99a',8,0,27,1,.2);turf.scale.set(15,.2,6.4);
 box(base,'#f4f6d7',8,.18,27,10,.08,6);box(base,'#74b89a',8,.24,27,9.7,.08,5.7);
 for(let s of [-1,1]){box(base,'#fff9dd',8+s*7,.7,27,.17,1.5,3);box(base,'#fff9dd',8+s*7,1.4,27,.2,.17,3.2);}
 const title=label('奇想運動嘉年華','每個人，都完整繞一圈','#326c68',14);title.position.set(8,1.9,27);base.add(title);
 const stadiumProps=[];
 for(let i=0;i<4;i++){
  const a=Math.PI+i*Math.PI/2,x=8+25*Math.cos(a),z=27+14*Math.sin(a);
  if(i===0){cyl(base,'#d8e7fa',x,2,z,1,4);cone(base,'#ed9478',x,4.8,z,1.2,2);}
  if(i===1){for(let j=-1;j<=1;j++)tree(base,x+j*2,z,'round','#70ae6d',.8);}
  if(i===2){for(let j=-1;j<=1;j++)ball(base,'#effcff',x+j*1.2,1,z,.8);}
  if(i===3){for(let j=-1;j<=1;j++)cone(base,'#eab7b0',x+j*1.4,.7,z,.65,1.6);}
  const post=cyl(base,['#d9b4ef','#93c89b','#b2e7ed','#f1b38c'][i],x,2,z,.16,4);stadiumProps.push(post);
 }
 // Four small dioramas make each side of the full stadium lap distinctive.
 const stops=[{x:-17,z:27,name:'冰雪彎道',sub:'企鵝啦啦隊',color:'#73b9cc'},{x:8,z:13,name:'叢林接力',sub:'一起，把棒交好',color:'#60996c'},{x:33,z:27,name:'太空補給',sub:'機器人也要喝水',color:'#8684c4'},{x:8,z:41,name:'海洋加油',sub:'每份努力都值得',color:'#c47e69'}];
 for(const [i,p]of stops.entries()){
  const s=label(p.name,p.sub,p.color,7.8);s.position.set(p.x,5,p.z);base.add(s);
  if(i===0){for(let j=0;j<3;j++){const penguin=avatar(base,'#3d666f','bear');penguin.scale.setScalar(.58);penguin.position.set(p.x-2+j*1.4,.5,p.z+2.5);}}
  if(i===1){box(base,'#c58d58',p.x,.8,p.z,6,.4,1);for(let j=-1;j<=1;j++)ball(base,'#ffd378',p.x+j*1.7,1.4,p.z,.55);}
  if(i===2){const robot=avatar(base,'#91b8d6','frog');robot.position.set(p.x+2,1,p.z+2);robot.scale.setScalar(.9);}
  if(i===3){const octo=ball(base,'#d0a0c1',p.x,.9,p.z,1.1);for(let j=0;j<8;j++){const a=j/8*Math.PI*2;ball(base,'#d0a0c1',p.x+Math.cos(a)*1.2,.35,p.z+Math.sin(a)*1.2,.38);}ball(base,'#3d6260',p.x-.3,1,p.z+1,.1);ball(base,'#3d6260',p.x+.3,1,p.z+1,.1);}
 }
 const ornaments=[];
 ROUTE.forEach((p,i)=>{if(i%12!==6)return;const coin=cyl(base,'#efba48',p.x,2.3,p.z,.5,.15);coin.rotation.x=Math.PI/2;ornaments.push(coin);});
 for(let i=0;i<8;i++){const x=-39+(i%4)*25,z=i<4?-28:43;const color=['#f29b9c','#eec56a','#a8b2e6','#83cbb7'][i%4];const balloon=mesh(base,SPHERE,color,x,6+(i%2),z,.8,1.1,.8);cyl(base,'#f3e9c7',x,3+(i%2)/2,z,.025,5+i%2);ornaments.push(balloon);}
 const textures={};function tileMat(type){if(textures[type])return textures[type];const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d');
  const colors={chance:'#edb746',destiny:'#9c80c7',quest:'#63acb8',coin:'#edcf73',build:'#7eae77',start:'#2d8e89',finish:'#e58d77'};
  ctx.fillStyle=colors[type];ctx.fillRect(0,0,128,128);ctx.strokeStyle='#ffffffb0';ctx.lineWidth=5;ctx.strokeRect(9,9,110,110);
  ctx.fillStyle='#fffaf0';ctx.font='900 74px "Microsoft JhengHei"';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText({chance:'?',destiny:'!',quest:'♥',coin:'＄',build:'⌂',start:'GO',finish:'★'}[type],64,67);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;return textures[type]=new T.MeshStandardMaterial({map,roughness:.7});
 }
 const tiles=[];ROUTE.forEach((p,i)=>{
  const g=new T.Group();g.position.set(p.x,1.15,p.z);base.add(g);
  box(g,'#dce8d2',0,-.18,0,2.18,.5,2.18);const m=new T.Mesh(BOX,tileMat(p.type));m.scale.set(2.08,.26,2.08);g.add(m);tiles.push(g);
  if(p.checkpoint){const flag=cyl(base,'#fff7db',p.x+1.4,1.75,p.z,.07,3);const pennant=box(base,ZONE_MAP_COLOR(p.zone),p.x+1.85,3,p.z,.9,.7,.1);}
 });
 function ZONE_MAP_COLOR(id){return ZONES.find(z=>z.id===id)?.color||'#f3c760';}
 // Trees, fountains and clouds are original geometric scenery.
 for(let i=0;i<27;i++){const x=-39+(i%14)*5.8,z=i<14?-30:44;if(x<-24&&z>40)continue;tree(base,x,z,i%3===0?'pine':'round',i%3===1?'#8fbe78':'#5da784',.7+(i%4)*.13);}
 for(let i=0;i<5;i++){const x=-38+i*18;const g=new T.Group();g.position.set(x,-4,-37-(i%2)*5);for(let j=0;j<3;j++)ball(g,'#f6ffed',j*2.6,0,0,2.6-j*.3);world.add(g);}
 const finish=label('友善校園・共同點亮','每一份努力，都值得被看見','#846a3a',14);finish.position.set(-23,7.5,40);base.add(finish);
 for(let s of [-1,1])cyl(base,'#e9b865',-23+s*3,3.2,39,.24,6);
 box(base,'#f2cc76',-23,6.2,39,6.5,.5,.6);
 const tokens=AVATARS.map(a=>avatar(base,a.color,a.hat));let count=2;const targets=AVATARS.map(()=>({x:ROUTE[0].x,y:1.9,z:ROUTE[0].z}));
 const halo=new T.Mesh(new T.TorusGeometry(1,.11,8,30),new T.MeshBasicMaterial({color:'#fff6a7'}));halo.rotation.x=Math.PI/2;base.add(halo);
 const facilityMeshes={};const fireworks=[];
 function update(g){count=g.players.length;tokens.forEach((t,i)=>{t.visible=i<count;if(i<count){const p=ROUTE[g.players[i].position];const offset=[[.4,.4],[-.4,.4],[.4,-.4],[-.4,-.4]][i];targets[i]={x:p.x+offset[0],y:1.9,z:p.z+offset[1]};}});
  for(const [id,gr]of Object.entries(facilityMeshes))if(!Object.hasOwn(g.facilities,id)){base.remove(gr);delete facilityMeshes[id];}
  if(g.phase!=='finished'&&fireworks.length){for(const s of fireworks){base.remove(s);s.geometry.dispose();}fireworks.length=0;}
  for(const id of Object.keys(g.facilities))if(!facilityMeshes[id]){const z=ZONES.find(z=>z.id===id),gr=new T.Group();gr.position.set(z.x+4,1,z.z+5);gr.name=`facility-${id}`;base.add(gr);box(gr,'#fff4d0',0,.8,0,1.5,1.6,1.4);cone(gr,'#e9987b',0,2,0,1.4,1);star(gr,0,2.7,.3,'#ffdd77',.45);facilityMeshes[id]=gr;}
  if(g.phase==='finished'&&!fireworks.length){for(let i=0;i<60;i++){const s=star(base,Math.sin(i*2.4)*30,8+(i%7)*2,10+Math.cos(i*2.4)*25,['#ffe5a4','#ffb2a3','#b4d9ea'][i%3],.22+(i%3)*.1);fireworks.push(s);}}
 }
 let disposed=false,frame=0,last=0;function render(t){if(disposed)return;frame=requestAnimationFrame(render);if(t-last<32)return;last=t;
  tokens.forEach((token,i)=>{if(!token.visible)return;const target=targets[i];const moving=Math.hypot(token.position.x-target.x,token.position.z-target.z)>.1;token.position.lerp(new T.Vector3(target.x,target.y,target.z),settings.reduced?1:.2);token.position.y=target.y+(!settings.reduced&&moving?Math.abs(Math.sin(t*.013))*.6:0);token.rotation.y=.15;});
  halo.position.set(tokens[settings.current||0].position.x,1.65,tokens[settings.current||0].position.z);if(!settings.reduced)halo.scale.setScalar(1+Math.sin(t*.003)*.1);
  fireworks.forEach((s,i)=>{if(!settings.reduced){s.rotation.y=t*.001+i;s.position.y=8+i%7*2+Math.sin(t*.001+i);}});
  if(!settings.reduced)ornaments.forEach((o,i)=>{o.rotation.y=t*.0007+i;});
  controls.update();renderer.render(scene,camera);
 }frame=requestAnimationFrame(render);
 const resize=()=>{const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);const span=Math.max(44,48/(w/h));camera.left=-span*w/h;camera.right=span*w/h;camera.top=span;camera.bottom=-span;camera.updateProjectionMatrix();};
 const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
 const ray=new T.Raycaster(),pointer=new T.Vector2();let down;
 canvas.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];});canvas.addEventListener('pointerup',e=>{if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>8)return;const r=canvas.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(pointer,camera);const hit=ray.intersectObjects(buildings,true)[0];if(hit){let o=hit.object;while(o&&!o.userData.zone)o=o.parent;if(o)onZone(o.userData.zone);}});
 return {update,focus(id){const z=ZONES.find(z=>z.id===id);if(!z)return;controls.target.set(z.x,0,z.z);camera.position.set(z.x+12,65,z.z+65);camera.zoom=1.7;camera.updateProjectionMatrix();},home(){controls.target.set(0,0,7);camera.position.set(20,90,100);camera.zoom=1;camera.updateProjectionMatrix();},zoom(delta){camera.zoom=T.MathUtils.clamp(camera.zoom+delta,.65,2.8);camera.updateProjectionMatrix();},dispose(){disposed=true;cancelAnimationFrame(frame);observer.disconnect();controls.dispose();renderer.dispose();}};
}
