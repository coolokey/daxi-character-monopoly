import * as THREE from 'three';
import {vessel} from './model-shapes.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone as cloneSkinned} from 'three/addons/utils/SkeletonUtils.js';

const GLB_HERO_FILES={};
const glbCache=new Map();
let sharedGltfLoader=null;

function resolveAssetUrl(relPath){
 const base=(typeof import.meta!=='undefined'&&import.meta.env&&import.meta.env.BASE_URL)||'./';
 return `${base.endsWith('/')?base:`${base}/`}${relPath.replace(/^\/+/,'')}`;
}

function loadHeroGlb(heroId){
 const rel=GLB_HERO_FILES[heroId];
 if(!rel||typeof window==='undefined')return null;
 if(!glbCache.has(heroId)){
  if(!sharedGltfLoader)sharedGltfLoader=new GLTFLoader();
  glbCache.set(heroId,sharedGltfLoader.loadAsync(resolveAssetUrl(rel)).catch(()=>null));
 }
 return glbCache.get(heroId);
}

/** Sculpted pure-Three.js 3D chibi interpretations of the 12 DD2P campus heroes. Face points +Z, soles rest on Y=0. */
export const HEROES = [
  {id:'basketball-ace',name:'溪羽',role:'籃球王牌',color:'#f47935',accent:'#fff4df',hair:'#6f3820',highlight:'#c86b2d',eyes:'#b8541c',style:'ponytail',outfit:'jersey',accessory:'basketball',gender:'female'},
  {id:'track-sprinter',name:'崁迅',role:'田徑快手',color:'#2092d4',accent:'#5de4ef',hair:'#332522',highlight:'#4fc6db',eyes:'#267fc6',style:'spiky',outfit:'sport',accessory:'visor',gender:'male'},
  {id:'street-dancer',name:'桃樂',role:'街舞高手',color:'#d63d93',accent:'#6838b5',hair:'#2f1f2f',highlight:'#eb3698',eyes:'#b93285',style:'doublebun',outfit:'street',accessory:'headphones',gender:'female'},
  {id:'kendo-captain',name:'嵙辰',role:'劍道社長',color:'#23479a',accent:'#7cc7ff',hair:'#192238',highlight:'#3f5d9e',eyes:'#2756a8',style:'topknot',outfit:'hakama',accessory:'bamboo',gender:'male'},
  {id:'science-maker',name:'溪棠',role:'科學發明家',color:'#42bfa8',accent:'#b9f27c',hair:'#5b4338',highlight:'#7de1cc',eyes:'#2a9889',style:'wavybob',outfit:'maker',accessory:'goggles',gender:'female'},
  {id:'code-maker',name:'崁宇',role:'程式發明家',color:'#7b56dc',accent:'#5fe3f5',hair:'#1e1830',highlight:'#8b62f0',eyes:'#6c4cd6',style:'spiky-code',outfit:'hoodie',accessory:'gauntlets',gender:'male'},
  {id:'math-strategist',name:'桃弦',role:'策略夥伴',color:'#edb72c',accent:'#fff3b5',hair:'#3f2b22',highlight:'#f2c938',eyes:'#be8719',style:'bob-pins',outfit:'vest-tech',accessory:'tablet',gender:'male'},
  {id:'chess-tactician',name:'溪策',role:'棋局軍師',color:'#4287d6',accent:'#7ee3ff',hair:'#7787a8',highlight:'#8dd6ff',eyes:'#3679cf',style:'parted',outfit:'cape-chess',accessory:'glasses',gender:'male'},
  {id:'astronomy-observer',name:'崁星',role:'天文觀測員',color:'#5448b8',accent:'#9b8eff',hair:'#1e1f46',highlight:'#7e78ea',eyes:'#6a52d4',style:'side-pony',outfit:'cape-star',accessory:'telescope',gender:'female'},
  {id:'puzzle-detective',name:'大川',role:'解謎偵探',color:'#9e693c',accent:'#f5bc4f',hair:'#5a3524',highlight:'#c48449',eyes:'#8b5727',style:'tousled',outfit:'detective',accessory:'magnifier',gender:'male'},
  {id:'language-magician',name:'桃語',role:'語言魔術師',color:'#cf4b88',accent:'#ffd996',hair:'#7c2e56',highlight:'#ee6ea9',eyes:'#b83e7c',style:'cascade',outfit:'magician',accessory:'cards',gender:'female'},
  {id:'nature-researcher',name:'嵙森',role:'自然研究員',color:'#4d9942',accent:'#a7eb6e',hair:'#533827',highlight:'#7ea64c',eyes:'#548c32',style:'curly',outfit:'explorer',accessory:'sprout',gender:'female'},
].map(hero=>({...hero,portrait:`portraits/${hero.id}.webp`}));

const materialCache=new Map();
function material(color,{metalness=0,roughness=metalness?.32:.68,emissive=null,emissiveIntensity=0,opacity=1,side=THREE.FrontSide}={}){
 const key=`${color}|${metalness}|${roughness}|${emissive||''}|${emissiveIntensity}|${opacity}|${side}`;
 if(!materialCache.has(key)){
  const cfg={color,roughness,metalness,side};
  if(emissive){cfg.emissive=emissive;cfg.emissiveIntensity=emissiveIntensity;}
  if(opacity<1){cfg.transparent=true;cfg.opacity=opacity;cfg.depthWrite=false;}
  materialCache.set(key,new THREE.MeshStandardMaterial(cfg));
 }
 return materialCache.get(key);
}

const roundedGeo=new RoundedBoxGeometry(1,1,1,3,.18);
const sphereGeo=new THREE.SphereGeometry(1,22,16);
const cylinderGeo=new THREE.CylinderGeometry(1,1,1,18);
const coneGeo=new THREE.ConeGeometry(1,1,16);
const uniformTorsoGeo=vessel(.62,1.18,'barrel');

function headRadiusAt(y){
 const t=(y-.02)/1.0;
 if(Math.abs(t)>=1)return 0;
 const base=Math.sqrt(Math.max(0,1-t*t));
 return 1.02*base*(1+(t<0?.08*(-t)*(1+t):0));
}

const headGeo=(()=>{
 const pts=[];
 for(let i=0;i<=24;i++){
  const y=-.98+i/24*2.0;
  pts.push(new THREE.Vector2(Math.max(0,headRadiusAt(y)),y));
 }
 const g=new THREE.LatheGeometry(pts,28);
 g.scale(1,1,.90);
 g.computeVertexNormals();
 return g;
})();

const legLimbGeo=(()=>{
 const pts=[[0,0],[.24,-.04],[.23,-.35],[.19,-.68],[.20,-.95],[.16,-1.28],[0,-1.32]].map(([r,y])=>new THREE.Vector2(r,y));
 return new THREE.LatheGeometry(pts,16);
})();

const armLimbGeo=(()=>{
 const pts=[[0,0],[.21,-.05],[.19,-.35],[.17,-.68],[.14,-.92],[0,-.95]].map(([r,y])=>new THREE.Vector2(r,y));
 return new THREE.LatheGeometry(pts,14);
})();

const soleGeo=(()=>{
 const s=new THREE.Shape();
 s.moveTo(-.22,-.36);s.bezierCurveTo(-.25,-.10,-.26,.22,-.18,.40);
 s.bezierCurveTo(-.08,.48,.08,.48,.18,.40);
 s.bezierCurveTo(.26,.22,.25,-.10,.22,-.36);
 s.bezierCurveTo(.15,-.44,-.15,-.44,-.22,-.36);
 const g=new THREE.ExtrudeGeometry(s,{depth:.11,bevelEnabled:true,bevelSize:.025,bevelThickness:.025,bevelSegments:2,curveSegments:12});
 g.rotateX(-Math.PI/2);
 g.computeBoundingBox();
 g.translate(0,-g.boundingBox.min.y,.12);
 return g;
})();

const shoeUpperGeo=(()=>{
 const s=new THREE.Shape();
 s.moveTo(-.19,-.31);s.bezierCurveTo(-.22,-.08,-.23,.18,-.15,.34);
 s.bezierCurveTo(-.06,.40,.06,.40,.15,.34);
 s.bezierCurveTo(.23,.18,.22,-.08,.19,-.31);
 s.bezierCurveTo(.13,-.38,-.13,-.38,-.19,-.31);
 const g=new THREE.ExtrudeGeometry(s,{depth:.20,bevelEnabled:true,bevelSize:.035,bevelThickness:.04,bevelSegments:3,curveSegments:12});
 g.rotateX(-Math.PI/2);
 g.computeBoundingBox();
 g.translate(0,-g.boundingBox.min.y,.12);
 return g;
})();

