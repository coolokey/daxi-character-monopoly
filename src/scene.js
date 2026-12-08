import * as T from 'three';
import {hopHeight,elasticPop,celebrationZoom} from './game-feel.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {ZONES,ZONE_MAP,ROOM_MAP,ROOMS,ROUTE,ROUTE_EDGES,JUNCTIONS,STADIUM,CAMPUS_LANDMARKS,MAP_SCALE,PARCEL_BOUNDS} from './data.js';
import {createCharacter,animateCharacter,HEROES} from './characters.js';
import {createCameraState,resetCamera,zoomCamera,cameraPose,bindCameraInput,routeHeading,createFollowRig,snapFollowRig,stepFollowRig} from './camera-controls.js';
import {createRoomBuilding} from './buildings.js';
import {addCampusScenery} from './scene-scenery.js';
import {addCampusEnvironment,createLawnTexture} from './scene-environment.js';
import {addCampusLighting} from './scene-lighting.js';
import {createPropertyMarkers} from './scene-property-markers.js';
import {curvedTube,organicCrown,vessel,curvedRoof,planBody} from './model-shapes.js';
import {createLandmarkModel,animateLandmark} from './landmarks.js';
import {createCampusBoothModel} from './booths.js';
import {MARBLE_BOOTH_TILES} from './marble-physics.js';
import {CARNIVAL_BOOTH_TILES,ENABLED_CARNIVAL_GAMES} from './minigames/booth-tiles.js';
const S=MAP_SCALE/1.8;
const materials=new Map(),boxGeo=new RoundedBoxGeometry(1,1,1,2,.08),sphereGeo=new T.SphereGeometry(1,10,7),cylGeo=new T.CylinderGeometry(1,1,1,12),coneGeo=new T.ConeGeometry(1,1,10);
const material=c=>{if(!materials.has(c)){const m=new T.MeshStandardMaterial({color:c,roughness:.78});m.userData.sharedAsset=true;materials.set(c,m);}return materials.get(c);};
function obj(parent,geo,color,x,y,z,sx,sy,sz){const m=new T.Mesh(geo,material(color));m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
const box=(p,c,x,y,z,w,h,d)=>obj(p,boxGeo,c,x,y,z,w,h,d);
const ball=(p,c,x,y,z,r)=>obj(p,sphereGeo,c,x,y,z,r,r,r);
const cyl=(p,c,x,y,z,r,h)=>obj(p,cylGeo,c,x,y,z,r,h,r);
const cone=(p,c,x,y,z,r,h)=>obj(p,coneGeo,c,x,y,z,r,h,r);
const treeTrunk=curvedTube([[0,0,0],[-.17,2.1,0],[.20,4.5,.06]],.33),treeBranch=curvedTube([[-.06,2.2,0],[.85,3.25,.15],[1.42,4.28,.30]],.19),treeCrown=organicCrown(1,2);
// Property upgrades replace groups. Reuse these immutable shapes instead of
// allocating unowned GPU buffers whenever an owner's decoration changes.
const propertyShelf=curvedTube([[1.8,.1,-1.2],[1.8,2.50,-1.2],[1.8,2.95,0],[1.8,2.50,1.2],[1.8,.1,1.2]],.16),propertySeat=planBody('bean',1.2,.8,.65),propertyVase=vessel(.30,1.2,'flask');
const propertyStarGeo=new T.OctahedronGeometry(.44,0),gardenArchGeo=new T.TorusGeometry(1.15,.14,8,18,Math.PI);
const landmarkRingGeo=new T.TorusGeometry(.92,.08,8,32),landmarkRingMat=new T.MeshStandardMaterial({color:'#ffd966',emissive:'#ffbf3f',emissiveIntensity:.42,roughness:.35});
[boxGeo,sphereGeo,cylGeo,coneGeo,treeTrunk,treeBranch,treeCrown,propertyShelf,propertySeat,propertyVase,propertyStarGeo,gardenArchGeo,landmarkRingGeo,landmarkRingMat].forEach(a=>{a.userData.sharedAsset=true;});
function disposeObject3D(root){
 if(!root)return;
 root.traverse(o=>{
  const mats=Array.isArray(o.material)?o.material:o.material?[o.material]:[];
  for(const m of mats){
   if(!m||m.userData?.sharedAsset)continue;
   if(m.map&&!m.map.userData?.sharedAsset)m.map.dispose();
   m.dispose();
  }
 });
}
function canvasTexture(draw,w=768,h=256){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;}
function sign(text,sub,color,width=24){
 const tex=canvasTexture((ctx,w,h)=>{ctx.fillStyle='#fffdf2';ctx.beginPath();ctx.roundRect(5,5,w-10,h-10,35);ctx.fill();ctx.strokeStyle=color;ctx.lineWidth=10;ctx.stroke();ctx.textAlign='center';ctx.fillStyle=color;ctx.font='900 64px "Microsoft JhengHei"';ctx.fillText(text,w/2,107);ctx.fillStyle='#4b6c65';ctx.font='bold 39px "Microsoft JhengHei"';ctx.fillText(sub,w/2,185);});
 const s=new T.Sprite(new T.SpriteMaterial({map:tex,depthTest:false,toneMapped:false}));s.scale.set(width,width/3,1);s.renderOrder=4;return s;
}
function ownerBadgeSign(ownerName,heroName,level,color,styleName){
 const tex=canvasTexture((ctx,w,h)=>{
  ctx.fillStyle='#fffef5';ctx.beginPath();ctx.roundRect(8,8,w-16,h-16,38);ctx.fill();
  ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(14,14,w-28,68,28);ctx.fill();
  ctx.strokeStyle=color;ctx.lineWidth=12;ctx.beginPath();ctx.roundRect(8,8,w-16,h-16,38);ctx.stroke();
  ctx.textAlign='center';ctx.fillStyle='#ffffff';ctx.font='900 46px "Microsoft JhengHei",sans-serif';
  ctx.fillText(`👑 ${String(ownerName||'地主').slice(0,9)}`,w/2,64);
  ctx.fillStyle='#1b3f66';ctx.font='900 44px "Microsoft JhengHei",sans-serif';
  const stars=level>0?'★'.repeat(level):'已購地';
  ctx.fillText(`${heroName} · ${stars}`,w/2,146);
  ctx.fillStyle='#725220';ctx.font='bold 32px "Microsoft JhengHei",sans-serif';
  ctx.fillText(styleName?`${styleName}專屬基地`:'玩家專屬教室基地',w/2,206);
 },768,248);
 const s=new T.Sprite(new T.SpriteMaterial({map:tex,depthTest:true,toneMapped:false}));
 s.scale.set(6.4,2.1,1);s.renderOrder=3;s.userData.ownerBadge=true;return s;
}
function tree(p,x,z,color='#5eac80',s=1){const g=new T.Group();g.position.set(x,1,z);g.scale.setScalar(s);p.add(g);obj(g,treeTrunk,'#a27a51',0,0,0,1,1,1);obj(g,treeBranch,'#a27a51',0,0,0,1,1,1);obj(g,treeCrown,color,0,5.58,0,2.45,2.20,2.1);obj(g,treeCrown,color,1.48,4.88,.50,1.65,1.72,1.62);return g;}
function line(parent,coords,color,width=.12){const path=new T.CatmullRomCurve3(coords.map(p=>new T.Vector3(p.x,p.y||.9,p.z)),false,'catmullrom',.02);const m=new T.Mesh(new T.TubeGeometry(path,Math.max(8,coords.length*3),width,4,false),material(color));parent.add(m);return m;}
function classroomTexture(room,zone){return canvasTexture((ctx,w,h)=>{ctx.fillStyle='#fff7df';ctx.fillRect(0,0,w,h);ctx.fillStyle=zone.color;ctx.fillRect(0,0,w,24);ctx.fillStyle=zone.dark;ctx.font='900 65px "Microsoft JhengHei"';ctx.textAlign='center';const name=room.name.replace(/（.*?）/g,'');const chars=Array.from(name);if(chars.length>9){ctx.font='900 49px "Microsoft JhengHei"';ctx.fillText(chars.slice(0,9).join(''),w/2,112);ctx.fillText(chars.slice(9,18).join(''),w/2,174);}else ctx.fillText(name,w/2,143);ctx.font='bold 32px "Microsoft JhengHei"';ctx.fillStyle='#64817a';ctx.fillText(`${room.floor}F · ${room.code}`,w/2,225);},768,256);}
export function createScene(canvas,onSelect,settings,onScenerySelect,onBoothSelect){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));renderer.setClearColor('#b4e1e7');renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.01;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const scene=new T.Scene();scene.fog=new T.Fog('#c3e6df',220,640);const lighting=addCampusLighting(scene);
 const bird=new T.OrthographicCamera(-300,300,220,-220,.1,1600);bird.position.set(-220*S,410*S,420*S);const follow=new T.PerspectiveCamera(48,1,.1,1000);let camera=bird,mode='bird',active=0,currentGame=null,alignCamera=true,snapSubjectOnly=false,disposed=false,frame;
 const followState=createCameraState(),followRig=createFollowRig();let input;
 const TOKEN_Y=1.85,STEP_MS=300;
 const tokenOffset=i=>{
  if(i===active)return {x:0,z:0};
  if(i<4){const d=(i%2?-1:1)*(3.2+i*.5);return {x:d,z:d};}
  const angle=(i*2.39996)%(Math.PI*2),rad=2.6+Math.min(4,Math.floor(i/6))*1.1;
  return {x:Math.cos(angle)*rad,z:Math.sin(angle)*rad};
 };
 function emitCamera(){canvas.dispatchEvent(new CustomEvent('camerachange',{bubbles:true,detail:mode==='follow'?{mode,...followState}:{mode,zoom:bird.zoom,target:controls.target.toArray(),position:bird.position.toArray()}}));}
 const controls=new OrbitControls(bird,canvas);controls.mouseButtons={LEFT:T.MOUSE.ROTATE,MIDDLE:T.MOUSE.DOLLY,RIGHT:T.MOUSE.PAN};controls.target.set(-25*S,0,10*S);controls.enableDamping=true;controls.minZoom=.5;controls.maxZoom=50;controls.maxPolarAngle=Math.PI*.43;controls.minPolarAngle=.15;controls.addEventListener('change',()=>{if(mode==='bird')emitCamera();});controls.update();
 const world=new T.Group();scene.add(world);box(world,'#269b78',-25*S,-3,8*S,590*S,6,410*S);
 const raceMarker=new T.Group();raceMarker.visible=false;world.add(raceMarker);
 const raceRing=new T.Mesh(new T.TorusGeometry(2.1,.45,8,24),new T.MeshStandardMaterial({color:'#ffcf4d',emissive:'#986100',emissiveIntensity:.75}));raceRing.rotation.x=-Math.PI/2;raceRing.position.y=2.4;raceMarker.add(raceRing);
 const raceArrow=new T.Mesh(new T.ConeGeometry(1.15,2.5,8),new T.MeshStandardMaterial({color:'#f45d6e',emissive:'#54121c',emissiveIntensity:.5}));raceArrow.rotation.z=Math.PI;raceArrow.position.y=7.8;raceMarker.add(raceArrow);
 function setRaceTile(index){const tile=ROUTE[index];raceMarker.visible=Boolean(tile);if(tile)raceMarker.position.set(tile.x,0,tile.z);}
 const marbleBoothGroup=new T.Group();world.add(marbleBoothGroup);
 const boothRingMat=new T.MeshStandardMaterial({color:'#38c4d9',emissive:'#136b7d',emissiveIntensity:.65});
 const boothOrbMat=new T.MeshStandardMaterial({color:'#ffd352',emissive:'#a86d00',emissiveIntensity:.5,roughness:.25});
 const boothOrbs=MARBLE_BOOTH_TILES.map(idx=>{
  const t=ROUTE[idx];if(!t)return null;
  const g=new T.Group();g.position.set(t.x,0,t.z);marbleBoothGroup.add(g);
  const r=new T.Mesh(new T.TorusGeometry(1.85,.34,8,20),boothRingMat);r.rotation.x=-Math.PI/2;r.position.y=2.2;g.add(r);
  const orb=new T.Mesh(new T.SphereGeometry(.85,14,10),boothOrbMat);orb.position.y=4.4;g.add(orb);
  return orb;
 }).filter(Boolean);
 const carnivalBoothGroup=new T.Group();world.add(carnivalBoothGroup);
 const carnivalRingMat=new T.MeshStandardMaterial({color:'#ff7d6b',emissive:'#8a2f22',emissiveIntensity:.55});
 const carnivalOrbs=CARNIVAL_BOOTH_TILES.map(idx=>{
  const t=ROUTE[idx];if(!t)return null;
  const g=new T.Group();g.position.set(t.x,0,t.z);carnivalBoothGroup.add(g);
  const r=new T.Mesh(new T.TorusGeometry(1.85,.34,8,20),carnivalRingMat);r.rotation.x=-Math.PI/2;r.position.y=2.2;g.add(r);
  const orb=new T.Mesh(new T.SphereGeometry(.85,14,10),boothOrbMat);orb.position.y=4.4;g.add(orb);
  return orb;
 }).filter(Boolean);
 const duelBoothGroup=new T.Group();duelBoothGroup.visible=false;world.add(duelBoothGroup);
 const duelRingGeo=new T.TorusGeometry(2.02,.27,8,24),duelInnerRingGeo=new T.TorusGeometry(1.5,.09,6,20);
 const duelGoldMat=new T.MeshStandardMaterial({color:'#ffcf4d',emissive:'#a86b00',emissiveIntensity:.48,roughness:.28,metalness:.25});
 const duelBladeMat=new T.MeshStandardMaterial({color:'#fff7e6',emissive:'#8c6d3f',emissiveIntensity:.25,roughness:.25,metalness:.35});
 const duelCoralMat=new T.MeshStandardMaterial({color:'#ef5b6b',emissive:'#8f1d2c',emissiveIntensity:.52,roughness:.35});
 const tugJadeMat=new T.MeshStandardMaterial({color:'#1fb592',emissive:'#0c5e4b',emissiveIntensity:.52,roughness:.35});
 const tugAmberMat=new T.MeshStandardMaterial({color:'#f59e0b',emissive:'#8c4c00',emissiveIntensity:.42,roughness:.32});
 const tankCobaltMat=new T.MeshStandardMaterial({color:'#3b9ae1',emissive:'#144c80',emissiveIntensity:.52,roughness:.35});
 const tankSkyMat=new T.MeshStandardMaterial({color:'#38bdf8',emissive:'#0d5680',emissiveIntensity:.38,roughness:.32});
 const tankDarkMat=new T.MeshStandardMaterial({color:'#24415e',roughness:.55});
 const duelGemGeo=new T.OctahedronGeometry(.72,0),tankStarGeo=new T.OctahedronGeometry(.32,0);
 function makeDuelBeacon(ringMat,innerMat,buildCrest){
  const g=new T.Group();g.visible=false;duelBoothGroup.add(g);
  const ring=new T.Mesh(duelRingGeo,ringMat);ring.rotation.x=-Math.PI/2;ring.position.y=2.05;g.add(ring);
  const inner=new T.Mesh(duelInnerRingGeo,innerMat);inner.rotation.x=-Math.PI/2;inner.position.y=2.14;g.add(inner);
  const crest=new T.Group();crest.position.y=4.95;g.add(crest);
  buildCrest(crest);
  return {group:g,crest};
 }
 const duelBeacons={
  duel:makeDuelBeacon(duelCoralMat,duelGoldMat,c=>{
   c.add(new T.Mesh(duelGemGeo,duelGoldMat));
   for(const s of [-1,1]){
    const blade=new T.Mesh(boxGeo,duelBladeMat);blade.scale.set(.22,2.45,.12);blade.rotation.z=s*Math.PI/4;c.add(blade);
    const guard=new T.Mesh(boxGeo,duelCoralMat);guard.scale.set(.62,.16,.2);guard.rotation.z=s*Math.PI/4;guard.position.set(s*.52,-.52,0);c.add(guard);
   }
  }),
  tug:makeDuelBeacon(tugJadeMat,tugAmberMat,c=>{
   const pole=new T.Mesh(cylGeo,duelGoldMat);pole.scale.set(.11,2.35,.11);pole.position.y=.05;c.add(pole);
   const finial=new T.Mesh(sphereGeo,duelGoldMat);finial.scale.setScalar(.25);finial.position.y=1.28;c.add(finial);
   const flag=new T.Mesh(boxGeo,tugAmberMat);flag.scale.set(1.38,.78,.12);flag.position.set(.74,.65,0);c.add(flag);
   const stripe=new T.Mesh(boxGeo,duelCoralMat);stripe.scale.set(.92,.26,.14);stripe.position.set(.92,.36,0);c.add(stripe);
   const rope=new T.Mesh(boxGeo,duelGoldMat);rope.scale.set(1.55,.16,.16);rope.position.y=-.82;c.add(rope);
  }),
  tank:makeDuelBeacon(tankCobaltMat,duelGoldMat,c=>{
   const hull=new T.Mesh(boxGeo,tankSkyMat);hull.scale.set(1.65,.58,1.22);c.add(hull);
   for(const s of [-1,1]){const tread=new T.Mesh(boxGeo,tankDarkMat);tread.scale.set(1.78,.36,.28);tread.position.set(0,-.14,s*.58);c.add(tread);}
   const turret=new T.Mesh(cylGeo,tankSkyMat);turret.scale.set(.56,.46,.56);turret.position.y=.44;c.add(turret);
   const barrel=new T.Mesh(cylGeo,tankCobaltMat);barrel.scale.set(.13,1.28,.13);barrel.rotation.z=-Math.PI/2+.26;barrel.position.set(.76,.56,0);c.add(barrel);
   const star=new T.Mesh(tankStarGeo,duelGoldMat);star.position.y=1.06;c.add(star);
  })
 };
 const duelBeaconList=Object.values(duelBeacons);
 function setDuelTiles(duelTiles){
  if(!duelTiles||typeof duelTiles!=='object'){duelBoothGroup.visible=false;duelBeaconList.forEach(b=>{b.group.visible=false;});return;}
  let any=false;
  for(const [key,beacon]of Object.entries(duelBeacons)){
   const idx=Number.isInteger(duelTiles[key])?duelTiles[key]:-1,tile=ROUTE[idx];
   beacon.group.visible=Boolean(tile);
   if(tile){beacon.group.position.set(tile.x,0,tile.z);any=true;}
  }
  duelBoothGroup.visible=any;
 }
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
 const platSign=sign('司令台・環校大道','校園升旗典禮・大道巡禮','#8a5749',22);platSign.position.set(plat.x,12.5,plat.z-4);world.add(platSign);
 // Facility 1: 警衛室 (Main Gate East Guardhouse + barrier gate)
 const gh=CAMPUS_LANDMARKS.guardhouse;
 box(world,'#e9e1cb',gh.x,1.0,gh.z,gh.width,.6,gh.depth);
 box(world,'#86c1dc',gh.x,3.6,gh.z,10.5,4.8,8.5);
 box(world,'#f5f9fc',gh.x,3.8,gh.z-4.3,7.2,2.2,.25);
 box(world,'#c95c4b',gh.x,6.5,gh.z,12.5,1.2,10.5);
 cyl(world,'#e85a4a',gh.x-6.8,2.2,gh.z-4.8,.45,2.4);
 box(world,'#fff7ec',gh.x-13.5,3.2,gh.z-4.8,13.5,.28,.28);
 for(let b=-3;b<=0;b++)box(world,'#e85a4a',gh.x-8+b*3.2,3.2,gh.z-4.8,1.5,.32,.32);
 const ghSign=sign('警衛室','校園安全第一站','#2f6f8e',16);ghSign.position.set(gh.x,10.5,gh.z);world.add(ghSign);
 // Facility 2: 機車停車棚 (South Scooter Shelter + 8 stylized scooters)
 const sc=CAMPUS_LANDMARKS.scooterPark;
 box(world,'#cad4d9',sc.x,.92,sc.z,sc.width,.36,sc.depth);
 for(let i=-4;i<=4;i++)box(world,'#425c6e',sc.x+i*9.5,3.5,sc.z-5.5,.35,5.0,.35);
 for(let i=-4;i<=4;i++)box(world,'#425c6e',sc.x+i*9.5,3.2,sc.z+5.5,.35,4.4,.35);
 const scRoof=box(world,'#67b2d6',sc.x,6.1,sc.z,sc.width+2,.55,sc.depth+1);scRoof.rotation.x=.06;
 for(let i=0;i<8;i++){
  const sx=sc.x-33+i*9.4,sz=sc.z;
  box(world,['#f48668','#60b6d6','#f2c45a','#8cc678','#b194e3'][i%5],sx,1.8,sz,1.8,1.1,4.0);
  box(world,'#35424d',sx,2.5,sz-1.2,1.6,.5,1.2);
  box(world,'#dcecf5',sx,2.9,sz-1.5,1.2,1.1,.25);
 }
 const scSign=sign('機車停車棚','整齊停放不擋道','#366b85',20);scSign.position.set(sc.x,10.5,sc.z);world.add(scSign);
 // Facility 3: 學生腳踏車停車棚 + 電箱 (SE corner shelter + 10 bikes + electrical cabinet)
 const bk=CAMPUS_LANDMARKS.bikePark;
 box(world,'#d0d8dd',bk.x,.92,bk.z,bk.width,.36,bk.depth);
 for(const dz of [-10,10]){
  box(world,'#5caad1',bk.x,5.7,bk.z+dz,bk.width-2,.5,11);
  for(let p=-2;p<=2;p++)box(world,'#445f72',bk.x+p*9.5,3.3,bk.z+dz,.35,4.6,.35);
  box(world,'#6f818d',bk.x,1.5,bk.z+dz,bk.width-6,.22,.22);
  for(let i=0;i<5;i++){
   const bx=bk.x-15+i*7.5,bz=bk.z+dz,col=['#ff8364','#59b4e3','#7ec97f','#f6c24c','#c18be0'][(i+ (dz>0?2:0))%5];
   cyl(world,'#34424c',bx,1.65,bz-1.4,.65,.22);cyl(world,'#34424c',bx,1.65,bz+1.4,.65,.22);
   box(world,col,bx,2.2,bz,.35,1.1,2.6);
  }
 }
 box(world,'#d94f47',bk.x,3.0,bk.z+22,9.5,4.2,5.5);box(world,'#ffcf48',bk.x,3.3,bk.z+19.1,2.2,2.2,.25);
 const bkSign=sign('學生腳踏車停車棚','安全上鎖・小心電箱','#3b6e88',21);bkSign.position.set(bk.x,10.8,bk.z);world.add(bkSign);
 // Facility 4: 東側停車場 (Courtyard Parking Lot beside 綜合大樓)
 const ep=CAMPUS_LANDMARKS.eastParking;
 box(world,'#677685',ep.x,.92,ep.z,ep.width,.32,ep.depth);
 box(world,'#ffffff',ep.x,1.1,ep.z,ep.width-2,.04,.35);
 for(let i=0;i<5;i++){
  const cz=ep.z-16+i*8,col=['#ffffff','#7fbce0','#f2a359','#e86f68','#9bc885'][i];
  box(world,'#e9f1f5',ep.x,1.12,cz+3.8,ep.width-4,.04,.22);
  const side=i%2===0?-6.5:6.5;
  box(world,col,ep.x+side,2.0,cz,8.2,1.6,4.2);box(world,'#dbeaf4',ep.x+side,3.0,cz,4.6,1.1,3.6);
 }
 const epSign=sign('停車場','禮讓行人慢行','#475d72',18);epSign.position.set(ep.x,9.5,ep.z);world.add(epSign);
 // Facility 5: 前庭停車場 (Front Plaza Parking between Admin & Activity Center)
 const fp=CAMPUS_LANDMARKS.frontParking;
 box(world,'#7f8c96',fp.x,.92,fp.z,fp.width,.32,fp.depth);
 for(let i=0;i<4;i++){
  const cx=fp.x-13.5+i*9,col=['#f7f9fa','#6cb2d8','#f49d56','#87c47a'][i];
  box(world,'#eef4f8',cx+4.5,1.1,fp.z,.25,.04,fp.depth-4);
  box(world,col,cx,2.0,fp.z-4,4.4,1.6,8.2);box(world,'#dcebf5',cx,3.0,fp.z-4,3.8,1.1,4.6);
 }
 const fpSign=sign('前庭停車場','接送安全不併排','#475d72',18);fpSign.position.set(fp.x,9.5,fp.z);world.add(fpSign);
 // Facility 6: 紀念銅像廣場 (Bronze Statue Plaza west of Admin)
 const st=CAMPUS_LANDMARKS.statuePlaza;
 box(world,'#e4dcc8',st.x,.95,st.z,st.width,.42,st.depth);
 box(world,'#c8bda6',st.x,1.6,st.z,9.5,1.2,9.5);
 cyl(world,'#9c9382',st.x,3.4,st.z,2.8,2.6);
 cyl(world,'#574637',st.x,6.2,st.z,1.1,3.2);ball(world,'#574637',st.x,8.3,st.z,1.05);
 for(const sx of [-1,1])for(const sz of [-1,1])tree(world,st.x+sx*7.8,st.z+sz*7.8,'#4f9b73',.62);
 const stSign=sign('紀念銅像廣場','前庭休憩小公園','#5d5347',17);stSign.position.set(st.x,12.2,st.z);world.add(stSign);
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
 // Instanced road segments & center guide lines follow the true branching ROUTE_EDGES graph.
 const street=new T.InstancedMesh(new T.BoxGeometry(1,1,1),material('#526780'),ROUTE_EDGES.length),lineMesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1),material('#ffe5a7'),ROUTE_EDGES.length),matrix=new T.Matrix4(),rotation=new T.Quaternion(),scale=new T.Vector3(),position=new T.Vector3();
 for(let k=0;k<ROUTE_EDGES.length;k++){
  const [ia,ib]=ROUTE_EDGES[k],a=ROUTE[ia],b=ROUTE[ib],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
  rotation.setFromAxisAngle(new T.Vector3(0,1,0),Math.atan2(dx,dz));
  position.set((a.x+b.x)/2,.97,(a.z+b.z)/2);scale.set(6.2,.16,len+.45);matrix.compose(position,rotation,scale);street.setMatrixAt(k,matrix);
  position.set((a.x+b.x)/2,1.13,(a.z+b.z)/2);scale.set(.42,.12,len);matrix.compose(position,rotation,scale);lineMesh.setMatrixAt(k,matrix);
 }
 street.receiveShadow=true;world.add(street,lineMesh);
 const edgeSet=new Set(ROUTE_EDGES.flatMap(([a,b])=>[`${a}:${b}`,`${b}:${a}`]));
 const tileMats={};function outdoorMat(type){if(tileMats[type])return tileMats[type];const tex=canvasTexture((ctx,w,h)=>{const colors={chance:'#ffb82e',destiny:'#9568e8',quest:'#26bdd7',coin:'#f6d34f',junction:'#f08b36',finish:'#ff8e73',start:'#219c9b'};ctx.fillStyle=colors[type]||colors.coin;ctx.fillRect(0,0,w,h);ctx.strokeStyle='#fff6d7';ctx.lineWidth=18;ctx.strokeRect(30,30,w-60,h-60);ctx.fillStyle='#fff9e9';ctx.textAlign='center';ctx.font='900 140px sans-serif';ctx.fillText({chance:'?',destiny:'!',quest:'♥',coin:'＄',junction:'⇄',finish:'★',start:'GO'}[type]||'·',w/2,188);},256,256);return tileMats[type]=new T.MeshStandardMaterial({map:tex,roughness:.8});}
 for(const p of ROUTE){if(p.roomId)continue;const m=new T.Mesh(boxGeo,outdoorMat(p.type));m.position.set(p.x,1.35,p.z);m.scale.set(p.type==='junction'?5.4:4.8,.6,p.type==='junction'?5.4:4.8);m.receiveShadow=true;world.add(m);}
 for(const j of JUNCTIONS){
  cyl(world,'#f0b33b',j.x+4.2,4.4,j.z+4.2,.32,6.4);ball(world,'#ffe27a',j.x+4.2,7.8,j.z+4.2,.68);
  const arrowA=box(world,'#ffd247',j.x+4.2,6.4,j.z+4.2,4.2,.95,.45);arrowA.rotation.y=.55;
  const arrowB=box(world,'#54cbe9',j.x+4.2,5.1,j.z+4.2,4.2,.95,.45);arrowB.rotation.y=-.55;
  const js=sign(j.name,'選一條路出發，回來走另一條','#a65319',23);js.position.set(j.x,12.5,j.z);world.add(js);
 }
 // Native-themed perimeter scenery: large palms, garden shrubs, fences and festive pennants.
 for(let i=0;i<52;i++){const x=-250+(i%26)*18,z=i<26?-153:178;tree(scenery,x,z,i%3===0?'#7ab887':'#5b9d78',.7+(i%4)*.17);}
 for(let i=0;i<18;i++)tree(scenery,-265, -135+i*18,'#659f79',.8);
 for(let i=0;i<16;i++)tree(scenery,205,-135+i*20,'#6aad83',.8);
 for(let i=0;i<13;i++){const x=-239+i*13;box(scenery,'#cfb99a',x,2,-142,11,.9,.55);cyl(scenery,'#a87f5e',x,2,-142,.3,4);}
 for(let i=0;i<8;i++)tree(scenery,-75+i*13,113,'#6fb38a',.7);
 const decorations=[{x:STADIUM.x-106*S,z:STADIUM.z,name:'冰雪彎道',color:'#9bdcea'},{x:STADIUM.x,z:STADIUM.z-62*S,name:'叢林接力',color:'#81b879'},{x:STADIUM.x+92*S,z:STADIUM.z-42*S,name:'太空補給',color:'#a6a4df'},{x:STADIUM.x,z:STADIUM.z+62*S,name:'海洋加油',color:'#78c9c4'}];
 decorations.forEach((d,i)=>{const s=sign(d.name,'每一份努力都值得',ZONE_MAP.track.dark,24);s.position.set(d.x,9,d.z);world.add(s);if(i===0){for(let j=-1;j<=1;j++){ball(world,'#e9f7fc',d.x+j*4,2,d.z,2);cone(world,'#c5e8f0',d.x+j*4,5,d.z,1.5,4);}}else if(i===1){for(let j=-1;j<=1;j++)tree(world,d.x+j*5,d.z,'#7eae61',.7);}else if(i===2){cyl(world,'#dbe9f6',d.x,4,d.z,2,7);cone(world,'#ea9a85',d.x,9,d.z,2.3,3);ball(world,'#8f89ce',d.x+5,7,d.z,1.6);}else{ball(world,'#bf93b7',d.x,3,d.z,2.5);for(let j=0;j<8;j++){const a=j/8*Math.PI*2;ball(world,'#bf93b7',d.x+Math.cos(a)*3,1,d.z+Math.sin(a)*3,1);}}});
 const campusScenery=addCampusScenery(world,clickable);
 const campusEnv=addCampusEnvironment(scene,world,{ROUTE,PARCEL_BOUNDS,STADIUM,S,sceneryPlacements:campusScenery.placements});
 const propertyMarkers=createPropertyMarkers(world);
 const finish=sign('友善校園慶典','每位夥伴・一起完成','#93703f',32);finish.position.set(ROUTE[0].x-16,16,ROUTE[0].z+6);world.add(finish);
 const floatingSigns=[];world.traverse(o=>{if(o.isSprite)floatingSigns.push(o);});
 let tokens=[],lastHeroes='',lastCurrent=-1,propertyCelebration=null;const activeBuildingPops=new Set(),boothGroups={};
 const halo=new T.Mesh(new T.TorusGeometry(2,.11,8,40),new T.MeshBasicMaterial({color:'#fff3a3'}));halo.rotation.x=Math.PI/2;world.add(halo);
 function syncTokens(g){const key=g.players.map(p=>`${p.id}:${p.heroId}`).join(',');if(key===lastHeroes)return;for(const t of tokens)world.remove(t);tokens=g.players.map((p,i)=>{const t=createCharacter(p.heroId);const pos=ROUTE[p.position]||ROUTE[0],off=tokenOffset(i),tx=pos.x+off.x,tz=pos.z+off.z;t.position.set(tx,TOKEN_Y,tz);t.rotation.y=routeHeading(ROUTE,p.position);t.userData.motion={routeIndex:p.position,fromX:tx,fromZ:tz,toX:tx,toZ:tz,elapsed:STEP_MS,duration:STEP_MS};world.add(t);return t;});lastHeroes=key;}
 function propertyVisual(id,prop,g){
  const r=ROOM_MAP[id],group=new T.Group();group.position.set(r.parcelX,1.6,r.parcelZ);group.rotation.y=r.yaw;world.add(group);
  const ownerPlayer=g.players[prop.owner],hero=HEROES.find(h=>h.id===ownerPlayer?.heroId)||HEROES[0],ownerColor=hero.color||'#ff9848';
  const roofH=Math.max(4.8,r.lotDepth*.55+3.2);
  // 玩家專屬彩色屋頂飾帶與四角光柱，一眼辨識地主歸屬
  const trimMat=new T.MeshStandardMaterial({color:ownerColor,emissive:ownerColor,emissiveIntensity:.32,roughness:.35});
  const trim=new T.Mesh(boxGeo,trimMat);trim.position.set(0,roofH+.2,0);trim.scale.set(r.lotWidth*.78,.36,r.lotDepth*.72);group.add(trim);
  const cornerPosts=[[-1,-1],[1,-1],[-1,1],[1,1]];
  cornerPosts.forEach(([sx,sz])=>{
   const post=cyl(group,'#fff5d8',sx*(r.lotWidth/2-.32),1.05,sz*(r.lotDepth/2-.32),.15,2.1);
   const orb=new T.Mesh(sphereGeo,trimMat);orb.position.set(post.position.x,2.25,post.position.z);orb.scale.setScalar(.34);group.add(orb);
  });
  // 等級金星漂浮冠飾（Lv.1~3）
  const goldStarMat=new T.MeshStandardMaterial({color:'#ffe066',emissive:'#ffae19',emissiveIntensity:.45,roughness:.28});
  const starCount=Math.max(0,Math.min(3,Number(prop.level)||0));
  for(let i=0;i<starCount;i++){
   const star=new T.Mesh(propertyStarGeo,goldStarMat);
   star.position.set((i-(starCount-1)/2)*1.15,roofH+1.25,0);
   group.add(star);
  }
  // 玩家專屬飄揚主旗與頭頂銘牌（第三人稱跟隨模式也可見！）
  const styleLabel={garden:'綠意花園',library:'溫馨書坊',studio:'創意藝廊'}[prop.style]||null;
  const badge=ownerBadgeSign(ownerPlayer?.name||`玩家 ${prop.owner+1}`,hero.name,starCount,ownerColor,styleLabel);
  badge.position.set(0,roofH+2.8,0);group.add(badge);
  // 放大版主題布置＋融入地主代表色裝飾
  const ornaments=new T.Group();ornaments.position.set(0,0,r.lotDepth/2-.1);ornaments.scale.setScalar(.72);group.add(ornaments);
  if(prop.style==='garden'){
   tree(ornaments,1.8,-1,'#6cb879',.36);
   const arch=new T.Mesh(gardenArchGeo,trimMat);arch.position.set(0,.2,1.65);ornaments.add(arch);
   for(let i=0;i<prop.level+2;i++){cyl(ornaments,'#d5a273',-2.1+i*.85,.32,1.9,.32,.55);ball(ornaments,i%2===0?ownerColor:['#f5ad9f','#f3cc78','#a593cb'][i%3],-2.1+i*.85,.92,1.9,.46);}
  }
  if(prop.style==='library'){
   obj(ornaments,propertyShelf,'#a77e54',0,0,0,1.15,1.15,1.15);
   for(let i=0;i<prop.level+3;i++)box(ornaments,i===0?ownerColor:['#e3a876','#7db3c8','#97ba85'][i%3],1.45,.58+i*.38,0,.32,.3,2.35);
   obj(ornaments,propertySeat,ownerColor,-1.9,.18,1.6,1.15,1.15,1.15);
  }
  if(prop.style==='studio'){
   box(ornaments,'#b79269',1.6,.95,-.65,.15,1.9,.22);box(ornaments,'#fff3d6',1.6,1.85,-.65,1.55,1.45,.14);
   obj(ornaments,treeCrown,ownerColor,1.6,1.85,-.48,.5,.42,.2);
   for(let i=0;i<prop.level+1;i++)obj(ornaments,propertyVase,i===0?ownerColor:['#bca5dc','#79bcb7','#f0bd72'][i%3],-2.0+i*.7,.12,1.8,1.15,1.15,1.15);
  }
  if(prop.landmark){const lm=createLandmarkModel(prop.landmark);lm.position.set(r.lotWidth/2-.35,.06,r.lotDepth/2-.15);const ring=new T.Mesh(landmarkRingGeo,landmarkRingMat);ring.rotation.x=Math.PI/2;ring.position.set(0,.02,0);lm.add(ring);lm.scale.setScalar(settings.reduced?.76:.08);lm.userData.popPending=!settings.reduced;group.add(lm);group.userData.landmarkMesh=lm;}
  group.userData.signature=JSON.stringify(prop)+'|'+(ownerPlayer?.heroId||'none')+'|'+(ownerPlayer?.name||'');return group;
 }
 function boothVisual(tileKey,booth,g){
  const idx=Number(tileKey),tile=ROUTE[idx];
  if(!tile)return null;
  const ownerPlayer=g.players[booth.owner],heroId=ownerPlayer?.heroId,ownerColor=HEROES.find(h=>h.id===heroId)?.color||'#ffb74d';
  const group=createCampusBoothModel(booth.type,ownerColor,booth.level||1,ownerPlayer?.name||'');
  const h=routeHeading(ROUTE,idx);
  const side=idx%2===0?1:-1;
  const ox=Math.cos(h)*4.8*side,oz=-Math.sin(h)*4.8*side;
  group.position.set(tile.x+ox,1.6,tile.z+oz);
  group.rotation.y=h-(Math.PI/2)*side;
  group.userData.boothTile=idx;
  group.userData.signature=JSON.stringify(booth)+'|'+(heroId||'none')+'|'+(ownerPlayer?.name||'');
  world.add(group);
  clickable.push(group);
  return group;
 }
 function removeBoothGroup(key){
  const group=boothGroups[key];
  if(!group)return;
  world.remove(group);
  disposeObject3D(group);
  const ci=clickable.indexOf(group);
  if(ci>=0)clickable.splice(ci,1);
  delete boothGroups[key];
 }
 function update(g){currentGame=g;active=g.current;syncTokens(g);propertyMarkers.update(g);if(lastCurrent!==active){lastCurrent=active;if(g.phase!=='finished')setMode('follow',true);}
  if(g?.mode==='battle-realtime'&&g?.duelTiles)setDuelTiles(g.duelTiles);else setDuelTiles(null);
  for(const[id,group]of Object.entries(decorationGroups))if(!Object.hasOwn(g.properties,id)||group.userData.signature!==JSON.stringify(g.properties[id])+'|'+(g.players[g.properties[id].owner]?.heroId||'none')+'|'+(g.players[g.properties[id].owner]?.name||'')){world.remove(group);disposeObject3D(group);delete decorationGroups[id];}
  for(const[id,prop]of Object.entries(g.properties))if(!decorationGroups[id])decorationGroups[id]=propertyVisual(id,prop,g);
  const booths=g?.booths||{};
  for(const[key,group]of Object.entries(boothGroups))if(!Object.hasOwn(booths,key)||group.userData.signature!==JSON.stringify(booths[key])+'|'+(g.players[booths[key].owner]?.heroId||'none')+'|'+(g.players[booths[key].owner]?.name||''))removeBoothGroup(key);
  for(const[key,booth]of Object.entries(booths))if(!boothGroups[key]){const mesh=boothVisual(key,booth,g);if(mesh)boothGroups[key]=mesh;}
 }
 function setMode(next,snap=false){input?.cancel();mode=next;if(mode==='follow'&&snap)resetCamera(followState);camera=mode==='follow'?follow:bird;scene.fog=mode==='bird'?null:new T.Fog('#cdeef2',260,960);controls.enabled=mode==='bird';if(mode==='follow'){if(snap){alignCamera=true;snapSubjectOnly=false;}else{snapSubjectOnly=true;}}canvas.dataset.view=mode;world.traverse(o=>{if(o.isSprite&&!o.userData.ownerBadge)o.visible=mode==='bird';});canvas.dispatchEvent(new CustomEvent('viewchange',{detail:mode}));emitCamera();}
 function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);const aspect=w/h,span=Math.max(170,285/aspect)*S;bird.left=-span*aspect;bird.right=span*aspect;bird.top=span;bird.bottom=-span;bird.updateProjectionMatrix();follow.aspect=aspect;follow.fov=aspect<.8?68:48;follow.updateProjectionMatrix();}
 const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
 let last=0;const camTarget=new T.Vector3(),lookTarget=new T.Vector3();
 function draw(t){if(disposed)return;frame=requestAnimationFrame(draw);if(document.hidden||settings.presentationActive||document.getElementById('minigame-host')||document.getElementById('race-overlay')||document.getElementById('marble-overlay')){last=t;return;}const dt=last?Math.min(50,Math.max(0,t-last)):16.67;last=t;const dtSec=dt/1000;if(propertyCelebration){propertyCelebration.elapsed=Math.min(propertyCelebration.duration,propertyCelebration.elapsed+dt);if(propertyCelebration.elapsed>=propertyCelebration.duration)propertyCelebration=null;}marbleBoothGroup.visible=!['battle-realtime','battle-turn'].includes(currentGame?.mode);carnivalBoothGroup.visible=ENABLED_CARNIVAL_GAMES.length>0&&marbleBoothGroup.visible;if(marbleBoothGroup.visible&&!settings.reduced){boothOrbs.forEach((orb,i)=>{orb.position.y=4.4+Math.sin(t*.003+i)*.35;});if(carnivalBoothGroup.visible)carnivalOrbs.forEach((orb,i)=>{orb.position.y=4.4+Math.sin(t*.003+i+1.2)*.35;});}if(duelBoothGroup.visible&&!settings.reduced){duelBeaconList.forEach((b,i)=>{if(!b.group.visible)return;b.crest.position.y=4.95+Math.sin(t*.0032+i*1.3)*.34;b.crest.rotation.y=t*.0015+i*.8;});}if(currentGame&&tokens.length){
  const activeIdx=Math.max(0,Math.min(active,tokens.length-1));
  tokens.forEach((token,i)=>{const p=currentGame.players[i];if(!p)return;const at=ROUTE[p.position]||ROUTE[0],off=tokenOffset(i),tx=at.x+off.x,tz=at.z+off.z;
   const m=token.userData.motion||(token.userData.motion={routeIndex:p.position,fromX:tx,fromZ:tz,toX:tx,toZ:tz,elapsed:STEP_MS,duration:STEP_MS});
   if(p.position!==m.routeIndex){
    if(settings.reduced||!edgeSet.has(`${m.routeIndex}:${p.position}`)){token.position.set(tx,TOKEN_Y,tz);m.fromX=m.toX=tx;m.fromZ=m.toZ=tz;m.elapsed=m.duration=STEP_MS;m.routeIndex=p.position;}
    else{m.fromX=token.position.x;m.fromZ=token.position.z;m.toX=tx;m.toZ=tz;m.elapsed=0;m.duration=STEP_MS;m.routeIndex=p.position;}
   }else if(Math.hypot(tx-m.toX,tz-m.toZ)>.01){
    if(settings.reduced||(i===activeIdx&&alignCamera)){token.position.set(tx,TOKEN_Y,tz);m.fromX=m.toX=tx;m.fromZ=m.toZ=tz;m.elapsed=m.duration=STEP_MS;}
    else{m.fromX=token.position.x;m.fromZ=token.position.z;m.toX=tx;m.toZ=tz;m.elapsed=0;m.duration=220;}
   }
   if(!settings.reduced&&m.elapsed<m.duration){m.elapsed=Math.min(m.duration,m.elapsed+dt);const u=m.elapsed/m.duration;token.position.set(m.fromX+(m.toX-m.fromX)*u,TOKEN_Y+hopHeight(u),m.fromZ+(m.toZ-m.fromZ)*u);}
   else token.position.set(tx,TOKEN_Y,tz);
   const walking=!settings.reduced&&(m.elapsed<m.duration||(i===activeIdx&&currentGame.phase==='moving'));
   const desiredHeading=m.elapsed<m.duration&&Math.hypot(m.toX-m.fromX,m.toZ-m.fromZ)>=.1?Math.atan2(m.toX-m.fromX,m.toZ-m.fromZ):routeHeading(ROUTE,p.position);
   const diff=Math.atan2(Math.sin(desiredHeading-token.rotation.y),Math.cos(desiredHeading-token.rotation.y));
   token.rotation.y+=diff*(settings.reduced||(i===activeIdx&&alignCamera)?1:1-Math.exp(-12*dtSec));
   animateCharacter(token,t,walking,settings.reduced);
  });
  const token=tokens[activeIdx],activePlayer=currentGame.players[activeIdx],activeHeading=routeHeading(ROUTE,activePlayer.position);halo.position.set(token.position.x,1.83,token.position.z);
  if(mode==='follow'){
   const subjectTarget={x:token.position.x,y:TOKEN_Y,z:token.position.z};
   if(alignCamera)snapFollowRig(followRig,subjectTarget,activeHeading);
   else stepFollowRig(followRig,subjectTarget,{dtMs:dt,reduced:settings.reduced,snap:snapSubjectOnly,heading:activeHeading,distance:followState.distance});
   alignCamera=false;snapSubjectOnly=false;
   const pose=cameraPose(followState,followRig.subject,followRig.heading);camTarget.set(pose.position.x,pose.position.y,pose.position.z);lookTarget.set(pose.target.x,pose.target.y,pose.target.z);
   follow.position.copy(camTarget);if(propertyCelebration&&!settings.reduced)follow.position.lerp(lookTarget,1-celebrationZoom(propertyCelebration.elapsed/propertyCelebration.duration));follow.lookAt(lookTarget);
   canvas._cameraTelemetry={mode,heading:followRig.heading,yaw:followState.yaw,pitch:followState.pitch,distance:followState.distance,position:[follow.position.x,follow.position.y,follow.position.z],target:[lookTarget.x,lookTarget.y,lookTarget.z],quaternion:[follow.quaternion.x,follow.quaternion.y,follow.quaternion.z,follow.quaternion.w],tokenPosition:[token.position.x,token.position.y,token.position.z],tokenRotationY:token.rotation.y,routeIndex:activePlayer.position,phase:currentGame.phase,t};
  }else{
   canvas._cameraTelemetry={mode,position:bird.position.toArray(),target:controls.target.toArray(),zoom:bird.zoom,t};
  }
 }for(const building of activeBuildingPops){const pop=building.userData.celebrationPop;pop.elapsed=Math.min(pop.duration,pop.elapsed+dt);building.scale.y=Math.max(.04,elasticPop(pop.elapsed/pop.duration));if(pop.elapsed>=pop.duration){building.scale.y=1;delete building.userData.celebrationPop;activeBuildingPops.delete(building);}}for(const group of Object.values(boothGroups)){const pop=group.userData.celebrationPop;if(pop){pop.elapsed=Math.min(pop.duration,pop.elapsed+dt);const u=pop.elapsed/pop.duration;group.scale.setScalar(Math.max(.02,elasticPop(u)));group.position.y=pop.y-2*(1-u)*(1-u);if(u>=1){group.scale.setScalar(1);group.position.y=pop.y;delete group.userData.celebrationPop;}}if(!settings.reduced&&group.userData.topper){group.userData.topper.rotation.y=t*.0012+(group.userData.boothTile||0);group.userData.topper.position.y=3.75+Math.sin(t*.0028+(group.userData.boothTile||0))*.16;}}for(const group of Object.values(decorationGroups)){const pop=group.userData.celebrationPop;if(pop){pop.elapsed=Math.min(pop.duration,pop.elapsed+dt);const u=pop.elapsed/pop.duration;group.scale.setScalar(Math.max(.02,elasticPop(u)));group.position.y=pop.y-2*(1-u)*(1-u);if(u>=1){group.scale.setScalar(1);group.position.y=pop.y;delete group.userData.celebrationPop;}}const lm=group.userData.landmarkMesh;if(!lm)continue;if(lm.userData.popPending){if(settings.reduced){lm.scale.setScalar(.76);lm.userData.popPending=false;}else{const elapsed=(lm.userData.popElapsed=(lm.userData.popElapsed||0)+dt),u=Math.min(1,elapsed/420),k=1+2.70158*Math.pow(u-1,3)+1.70158*Math.pow(u-1,2);lm.scale.setScalar(u>=1?.76:Math.max(.08,.76*k));if(u>=1)lm.userData.popPending=false;}}animateLandmark(lm,t,settings.reduced);}campusScenery.update(t,settings.reduced);campusEnv.update(t,settings.reduced);controls.update();for(const title of floatingSigns)title.visible=mode==='bird'&&bird.zoom<=3.5;renderer.render(scene,camera);canvas._renderStats={calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};}
 frame=requestAnimationFrame(draw);
 const ray=new T.Raycaster(),pointer=new T.Vector2();
 input=bindCameraInput(canvas,{state:followState,isFollow:()=>mode==='follow',onChange(){emitCamera();},onSelect(x,y){const rect=canvas.getBoundingClientRect();pointer.set((x-rect.left)/rect.width*2-1,-(y-rect.top)/rect.height*2+1);ray.setFromCamera(pointer,camera);const hit=ray.intersectObjects(clickable,true)[0];if(hit){const attraction=hit.object.userData.sceneryInstances?.[hit.instanceId];if(attraction){onScenerySelect?.(attraction);return;}let o=hit.object;while(o&&!o.userData.roomId&&o.userData.boothTile===undefined)o=o.parent;if(o?.userData.boothTile!==undefined){onBoothSelect?.(o.userData.boothTile);return;}if(o?.userData.roomId)onSelect(o.userData.roomId);}}});
 function celebrateProperty(id){const group=decorationGroups[id];if(!group||settings.reduced)return;group.userData.celebrationPop={elapsed:0,duration:650,y:group.position.y};group.scale.setScalar(.02);group.position.y-=2;const building=roomGroups[id];if(building){building.scale.y=.04;building.userData.celebrationPop={elapsed:0,duration:650};activeBuildingPops.add(building);}propertyCelebration={elapsed:0,duration:800};}
 function celebrateBooth(tileIndex){const group=boothGroups[String(tileIndex)];if(!group||settings.reduced)return;group.userData.celebrationPop={elapsed:0,duration:650,y:group.position.y};group.scale.setScalar(.02);group.position.y-=2;propertyCelebration={elapsed:0,duration:800};}
 return {update,setMode,setRaceTile,setDuelTiles,celebrateProperty,celebrateBooth,getMode:()=>mode,findAttraction(type){const at=currentGame?ROUTE[currentGame.players[currentGame.current].position]:ROUTE[0];return campusScenery.placements.filter(p=>p.type===type).sort((a,b)=>Math.hypot(a.x-at.x,a.z-at.z)-Math.hypot(b.x-at.x,b.z-at.z))[0];},focusAttraction(id){const p=campusScenery.placements.find(p=>p.id===id);if(p){controls.target.set(p.x,3,p.z);bird.position.set(p.x-15,23,p.z+25);bird.zoom=Math.min(50,bird.top/13);bird.updateProjectionMatrix();setMode('bird');}},focus(id){if(ROOM_MAP[id]){const r=ROOM_MAP[id];controls.target.set(r.x,0,r.z);bird.position.set(r.x-35,70,r.z+65);bird.zoom=Math.min(50,bird.top/30);bird.updateProjectionMatrix();setMode('bird');}else{const z=ZONE_MAP[id];if(z){controls.target.set(z.x,0,z.z);bird.position.set(z.x-40,100,z.z+100);bird.zoom=Math.min(50,bird.top/45);bird.updateProjectionMatrix();setMode('bird');}}},neighborhood(){const r=currentGame&&ROUTE[currentGame.players[currentGame.current].position];if(!r)return;controls.target.set(r.x,0,r.z);bird.position.set(r.x-45,65,r.z+65);bird.zoom=Math.min(50,bird.top/38);bird.updateProjectionMatrix();setMode('bird');},home(){controls.target.set(-25*S,0,10*S);bird.position.set(-220*S,410*S,420*S);bird.zoom=1;bird.updateProjectionMatrix();setMode('bird');},zoom(delta){if(mode==='bird'){bird.zoom=T.MathUtils.clamp(bird.zoom+delta,.5,50);bird.updateProjectionMatrix();}else{zoomCamera(followState,-delta*400);emitCamera();}},dispose(){disposed=true;cancelAnimationFrame(frame);observer.disconnect();input.dispose();Object.keys(decorationGroups).forEach(k=>{world.remove(decorationGroups[k]);disposeObject3D(decorationGroups[k]);delete decorationGroups[k];});Object.keys(boothGroups).forEach(removeBoothGroup);propertyMarkers.dispose();campusScenery.dispose();campusEnv.dispose();lighting.dispose();street.geometry.dispose();lineMesh.geometry.dispose();street.dispose();lineMesh.dispose();halo.geometry.dispose();halo.material.dispose();lawnTex?.dispose?.();Object.values(tileMats).forEach(m=>{m.map?.dispose();m.dispose();});duelRingGeo.dispose();duelInnerRingGeo.dispose();duelGemGeo.dispose();tankStarGeo.dispose();[duelGoldMat,duelBladeMat,duelCoralMat,tugJadeMat,tugAmberMat,tankCobaltMat,tankSkyMat,tankDarkMat].forEach(m=>m.dispose());controls.dispose();renderer.dispose();}};
}
