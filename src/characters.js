import * as THREE from 'three';
import {vessel} from './model-shapes.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

/** Original 3D interpretations of the user's DD2P campus heroes. Face points +Z. */
export const HEROES = [
  {id:'basketball-ace',name:'溪羽',role:'籃球王牌',color:'#f47935',hair:'#713c24',highlight:'#b66c35',eyes:'#a55728',style:'ponytail',outfit:'jersey',accessory:'basketball',gender:'female'},
  {id:'track-sprinter',name:'崁迅',role:'田徑快手',color:'#24a7ce',hair:'#242b39',highlight:'#505a6b',eyes:'#2e8db6',style:'short',outfit:'sport',accessory:'goggles',gender:'male'},
  {id:'street-dancer',name:'桃樂',role:'街舞高手',color:'#ce4a92',hair:'#3b233b',highlight:'#9e3a78',eyes:'#aa3e83',style:'doublebun',outfit:'jacket',accessory:'headphones',gender:'female'},
  {id:'kendo-captain',name:'嵙辰',role:'劍道社長',color:'#284ca0',hair:'#172740',highlight:'#3c5286',eyes:'#315d9f',style:'topknot',outfit:'hakama',accessory:'bamboo',gender:'male'},
  {id:'science-maker',name:'溪棠',role:'科學發明家',color:'#52bcb1',hair:'#72aea8',highlight:'#a6d9cb',eyes:'#338b80',style:'bob',outfit:'lab',accessory:'goggles',gender:'female'},
  {id:'code-maker',name:'崁宇',role:'程式發明家',color:'#8360d8',hair:'#292035',highlight:'#7651b2',eyes:'#7357c7',style:'swept',outfit:'hoodie',accessory:'wrist',gender:'male'},
  {id:'math-strategist',name:'桃弦',role:'策略夥伴',color:'#e2b439',hair:'#4c342c',highlight:'#9a6848',eyes:'#a47b2c',style:'short',outfit:'jacket',accessory:'tablet',gender:'male'},
  {id:'chess-tactician',name:'溪策',role:'棋局軍師',color:'#65a9dd',hair:'#6b7c9e',highlight:'#bdc8df',eyes:'#4688c0',style:'swept',outfit:'cape',accessory:'glasses',gender:'male'},
  {id:'astronomy-observer',name:'崁星',role:'天文觀測員',color:'#6356bc',hair:'#242854',highlight:'#6668ab',eyes:'#6254b0',style:'twintails',outfit:'cape',accessory:'stars',gender:'female'},
  {id:'puzzle-detective',name:'大川',role:'解謎偵探',color:'#bb8856',hair:'#673f2d',highlight:'#ad764e',eyes:'#8b6139',style:'short',outfit:'coat',accessory:'magnifier',gender:'male'},
  {id:'language-magician',name:'桃語',role:'語言魔術師',color:'#d96c9f',hair:'#9d436d',highlight:'#e78bb4',eyes:'#b14e89',style:'long',outfit:'cape',accessory:'book',gender:'female'},
  {id:'nature-researcher',name:'嵙森',role:'自然研究員',color:'#64a84f',hair:'#4e3b2d',highlight:'#8c7044',eyes:'#648e36',style:'short',outfit:'vest',accessory:'leaves',gender:'female'},
].map(hero=>({...hero,portrait:`portraits/${hero.id}.webp`}));