function taperedTube(points,rBase,rTip=.02,tubularSegs=14,radialSegs=8){
 const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
 const frames=curve.computeFrenetFrames(tubularSegs,false);
 const pos=[],idx=[];
 const ringRadius=u=>(rBase-rTip)*Math.pow(Math.max(0,1-u),.72)+Math.max(.014,rTip);
 for(let i=0;i<=tubularSegs;i++){
  const u=i/tubularSegs,p=curve.getPointAt(u),r=ringRadius(u);
  const n=frames.normals[i],b=frames.binormals[i];
  for(let j=0;j<=radialSegs;j++){
   const th=j/radialSegs*Math.PI*2,c=Math.cos(th),s=Math.sin(th);
   pos.push(p.x+r*(c*n.x+s*b.x),p.y+r*(c*n.y+s*b.y),p.z+r*(c*n.z+s*b.z));
  }
 }
 const stride=radialSegs+1;
 for(let i=0;i<tubularSegs;i++)for(let j=0;j<radialSegs;j++){
  const a=i*stride+j,b=a+stride;
  idx.push(a,b,a+1,b,b+1,a+1);
 }
 const startCenter=pos.length/3,p0=curve.getPointAt(0);pos.push(p0.x,p0.y,p0.z);
 const endCenter=pos.length/3,p1=curve.getPointAt(1);pos.push(p1.x,p1.y,p1.z);
 for(let j=0;j<radialSegs;j++){
  idx.push(startCenter,j,j+1);
  const lastRow=tubularSegs*stride;
  idx.push(endCenter,lastRow+j+1,lastRow+j);
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
 g.setIndex(idx);
 g.computeVertexNormals();
 return g;
}

function addMesh(group,geometry,mat,x=0,y=0,z=0,sx=1,sy=1,sz=1){
 const m=new THREE.Mesh(geometry,mat);
 m.position.set(x,y,z);m.scale.set(sx,sy,sz);
 m.castShadow=true;m.receiveShadow=true;
 group.add(m);return m;
}
const ball=(g,c,x,y,z,rx,ry=rx,rz=rx,opts)=>{
 if(typeof ry==='object'&&ry!==null){opts=ry;ry=rx;rz=rx;}
 else if(typeof rz==='object'&&rz!==null){opts=rz;rz=rx;}
 return addMesh(g,sphereGeo,material(c,opts),x,y,z,rx,ry,rz);
};
const box=(g,c,x,y,z,w,h,d,opts)=>addMesh(g,roundedGeo,material(c,opts),x,y,z,w,h,d);
const tube=(g,c,x,y,z,r,h,opts)=>addMesh(g,cylinderGeo,material(c,opts),x,y,z,r,h,r);
const cone=(g,c,x,y,z,r,h,opts)=>addMesh(g,coneGeo,material(c,opts),x,y,z,r,h,r);
function ring(g,c,x,y,z,r,t=.04,opts){const m=new THREE.Mesh(new THREE.TorusGeometry(r,t,8,24),material(c,opts));m.position.set(x,y,z);m.castShadow=true;g.add(m);return m;}
function strand(g,c,pts,rBase,rTip=.018,opts){const m=new THREE.Mesh(taperedTube(pts,rBase,rTip),material(c,opts));m.castShadow=true;m.receiveShadow=true;g.add(m);return m;}
function star(g,c,x,y,z,r=.18,opts){
 const shape=new THREE.Shape();
 for(let i=0;i<10;i++){const a=Math.PI/2+i*Math.PI/5,rad=i%2?r*.44:r;i?shape.lineTo(Math.cos(a)*rad,Math.sin(a)*rad):shape.moveTo(Math.cos(a)*rad,Math.sin(a)*rad);}
 shape.closePath();
 const m=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.04,bevelEnabled:false}),material(c,opts));
 m.position.set(x,y,z);m.castShadow=true;g.add(m);return m;
}
function segment(g,c,a,b,r,opts){
 const va=new THREE.Vector3(...a),vb=new THREE.Vector3(...b),delta=new THREE.Vector3().subVectors(vb,va),mid=new THREE.Vector3().addVectors(va,vb).multiplyScalar(.5);
 const m=tube(g,c,mid.x,mid.y,mid.z,r,delta.length(),opts);
 m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
 return m;
}

const faceTextures=new Map();
function faceTexture(hero){
 if(typeof document==='undefined')return null;
 if(faceTextures.has(hero.id))return faceTextures.get(hero.id);
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;const ctx=canvas.getContext('2d');
 const female=hero.gender==='female';
 const eye=(cx)=>{
  ctx.save();ctx.translate(cx,248);
  // Soft eyelid shadow & sclera
  ctx.fillStyle='#fffaf4';ctx.beginPath();ctx.ellipse(0,2,58,72,0,0,Math.PI*2);ctx.fill();
  // Jewel iris
  const grad=ctx.createLinearGradient(0,-56,0,64);
  grad.addColorStop(0,'#13192e');grad.addColorStop(.45,hero.eyes);grad.addColorStop(.86,hero.accent);grad.addColorStop(1,'#fff3cc');
  ctx.fillStyle=grad;ctx.beginPath();ctx.ellipse(0,8,40,60,0,0,Math.PI*2);ctx.fill();
  // Pupil
  ctx.fillStyle='#10182b';ctx.beginPath();ctx.ellipse(0,2,18,34,0,0,Math.PI*2);ctx.fill();
  // Lower crescent glow
  ctx.strokeStyle='rgba(255,255,255,0.65)';ctx.lineWidth=6;ctx.beginPath();ctx.arc(0,22,25,.25,Math.PI-.25);ctx.stroke();
  // Upper lash curve
  ctx.strokeStyle='#211d2f';ctx.lineWidth=female?14:11;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(-58,-4);ctx.bezierCurveTo(-46,-82,42,-80,58,-2);ctx.stroke();
  if(female){
   ctx.lineWidth=8;
   for(const[lx,ly,dx,dy]of [[-54,-22,-18,-16],[-44,-46,-14,-18],[48,-38,16,-14]]){ctx.beginPath();ctx.moveTo(lx,ly);ctx.lineTo(lx+dx,ly+dy);ctx.stroke();}
  }
  // Dual catchlights
  ctx.fillStyle='#ffffff';ctx.beginPath();ctx.ellipse(-13,-22,15,20,-.28,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.arc(17,28,7.5,0,Math.PI*2);ctx.fill();
  ctx.restore();
 };
 // Rosy anime cheek blush
 for(const x of [136,376]){
  const g=ctx.createRadialGradient(x,342,2,x,342,56);
  g.addColorStop(0,'rgba(244,132,124,0.52)');g.addColorStop(1,'rgba(244,132,124,0)');
  ctx.fillStyle=g;ctx.fillRect(x-60,282,120,120);
  ctx.strokeStyle='rgba(255,255,255,0.45)';ctx.lineWidth=4;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(x-12,338);ctx.lineTo(x-4,332);ctx.moveTo(x+4,338);ctx.lineTo(x+12,332);ctx.stroke();
 }
 eye(152);eye(360);
 // Expressive eyebrows
 ctx.strokeStyle=hero.hair;ctx.lineWidth=female?11:13;ctx.lineCap='round';
 ctx.beginPath();ctx.moveTo(106,128);ctx.quadraticCurveTo(152,102,194,122);ctx.stroke();
 ctx.beginPath();ctx.moveTo(318,122);ctx.quadraticCurveTo(360,102,406,128);ctx.stroke();
 // Tiny cute nose dot & warm smile
 ctx.fillStyle='rgba(170,104,88,0.55)';ctx.beginPath();ctx.arc(256,312,4.5,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='#9d5355';ctx.lineWidth=8;ctx.lineCap='round';
 if(hero.id==='chess-tactician'||hero.id==='kendo-captain'){
  ctx.beginPath();ctx.moveTo(228,366);ctx.quadraticCurveTo(258,384,290,362);ctx.stroke();
 }else{
  ctx.beginPath();ctx.moveTo(222,360);ctx.quadraticCurveTo(256,396,290,360);ctx.stroke();
  if(female){ctx.fillStyle='#f69d9d';ctx.beginPath();ctx.ellipse(256,372,18,9,0,0,Math.PI);ctx.fill();}
 }
 const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;faceTextures.set(hero.id,tex);return tex;
}

function addFace(head,hero){
 const tex=faceTexture(hero);
 if(tex){
  const g=new THREE.PlaneGeometry(1.56,1.50,22,22),p=g.attributes.position;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),localY=p.getY(i),yHead=localY-.08;
   const r=Math.max(.35,headRadiusAt(yHead));
   const z=.90*Math.sqrt(Math.max(.02,r*r-x*x))+.024;
   p.setZ(i,z);
  }
  g.computeVertexNormals();
  const decal=new THREE.Mesh(g,new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,toneMapped:false}));
  decal.position.y=-.08;
  head.add(decal);
 }else{
  for(const x of [-.33,.33]){ball(head,'#fff9f2',x,-.06,.82,.21,.28,.045);ball(head,hero.eyes,x,-.07,.86,.12,.20,.04);ball(head,'#fff',x-.04,.02,.90,.035);}
 }
 // Sculpted cute ears
 for(const s of [-1,1]){
  ball(head,'#f8cfaf',s*1.01,-.10,0,.18,.26,.16,{roughness:.8});
  ball(head,'#e9ac8f',s*1.06,-.10,.07,.08,.13,.04,{roughness:.85});
 }
}

