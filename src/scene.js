import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {ZONES,ZONE_MAP,ROOM_MAP,ROOMS,ROUTE,STADIUM,CAMPUS_LANDMARKS,MAP_SCALE,PARCEL_BOUNDS} from './data.js';
import {createCharacter,animateCharacter,HEROES} from './characters.js';
import {createCameraState,resetCamera,zoomCamera,cameraPose,bindCameraInput,routeHeading,createFollowRig,snapFollowRig,stepFollowRig} from './camera-controls.js';
import {createRoomBuilding} from './buildings.js';
import {addCampusScenery} from './scene-scenery.js';
import {addCampusEnvironment,createLawnTexture} from './scene-environment.js';
import {curvedTube,organicCrown,vessel,curvedRoof,planBody} from './model-shapes.js';
import {createLandmarkModel,animateLandmark} from './landmarks.js';
const S=MAP_SCALE/1.8;
const materials=new Map(),boxGeo=new RoundedBoxGeometry(1,1,1,2,.08),sphereGeo=new T.SphereGeometry(1,10,7),cylGeo=new T.CylinderGeometry(1,1,1,12),coneGeo=new T.ConeGeometry(1,1,10);
const material=c=>{if(!materials.has(c))materials.set(c,new T.MeshStandardMaterial({color:c,roughness:.78}));return materials.get(c);};
function obj(parent,geo,color,x,y,z,sx,sy,sz){const m=new T.Mesh(geo,material(color));m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
const box=(p,c,x,y,z,w,h,d)=>obj(p,boxGeo,c,x,y,z,w,h,d);
const ball=(p,c,x,y,z,r)=>obj(p,sphereGeo,c,x,y,z,r,r,r);
const cyl=(p,c,x,y,z,r,h)=>obj(p,cylGeo,c,x,y,z,r,h,r);
const cone=(p,c,x,y,z,r,h)=>obj(p,coneGeo,c,x,y,z,r,h,r);
const treeTrunk=curvedTube([[0,0,0],[-.17,2.1,0],[.20,4.5,.06]],.33),treeBranch=curvedTube([[-.06,2.2,0],[.85,3.25,.15],[1.42,4.28,.30]],.19),treeCrown=organicCrown(1,2);
// Property upgrades replace groups. Reuse these immutable shapes instead of
// allocating unowned GPU buffers whenever an owner's decoration changes.
const propertyShelf=curvedTube([[1.8,.1,-1.2],[1.8,2.50,-1.2],[1.8,2.95,0],[1.8,2.50,1.2],[1.8,.1,1.2]],.16),propertySeat=planBody('bean',1.2,.8,.65),propertyVase=vessel(.30,1.2,'flask');
const landmarkRingGeo=new T.TorusGeometry(.92,.08,8,32),landmarkRingMat=new T.MeshStandardMaterial({color:'#ffd966',emissive:'#ffbf3f',emissiveIntensity:.42,roughness:.35});
function canvasTexture(draw,w=768,h=256){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;}
function sign(text,sub,color,width=24){
 const tex=canvasTexture((ctx,w,h)=>{ctx.fillStyle='#fffdf2';ctx.beginPath();ctx.roundRect(5,5,w-10,h-10,35);ctx.fill();ctx.strokeStyle=color;ctx.lineWidth=10;ctx.stroke();ctx.textAlign='center';ctx.fillStyle=color;ctx.font='900 64px "Microsoft JhengHei"';ctx.fillText(text,w/2,107);ctx.fillStyle='#4b6c65';ctx.font='bold 39px "Microsoft JhengHei"';ctx.fillText(sub,w/2,185);});
 const s=new T.Sprite(new T.SpriteMaterial({map:tex,depthTest:false,toneMapped:false}));s.scale.set(width,width/3,1);s.renderOrder=4;return s;
}
function tree(p,x,z,color='#5eac80',s=1){const g=new T.Group();g.position.set(x,1,z);g.scale.setScalar(s);p.add(g);obj(g,treeTrunk,'#a27a51',0,0,0,1,1,1);obj(g,treeBranch,'#a27a51',0,0,0,1,1,1);obj(g,treeCrown,color,0,5.58,0,2.45,2.20,2.1);obj(g,treeCrown,color,1.48,4.88,.50,1.65,1.72,1.62);return g;}
function line(parent,coords,color,width=.12){const path=new T.CatmullRomCurve3(coords.map(p=>new T.Vector3(p.x,p.y||.9,p.z)),false,'catmullrom',.02);const m=new T.Mesh(new T.TubeGeometry(path,Math.max(8,coords.length*3),width,4,false),material(color));parent.add(m);return m;}
function classroomTexture(room,zone){return canvasTexture((ctx,w,h)=>{ctx.fillStyle='#fff7df';ctx.fillRect(0,0,w,h);ctx.fillStyle=zone.color;ctx.fillRect(0,0,w,24);ctx.fillStyle=zone.dark;ctx.font='900 65px "Microsoft JhengHei"';ctx.textAlign='center';const name=room.name.replace(/（.*?）/g,'');const chars=Array.from(name);if(chars.length>9){ctx.font='900 49px "Microsoft JhengHei"';ctx.fillText(chars.slice(0,9).join(''),w/2,112);ctx.fillText(chars.slice(9,18).join(''),w/2,174);}else ctx.fillText(name,w/2,143);ctx.font='bold 32px "Microsoft JhengHei"';ctx.fillStyle='#64817a';ctx.fillText(`${room.floor}F · ${room.code}`,w/2,225);},768,256);}
export function createScene(canvas,onSelect,settings,onScenerySelect){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));renderer.setClearColor('#b4e1e7');renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const scene=new T.Scene();scene.fog=new T.Fog('#c3e6df',220,640);scene.add(new T.HemisphereLight('#fff8e8','#6d9c82',1.5));const sun=new T.DirectionalLight('#fff2d7',2.1);sun.position.set(-120,240,140);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-280,right:280,top:250,bottom:-250,near:5,far:650});sun.shadow.normalBias=.12;scene.add(sun);
 const bird=new T.OrthographicCamera(-300,300,220,-220,.1,1600);bird.position.set(-220*S,410*S,420*S);const follow=new T.PerspectiveCamera(48,1,.1,1000);let camera=bird,mode='bird',active=0,currentGame=null,alignCamera=true,snapSubjectOnly=false,disposed=false,frame;
 const followState=createCameraState(),followRig=createFollowRig();let input;
 const TOKEN_Y=1.85,STEP_MS=300;
 const tokenOffset=i=>i===active?0:(i%2?-1:1)*(3.8+i*.6);
 function emitCamera(){canvas.dispatchEvent(new CustomEvent('camerachange',{bubbles:true,detail:mode==='follow'?{mode,...followState}:{mode,zoom:bird.zoom,target:controls.target.toArray(),position:bird.position.toArray()}}));}
 const controls=new OrbitControls(bird,canvas);controls.mouseButtons={LEFT:T.MOUSE.ROTATE,MIDDLE:T.MOUSE.DOLLY,RIGHT:T.MOUSE.PAN};controls.target.set(-25*S,0,10*S);controls.enableDamping=true;controls.minZoom=.5;controls.maxZoom=50;controls.maxPolarAngle=Math.PI*.43;controls.minPolarAngle=.15;controls.addEventListener('change',()=>{if(mode==='bird')emitCamera();});controls.update();
 const world=new T.Group();scene.add(world);box(world,'#269b78',-25*S,-3,8*S,590*S,6,410*S);
 const lawnTex=createLawnTexture();
 const lawnMesh=new T.Mesh(boxGeo,new T.MeshStandardMaterial({map:lawnTex,color:lawnTex?'#ffffff':'#45c68a',roughness:.92}));
 lawnMesh.position.set(-25*S,.2,8*S);lawnMesh.scale.set(584*S,1,404*S);lawnMesh.receiveShadow=true;world.add(lawnMesh);
 const scenery=new T.Group();scenery.scale.set(S,1,S);world.add(scenery);
 // Road and gate preserve the original campus' south entrance and east internal road.
 box(scenery,'#dca083',-65,.8,145,355,.15,15);box(scenery,'#dca083',88,.8,20,16,.15,265);
 for(let i=0;i<22;i++)box(scenery,'#fff2cd',-215+i*15,1,145,7,.04,.35);
 for(let i=0;i<16;i++)box(scenery,'#fff2cd',88,1,-110+i*16,.35,.04,7);
 const gateX=ROUTE[0].x/S;for(let s of [-1,1]){obj(scenery,vessel(1.25,13.7,'trunk'),'#fff1cf',gateX+s*13,.2,151,1,1,1);cyl(scenery,'#e9c97b',gateX+s*13,2,151,1.45,.5);cone(scenery,'#2c9ab2',gateX+s*13,15,151,2.5,3);}
 obj(scenery,curvedTube([[-13,11.2,0],[-6.5,14.4,0],[0,15.2,0],[6.5,14.4,0],[13,11.2,0]],.80),'#1b6b99',gateX,0,151,1,1,1);const gate=sign('大溪國中','品德奇旅・校園大富翁','#376d61',30);gate.position.set(gateX,22,151);scenery.add(gate);
 // Sports areas match the original west-side stadium and northeast courts.
 const stadium=new T.Group();stadium.position.set(STADIUM.x,1,STADIUM.z);world.add(stadium);
 const ellipse=(rx,rz,color)=>{const sh=new T.Shape();sh.absellipse(0,0,rx,rz,0,Math.PI*2,false,0);const m=new T.Mesh(new T.ShapeGeometry(sh,80),material(color));m.rotation.x=-Math.PI/2;stadium.add(m);return m;};
 ellipse(STADIUM.straight+STADIUM.radius-5,STADIUM.radius-4,'#cf765e');const grass=ellipse(STADIUM.straight+STADIUM.radius-15,STADIUM.radius-14,'#79b48b');grass.position.y=.15;
 for(let lane=0;lane<5;lane++){const a=STADIUM.straight+STADIUM.radius-5-lane*2,b=STADIUM.radius-4-lane*2;line(stadium,Array.from({length:81},(_,i)=>({x:Math.cos(i/80*Math.PI*2)*a,z:Math.sin(i/80*Math.PI*2)*b,y:.2})),'#fff6e0',.16);}
 for(const dz of [-13,13]){box(stadium,'#d95b54',28,.22,dz,42,.12,19);box(stadium,'#fff5db',28,.29,dz,40,.04,.32);}
 for(let s of [-1,1]){box(stadium,'#fff5d5',s*50,1.8,0,.4,3.5,12);box(stadium,'#fff5d5',s*50,3.6,0,.4,.4,12.3);}
 const trackSign=sign('操場環遊一圈','冰雪・叢林・太空・海洋','#8a5749',40);trackSign.position.set(STADIUM.x,3,STADIUM.z);world.add(trackSign);
 // Landmark 1: 籃球場群 (3 full courts, 6 hoops, north bleachers)
 const bball=CAMPUS_LANDMARKS.basketball,hoopRingGeo=new T.TorusGeometry(.55,.08,6,18),courtRingGeo=new T.TorusGeometry(3.6,.14,6,28);
 box(world,'#3e88c9',bball.x,.84,bball.z,bball.width,.28,bball.depth);
 for(const dx of [-23,0,23]){
  const cx=bball.x+dx,cz=bball.z;
  box(world,'#499be0',cx,1.01,cz,19,.08,52);
  box(world,'#fff8e6',cx,1.06,cz,19,.03,.32);
  const ring=new T.Mesh(courtRingGeo,material('#fff8e6'));ring.rotation.x=Math.PI/2;ring.position.set(cx,1.08,cz);world.add(ring);
  for(const endDir of [-1,1]){
   box(world,'#e37555',cx,1.05,cz+endDir*18.5,8,.06,13);
   const hz=cz+endDir*26.6;
   cyl(world,'#384e63',cx,4.1,hz,.24,6.4);
   box(world,'#384e63',cx,7.1,hz-endDir*1.0,.28,.28,2.2);
   box(world,'#fffdf7',cx,7.1,hz-endDir*2.1,4.4,2.8,.22);
   box(world,'#e65d48',cx,6.65,hz-endDir*1.95,1.4,1.0,.08);
   const hoop=new T.Mesh(hoopRingGeo,material('#f4782e'));hoop.rotation.x=Math.PI/2;hoop.position.set(cx,6.1,hz-endDir*2.75);world.add(hoop);
  }
 }
 for(let tier=0;tier<3;tier++){
  box(world,tier%2?'#cbd8e3':'#e4ecf2',bball.x,1.25+tier*.85,bball.bleacherZ-tier*2.1,54,.75,2.2);
 }
 const bballSign=sign('籃球場群','熱血籃球廣場',ZONE_MAP.basketball.dark,26);bballSign.position.set(bball.x,13.5,bball.z);world.add(bballSign);
 // Landmark 2: 蘭亭・訓平池 (traditional red octagonal gazebo & lotus pond)
 const pav=CAMPUS_LANDMARKS.pavilion;
 box(world,'#68be84',pav.x,.82,pav.z,pav.width,.24,pav.depth);
 box(world,'#e2d4b8',pav.x,.96,pav.z+pav.depth/2-.8,pav.width-4,.12,2.2);
 const gx=pav.gazeboX,gz=pav.z;
 cyl(world,'#e5d9bf',gx,1.2,gz,9.4,.75);cyl(world,'#d8caa8',gx,1.65,gz,7.8,.45);
 for(let i=0;i<6;i++){
  const a=i/6*Math.PI*2,px=gx+Math.cos(a)*6.0,pz=gz+Math.sin(a)*6.0;
  cyl(world,'#c84639',px,4.55,pz,.34,5.6);
  const bx=gx+Math.cos(a+.52)*5.3,bz=gz+Math.sin(a+.52)*5.3;
  box(world,'#be8652',bx,2.3,bz,2.8,.32,1.1);
 }
 cone(world,'#c84639',gx,8.65,gz,9.8,3.2);cone(world,'#d95a4b',gx,10.65,gz,5.2,2.7);
 ball(world,'#f4c552',gx,12.25,gz,.72);
 const px=pav.pondX,pz=pav.z;
 cyl(world,'#dfd3bc',px,1.12,pz,13.8,.65);cyl(world,'#4ec4cf',px,1.28,pz,12.3,.52);cyl(world,'#2f9fae',px,1.36,pz,7.6,.42);
 box(world,'#b9834e',px,1.52,pz+12.8,9.6,.38,3.4);
 for(let i=0;i<7;i++){
  const a=i*1.1+.4,r=3.4+(i%3)*2.5,lx=px+Math.cos(a)*r,lz=pz+Math.sin(a)*r;
  cyl(world,'#7ad076',lx,1.64,lz,1.2+(i%2)*.4,.12);
  if(i%2===0)ball(world,'#ffaec2',lx+.3,1.8,lz,.42);
 }
 const pavSign=sign('蘭亭・訓平池','蘭亭靜心池畔',ZONE_MAP.pavilion.dark,24);pavSign.position.set(pav.x,14.5,pav.z);world.add(pavSign);
 // Landmark 3: 戶外排球場 (2 stacked courts + nets & poles)
 const vball=CAMPUS_LANDMARKS.volleyball;
 box(world,'#d17d72',vball.x,.84,vball.z,vball.width,.26,vball.depth);
 for(const dz of [-13.5,13.5]){
  const cz=vball.z+dz;
  box(world,'#6cb882',vball.x,1.02,cz,29,.08,21.5);
  box(world,'#fff8e6',vball.x,1.07,cz,29,.03,.24);
  for(const side of [-1,1])cyl(world,'#2e5470',vball.x+side*15,3.2,cz,.22,4.4);
  box(world,'#fffdf7',vball.x,5.0,cz,30,.26,.26);
  box(world,'#e5eff0',vball.x,4.0,cz,29.4,1.7,.08);
 }
 const vballSign=sign('戶外排球場','飛躍排球沙龍',ZONE_MAP.volleyball.dark,24);vballSign.position.set(vball.x,12.5,vball.z);world.add(vballSign);
 // Landmark 4: 司令台 & 三座升旗台 (south of stadium, facing north)
 const plat=CAMPUS_LANDMARKS.platform;
 box(world,'#e2d7be',plat.x,1.25,plat.z,plat.width,1.1,plat.depth);
 box(world,'#85b3cb',plat.x,4.5,plat.z+1.5,23.5,5.8,10.5);
 for(let s=-1;s<=1;s++)box(world,'#d8e6ef',plat.x+s*8.2,4.5,plat.z-3.5,1.5,5.8,1.2);
 for(let st=0;st<3;st++)box(world,'#ebe2cd',plat.x,1.1+st*.35,plat.z-5.6-st*1.1,10,.35,1.2);
 box(world,'#c95d4c',plat.x,8.2,plat.z+1.5,25.5,1.8,12.2);box(world,'#b24a3b',plat.x,9.4,plat.z+1.5,23.5,.8,7.2);
 for(let f=0;f<3;f++){
  const fx=plat.x+15.5+f*2.8,fz=plat.z-3;
  cyl(world,'#d7dfe4',fx,1.3,fz,1.1,.7);cyl(world,'#ffffff',fx,7.8,fz,.18,12.5);
  box(world,['#ee5e53','#ffca4f','#3bb5b1'][f],fx+1.3,12.9,fz,2.4,1.3,.12);
 }
 const platSign=sign('司令台','校園升旗與典禮廣場','#8a5749',19);platSign.position.set(plat.x,13.5,plat.z);world.add(platSign);
 const clickable=[],roomGroups={},decorationGroups={},districtSigns=[];
 // Room parcels sit alongside the walking road; buildings keep their authored scale.
 for(const z of ZONES.filter(z=>z.building)){
  const title=sign(z.name,z.theme,z.dark,Math.max(18,Math.min(32,z.width*.6)));title.position.set(z.x,13,z.z-z.depth/2-5);world.add(title);districtSigns.push(title);
  for(const roomId of z.rooms){const r=ROOM_MAP[roomId],rg=new T.Group();rg.position.set(r.parcelX,1.08,r.parcelZ);rg.rotation.y=r.yaw;rg.userData.roomId=roomId;world.add(rg);roomGroups[roomId]=rg;
   box(rg,'#f5e6bc',0,.1,0,r.lotWidth,.25,r.lotDepth);box(rg,'#a5d871',0,.27,0,r.lotWidth-.22,.12,r.lotDepth-.22);
   const building=createRoomBuilding(r);building.position.y=.3;rg.add(building);
   // Low front plaque leaves the roof silhouette visible from the character camera.
   const label=new T.Mesh(new T.PlaneGeometry(Math.min(4.4,r.lotWidth-.3),1.45),new T.MeshBasicMaterial({map:classroomTexture(r,z),toneMapped:false}));label.rotation.x=-Math.PI/3;label.position.set(0,1.05,r.lotDepth/2+.12);rg.add(label);
   const road=new T.Group();road.position.set(r.x,1.2,r.z);road.userData.roomId=roomId;world.add(road);box(road,z.dark,0,0,0,4.8,.25,4.8);box(road,'#fff0b6',0,.15,0,4.35,.08,4.35);clickable.push(rg,road);
   for(const side of [-1,1]){cyl(rg,z.color,side*(r.lotWidth/2-.3),.65,r.lotDepth/2-.2,.22,.8);ball(rg,side<0?'#ffbf76':'#f5a4c1',side*(r.lotWidth/2-.3),1.15,r.lotDepth/2-.2,.38);}
  }
 }
 // One instanced road mesh follows every consecutive route segment, including row turns.
 const street=new T.InstancedMesh(new T.BoxGeometry(1,1,1),material('#526780'),ROUTE.length-1),matrix=new T.Matrix4(),rotation=new T.Quaternion(),scale=new T.Vector3(),position=new T.Vector3();
 for(let i=1;i<ROUTE.length;i++){const a=ROUTE[i-1],b=ROUTE[i],dx=b.x-a.x,dz=b.z-a.z;position.set((a.x+b.x)/2,.97,(a.z+b.z)/2);rotation.setFromAxisAngle(new T.Vector3(0,1,0),Math.atan2(dx,dz));scale.set(6.2,.16,Math.hypot(dx,dz)+.45);matrix.compose(position,rotation,scale);street.setMatrixAt(i-1,matrix);}street.receiveShadow=true;world.add(street);
 const tileMats={};function outdoorMat(type){if(tileMats[type])return tileMats[type];const tex=canvasTexture((ctx,w,h)=>{const colors={chance:'#ffb82e',destiny:'#9568e8',quest:'#26bdd7',coin:'#f6d34f',finish:'#ff8e73',start:'#219c9b'};ctx.fillStyle=colors[type]||colors.coin;ctx.fillRect(0,0,w,h);ctx.strokeStyle='#fff6d7';ctx.lineWidth=18;ctx.strokeRect(30,30,w-60,h-60);ctx.fillStyle='#fff9e9';ctx.textAlign='center';ctx.font='900 150px sans-serif';ctx.fillText({chance:'?',destiny:'!',quest:'♥',coin:'＄',finish:'★',start:'GO'}[type]||'·',w/2,190);},256,256);return tileMats[type]=new T.MeshStandardMaterial({map:tex,roughness:.8});}
 for(const p of ROUTE){if(p.roomId)continue;const m=new T.Mesh(boxGeo,outdoorMat(p.type));m.position.set(p.x,1.35,p.z);m.scale.set(4.8,.6,4.8);m.receiveShadow=true;world.add(m);}
 const routeLine=line(world,ROUTE.map(p=>({x:p.x,z:p.z,y:1.17})),'#ffe5a7',.2);
 // Native-themed perimeter scenery: large palms, garden shrubs, fences and festive pennants.
 for(let i=0;i<52;i++){const x=-250+(i%26)*18,z=i<26?-153:178;tree(scenery,x,z,i%3===0?'#7ab887':'#5b9d78',.7+(i%4)*.17);}
 for(let i=0;i<18;i++)tree(scenery,-265, -135+i*18,'#659f79',.8);
 for(let i=0;i<16;i++)tree(scenery,205,-135+i*20,'#6aad83',.8);
 for(let i=0;i<13;i++){const x=-239+i*13;box(scenery,'#cfb99a',x,2,-142,11,.9,.55);cyl(scenery,'#a87f5e',x,2,-142,.3,4);}
 for(let i=0;i<8;i++)tree(scenery,-75+i*13,113,'#6fb38a',.7);
 const decorations=[{x:STADIUM.x-106*S,z:STADIUM.z,name:'冰雪彎道',color:'#9bdcea'},{x:STADIUM.x,z:STADIUM.z-62*S,name:'叢林接力',color:'#81b879'},{x:STADIUM.x+106*S,z:STADIUM.z,name:'太空補給',color:'#a6a4df'},{x:STADIUM.x,z:STADIUM.z+62*S,name:'海洋加油',color:'#78c9c4'}];
 decorations.forEach((d,i)=>{const s=sign(d.name,'每一份努力都值得',ZONE_MAP.track.dark,24);s.position.set(d.x,9,d.z);world.add(s);if(i===0){for(let j=-1;j<=1;j++){ball(world,'#e9f7fc',d.x+j*4,2,d.z,2);cone(world,'#c5e8f0',d.x+j*4,5,d.z,1.5,4);}}else if(i===1){for(let j=-1;j<=1;j++)tree(world,d.x+j*5,d.z,'#7eae61',.7);}else if(i===2){cyl(world,'#dbe9f6',d.x,4,d.z,2,7);cone(world,'#ea9a85',d.x,9,d.z,2.3,3);ball(world,'#8f89ce',d.x+5,7,d.z,1.6);}else{ball(world,'#bf93b7',d.x,3,d.z,2.5);for(let j=0;j<8;j++){const a=j/8*Math.PI*2;ball(world,'#bf93b7',d.x+Math.cos(a)*3,1,d.z+Math.sin(a)*3,1);}}});
 const campusScenery=addCampusScenery(world,clickable);
 const campusEnv=addCampusEnvironment(scene,world,{ROUTE,PARCEL_BOUNDS,STADIUM,S,sceneryPlacements:campusScenery.placements});
 const end=ROUTE.at(-1),finish=sign('友善校園慶典','每位夥伴・一起完成','#93703f',36);finish.position.set(end.x,16,end.z);world.add(finish);
 const floatingSigns=[];world.traverse(o=>{if(o.isSprite)floatingSigns.push(o);});
 let tokens=[],lastHeroes='',lastCurrent=-1;
 const halo=new T.Mesh(new T.TorusGeometry(2,.11,8,40),new T.MeshBasicMaterial({color:'#fff3a3'}));halo.rotation.x=Math.PI/2;world.add(halo);
 function syncTokens(g){const key=g.players.map(p=>p.heroId).join(',');if(key===lastHeroes)return;for(const t of tokens)world.remove(t);tokens=g.players.map((p,i)=>{const t=createCharacter(p.heroId);const pos=ROUTE[p.position],off=tokenOffset(i),tx=pos.x+off,tz=pos.z+off;t.position.set(tx,TOKEN_Y,tz);t.rotation.y=routeHeading(ROUTE,p.position);t.userData.motion={routeIndex:p.position,fromX:tx,fromZ:tz,toX:tx,toZ:tz,elapsed:STEP_MS,duration:STEP_MS};world.add(t);return t;});lastHeroes=key;}
 function propertyVisual(id,prop,g){
  const r=ROOM_MAP[id],group=new T.Group();group.position.set(r.parcelX,1.6,r.parcelZ);group.rotation.y=r.yaw;world.add(group);const hero=HEROES.find(h=>h.id===g.players[prop.owner].heroId);for(const side of [-1,1]){box(group,hero.color,side*r.lotWidth/2,0,0,.17,.12,r.lotDepth);box(group,hero.color,0,0,side*r.lotDepth/2,r.lotWidth,.12,.17);}cyl(group,hero.color,r.lotWidth/2-.3,1.6,r.lotDepth/2-.3,.09,3.2);box(group,hero.color,r.lotWidth/2+.2,2.6,r.lotDepth/2-.3,1,.7,.15);
  const ornaments=new T.Group();ornaments.position.set(0,0,r.lotDepth/2+.45);ornaments.scale.setScalar(.45);group.add(ornaments);
  if(prop.style==='garden'){tree(ornaments,1.6,-1,'#79b27c',.28);for(let i=0;i<prop.level+1;i++){cyl(ornaments,'#d5a273',-2+i*.75,.3,1.9,.3,.5);ball(ornaments,['#f5ad9f','#f3cc78','#a593cb'][i%3],-2+i*.75,.85,1.9,.4);}}
  if(prop.style==='library'){obj(ornaments,propertyShelf,'#a77e54',0,0,0,1,1,1);for(let i=0;i<prop.level+2;i++)box(ornaments,['#e3a876','#7db3c8','#97ba85'][i%3],1.35,.55+i*.35,0,.25,.26,2.2);obj(ornaments,propertySeat,'#debb7b',-1.8,.15,1.6,1,1,1);}
  if(prop.style==='studio'){box(ornaments,'#b79269',1.5,.8,-.7,.12,1.6,.2);box(ornaments,'#fff3d6',1.5,1.6,-.7,1.3,1.3,.12);obj(ornaments,treeCrown,'#f4a08f',1.5,1.6,-.55,.4,.32,.15);for(let i=0;i<prop.level;i++)obj(ornaments,propertyVase,['#bca5dc','#79bcb7','#f0bd72'][i],-1.9+i*.6,.1,1.8,1,1,1);}
  if(prop.landmark){const lm=createLandmarkModel(prop.landmark);lm.position.set(r.lotWidth/2-.32,.06,r.lotDepth/2+.48);const ring=new T.Mesh(landmarkRingGeo,landmarkRingMat);ring.rotation.x=Math.PI/2;ring.position.set(0,.02,0);lm.add(ring);lm.scale.setScalar(settings.reduced?.76:.08);lm.userData.popPending=!settings.reduced;group.add(lm);group.userData.landmarkMesh=lm;}
  group.userData.signature=JSON.stringify(prop)+'|'+g.players[prop.owner].heroId;return group;
 }
 function update(g){currentGame=g;active=g.current;syncTokens(g);if(lastCurrent!==active){lastCurrent=active;if(g.phase!=='finished')setMode('follow',true);}
  for(const[id,group]of Object.entries(decorationGroups))if(!Object.hasOwn(g.properties,id)||group.userData.signature!==JSON.stringify(g.properties[id])+'|'+g.players[g.properties[id].owner].heroId){world.remove(group);delete decorationGroups[id];}
  for(const[id,prop]of Object.entries(g.properties))if(!decorationGroups[id])decorationGroups[id]=propertyVisual(id,prop,g);
 }
 function setMode(next,snap=false){input?.cancel();mode=next;if(mode==='follow'&&snap)resetCamera(followState);camera=mode==='follow'?follow:bird;scene.fog=mode==='bird'?null:new T.Fog('#cdeef2',260,960);controls.enabled=mode==='bird';if(mode==='follow'){if(snap){alignCamera=true;snapSubjectOnly=false;}else{snapSubjectOnly=true;}}canvas.dataset.view=mode;world.traverse(o=>{if(o.isSprite)o.visible=mode==='bird';});canvas.dispatchEvent(new CustomEvent('viewchange',{detail:mode}));emitCamera();}
 function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);const aspect=w/h,span=Math.max(170,285/aspect)*S;bird.left=-span*aspect;bird.right=span*aspect;bird.top=span;bird.bottom=-span;bird.updateProjectionMatrix();follow.aspect=aspect;follow.fov=aspect<.8?68:48;follow.updateProjectionMatrix();}
 const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
 let last=0;const camTarget=new T.Vector3(),lookTarget=new T.Vector3();
 function draw(t){if(disposed)return;frame=requestAnimationFrame(draw);if(document.hidden||settings.presentationActive){last=t;return;}const dt=last?Math.min(50,Math.max(0,t-last)):16.67;last=t;const dtSec=dt/1000;if(currentGame){
  tokens.forEach((token,i)=>{const p=currentGame.players[i],at=ROUTE[p.position],off=tokenOffset(i),tx=at.x+off,tz=at.z+off;
   const m=token.userData.motion||(token.userData.motion={routeIndex:p.position,fromX:tx,fromZ:tz,toX:tx,toZ:tz,elapsed:STEP_MS,duration:STEP_MS});
   if(p.position!==m.routeIndex){
    if(settings.reduced||Math.abs(p.position-m.routeIndex)!==1){token.position.set(tx,TOKEN_Y,tz);m.fromX=m.toX=tx;m.fromZ=m.toZ=tz;m.elapsed=m.duration=STEP_MS;m.routeIndex=p.position;}
    else{m.fromX=token.position.x;m.fromZ=token.position.z;m.toX=tx;m.toZ=tz;m.elapsed=0;m.duration=STEP_MS;m.routeIndex=p.position;}
   }else if(Math.hypot(tx-m.toX,tz-m.toZ)>.01){
    if(settings.reduced||(i===active&&alignCamera)){token.position.set(tx,TOKEN_Y,tz);m.fromX=m.toX=tx;m.fromZ=m.toZ=tz;m.elapsed=m.duration=STEP_MS;}
    else{m.fromX=token.position.x;m.fromZ=token.position.z;m.toX=tx;m.toZ=tz;m.elapsed=0;m.duration=220;}
   }
   if(!settings.reduced&&m.elapsed<m.duration){m.elapsed=Math.min(m.duration,m.elapsed+dt);const u=m.elapsed/m.duration;token.position.set(m.fromX+(m.toX-m.fromX)*u,TOKEN_Y,m.fromZ+(m.toZ-m.fromZ)*u);}
   else token.position.set(tx,TOKEN_Y,tz);
   const walking=!settings.reduced&&(m.elapsed<m.duration||(i===active&&currentGame.phase==='moving'));
   const desiredHeading=m.elapsed<m.duration&&Math.hypot(m.toX-m.fromX,m.toZ-m.fromZ)>=.1?Math.atan2(m.toX-m.fromX,m.toZ-m.fromZ):routeHeading(ROUTE,p.position);
   const diff=Math.atan2(Math.sin(desiredHeading-token.rotation.y),Math.cos(desiredHeading-token.rotation.y));
   token.rotation.y+=diff*(settings.reduced||(i===active&&alignCamera)?1:1-Math.exp(-12*dtSec));
   animateCharacter(token,t,walking,settings.reduced);
  });
  const token=tokens[active],activeHeading=routeHeading(ROUTE,currentGame.players[active].position);halo.position.set(token.position.x,1.83,token.position.z);
  if(mode==='follow'){
   const subjectTarget={x:token.position.x,y:TOKEN_Y,z:token.position.z};
   if(alignCamera)snapFollowRig(followRig,subjectTarget,activeHeading);
   else stepFollowRig(followRig,subjectTarget,{dtMs:dt,reduced:settings.reduced,snap:snapSubjectOnly,heading:activeHeading,distance:followState.distance});
   alignCamera=false;snapSubjectOnly=false;
   const pose=cameraPose(followState,followRig.subject,followRig.heading);camTarget.set(pose.position.x,pose.position.y,pose.position.z);lookTarget.set(pose.target.x,pose.target.y,pose.target.z);
   follow.position.copy(camTarget);follow.lookAt(lookTarget);
   canvas._cameraTelemetry={mode,heading:followRig.heading,yaw:followState.yaw,pitch:followState.pitch,distance:followState.distance,position:[follow.position.x,follow.position.y,follow.position.z],target:[lookTarget.x,lookTarget.y,lookTarget.z],quaternion:[follow.quaternion.x,follow.quaternion.y,follow.quaternion.z,follow.quaternion.w],tokenPosition:[token.position.x,token.position.y,token.position.z],tokenRotationY:token.rotation.y,routeIndex:currentGame.players[active].position,phase:currentGame.phase,t};
  }else{
   canvas._cameraTelemetry={mode,position:bird.position.toArray(),target:controls.target.toArray(),zoom:bird.zoom,t};
  }
 }for(const group of Object.values(decorationGroups)){const lm=group.userData.landmarkMesh;if(!lm)continue;if(lm.userData.popPending){if(settings.reduced){lm.scale.setScalar(.76);lm.userData.popPending=false;}else{const elapsed=(lm.userData.popElapsed=(lm.userData.popElapsed||0)+dt),u=Math.min(1,elapsed/420),k=1+2.70158*Math.pow(u-1,3)+1.70158*Math.pow(u-1,2);lm.scale.setScalar(u>=1?.76:Math.max(.08,.76*k));if(u>=1)lm.userData.popPending=false;}}animateLandmark(lm,t,settings.reduced);}campusScenery.update(t,settings.reduced);campusEnv.update(t,settings.reduced);controls.update();for(const title of floatingSigns)title.visible=mode==='bird'&&bird.zoom<=3.5;renderer.render(scene,camera);}
 frame=requestAnimationFrame(draw);
 const ray=new T.Raycaster(),pointer=new T.Vector2();
 input=bindCameraInput(canvas,{state:followState,isFollow:()=>mode==='follow',onChange(){emitCamera();},onSelect(x,y){const rect=canvas.getBoundingClientRect();pointer.set((x-rect.left)/rect.width*2-1,-(y-rect.top)/rect.height*2+1);ray.setFromCamera(pointer,camera);const hit=ray.intersectObjects(clickable,true)[0];if(hit){const attraction=hit.object.userData.sceneryInstances?.[hit.instanceId];if(attraction){onScenerySelect?.(attraction);return;}let o=hit.object;while(o&&!o.userData.roomId)o=o.parent;if(o)onSelect(o.userData.roomId);}}});
 return {update,setMode,getMode:()=>mode,findAttraction(type){const at=currentGame?ROUTE[currentGame.players[currentGame.current].position]:ROUTE[0];return campusScenery.placements.filter(p=>p.type===type).sort((a,b)=>Math.hypot(a.x-at.x,a.z-at.z)-Math.hypot(b.x-at.x,b.z-at.z))[0];},focusAttraction(id){const p=campusScenery.placements.find(p=>p.id===id);if(p){controls.target.set(p.x,3,p.z);bird.position.set(p.x-15,23,p.z+25);bird.zoom=Math.min(50,bird.top/13);bird.updateProjectionMatrix();setMode('bird');}},focus(id){if(ROOM_MAP[id]){const r=ROOM_MAP[id];controls.target.set(r.x,0,r.z);bird.position.set(r.x-35,70,r.z+65);bird.zoom=Math.min(50,bird.top/30);bird.updateProjectionMatrix();setMode('bird');}else{const z=ZONE_MAP[id];if(z){controls.target.set(z.x,0,z.z);bird.position.set(z.x-40,100,z.z+100);bird.zoom=Math.min(50,bird.top/45);bird.updateProjectionMatrix();setMode('bird');}}},neighborhood(){const r=currentGame&&ROUTE[currentGame.players[currentGame.current].position];if(!r)return;controls.target.set(r.x,0,r.z);bird.position.set(r.x-45,65,r.z+65);bird.zoom=Math.min(50,bird.top/38);bird.updateProjectionMatrix();setMode('bird');},home(){controls.target.set(-25*S,0,10*S);bird.position.set(-220*S,410*S,420*S);bird.zoom=1;bird.updateProjectionMatrix();setMode('bird');},zoom(delta){if(mode==='bird'){bird.zoom=T.MathUtils.clamp(bird.zoom+delta,.5,50);bird.updateProjectionMatrix();}else{zoomCamera(followState,-delta*400);emitCamera();}},dispose(){disposed=true;cancelAnimationFrame(frame);observer.disconnect();input.dispose();campusScenery.dispose();campusEnv.dispose();controls.dispose();renderer.dispose();}};
}