const materialCache=new Map();
function material(color,metalness=0){
 const key=`${color}|${metalness}`;
 if(!materialCache.has(key))materialCache.set(key,new THREE.MeshStandardMaterial({color,roughness:metalness?.35:.72,metalness}));
 return materialCache.get(key);
}
const rounded=new RoundedBoxGeometry(1,1,1,3,.15);
const sphere=new THREE.SphereGeometry(1,24,18);
const cylinder=new THREE.CylinderGeometry(1,1,1,20);
const cone=new THREE.ConeGeometry(1,1,18);
const uniformTorso=vessel(.65,1.28,'barrel');
function object(group,geometry,color,x,y,z,sx=1,sy=1,sz=1){
 const mesh=new THREE.Mesh(geometry,material(color));mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;
}
const ball=(g,c,x,y,z,rx,ry=rx,rz=rx)=>object(g,sphere,c,x,y,z,rx,ry,rz);
const box=(g,c,x,y,z,w,h,d)=>object(g,rounded,c,x,y,z,w,h,d);
const tube=(g,c,x,y,z,r,h)=>object(g,cylinder,c,x,y,z,r,h,r);
function ring(g,c,x,y,z,r,t=.05){const m=new THREE.Mesh(new THREE.TorusGeometry(r,t,8,24),material(c));m.position.set(x,y,z);m.castShadow=true;g.add(m);return m;}
function segment(g,c,a,b,r){const delta=new THREE.Vector3().subVectors(b,a);const m=tube(g,c,...new THREE.Vector3().addVectors(a,b).multiplyScalar(.5),r,delta.length());m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());return m;}
function star(group,c,x,y,z,r=.2){
 const shape=new THREE.Shape();for(let i=0;i<10;i++){const a=Math.PI/2+i*Math.PI/5,rad=i%2?r*.44:r;i?shape.lineTo(Math.cos(a)*rad,Math.sin(a)*rad):shape.moveTo(Math.cos(a)*rad,Math.sin(a)*rad);}shape.closePath();
 const mesh=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.045,bevelEnabled:false}),material(c));mesh.position.set(x,y,z);group.add(mesh);return mesh;
}
const V=(x,y,z)=>new THREE.Vector3(x,y,z);