function addHair(head,hero,parts){
 // Smooth base scalp cap & rear volume
 const cap=new THREE.Mesh(new THREE.SphereGeometry(1,28,16,0,Math.PI*2,0,1.26),material(hero.hair,{roughness:.58}));
 cap.scale.set(1.07,1.09,.96);cap.position.y=.12;cap.castShadow=true;head.add(cap);
 ball(head,hero.hair,0,.10,-.32,1.05,1.00,.72,{roughness:.58});

 // Leave the brow and eyes visible. Each focal silhouette gets its own fringe.
 if(hero.style==='parted'){
  for(const s of [-1,1])for(let i=0;i<4;i++){
   const x=s*(.08+i*.20),tip=s*(.30+i*.20);
   strand(head,i===1?hero.highlight:hero.hair,[[x*.58,1.05,.17],[x,.79,.70],[tip,.55-i*.045,.86],[tip+s*.07,.38-i*.045,.76]],.15,.026);
  }
  strand(head,hero.highlight,[[0,1.08,.18],[-.13,.85,.67],[-.24,.66,.78]],.075,.018);
 }else if(hero.style==='curly'){
  for(const [x,y,z,r] of [[-.72,.72,.52,.32],[-.38,.95,.62,.30],[.05,1.04,.57,.32],[.43,.94,.59,.31],[.77,.71,.52,.29],[-.89,.36,.33,.25],[.88,.33,.35,.24]]){
   ball(head,hero.hair,x,y,z,r,r*.82,r*.78,{roughness:.76});
  }
  for(const [x,y,z] of [[-.74,.85,.72],[.12,1.13,.54],[.68,.88,.70]])ball(head,hero.highlight,x,y,z,.10,.08,.075,{roughness:.75});
 }else{
  const bangCount=hero.style==='ponytail'?5:hero.style==='topknot'?6:7;
  for(let i=0;i<bangCount;i++){
   const u=i-(bangCount-1)/2,x=u*(hero.style==='ponytail'?.27:.24);
   let hl=i===1||i===bangCount-2?hero.highlight:hero.hair;
   if(hero.style==='spiky-code'&&i===3)hl=hero.highlight;
   if(hero.style==='topknot'&&Math.abs(u)<.6)continue;
   const sweep=hero.style==='ponytail'?.18:hero.style==='spiky-code'?.12:hero.style==='spiky'?.10:0;
   strand(head,hl,[[x*.42,1.05,.16],[x*.9+sweep,.80,.70],[x+sweep,.57-Math.abs(u)*.035,.84],[x+sweep*.7,.39-Math.abs(u)*.035,.75]],.145,.025);
  }
  if(hero.style==='topknot'){
   for(const s of [-1,1])strand(head,hero.hair,[[s*.08,1.05,.18],[s*.22,.78,.72],[s*.38,.48,.83],[s*.44,.34,.73]],.13,.024);
  }
  if(hero.style==='bob-pins'){
   strand(head,hero.highlight,[[0,.98,.38],[.08,.76,.80],[-.08,.60,.89],[.07,.44,.86]],.07,.018);
  }
 }
 // Side framing locks
 for(const s of [-1,1]){
  const tipColor=['wavybob','bob-pins','cascade','tousled'].includes(hero.style)?hero.highlight:hero.hair;
  const len=['wavybob','bob-pins'].includes(hero.style)?-.76:hero.style==='cascade'?-.84:-.45;
  strand(head,tipColor,[[s*.90,.55,.20],[s*1.02,.08,.44],[s*.94,len,.36]],.16,.03);
  if(hero.style==='wavybob'||hero.style==='bob-pins'){
   strand(head,hero.highlight,[[s*.84,-.18,.30],[s*1.04,-.52,.22],[s*1.16,-.76,.06]],.13,.028);
  }
 }

 // Top ahoge / hair silhouette accents
 if(['science-maker','code-maker','astronomy-observer','language-magician'].includes(hero.id)){
  strand(head,hero.highlight,[[0,.98,.04],[.16,1.34,.08],[.44,1.28,.16]],.07,.015);
 }
 if(hero.id==='street-dancer'){
  for(let i=0;i<2;i++){const pin=box(head,hero.highlight,.44-i*.10,.52-i*.08,.82,.18,.04,.04,{emissive:hero.highlight,emissiveIntensity:.25});pin.rotation.z=.32;}
 }else if(hero.id==='astronomy-observer'){
  for(let i=0;i<2;i++){const st=star(head,'#c8b6ff',.48+i*.11,.42-i*.11,.78,.09,{emissive:'#9b8eff',emissiveIntensity:.45});st.rotation.y=.3;}
 }else if(hero.id==='language-magician'){
  star(head,hero.accent,-.46,.52,.80,.10,{emissive:hero.accent,emissiveIntensity:.45}).rotation.y=-.35;
 }

 // Style-specific rear & crown silhouettes
 if(hero.style==='ponytail'||hero.style==='side-pony'||hero.style==='cascade'){
  const ponyGroup=new THREE.Group();
  const isSide=hero.style==='side-pony';
  ponyGroup.position.set(isSide?.62:.12,.82,-.66);
  head.add(ponyGroup);
  parts.ponytail=ponyGroup;
  ring(ponyGroup,hero.color,0,0,0,.21,.06).rotation.x=Math.PI*.35;
  if(hero.style==='ponytail'){
   // A high, sweeping ponytail remains identifiable from the follow camera.
   for(const [dx,dz,r,len] of [[0,0,.30,-1.45],[.19,-.10,.23,-1.25],[-.17,-.08,.22,-1.34]]){
    strand(ponyGroup,dx<0?hero.highlight:hero.hair,[[0,0,0],[dx-.24,-.28,-.43+dz],[dx-.54,-.74,-.73+dz],[dx-.82,len,-.43+dz]],r,.03);
   }
   strand(ponyGroup,hero.color,[[0,0,0],[-.24,-.23,-.39],[-.62,-.83,-.57]],.09,.02);
   strand(ponyGroup,hero.accent,[[0,0,0],[-.15,-.25,-.31],[-.43,-.75,-.38]],.06,.015);
  }else if(hero.style==='side-pony'){
   star(ponyGroup,'#d6d0ff',-.06,.08,.14,.18,{emissive:'#9b8eff',emissiveIntensity:.45});
   for(const [dx,dz,r,len] of [[0,0,.28,-1.72],[.28,-.06,.21,-1.52],[-.18,-.10,.19,-1.38],[.40,-.12,.16,-1.24]]){
    strand(ponyGroup,dx>0?hero.highlight:hero.hair,[[0,0,0],[dx+.35,-.28,-.36+dz],[dx+.60,-.96,-.46+dz],[dx+.36,len,-.18+dz]],r,.028);
   }
   strand(ponyGroup,'#b59cff',[[0,0,0],[.20,-.34,-.28],[.44,-1.02,-.24]],.065,.014);
   strand(ponyGroup,'#5496f0',[[0,0,0],[.12,-.36,-.24],[.28,-.92,-.18]],.055,.014);
  }else{
   ponyGroup.position.set(.7,.68,-.38);
   ring(ponyGroup,hero.highlight,0,0,0,.24,.065).rotation.x=Math.PI*.35;
   star(ponyGroup,hero.accent,-.18,.12,.14,.15,{emissive:hero.accent,emissiveIntensity:.4});
   for(const [dx,dz,r,len] of [[0,0,.32,-1.84],[.30,-.12,.24,-1.68],[-.28,-.08,.23,-1.58],[.16,-.22,.20,-1.48],[-.12,-.24,.18,-1.35]]){
    strand(ponyGroup,dx!==0?hero.highlight:hero.hair,[[0,0,0],[dx*1.4+.32,-.34,-.48+dz],[dx*1.8+.54,-1.08,-.64+dz],[dx*1.5+.24,len,-.24+dz]],r,.036);
   }
   const twin=ponyGroup.clone();twin.position.x=-.7;twin.scale.x=-1;head.add(twin);
  }
 }else if(hero.style==='doublebun'){
  const buns=new THREE.Group();head.add(buns);parts.ponytail=buns;
  for(const s of [-1,1]){
   ball(buns,hero.hair,s*.86,.94,-.14,.44,{roughness:.56});
   ball(buns,hero.highlight,s*.96,1.02,-.06,.18,{roughness:.54});
   ring(buns,hero.highlight,s*.86,.86,-.10,.37,.055).rotation.set(Math.PI*.42,0,s*-.25);
   strand(buns,hero.highlight,[[s*.88,.76,-.24],[s*1.28,.22,-.42],[s*1.12,-.58,-.36]],.17,.026);
   strand(buns,hero.hair,[[s*.78,.72,-.28],[s*1.12,.15,-.48],[s*.98,-.50,-.40]],.15,.026);
   strand(buns,hero.highlight,[[s*.96,.68,-.18],[s*1.32,.36,-.26],[s*1.24,-.14,-.20]],.11,.02);
  }
 }else if(hero.style==='topknot'){
  const knot=new THREE.Group();knot.position.set(0,1.1,-.32);ball(knot,hero.hair,0,.15,0,.34);head.add(knot);parts.ponytail=knot;
  ring(knot,'#2a62d4',0,-.04,0,.22,.055).rotation.x=Math.PI*.38;
  for(const [dx,dy,dz,r] of [[0,.32,-.28,.24],[-.26,.22,-.26,.17],[.26,.22,-.26,.17],[-.12,.38,-.44,.15],[.14,.10,-.32,.17]]){
   strand(knot,dx>0?hero.highlight:hero.hair,[[0,0,0],[dx*1.15,dy,dz],[dx*1.85,dy-.38,dz-.32]],r,.022);
  }
  for(let i=-2;i<=2;i++)strand(head,hero.hair,[[i*.26,.02,-.76],[i*.30,-.36,-.84],[i*.24,-.62,-.70]],.16,.028);
 }else if(hero.style==='wavybob'||hero.style==='bob-pins'){
  for(let i=0;i<8;i++){
   const a=Math.PI*.66+i*Math.PI*.24,x=Math.cos(a)*.92,z=Math.sin(a)*.68-.22;
   const flared=hero.style==='wavybob'?1.24:1.18;
   strand(head,i%2?hero.highlight:hero.hair,[[x*.88,.32,z*.88],[x*1.08,-.26,z*1.04],[x*flared,-.72,z*1.12]],.20,.042);
  }
  if(hero.style==='wavybob'){
   const tri1=box(head,hero.highlight,-.44,.42,.82,.22,.05,.04,{emissive:hero.highlight,emissiveIntensity:.25});tri1.rotation.z=-.48;
   const tri2=box(head,hero.highlight,-.36,.52,.80,.18,.04,.04,{emissive:hero.highlight,emissiveIntensity:.25});tri2.rotation.z=.52;
  }else{
   // Lightning bolt hairpins
   const pin=box(head,hero.accent,-.38,.44,.86,.22,.05,.04,{emissive:hero.color,emissiveIntensity:.35});pin.rotation.z=.35;
   const pin2=box(head,hero.color,.40,.36,.84,.18,.045,.04,{emissive:hero.color,emissiveIntensity:.35});pin2.rotation.z=-.4;
  }
 }else{
  // Spiky / tousled / parted / curly crown & nape layers
  const spikes=hero.style==='spiky'?[[-.44,.94,.06,-.82,1.18,-.02],[.02,1.02,-.06,.24,1.36,-.20],[.46,.92,.06,.86,1.18,-.06],[-.68,.55,-.38,-1.08,.50,-.62],[.68,.55,-.38,1.08,.50,-.62],[0,.35,-.72,0,-.15,-1.05]]:[[-.42,.92,.06,-.72,1.18,-.02],[0,1.02,-.06,.04,1.34,-.24],[.44,.90,.04,.74,1.14,-.08],[-.68,.55,-.38,-1.04,.48,-.64],[.68,.55,-.38,1.04,.48,-.64],[0,.35,-.72,0,-.15,-1.05]];
  for(let i=0;i<spikes.length;i++){
   const [x0,y0,z0,x1,y1,z1]=spikes[i];
   strand(head,i===1||i===5?hero.highlight:hero.hair,[[x0,y0,z0],[(x0+x1)/2,(y0+y1)/2+.1,(z0+z1)/2],[x1,y1,z1]],.20,.028);
  }
  for(let i=-2;i<=2;i++)strand(head,hero.hair,[[i*.28,.02,-.76],[i*.32,-.36,-.84],[i*.26,-.64,-.72]],.17,.03);
  if(hero.style==='curly')for(const [x,y,z,r] of [[-.85,.33,-.54,.30],[-.50,.55,-.79,.30],[0,.47,-.89,.34],[.50,.55,-.79,.30],[.85,.33,-.54,.30]])ball(head,hero.hair,x,y,z,r,r*.9,r*.8,{roughness:.76});
 }
}

function addSneaker(leg,primary,accent,soleColor='#f4f5f0'){
 addMesh(leg,soleGeo,material(soleColor,{roughness:.85}),0,-1.72,0,1,1,1);
 addMesh(leg,shoeUpperGeo,material(primary,{roughness:.58}),0,-1.61,0,1,1,1);
 // Toe cap + ankle collar + stripe accent
 ball(leg,accent,0,-1.48,.34,.18,.12,.18,{roughness:.5});
 tube(leg,accent,0,-1.36,.02,.20,.12,{roughness:.55});
 for(const s of [-1,1])box(leg,accent,s*.20,-1.47,.05,.04,.09,.34);
 for(let i=0;i<2;i++)box(leg,'#fff9ef',0,-1.41+i*.07,.24-i*.05,.18,.03,.04);
}

function addZoriSandals(leg){
 // Straw tatami sandal resting at y=-1.72 (world min.y=0) with dark navy tabi sock & blue thongs.
 addMesh(leg,soleGeo,material('#d7b777',{roughness:.88}),0,-1.72,0,1,.88,1);
 addMesh(leg,shoeUpperGeo,material('#1b233d',{roughness:.74}),0,-1.62,0,.90,.62,.92);
 for(const s of [-1,1]){
  const strap=box(leg,'#2c5cc5',s*.09,-1.48,.16,.07,.06,.34,{roughness:.6});
  strap.rotation.set(.32,s*.26,0);
 }
 tube(leg,'#1b233d',0,-1.34,.02,.185,.24,{roughness:.74});
}