const faceTextures=new Map();
function faceTexture(hero){
 if(typeof document==='undefined')return null;
 const key=hero.id;if(faceTextures.has(key))return faceTextures.get(key);
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;const ctx=canvas.getContext('2d');
 // Only facial ink is drawn here: skull, nose, ears and hair remain actual 3D geometry.
 const eye=(x)=>{
  const female=hero.gender==='female';ctx.save();ctx.translate(x,245);
  ctx.fillStyle='#fff9f1';ctx.beginPath();ctx.ellipse(0,0,58,76,0,0,Math.PI*2);ctx.fill();
  const grad=ctx.createLinearGradient(0,-58,0,65);grad.addColorStop(0,'#18213a');grad.addColorStop(.45,hero.eyes);grad.addColorStop(1,'#e9cfa0');ctx.fillStyle=grad;ctx.beginPath();ctx.ellipse(0,6,38,65,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#142136';ctx.beginPath();ctx.ellipse(0,0,18,43,0,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#272537';ctx.lineWidth=female?12:10;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-56,-5);ctx.bezierCurveTo(-48,-84,42,-81,56,-2);ctx.stroke();
  if(female){ctx.lineWidth=8;for(const[a,b]of [[-52,-28],[-45,-48],[45,-48]]){ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(a+(a<0?-16:15),b-15);ctx.stroke();}}
  ctx.fillStyle='white';ctx.beginPath();ctx.ellipse(-12,-24,15,21,-.3,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(18,26,7,0,Math.PI*2);ctx.fill();
  ctx.restore();
 };
 for(const x of [143,369]){const grd=ctx.createRadialGradient(x,345,1,x,345,53);grd.addColorStop(0,'#ef9b8b80');grd.addColorStop(1,'#ef9b8b00');ctx.fillStyle=grd;ctx.fillRect(x-55,290,110,110);}
 eye(148);eye(364);
 ctx.strokeStyle=hero.hair;ctx.lineWidth=13;ctx.lineCap='round';
 for(const x of [148,364]){ctx.beginPath();ctx.moveTo(x-42,125);ctx.quadraticCurveTo(x,105,x+39,122);ctx.stroke();}
 ctx.strokeStyle='#a95f5d';ctx.lineWidth=9;ctx.beginPath();ctx.moveTo(219,370);ctx.quadraticCurveTo(256,405,293,370);ctx.stroke();
 ctx.fillStyle='#fff0da';ctx.beginPath();ctx.ellipse(256,320,7,3,0,0,Math.PI*2);ctx.fill();
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;faceTextures.set(key,texture);return texture;
}
function addFace(head,hero){
 const texture=faceTexture(hero);
 if(texture){
  // A curved transparent face decal follows the front of the ellipsoid.
  const geometry=new THREE.PlaneGeometry(1.63,1.59,20,20);const p=geometry.attributes.position;
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i);p.setZ(i,.88*Math.sqrt(Math.max(.05,1-(x/1.04)**2-(y/1.17)**2))+.018);}geometry.computeVertexNormals();
  const decal=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false,side:THREE.FrontSide}));decal.position.y=-.10;head.add(decal);
 }else{
  for(const x of [-.35,.35]){ball(head,'#fff8ed',x,-.07,.84,.22,.3,.045);ball(head,hero.eyes,x,-.08,.89,.12,.22,.04);ball(head,'#fff',x-.035,.01,.94,.035);}
 }
 ball(head,'#f4bf9e',0,-.37,.9,.09,.10,.1);
 for(const s of [-1,1]){ball(head,'#f8cfaf',s*1.01,-.12,0,.20,.30,.19);ball(head,'#eab397',s*1.08,-.10,.10,.09,.15,.04);}
}
function addHair(head,hero){
 const cap=new THREE.Mesh(new THREE.SphereGeometry(1,28,16,0,Math.PI*2,0,1.64),material(hero.hair));cap.scale.set(1.075,1.13,.96);cap.position.y=.13;head.add(cap);cap.castShadow=true;
 const rear=ball(head,hero.hair,0,.13,-.34,1.04,1.01,.73);
 // Distinct tapered, overlapping bangs establish a clear hairstyle silhouette.
 const bangs=hero.style==='swept'?5:7;
 for(let i=0;i<bangs;i++){
  const x=(i-(bangs-1)/2)*.25,side=i-(bangs-1)/2;
  const lock=ball(head,i%3===1?hero.highlight:hero.hair,x,.57-Math.abs(side)*.055,.69,.24,.46,.25);
  lock.rotation.z=hero.style==='swept'?-.6:.17*side;
  const tip=object(head,cone,hero.hair,x+(hero.style==='swept'?.18:0),.19-Math.abs(side)*.035,.79,.18,.44,.17);tip.rotation.z=Math.PI+(hero.style==='swept'?-.5:.12*side);
 }
 for(const s of [-1,1]){const lock=ball(head,hero.hair,s*.90,.04,.26,.19,.61,.30);lock.rotation.z=s*.12;}
 if(['bob','long','twintails'].includes(hero.style))for(let i=0;i<7;i++){
  const a=Math.PI*.94+i*Math.PI*.18;const long=hero.style==='long'?1.5:.73;
  const lock=ball(head,i%3===0?hero.highlight:hero.hair,Math.cos(a)*.88,-.56,Math.sin(a)*.65-.12,.24,long,.28);lock.rotation.z=Math.cos(a)*-.13;
 }
 if(hero.style==='ponytail'){
  ball(head,hero.color,.62,.94,-.55,.26);
  const pony=ball(head,hero.hair,.87,.54,-1,.47,.97,.48);pony.rotation.z=-.36;
  for(let i=0;i<3;i++){const p=ball(head,i===1?hero.highlight:hero.hair,.87+i*.16,-.2-i*.25,-1.02,.28,.65,.3);p.rotation.z=-.3;}
 }
 if(hero.style==='twintails')for(const s of [-1,1]){
  ball(head,hero.color,s*.99,.2,-.2,.25);const tail=ball(head,hero.hair,s*1.23,-.55,-.35,.37,1.1,.4);tail.rotation.z=s*.2;
  ball(head,hero.highlight,s*1.35,-1.03,-.2,.18,.55,.2);
 }
 if(hero.style==='doublebun')for(const s of [-1,1]){ball(head,hero.hair,s*.88,.9,-.12,.43);ring(head,hero.color,s*.9,.9,.23,.27,.045);}
 if(hero.style==='topknot'){ball(head,hero.hair,.22,1.02,-.35,.39,.45,.36);ring(head,hero.color,.23,1,-.05,.2,.04);}
 if(hero.style==='short')for(let i=0;i<4;i++){const m=ball(head,hero.hair,-.5+i*.3,.92,-.16,.25,.4,.27);m.rotation.z=-.3;}
}