function addOutfit(body,hero,parts){
 const darkJacket=['street','hoodie','hakama','detective','cape-chess','cape-star'].includes(hero.outfit);
 const baseColor=darkJacket?'#212b42':hero.outfit==='sport'?'#1562c4':hero.outfit==='vest-tech'?'#1b202b':hero.color;
 addMesh(body,uniformTorsoGeo,material(baseColor,{roughness:.66}),0,1.76,0,.95,1.0,.56);

 if(['jersey','explorer','cape-chess','detective'].includes(hero.outfit)){
  // Crisp collar & shoulder trim
  for(const s of [-1,1]){
   const col=box(body,'#fff5e2',s*.19,2.88,.29,.32,.20,.10);col.rotation.z=s*.38;
  }
 }
 if(hero.outfit==='jersey'){
  // Rear identity star emblem preserved for basketball-ace sample
  box(body,'#fff2ce',0,2.48,-.36,.46,.42,.06);
  star(body,hero.color,0,2.49,-.40,.14).rotation.y=Math.PI;
 }

 if(hero.outfit==='jersey'){
  // White jersey bib hugging torso + orange V-trim & shorts over black compression shorts
  box(body,'#fffaf0',0,2.42,.21,.76,.76,.26);
  for(const s of [-1,1]){
   const v=box(body,hero.color,s*.16,2.70,.35,.07,.32,.04);v.rotation.z=s*.48;
   box(body,hero.color,s*.24,1.72,0,.46,.48,.58);
   box(body,'#fffaf0',s*.48,1.72,.02,.06,.44,.52);
   box(body,'#202533',s*.22,1.44,0,.38,.26,.46);
  }
  box(body,hero.color,0,2.30,.35,.12,.24,.03);
  // Wide armholes, a round number badge and a bright waist tie read at board scale.
  ring(body,hero.color,0,2.48,.37,.16,.035).rotation.x=.12;
  star(body,hero.color,0,2.48,.41,.09);
  for(const s of [-1,1]){
   box(body,'#fffaf0',s*.35,2.75,.13,.20,.12,.34);
   box(body,'#ffffff',s*.27,1.92,.33,.36,.055,.09);
  }
 }else if(hero.outfit==='sport'){
  box(body,'#1562c4',0,2.40,0,.86,.90,.54);
  for(const s of [-1,1]){
   // Tank shoulder straps + white/cyan lightning diagonal trims front & back
   box(body,'#5de4ef',s*.31,2.82,.10,.15,.16,.38);
   box(body,'#ffffff',s*.31,2.78,.10,.18,.08,.40);
   const boltF=box(body,'#ffffff',s*.31,2.34,.29,.18,.78,.05);boltF.rotation.z=s*.18;
   const boltF2=box(body,hero.accent,s*.40,2.24,.26,.12,.68,.08);boltF2.rotation.z=s*-.22;
   const boltB=box(body,'#ffffff',s*.28,2.38,-.29,.16,.74,.05);boltB.rotation.z=s*-.16;
   box(body,'#1562c4',s*.24,1.70,0,.46,.46,.55);
   box(body,'#ffffff',s*.47,1.70,.02,.05,.42,.48);
   const sStripe=box(body,hero.accent,s*.48,1.70,.05,.07,.38,.24);sStripe.rotation.x=.32;
  }
  box(body,'#ffffff',0,1.92,.30,.64,.05,.04);
 }else if(hero.outfit==='street'){
  // Choker + pendant, cropped black halter top, exposed midriff & open bomber jacket
  tube(body,'#17151f',0,3.04,0,.21,.10);
  box(body,'#d8deeb',0,2.93,.22,.08,.11,.04,{metalness:.6});
  box(body,'#171622',0,2.52,.26,.68,.58,.22);
  for(const s of [-1,1])box(body,hero.color,s*.22,2.60,.36,.08,.56,.04);
  box(body,'#f8d3b8',0,2.04,.26,.62,.24,.16);
  // Open purple bomber with bright magenta inner lining & back street badge
  box(body,'#3d1e63',0,2.42,-.18,.98,.94,.36);
  box(body,hero.highlight,0,2.46,-.37,.52,.36,.05);
  box(body,'#ffffff',0,2.46,-.39,.34,.12,.04);
  for(const s of [-1,1]){
   box(body,'#3d1e63',s*.39,2.40,.08,.36,.98,.66);
   box(body,hero.highlight,s*.26,2.42,.38,.12,.92,.08);
   box(body,'#ffffff',s*.55,2.44,.08,.07,.82,.14);
   box(body,'#1c1e2a',s*.24,1.52,0,.48,.78,.54);
   box(body,hero.accent,s*.48,1.48,.05,.12,.30,.28);
   box(body,hero.highlight,s*.48,1.22,.16,.07,.44,.07);
  }
  const legBand=box(body,'#ffffff',-.26,1.46,.28,.40,.09,.06);legBand.rotation.z=.36;
  box(body,hero.highlight,0,1.88,0,1.02,.13,.62);
  box(body,'#d4dae6',0,1.88,.33,.16,.13,.04,{metalness:.6});
 }else if(hero.outfit==='hakama'){
  // Glossy black-navy kendo armor (Do + 3-panel Tare) over pleated indigo hakama
  for(const s of [-1,1]){
   const lapel=box(body,'#eaeef7',s*.20,2.68,.35,.12,.68,.06);lapel.rotation.z=s*.52;
   tube(body,'#3976ea',s*.26,2.88,.14,.045,.42).rotation.x=Math.PI*.42;
  }
  box(body,'#131e3d',0,2.44,.06,.92,.96,.60,{roughness:.36,metalness:.34});
  for(let y=2.14;y<=2.66;y+=.17)box(body,'#263b6e',0,y,.36,.78,.05,.06,{roughness:.4,metalness:.25});
  for(let i=-1;i<=1;i++){
   box(body,'#182a57',i*.27,1.82,.35,.23,.42,.08,{roughness:.42,metalness:.2});
   box(body,'#4e6ea8',i*.27,1.66,.39,.18,.035,.03);
  }
  const skirt=addMesh(body,new THREE.CylinderGeometry(.52,.84,1.16,14),material('#1b3878',{roughness:.7}),0,1.30,0,1,1,.70);skirt.castShadow=true;
  for(let i=-2;i<=2;i++)box(body,'#122759',i*.21,1.32,.46,.05,.98,.07);
  for(let i=-1;i<=1;i++)box(body,'#122759',i*.22,1.32,-.44,.05,.96,.07);
  box(body,'#2d62d0',0,2.02,-.34,.60,.16,.12);
  strand(body,'#2d62d0',[[.26,2.00,-.34],[.48,1.70,-.44],[.54,1.38,-.38]],.09,.022);
 }else if(hero.outfit==='maker'){
  // White cropped top + mint sleeveless hooded vest + pleated skirt + tool belt
  box(body,'#f8fbf8',0,2.48,.26,.76,.76,.22);
  for(const s of [-1,1]){
   box(body,hero.color,s*.34,2.42,.18,.28,.88,.54);
   box(body,'#313946',s*.24,2.48,.34,.08,.76,.06);
   box(body,hero.accent,s*.24,2.24,.38,.09,.12,.04,{emissive:hero.accent,emissiveIntensity:.45});
  }
  // Draped mint rear hood & lime trim
  ball(body,hero.color,0,2.88,-.34,.58,.42,.40,{roughness:.62});
  ball(body,'#2c8c7b',0,2.86,-.42,.38,.26,.22,{roughness:.7});
  addMesh(body,new THREE.CylinderGeometry(.50,.74,.66,14),material(hero.color,{roughness:.68}),0,1.62,0,1,1,.66).castShadow=true;
  for(let i=-2;i<=2;i++)box(body,'#2b8a79',i*.18,1.62,.42,.04,.58,.06);
  addMesh(body,new THREE.CylinderGeometry(.68,.73,.07,14),material('#ffffff',{roughness:.6}),0,1.36,0,1,1,.66);
  box(body,'#313946',0,1.94,0,1.04,.16,.62);
  // Glow vial pouch (right hip) + tool pouch with wrench & screwdriver handles (left hip)
  box(body,'#232934',-.48,1.82,.20,.26,.32,.24);
  tube(body,hero.accent,-.48,1.90,.33,.045,.18,{emissive:hero.accent,emissiveIntensity:.5});
  box(body,'#232934',.48,1.82,.16,.26,.32,.24);
  ring(body,'#f2c938',.34,1.88,.32,.07,.02);
  tube(body,'#d8e2ee',.44,2.04,.20,.03,.16,{metalness:.6});
  tube(body,'#f4a236',.52,2.04,.16,.032,.14);
 }else if(hero.outfit==='hoodie'){
  // Black tech inner tee + open charcoal hoodie with vivid violet hood & drawstrings + tech pouches
  box(body,'#171a26',0,2.42,.24,.82,.92,.26);
  const slash=box(body,hero.accent,0,2.40,.37,.56,.06,.03,{emissive:hero.accent,emissiveIntensity:.55});slash.rotation.z=.46;
  for(const s of [-1,1]){
   box(body,'#231f3b',s*.38,2.38,.08,.36,.98,.64);
   box(body,hero.color,s*.34,2.38,.38,.11,.94,.08);
   box(body,'#ffffff',s*.48,2.40,.22,.08,.86,.12);
   tube(body,hero.color,s*.14,2.66,.42,.026,.44,{emissive:hero.accent,emissiveIntensity:.35});
   ball(body,hero.accent,s*.14,2.42,.43,.04,{emissive:hero.accent,emissiveIntensity:.6});
   box(body,'#1c202e',s*.24,1.52,0,.46,.76,.52);
   box(body,'#ffffff',s*.48,1.52,.04,.06,.70,.12);
   box(body,hero.color,s*.51,1.52,.04,.03,.68,.06);
  }
  ball(body,'#231f3b',0,2.92,-.30,.72,.48,.46);
  ball(body,hero.color,0,2.92,-.38,.50,.32,.28);
  // Side chain & purple hip pouch
  box(body,hero.color,.50,1.70,.12,.14,.28,.22);
  tube(body,hero.accent,.50,1.88,.14,.03,.24,{emissive:hero.accent,emissiveIntensity:.45});
 }else if(hero.outfit==='vest-tech'){
  // Popped golden-yellow & white geometric athletic vest over dark inner top
  box(body,'#181d28',0,2.44,.22,.78,.88,.24);
  box(body,hero.color,0,2.44,-.18,.88,.88,.24);
  box(body,'#181d28',0,2.44,-.31,.36,.78,.05);
  for(const s of [-1,1]){
   box(body,hero.color,s*.34,2.44,.10,.36,.94,.60);
   const wing=box(body,'#ffffff',s*.30,2.38,.40,.18,.68,.05);wing.rotation.z=s*.22;
   box(body,'#ffffff',s*.30,2.34,-.30,.12,.60,.04);
   box(body,'#1f232e',s*.23,1.62,0,.42,.56,.48);
   box(body,hero.color,s*.44,1.64,.04,.06,.48,.12);
   box(body,'#ffffff',s*.44,1.64,-.06,.04,.44,.08);
  }
  box(body,hero.color,0,2.88,.04,.82,.26,.48);
 }else if(hero.outfit==='cape-chess'||hero.outfit==='cape-star'||hero.outfit==='magician'){
  const innerTop=hero.outfit==='cape-chess'?'#f6f9ff':hero.outfit==='cape-star'?'#202a56':'#faf4fb';
  box(body,innerTop,0,2.44,.24,.80,.88,.24);
  if(hero.outfit==='cape-chess'){
   box(body,hero.color,0,2.46,.36,.12,.80,.06);
   for(const s of [-1,1]){box(body,'#1c2e59',s*.23,1.54,0,.44,.72,.50);box(body,'#ffffff',s*.45,1.54,.04,.06,.66,.10);}
   for(const s of [-1,1]){
    const lapel=box(body,'#dcecff',s*.27,2.70,.40,.18,.58,.07);lapel.rotation.z=s*.36;
    box(body,hero.accent,s*.42,2.37,.40,.08,.32,.05);
   }
  }else if(hero.outfit==='cape-star'){
   // Navy sporty tee + white piped shorts + purple drawstring + backpack straps & star pouch
   for(const s of [-1,1]){
    box(body,'#ffffff',s*.36,2.72,.20,.14,.18,.34);
    box(body,'#202854',s*.23,1.72,0,.45,.46,.53);
    box(body,'#ffffff',s*.46,1.72,.02,.05,.40,.46);
    box(body,'#181b2c',s*.31,2.46,.32,.08,.76,.08);
   }
   box(body,'#b49eff',0,1.94,.34,.74,.08,.08);
   strand(body,'#d4c4ff',[[0,1.94,.38],[-.09,1.76,.40]],.025,.014);
   strand(body,'#d4c4ff',[[0,1.94,.38],[.09,1.76,.40]],.025,.014);
   tube(body,'#2a2456',-.49,1.88,.08,.12,.28);
   ball(body,hero.accent,-.49,1.90,.21,.06,{emissive:hero.accent,emissiveIntensity:.65});
  }else{
   // White cropped tee with dark piping + plum shorts + gold/magenta thigh band
   for(const s of [-1,1]){
    const pip=box(body,'#2e2246',s*.18,2.64,.37,.07,.44,.04);pip.rotation.z=s*.36;
    box(body,'#2f224b',s*.23,1.72,0,.45,.46,.53);
   }
   box(body,'#eb3698',0,1.94,.34,.74,.08,.08);
   strand(body,'#eb3698',[[0,1.94,.38],[-.10,1.76,.40]],.026,.014);
   strand(body,'#eb3698',[[0,1.94,.38],[.10,1.76,.40]],.026,.014);
  }
  const capeGroup=new THREE.Group();capeGroup.position.set(0,2.82,-.14);body.add(capeGroup);parts.cape=capeGroup;
  const capeColor=hero.outfit==='cape-star'?'#252968':hero.outfit==='magician'?'#8c1f58':'#273866';
  let cape;
  if(hero.outfit==='cape-chess'){
   const cloth=new THREE.Shape();
   cloth.moveTo(-.52,0);cloth.quadraticCurveTo(0,-.10,.52,0);
   cloth.lineTo(.89,-1.51);cloth.quadraticCurveTo(0,-1.68,-.89,-1.51);cloth.closePath();
   cape=new THREE.Mesh(new THREE.ExtrudeGeometry(cloth,{depth:.055,bevelEnabled:true,bevelSize:.04,bevelThickness:.025,bevelSegments:2,curveSegments:12}),material(capeColor,{roughness:.62,side:THREE.DoubleSide}));
   cape.position.z=-.42;
  }else if(hero.outfit==='cape-star'){
   // Hooded midnight-indigo constellation mantle with violet inner glow & star lines
   const cloth=new THREE.Shape();
   cloth.moveTo(-.56,.02);cloth.quadraticCurveTo(0,-.08,.56,.02);
   cloth.lineTo(.96,-1.44);cloth.quadraticCurveTo(0,-1.64,-.96,-1.44);cloth.closePath();
   cape=new THREE.Mesh(new THREE.ExtrudeGeometry(cloth,{depth:.05,bevelEnabled:true,bevelSize:.035,bevelThickness:.02,bevelSegments:2,curveSegments:12}),material('#232a6b',{roughness:.58,side:THREE.DoubleSide}));
   cape.position.z=-.38;
   ball(capeGroup,'#282e74',0,.14,-.34,.52,.36,.34);
   for(const s of [-1,1]){
    strand(capeGroup,'#b59cff',[[s*.54,.0,-.39],[s*.78,-.65,-.41],[s*.92,-1.42,-.40]],.04,.02,{emissive:'#9b8eff',emissiveIntensity:.35});
   }
   for(const [sx,sy,sz]of [[-.44,-.48,-.44],[.42,-.64,-.44],[0,-.96,-.45],[-.30,-1.18,-.44],[.38,-1.22,-.44]]){
    star(capeGroup,'#ffffff',sx,sy,sz,.095,{emissive:'#b8abff',emissiveIntensity:.6}).rotation.y=Math.PI;
   }
   segment(capeGroup,'#9b8eff',[-.44,-.48,-.44],[0,-.96,-.45],.014,{emissive:'#9b8eff',emissiveIntensity:.5});
   segment(capeGroup,'#9b8eff',[.42,-.64,-.44],[0,-.96,-.45],.014,{emissive:'#9b8eff',emissiveIntensity:.5});
   segment(capeGroup,'#9b8eff',[0,-.96,-.45],[.38,-1.22,-.44],.014,{emissive:'#9b8eff',emissiveIntensity:.5});
  }else{
   // Cropped crimson/magenta hooded magician cloak + layered cream book-page rear coat tails
   cape=new THREE.Mesh(new THREE.CylinderGeometry(.56,.96,1.38,18,1,true,Math.PI*.42,Math.PI*1.16),material(capeColor,{roughness:.56,side:THREE.DoubleSide}));
   cape.position.set(0,-.64,-.04);cape.rotation.y=Math.PI;cape.scale.z=.72;
   ball(capeGroup,'#a82868',0,.12,-.32,.50,.36,.34);
   const hem=new THREE.Mesh(new THREE.CylinderGeometry(.88,1.02,.18,18,1,true,Math.PI*.42,Math.PI*1.16),material(hero.accent,{roughness:.45,metalness:.3,side:THREE.DoubleSide}));
   hem.position.set(0,-1.24,-.04);hem.rotation.y=Math.PI;hem.scale.z=.72;capeGroup.add(hem);
   for(const [px,py,ang]of [[-.46,-1.12,.14],[.46,-1.12,-.14],[-.26,-1.28,.08],[.26,-1.28,-.08]]){
    const page=box(capeGroup,'#fff6e3',px,py,-.54,.36,.52,.04);page.rotation.z=ang;
    box(capeGroup,hero.accent,px,py-.24,-.54,.38,.05,.045,{metalness:.4});
   }
  }
  cape.castShadow=true;capeGroup.add(cape);
  if(hero.outfit==='cape-chess'){
   for(const s of [-1,1]){
    strand(capeGroup,'#8edaf2',[[s*.47,-.10,-.48],[s*.73,-.65,-.49],[s*.83,-1.46,-.48]],.035,.018);
    star(capeGroup,'#ecf7ff',s*.45,-1.22,-.50,.10).rotation.y=Math.PI;
   }
  }
  // Clasp brooch
  if(hero.outfit==='cape-star'||hero.outfit==='magician'){
   star(capeGroup,hero.accent,0,-.02,.48,.13,{emissive:hero.accent,emissiveIntensity:.45});
  }else{
   ball(capeGroup,hero.accent,0,-.02,.48,.11,{metalness:.4});
  }
 }else if(hero.outfit==='detective'){
  // White collared polo under chestnut hooded zip jacket + amber hood lining + detailed leather satchel
  box(body,'#f9f7f0',0,2.46,.24,.78,.86,.24);
  box(body,'#6b4528',0,2.42,-.16,.92,.94,.34);
  for(const s of [-1,1]){
   box(body,'#6b4528',s*.36,2.40,.06,.34,.98,.64);
   box(body,hero.accent,s*.32,2.40,.38,.08,.92,.06);
   box(body,'#3a2a20',s*.24,1.54,0,.44,.74,.52);
   box(body,'#ffffff',s*.47,1.48,.06,.05,.46,.08);
   box(body,hero.accent,s*.47,1.62,-.04,.05,.36,.08);
  }
  ball(body,'#6b4528',0,2.92,-.30,.68,.44,.42);
  ball(body,hero.accent,0,2.92,-.38,.44,.28,.24);
  // Crossbody strap + leather pouch with notebook & amber mini flashlight
  segment(body,'#2f241c',[-.34,2.86,.32],[.44,1.88,.34],.05);
  segment(body,'#2f241c',[-.34,2.86,-.30],[.44,1.88,-.24],.045);
  box(body,'#7e4d26',.46,1.82,.22,.34,.32,.24);
  box(body,hero.accent,.46,1.86,.35,.10,.07,.04,{metalness:.5});
  box(body,'#f8f6ee',.38,2.01,.22,.14,.14,.06).rotation.z=.15;
  tube(body,hero.accent,.56,2.02,.20,.04,.16,{emissive:hero.accent,emissiveIntensity:.3});
 }else if(hero.outfit==='explorer'){
  box(body,'#f4f7ef',0,2.44,.24,.78,.88,.24);
  const sash=box(body,hero.color,0,2.42,.36,.72,.18,.06);sash.rotation.z=-.48;
  // Jacket tied around waist + cargo shorts + backpack with parchment
  box(body,hero.color,0,1.94,0,1.06,.20,.64);
  for(const s of [-1,1])box(body,'#2e4429',s*.23,1.62,0,.46,.54,.54);
  const pack=box(body,'#7b5835',0,2.38,-.44,.72,.82,.38);
  tube(pack,'#efe1bc',.20,.44,0,.11,.46).rotation.z=-.28;
  ball(pack,'#62a646',-.14,.48,0,.18);
  // The bedroll, canteen and trailing jacket knot distinguish the back view.
  tube(body,'#b7cf84',0,2.94,-.58,.25,.78).rotation.z=Math.PI/2;
  for(const s of [-1,1]){
   ring(body,'#456e37',s*.23,2.94,-.58,.11,.025).rotation.z=Math.PI/2;
   strand(body,hero.color,[[s*.32,1.93,-.28],[s*.48,1.68,-.34],[s*.65,1.35,-.28]],.12,.024);
  }
  ball(body,'#7c9875',.56,2.22,-.28,.16,.23,.14);
  tube(body,'#d6c5a0',.56,2.47,-.28,.085,.10);
 }
}

function addAccessories(head,hero,parts){
 const body=parts.body;
 parts.floats=[];

 if(hero.accessory==='basketball'){
  const g=new THREE.Group();g.position.set(-.96,2.14,.64);body.add(g);parts.floats.push({node:g,baseY:2.14,amp:.12,spin:1.1});
  ball(g,'#ef7d22',0,0,0,.42,{roughness:.55,emissive:'#c95410',emissiveIntensity:.18});
  for(const a of [0,Math.PI/2])ring(g,'#5f2e15',0,0,0,.425,.018).rotation.y=a;
  ring(g,'#5f2e15',0,0,0,.425,.018).rotation.x=Math.PI/2;
  const flameRing=ring(g,'#ffb347',0,0,0,.52,.035,{emissive:'#ff7b1c',emissiveIntensity:.65,opacity:.85});
  flameRing.rotation.set(.7,.3,0);
 }else if(hero.accessory==='visor'){
  const lens=new THREE.Mesh(new THREE.CylinderGeometry(.95,.95,.26,22,1,true,-Math.PI*.36,Math.PI*.72),material('#132239',{metalness:.18,roughness:.14,emissive:hero.accent,emissiveIntensity:.05,opacity:.95,side:THREE.DoubleSide}));
  lens.position.set(0,-.04,.14);head.add(lens);
  const brow=new THREE.Mesh(new THREE.CylinderGeometry(.97,.97,.085,22,1,true,-Math.PI*.37,Math.PI*.74),material('#ffffff',{roughness:.38,side:THREE.DoubleSide}));
  brow.position.set(0,.10,.14);head.add(brow);
  box(head,'#ffffff',0,-.12,1.06,.14,.10,.06);
  for(const s of [-1,1]){box(head,'#ffffff',s*.87,-.02,.34,.12,.14,.34);box(head,hero.accent,s*.90,-.02,.30,.05,.07,.24);}
 }else if(hero.accessory==='headphones'){
  const band=new THREE.Mesh(new THREE.TorusGeometry(1.12,.085,10,28,Math.PI),material('#231d2d',{roughness:.4}));
  band.position.set(0,.12,-.10);head.add(band);
  for(const s of [-1,1]){
   ball(head,'#231d2d',s*1.09,-.04,0,.20,.38,.34);
   ring(head,hero.highlight,s*1.21,-.04,0,.23,.042,{emissive:hero.highlight,emissiveIntensity:.68}).rotation.y=Math.PI/2;
   ring(head,hero.accent,s*1.23,-.04,0,.13,.025,{emissive:hero.accent,emissiveIntensity:.65}).rotation.y=Math.PI/2;
  }
 }else if(hero.accessory==='bamboo'){
  segment(body,'#dbb374',[.58,1.28,-.18],[1.14,3.66,-.34],.065);
  segment(body,'#f4e5bd',[.62,1.46,-.19],[1.14,3.66,-.34],.045);
  segment(body,'#ffffff',[1.07,3.38,-.32],[1.16,3.74,-.35],.052);
  segment(body,'#1a2b56',[.54,1.12,-.16],[.63,1.50,-.20],.074);
  box(body,'#2756a8',.63,1.50,-.20,.30,.09,.24,{metalness:.3});
  ring(body,'#46adff',.76,2.04,-.23,.26,.042,{emissive:'#3898ff',emissiveIntensity:.68}).rotation.set(.4,.2,1.1);
 }else if(hero.accessory==='goggles'){
  const strap=new THREE.Mesh(new THREE.TorusGeometry(1.00,.06,8,28),material('#29313d',{roughness:.7}));
  strap.position.set(0,.66,.02);strap.rotation.x=Math.PI/2;strap.scale.y=.88;head.add(strap);
  for(const s of [-1,1]){
   box(head,'#eef7f5',s*.34,.66,.78,.48,.28,.12);
   box(head,'#7ee8c4',s*.34,.66,.85,.36,.19,.05,{emissive:hero.color,emissiveIntensity:.35,opacity:.78});
   ball(head,hero.accent,s*.58,.66,.76,.07,{emissive:hero.accent,emissiveIntensity:.6});
  }
  box(head,'#343d48',0,.66,.78,.20,.10,.10);
 }else if(hero.accessory==='gauntlets'){
  for(const s of [-1,1]){
   const arm=s<0?parts.leftArm:parts.rightArm;
   tube(arm,'#23283d',0,-.82,.04,.22,.22);
   ring(arm,hero.accent,0,-.82,.04,.27,.035,{emissive:hero.accent,emissiveIntensity:.78}).rotation.x=Math.PI/2;
   ring(arm,hero.highlight,0,-.72,.04,.31,.022,{emissive:hero.highlight,emissiveIntensity:.72}).rotation.x=Math.PI/2;
  }
 }else if(hero.accessory==='tablet'){
  const tab=box(body,'#d8a528',-.84,2.14,.62,.58,.80,.08,{metalness:.3});tab.rotation.set(-.18,0,-.15);
  const scr=box(body,'#1b2330',-.84,2.14,.67,.46,.64,.03);scr.rotation.set(-.18,0,-.15);
  const geoGroup=new THREE.Group();geoGroup.position.set(.96,2.80,.56);body.add(geoGroup);
  parts.floats.push({node:geoGroup,baseY:2.80,amp:.14,spin:1.1});
  addMesh(geoGroup,new THREE.BoxGeometry(.30,.30,.30),material(hero.color,{emissive:hero.color,emissiveIntensity:.62,opacity:.72}),-.16,.14,0);
  cone(geoGroup,hero.accent,.18,-.08,0,.18,.34,{emissive:hero.color,emissiveIntensity:.62,opacity:.74});
  ball(geoGroup,'#fff2a6',.04,-.24,.14,.11,{emissive:hero.color,emissiveIntensity:.7,opacity:.85});
 }else if(hero.accessory==='glasses'){
  for(const s of [-1,1]){
   const frame=ring(head,'#d8e2ee',s*.34,-.08,.96,.24,.032,{metalness:.6});frame.scale.y=.72;
   ball(head,hero.accent,s*.34,-.08,.95,.18,.12,.02,{emissive:hero.accent,emissiveIntensity:.25,opacity:.32});
  }
  box(head,'#d8e2ee',0,-.08,.98,.14,.03,.03,{metalness:.6});
  const holo=new THREE.Group();holo.position.set(-.86,2.52,.66);body.add(holo);
  parts.floats.push({node:holo,baseY:2.52,amp:.12,spin:1.0});
  box(holo,hero.accent,0,0,0,.64,.06,.64,{emissive:hero.accent,emissiveIntensity:.65,opacity:.72});
  box(holo,'#ffffff',0,.10,0,.18,.16,.18,{emissive:hero.accent,emissiveIntensity:.7,opacity:.85});
 }else if(hero.accessory==='telescope'){
  const scope=new THREE.Group();scope.position.set(-.86,2.46,.58);scope.rotation.set(-.45,.15,-.1);body.add(scope);
  tube(scope,'#382e78',0,0,0,.16,.76,{metalness:.3});
  tube(scope,'#ffffff',0,.24,0,.19,.24);
  ball(scope,hero.accent,0,.36,0,.15,.06,.15,{emissive:hero.accent,emissiveIntensity:.75});
  ring(scope,'#5448b8',0,-.28,0,.22,.03).rotation.set(.9,.2,0);
 }else if(hero.accessory==='magnifier'){
  segment(body,'#422817',[-.80,1.94,.56],[-.98,2.42,.64],.055);
  const lens=ring(body,hero.accent,-1.02,2.64,.64,.26,.055,{metalness:.5,emissive:hero.accent,emissiveIntensity:.28});
  addMesh(body,new THREE.CircleGeometry(.22,20),material('#fde7b0',{opacity:.58,roughness:.15,side:THREE.DoubleSide}),-1.02,2.64,.64);
  lens.castShadow=true;
 }else if(hero.accessory==='cards'){
  const cards=new THREE.Group();cards.position.set(0,2.50,.68);body.add(cards);
  parts.floats.push({node:cards,baseY:2.50,amp:.10,spin:0});
  for(const [cx,cy,rz]of [[-.88,.14,.22],[.82,.26,-.16],[.98,-.14,-.36]]){
   const card=box(cards,'#fff7e8',cx,cy,0,.30,.42,.04,{emissive:hero.highlight,emissiveIntensity:.42});
   card.rotation.z=rz;
   ring(card,hero.color,0,0,.03,.095,.02,{emissive:hero.highlight,emissiveIntensity:.72});
  }
  ring(cards,hero.highlight,.88,.08,-.04,.30,.022,{emissive:hero.highlight,emissiveIntensity:.72}).rotation.set(.7,.4,0);
  ring(cards,hero.highlight,-.88,.14,-.04,.26,.02,{emissive:hero.highlight,emissiveIntensity:.72}).rotation.set(-.5,.3,0);
 }else if(hero.accessory==='sprout'){
  segment(body,'#467c2c',[-.84,1.98,.54],[-.92,2.64,.56],.045);
  for(const [lx,ly,rz]of [[-.76,2.52,-.7],[ -1.06,2.56,.7],[-.92,2.76,0]]){
   const lf=ball(body,'#74c445',lx,ly,.56,.12,.24,.04);lf.rotation.z=rz;
  }
  const aura=ring(parts.leftArm,hero.accent,0,-.72,.02,.26,.03,{emissive:hero.accent,emissiveIntensity:.75});
  aura.rotation.x=Math.PI/2;
 }
}