function addUniform(body,hero,parts){
 const dark=['jacket','hoodie','hakama'].includes(hero.outfit)?'#243049':hero.color;
 object(body,uniformTorso,dark,0,1.79,0,1,1,.56);
 box(body,hero.color,0,2.51,.36,.93,.91,.08);
 // Collar, white shirt trim, seam and embroidered school star.
 for(const s of [-1,1]){const collar=box(body,'#fff4df',s*.20,3.02,.33,.36,.27,.10);collar.rotation.z=s*.40;}
 box(body,'#f8efd9',0,2.4,.417,.065,1.05,.025);star(body,'#fff4cb',-.32,2.74,.423,.12);
 box(body,'#313443',0,1.88,0,1.16,.18,.73);box(body,'#efd17b',0,1.89,.41,.23,.16,.08);
 if(hero.outfit==='jersey'){
  // Basketball uniform: sporty shorts with side stripes, no real team insignia.
  for(const s of [-1,1]){box(body,hero.color,s*.32,1.72,.01,.56,.55,.64);box(body,'#fff7df',s*.57,1.72,.035,.07,.50,.59);}
  box(body,'#fff7df',0,2.39,.43,.14,.35,.035);
 }
 if(hero.outfit==='sport')for(const s of [-1,1]){box(body,'#d3f5f3',s*.49,2.45,.36,.10,.92,.04);box(body,hero.color,s*.31,1.72,.01,.57,.55,.6);}
 if(hero.outfit==='hakama'){
  const skirt=object(body,new THREE.CylinderGeometry(.60,.83,1.07,10),hero.color,0,1.44,0,1,1,.69);
  for(let i=-2;i<=2;i++)box(body,'#1e3872',i*.22,1.45,.51,.055,.97,.07);
  for(const s of [-1,1]){const lapel=box(body,'#e8e9ed',s*.24,2.73,.40,.12,.79,.07);lapel.rotation.z=s*.55;}
 }
 if(hero.outfit==='lab'){
  for(const s of [-1,1])box(body,'#f0f7eb',s*.47,2.36,.32,.32,1.15,.2);
  box(body,hero.color,.39,2.11,.49,.27,.26,.04);box(body,'#b7d9d3',-.38,2.11,.49,.27,.26,.04);
 }
 if(['cape','coat'].includes(hero.outfit)){
  const cape=new THREE.Mesh(new THREE.CylinderGeometry(.63,.95,1.7,16,1,true,Math.PI*.35,Math.PI*1.3),material(hero.outfit==='coat'?'#9a704c':hero.color));cape.position.set(0,2.34,-.15);cape.rotation.y=Math.PI;cape.scale.z=.8;cape.material.side=THREE.DoubleSide;body.add(cape);cape.castShadow=true;
  if(hero.outfit==='coat')for(const s of [-1,1]){box(body,'#eed5ab',s*.44,2.52,.42,.36,1.20,.1);for(let j=0;j<3;j++)ball(body,'#6d5c47',s*.25,2.75-j*.24,.50,.035);}
 }
 if(hero.outfit==='hoodie'){
  const hood=ball(body,hero.color,0,3.0,-.32,.75,.56,.50);box(body,'#283345',0,2.16,.42,.67,.27,.10);
  for(const s of [-1,1])tube(body,'#e4e1ff',s*.15,2.77,.48,.025,.47);
 }
 if(hero.outfit==='vest'){
  for(const s of [-1,1]){box(body,'#e3d6a5',s*.36,2.45,.41,.37,1.03,.12);box(body,'#5a8d46',s*.36,2.21,.5,.27,.23,.08);}
 }
}
function addAccessories(root,head,hero,parts){
 const body=parts.body,right=parts.rightArm;
 if(hero.accessory==='basketball'){
  const ballGroup=new THREE.Group();ballGroup.position.set(-.95,2.07,.65);body.add(ballGroup);ball(ballGroup,'#e98732',0,0,0,.43);
  for(const a of [0,Math.PI/2]){const seam=ring(ballGroup,'#72452e',0,0,0,.435,.018);seam.rotation.y=a;}
  const seam=ring(ballGroup,'#72452e',0,0,0,.435,.018);seam.rotation.x=Math.PI/2;
 }
 if(hero.accessory==='goggles'){
  for(const s of [-1,1]){box(head,'#f1dfb4',s*.35,.69,.84,.56,.30,.12);box(head,'#64bbd3',s*.35,.69,.92,.42,.20,.05);}
  box(head,'#b5c9c2',0,.69,.83,.16,.10,.12);
 }
 if(hero.accessory==='headphones'){
  const band=new THREE.Mesh(new THREE.TorusGeometry(1.14,.09,8,28,Math.PI),material('#d4b6d6'));band.position.set(0,.12,-.15);head.add(band);
  for(const s of [-1,1]){ball(head,'#323347',s*1.09,.0,0,.18,.39,.34);ball(head,hero.color,s*1.24,0,.02,.09,.25,.24);}
 }
 if(hero.accessory==='bamboo'){
  segment(body,'#cda674',V(.65,1.2,-.34),V(1.15,3.6,-.35),.08);segment(body,'#efe1b8',V(.68,1.35,-.34),V(1.15,3.6,-.35),.05);box(body,'#384766',.67,1.32,-.36,.35,.10,.25);
 }
 if(hero.accessory==='wrist')for(const s of [-1,1]){box(s<0?parts.leftArm:parts.rightArm,'#6be5ed',0,-.93,.18,.36,.22,.10);}
 if(hero.accessory==='tablet'){
  const tablet=box(body,'#3c4456',-.94,2.05,.64,.70,.95,.10);tablet.rotation.z=-.15;const screen=box(body,'#b5e4df',-.94,2.05,.71,.55,.76,.025);screen.rotation.z=-.15;
  for(let i=0;i<3;i++)box(body,'#529ab0',-.96,2.2-i*.15,.735,.35,.035,.01);
 }
 if(hero.accessory==='glasses'){
  for(const s of [-1,1]){const frame=ring(head,'#c9d3d5',s*.36,-.10,.99,.28,.035);frame.scale.y=.8;}
  box(head,'#c9d3d5',0,-.10,1.02,.15,.035,.03);
 }
 if(hero.accessory==='stars'){
  for(const [x,y]of [[-.40,2.54],[.34,2.20],[.10,2.85]])star(body,'#f5dd8b',x,y,.43,.13);
  star(head,'#f5dd8b',-.78,.62,.75,.25);
 }
 if(hero.accessory==='magnifier'){
  segment(body,'#755a3b',V(-.85,1.85,.61),V(-1.02,2.36,.65),.06);const lens=ring(body,'#efcf82',-1.10,2.60,.65,.29,.06);
  const glass=new THREE.Mesh(new THREE.CircleGeometry(.24,24),new THREE.MeshStandardMaterial({color:'#bfe5e9',transparent:true,opacity:.6,roughness:.2}));glass.position.copy(lens.position);body.add(glass);
 }
 if(hero.accessory==='book'){
  const book=box(body,'#8c467c',-.92,2.12,.63,.60,.83,.2);book.rotation.z=-.18;box(body,'#fff0cb',-.91,2.12,.76,.48,.69,.05);star(body,'#c9946d',-.93,2.15,.8,.16);
 }
 if(hero.accessory==='leaves'){
  box(body,'#796047',.68,1.97,.18,.43,.48,.30);
  for(const s of [-1,1]){const leaf=ball(head,'#77a85c',s*.18,.88,.65,.14,.36,.05);leaf.rotation.z=s*.65;}
  box(body,'#a6c66f',-.30,2.76,.49,.22,.22,.05);
 }
}