export function createCharacter(heroId){
 const hero=typeof heroId==='number'?HEROES[heroId%HEROES.length]:HEROES.find(h=>h.id===heroId)||HEROES[0];
 const root=new THREE.Group();root.name=`hero-${hero.id}`;root.userData.heroId=hero.id;
 const body=new THREE.Group();root.add(body);

 const leftLeg=new THREE.Group(),rightLeg=new THREE.Group();
 for(const [leg,s]of [[leftLeg,-1],[rightLeg,1]]){
  leg.position.set(s*.29,1.72,0);body.add(leg);
  const legSkin=hero.outfit==='hakama'?'#1a2f66':hero.outfit==='street'||hero.outfit==='hoodie'||hero.outfit==='detective'||hero.outfit==='cape-chess'?'#202636':'#f7cfb0';
  addMesh(leg,legLimbGeo,material(legSkin,{roughness:.74}),0,0,0,1,1,1);
  if(hero.outfit==='vest-tech'){
   tube(leg,'#1e232e',0,-.36,0,.225,.70,{roughness:.68});
   box(leg,hero.color,s*.16,-.44,.04,.06,.48,.16);
   tube(leg,'#1d212b',0,-1.20,0,.185,.24,{roughness:.7});
   tube(leg,hero.color,0,-1.10,0,.19,.05,{roughness:.6});
  }else if(hero.outfit==='magician'&&s<0){
   tube(leg,'#9e1f52',0,-.34,0,.225,.12,{roughness:.6});
   box(leg,hero.accent,-.18,-.34,.14,.10,.10,.06,{metalness:.5});
  }
  // Crisp socks
  if(!['hakama','street','hoodie','detective','cape-chess','vest-tech'].includes(hero.outfit)){
   tube(leg,'#ffffff',0,-1.18,0,.185,.28,{roughness:.7});
   tube(leg,hero.color,0,-1.08,0,.19,.055,{roughness:.6});
  }
  if(hero.outfit==='hakama')addZoriSandals(leg);
  else if(hero.outfit==='street')addSneaker(leg,'#262036',hero.highlight);
  else if(hero.outfit==='detective')addSneaker(leg,'#5a3720',hero.accent);
  else addSneaker(leg,hero.color,hero.accent);
 }

 const leftArm=new THREE.Group(),rightArm=new THREE.Group();
 for(const [arm,s]of [[leftArm,-1],[rightArm,1]]){
  arm.position.set(s*.62,2.78,0);arm.rotation.z=s*.15;body.add(arm);
  const bareForearm=['jersey','sport','explorer','maker','vest-tech','cape-star','magician','hakama'].includes(hero.outfit);
  const sleeveColor=hero.outfit==='street'?'#3d1e63':hero.outfit==='hoodie'?'#231f3b':hero.outfit==='hakama'?'#1c326e':hero.outfit==='detective'?'#f6f2e8':hero.outfit==='cape-star'?'#ffffff':hero.outfit==='magician'?'#ffffff':hero.color;
  const armSkin=bareForearm?'#f7cfb0':sleeveColor;
  ball(arm,bareForearm?(['hakama','cape-star','magician'].includes(hero.outfit)?sleeveColor:'#f7cfb0'):sleeveColor,0,-.02,0,.20,.20,.20,{roughness:.68});
  addMesh(arm,armLimbGeo,material(armSkin,{roughness:.68}),0,0,0,1,1,1);
  if(hero.outfit==='hakama'){
   tube(arm,'#1c326e',0,-.22,0,.255,.46,{roughness:.7});
   tube(arm,'#162244',0,-.76,.01,.19,.24,{roughness:.55});
  }else if(hero.outfit==='cape-star'||hero.outfit==='magician'){
   tube(arm,sleeveColor,0,-.18,0,.23,.36,{roughness:.66});
   tube(arm,hero.outfit==='magician'?hero.highlight:hero.color,0,-.34,0,.235,.06);
   if(hero.outfit==='cape-star'&&s<0)tube(arm,'#262858',0,-.74,.02,.18,.14);
  }else if(hero.outfit==='detective'){
   tube(arm,hero.accent,0,-.34,0,.21,.10);
   tube(arm,'#6b4528',0,-.56,0,.19,.36);
   if(s>0)tube(arm,hero.accent,0,-.76,.02,.19,.10,{metalness:.4});
  }else if(hero.outfit==='maker'){
   tube(arm,'#232934',0,-.82,.01,.175,.18);
   tube(arm,hero.accent,0,-.73,.01,.185,.055,{emissive:hero.accent,emissiveIntensity:.5});
  }else if(hero.outfit==='vest-tech'){
   if(s>0)tube(arm,hero.color,0,-.72,0,.185,.12);
   else tube(arm,'#20242f',0,-.82,.01,.175,.18);
  }else if(hero.outfit==='sport'){
   // Bare athletic arms with no bulky wristband
  }else if(['jersey','explorer'].includes(hero.outfit)){
   tube(arm,hero.color,0,-.72,0,.18,.16);
  }else{
   tube(arm,hero.accent,0,-.70,0,.18,.10);
  }
  const handColor=(hero.outfit==='maker'||(hero.outfit==='vest-tech'&&s<0)||(hero.outfit==='magician'))?'#2a2434':'#f8d1b2';
  ball(arm,handColor,0,-.94,.02,.18,.21,.18,{roughness:.76});
 }

 const parts={body,leftLeg,rightLeg,leftArm,rightArm};
 addOutfit(body,hero,parts);

 // Sculpted neck & contoured chibi head
 tube(body,'#f7cda9',0,3.06,0,.19,.34,{roughness:.78});
 const head=new THREE.Group();head.position.set(0,3.86,0);head.scale.setScalar(.90);body.add(head);
 parts.head=head;
 addMesh(head,headGeo,material('#ffdfc2',{roughness:.8,emissive:'#e8ae8a',emissiveIntensity:.18}),0,0,0,1,1,1);
 addFace(head,hero);
 addHair(head,hero,parts);
 addAccessories(head,hero,parts);

 root.userData.parts=parts;
 root.userData.animationPhase=HEROES.indexOf(hero)*.47;
 const glbPromise=loadHeroGlb(hero.id);
 if(glbPromise){
  glbPromise.then(gltf=>{
   if(!gltf?.scene)return;
   const model=cloneSkinned(gltf.scene);
   model.name=`${hero.id}-glb`;
   model.traverse(obj=>{
    if(obj.isMesh||obj.isSkinnedMesh){
     obj.castShadow=true;
     obj.receiveShadow=true;
     obj.frustumCulled=false;
    }
   });
   model.updateMatrixWorld(true);
   const box3=new THREE.Box3().setFromObject(model);
   const size=new THREE.Vector3();
   box3.getSize(size);
   if(size.y>0.01){
    model.scale.multiplyScalar(5.0/size.y);
   }
   model.updateMatrixWorld(true);
   const normBox=new THREE.Box3().setFromObject(model);
   const center=new THREE.Vector3();
   normBox.getCenter(center);
   model.position.x-=center.x;
   model.position.z-=center.z;
   model.position.y-=normBox.min.y;
   root.add(model);
   body.visible=false;

   const clips=gltf.animations||[];
   if(clips.length){
    const mixer=new THREE.AnimationMixer(model);
    const idleClip=clips.find(c=>/idle/i.test(c.name))||clips[0];
    const walkClip=clips.find(c=>/walk|run|move/i.test(c.name))||idleClip;
    const idleAction=mixer.clipAction(idleClip);
    const walkAction=walkClip===idleClip?idleAction:mixer.clipAction(walkClip);
    idleAction.play();
    root.userData.glbAnim={mixer,idleAction,walkAction,active:idleAction,lastTime:null};
   }
  });
 }
 return root;
}