export function createCharacter(heroId){
 const hero=typeof heroId==='number'?HEROES[heroId%HEROES.length]:HEROES.find(h=>h.id===heroId)||HEROES[0];
 const root=new THREE.Group();root.name=`hero-${hero.id}`;root.userData.heroId=hero.id;
 const body=new THREE.Group();root.add(body);
 const leftLeg=new THREE.Group(),rightLeg=new THREE.Group();
 for(const [leg,s]of [[leftLeg,-1],[rightLeg,1]]){
  leg.position.set(s*.34,1.71,0);body.add(leg);
  const pants=['jersey','sport'].includes(hero.outfit)?'#f4c8a6':hero.outfit==='hakama'?'#243d74':'#293345';
  box(leg,pants,0,-.48,0,.43,.90,.43);ball(leg,pants,0,-.9,0,.22,.20,.21);box(leg,pants,0,-1.1,0,.34,.49,.36);
  box(leg,'#f2f3ed',0,-1.45,.13,.51,.34,.83);box(leg,hero.color,0,-1.42,.23,.48,.19,.64);box(leg,'#d6d9cf',0,-1.60,.16,.54,.12,.88);
  for(let i=0;i<3;i++)box(leg,'#fff9e9',0,-1.32,.27-i*.10,.27,.035,.035);
 }
 const leftArm=new THREE.Group(),rightArm=new THREE.Group();
 for(const [arm,s]of [[leftArm,-1],[rightArm,1]]){
  arm.position.set(s*.70,2.91,0);arm.rotation.z=s*.13;body.add(arm);
  const sleeved=!['jersey','sport'].includes(hero.outfit);ball(arm,sleeved?hero.color:'#f7ccaa',0,-.22,0,.25,.39,.25);
  box(arm,sleeved?hero.color:'#f7ccaa',0,-.62,0,.32,.57,.34);ball(arm,'#f8ceac',0,-1.02,.03,.22,.28,.22);
  if(['jersey','sport','jacket'].includes(hero.outfit))tube(arm,hero.color,0,-.88,.02,.20,.16);
 }
 const parts={body,leftLeg,rightLeg,leftArm,rightArm};addUniform(body,hero,parts);
 tube(body,'#f7cba9',0,3.16,0,.22,.36);
 const head=new THREE.Group();head.position.set(0,4.02,0);body.add(head);
 const skull=ball(head,'#f9d4b4',0,0,0,1.02,1.13,.86);
 // A little warm fill keeps the face readable under layered hair in chase view.
 skull.material=new THREE.MeshStandardMaterial({color:'#ffdfbf',roughness:.83,emissive:'#e9b28e',emissiveIntensity:.2});
 addFace(head,hero);addHair(head,hero);addAccessories(root,head,hero,parts);
 parts.head=head;root.userData.parts=parts;
 // Identity badge visible from behind in third-person play.
 box(body,'#fff1c7',0,2.63,-.42,.52,.47,.06);star(body,hero.color,0,2.64,-.463,.15).rotation.y=Math.PI;
 root.userData.animationPhase=HEROES.indexOf(hero)*.47;
 return root;
}

/** time is milliseconds, as in requestAnimationFrame; leaves root placement untouched. */
export function animateCharacter(group,time,moving,reduced=false){
 const p=group?.userData?.parts;if(!p)return;
 const phase=group.userData.animationPhase||0,t=time*.008+phase;
 const swing=moving&&!reduced?Math.sin(t)*.57:0;
 p.leftLeg.rotation.x=swing;p.rightLeg.rotation.x=-swing;
 p.leftArm.rotation.x=-swing*.72;p.rightArm.rotation.x=swing*.72;
 p.body.position.y=!reduced?(moving?Math.abs(Math.sin(t))*.09:Math.sin(time*.0018+phase)*.025):0;
 p.head.rotation.z=!moving&&!reduced?Math.sin(time*.001+phase)*.025:0;
}