/** time is milliseconds, as in requestAnimationFrame; leaves root placement untouched. */
export function animateCharacter(group,time,moving,reduced=false){
 const glb=group?.userData?.glbAnim;
 if(glb){
  const wantMoving=Boolean(moving&&!reduced);
  const target=wantMoving?glb.walkAction:glb.idleAction;
  if(target&&target!==glb.active){
   if(reduced){
    glb.active?.stop();
    target.reset().setEffectiveWeight(1).play();
   }else{
    glb.active?.fadeOut(0.18);
    target.reset().fadeIn(0.18).play();
   }
   glb.active=target;
  }
  if(reduced){
   glb.idleAction?.setEffectiveWeight(1);
   glb.mixer.update(0);
   glb.lastTime=time;
   return;
  }
  if(glb.lastTime==null)glb.lastTime=time;
  const dt=Math.min(0.1,Math.max(0,(time-glb.lastTime)*0.001));
  glb.lastTime=time;
  if(dt>0)glb.mixer.update(dt);
  return;
 }
 const p=group?.userData?.parts;if(!p)return;
 const phase=group.userData.animationPhase||0,t=time*.0085+phase;
 const swing=moving&&!reduced?Math.sin(t)*.62:0;
 p.leftLeg.rotation.x=swing;
 p.rightLeg.rotation.x=-swing;
 p.leftArm.rotation.x=-swing*.76;
 p.rightArm.rotation.x=swing*.76;
 p.body.position.y=!reduced?(moving?Math.abs(Math.sin(t))*.11:Math.sin(time*.002+phase)*.03):0;
 p.body.rotation.y=moving&&!reduced?Math.sin(t)*.08:0;
 p.head.rotation.z=!moving&&!reduced?Math.sin(time*.0012+phase)*.03:0;
 if(p.ponytail){
  p.ponytail.rotation.x=!reduced?(moving?.14+Math.sin(t*2)*.10:Math.sin(time*.0022+phase)*.03):0;
 }
 if(p.cape){
  p.cape.rotation.x=!reduced?(moving?.20+Math.sin(t*2)*.07:.04+Math.sin(time*.0018+phase)*.025):0;
 }
 if(p.floats){
  for(let i=0;i<p.floats.length;i++){
   const f=p.floats[i];
   f.node.position.y=!reduced?f.baseY+Math.sin(time*.0032+phase+i)*f.amp:f.baseY;
   f.node.rotation.y=!reduced?(time*.0012*f.spin):0;
  }
 }
}
