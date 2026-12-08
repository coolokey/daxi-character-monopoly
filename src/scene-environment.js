import * as T from 'three';
import {curvedTube,organicCrown} from './model-shapes.js';
import {CAMPUS_LANDMARKS,ROUTE_EDGES} from './data.js';
import {addCampusFlowers} from './campus-flowers.js';

export function createLawnTexture(){
 if(typeof document==='undefined')return null;
 const c=document.createElement('canvas');c.width=512;c.height=512;const ctx=c.getContext('2d');
 ctx.fillStyle='#4bc887';ctx.fillRect(0,0,512,512);
 // Diagonal sunlit meadow mowing bands
 ctx.fillStyle='rgba(255,248,200,0.08)';
 for(let i=-512;i<1024;i+=64){
  ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i+32,0);ctx.lineTo(i-224,512);ctx.lineTo(i-256,512);ctx.closePath();ctx.fill();
 }
 // Soft clover & tiny daisy speckles (deterministic LCG)
 let seed=1337;
 const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<420;i++){
  const x=rnd()*512,y=rnd()*512,r=1.5+rnd()*3.5;
  ctx.fillStyle=i%5===0?'rgba(255,249,212,0.45)':i%3===0?'rgba(56,166,112,0.22)':'rgba(130,226,158,0.25)';
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
 }
 const tex=new T.CanvasTexture(c);
 tex.colorSpace=T.SRGBColorSpace;
 tex.wrapS=T.RepeatWrapping;tex.wrapT=T.RepeatWrapping;
 tex.repeat.set(24,18);
 return tex;
}

function createSkyTexture(){
 if(typeof document==='undefined')return null;
 const c=document.createElement('canvas');c.width=64;c.height=512;const ctx=c.getContext('2d');
 const g=ctx.createLinearGradient(0,0,0,512);
 g.addColorStop(0,'#3ca8dc');
 g.addColorStop(.42,'#82d7f0');
 g.addColorStop(.68,'#d7f4f4');
 g.addColorStop(.82,'#fff3d2');
 g.addColorStop(1,'#bce7dd');
 ctx.fillStyle=g;ctx.fillRect(0,0,64,512);
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;
}

function createPlazaTexture(){
 if(typeof document==='undefined')return null;
 const c=document.createElement('canvas');c.width=512;c.height=512;const ctx=c.getContext('2d');
 ctx.fillStyle='#f6ebd0';ctx.fillRect(0,0,512,512);
 ctx.strokeStyle='#e2cfab';ctx.lineWidth=4;
 for(const r of [64,120,176,232]){ctx.beginPath();ctx.arc(256,256,r,0,Math.PI*2);ctx.stroke();}
 for(let i=0;i<16;i++){
  const a=i/16*Math.PI*2;
  ctx.beginPath();ctx.moveTo(256+Math.cos(a)*64,256+Math.sin(a)*64);ctx.lineTo(256+Math.cos(a)*248,256+Math.sin(a)*248);ctx.stroke();
 }
 ctx.fillStyle='rgba(255,214,128,0.35)';ctx.beginPath();ctx.arc(256,256,56,0,Math.PI*2);ctx.fill();
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;
}

function pointToSegmentDist(px,pz,a,b){
 const dx=b.x-a.x,dz=b.z-a.z,len2=dx*dx+dz*dz||1;
 const t=Math.max(0,Math.min(1,((px-a.x)*dx+(pz-a.z)*dz)/len2));
 return Math.hypot(px-(a.x+t*dx),pz-(a.z+t*dz));
}

export function addCampusEnvironment(scene,world,{ROUTE,PARCEL_BOUNDS,STADIUM,S,sceneryPlacements=[]}){
 const env=new T.Group(),disposables=[];
 env.name='campus-environment';
 scene.add(env);

 const trackGeo=g=>{disposables.push(g);return g;};
 const trackMat=m=>{disposables.push(m);return m;};

 // 1. Painted Sky Dome
 const skyTex=createSkyTexture();if(skyTex)disposables.push(skyTex);
 const sky=new T.Mesh(
  trackGeo(new T.SphereGeometry(950,28,16)),
  trackMat(new T.MeshBasicMaterial({map:skyTex,color:skyTex?'#ffffff':'#9be2f2',side:T.BackSide,fog:false,depthWrite:false}))
 );
 sky.position.set(-25*S,-40,8*S);
 env.add(sky);

 // 2. Rolling Daxi Foothills around perimeter horizon
 for(const [radius,height,color,amp,seedOffset]of [[450,56,'#59aa8f',16,0],[535,84,'#78beb9',22,1.9]]){
  const hillGeo=trackGeo(new T.CylinderGeometry(radius,radius+48,height,64,1,true));
  const p=hillGeo.attributes.position;
  for(let i=0;i<p.count;i++){
   if(p.getY(i)>0){
    const ang=Math.atan2(p.getZ(i),p.getX(i));
    const ridge=Math.sin(ang*5+seedOffset)*amp+Math.cos(ang*9-seedOffset)*amp*.45;
    p.setY(i,p.getY(i)+ridge);
   }
  }
  hillGeo.computeVertexNormals();
  const hill=new T.Mesh(hillGeo,trackMat(new T.MeshStandardMaterial({color,roughness:.95,side:T.DoubleSide})));
  hill.position.set(-25*S,height*.36-10,8*S);
  env.add(hill);
 }

 // 3. Fluffy 3D Clouds & Drifting Carnival Hot-Air Balloons
 const cloudGeo=trackGeo(new T.SphereGeometry(1,14,10));
 const cloudMat=trackMat(new T.MeshStandardMaterial({color:'#fffdf6',roughness:.92,emissive:'#fff4df',emissiveIntensity:.14}));
 const clouds=[],balloons=[];
 for(let i=0;i<14;i++){
  const ang=i/14*Math.PI*2+.2,r=290+(i%3)*75;
  const g=new T.Group();
  g.position.set(-25*S+Math.cos(ang)*r,82+(i%4)*14,8*S+Math.sin(ang)*r);
  for(const [ox,oy,oz,sx,sy,sz]of [[0,0,0,14,7,9],[-11,-1.5,1,9,5.5,7],[12,-1,-1,10,6,7],[3,4,0,8.5,5.5,7]]){
   const m=new T.Mesh(cloudGeo,cloudMat);m.position.set(ox,oy,oz);m.scale.set(sx,sy,sz);g.add(m);
  }
  env.add(g);clouds.push({node:g,ang,r,baseY:g.position.y,speed:.008+(i%3)*.003});
 }

 const balloonPalette=['#f25c6e','#ffb932','#29b8b0','#8b6de3','#ff8c52','#58b9f2'];
 const envGeo=trackGeo(new T.SphereGeometry(4.2,18,14));
 const basketGeo=trackGeo(new T.BoxGeometry(2.4,1.8,2.4));
 const basketMat=trackMat(new T.MeshStandardMaterial({color:'#b58450',roughness:.85}));
 for(let i=0;i<6;i++){
  const ang=i/6*Math.PI*2+.45,r=240+(i%2)*45;
  const b=new T.Group();
  b.position.set(-25*S+Math.cos(ang)*r,60+(i%3)*12,8*S+Math.sin(ang)*r);
  const envMesh=new T.Mesh(envGeo,trackMat(new T.MeshStandardMaterial({color:balloonPalette[i],roughness:.55,emissive:balloonPalette[i],emissiveIntensity:.12})));
  envMesh.scale.set(1,1.25,1);envMesh.position.y=4.5;b.add(envMesh);
  const basket=new T.Mesh(basketGeo,basketMat);basket.position.y=-2.2;b.add(basket);
  env.add(b);balloons.push({node:b,ang,r,baseY:b.position.y,phase:i*1.1});
 }

 // 4. Sunlit Cobblestone Welcome Plaza around ROUTE[0]
 const worldNodes=[];
 const plazaTex=createPlazaTexture();if(plazaTex)disposables.push(plazaTex);
 const plazaMat=trackMat(new T.MeshStandardMaterial({map:plazaTex,color:plazaTex?'#ffffff':'#f6ebd0',roughness:.9}));
 const plaza=new T.Mesh(trackGeo(new T.CircleGeometry(30,40)),plazaMat);
 plaza.rotation.x=-Math.PI/2;plaza.position.set(ROUTE[0].x,.86,ROUTE[0].z);plaza.receiveShadow=true;
 world.add(plaza);worldNodes.push(plaza);

 // 5. Gate Bunting Pennants over the south entrance arch
 const pennantGeo=trackGeo(new T.ConeGeometry(.95,1.85,3));
 const pennantMats=['#f25c6e','#ffb932','#29b8b0','#fff7df'].map(c=>trackMat(new T.MeshStandardMaterial({color:c,roughness:.6})));
 const gateX=ROUTE[0].x,gateZ=151*S;
 const gateBunting=new T.Group();world.add(gateBunting);worldNodes.push(gateBunting);
 for(let i=-6;i<=6;i++){
  const u=i/6,px=gateX+u*12*S,py=14.6-u*u*3.2;
  const m=new T.Mesh(pennantGeo,pennantMats[Math.abs(i)%pennantMats.length]);
  m.position.set(px,py,gateZ);m.rotation.z=Math.PI;m.castShadow=true;
  gateBunting.add(m);
 }

 // 6. Deterministic Clearance Checker for Street Lamps, Trees & Flowering Shrubs
 const roadSegs=ROUTE_EDGES.map(([ia,ib])=>({a:ROUTE[ia],b:ROUTE[ib]}));
 const reservedBoxes=[
  {x:-65*S,z:145*S,hw:182*S,hd:12*S},
  {x:88*S,z:20*S,hw:12*S,hd:138*S},
  {x:CAMPUS_LANDMARKS.basketball.x,z:CAMPUS_LANDMARKS.basketball.z-3,hw:CAMPUS_LANDMARKS.basketball.width/2+3,hd:CAMPUS_LANDMARKS.basketball.depth/2+8},
  {x:CAMPUS_LANDMARKS.pavilion.x,z:CAMPUS_LANDMARKS.pavilion.z,hw:CAMPUS_LANDMARKS.pavilion.width/2+3,hd:CAMPUS_LANDMARKS.pavilion.depth/2+3},
  {x:CAMPUS_LANDMARKS.volleyball.x,z:CAMPUS_LANDMARKS.volleyball.z,hw:CAMPUS_LANDMARKS.volleyball.width/2+3,hd:CAMPUS_LANDMARKS.volleyball.depth/2+3},
  {x:CAMPUS_LANDMARKS.platform.x+4,z:CAMPUS_LANDMARKS.platform.z,hw:CAMPUS_LANDMARKS.platform.width/2+8,hd:CAMPUS_LANDMARKS.platform.depth/2+3},
  {x:CAMPUS_LANDMARKS.guardhouse.x,z:CAMPUS_LANDMARKS.guardhouse.z,hw:CAMPUS_LANDMARKS.guardhouse.width/2+3,hd:CAMPUS_LANDMARKS.guardhouse.depth/2+3},
  {x:CAMPUS_LANDMARKS.scooterPark.x,z:CAMPUS_LANDMARKS.scooterPark.z,hw:CAMPUS_LANDMARKS.scooterPark.width/2+3,hd:CAMPUS_LANDMARKS.scooterPark.depth/2+3},
  {x:CAMPUS_LANDMARKS.bikePark.x,z:CAMPUS_LANDMARKS.bikePark.z+4,hw:CAMPUS_LANDMARKS.bikePark.width/2+3,hd:CAMPUS_LANDMARKS.bikePark.depth/2+8},
  {x:CAMPUS_LANDMARKS.eastParking.x,z:CAMPUS_LANDMARKS.eastParking.z,hw:CAMPUS_LANDMARKS.eastParking.width/2+3,hd:CAMPUS_LANDMARKS.eastParking.depth/2+3},
  {x:CAMPUS_LANDMARKS.frontParking.x,z:CAMPUS_LANDMARKS.frontParking.z,hw:CAMPUS_LANDMARKS.frontParking.width/2+3,hd:CAMPUS_LANDMARKS.frontParking.depth/2+3},
  {x:CAMPUS_LANDMARKS.statuePlaza.x,z:CAMPUS_LANDMARKS.statuePlaza.z,hw:CAMPUS_LANDMARKS.statuePlaza.width/2+3,hd:CAMPUS_LANDMARKS.statuePlaza.depth/2+3},
  {x:ROUTE[0].x,z:ROUTE[0].z,hw:22,hd:22},
 ];
 function isClear(x,z,margin){
  if(x<-290*S||x>240*S||z<-175*S||z>188*S)return false;
  const ex=(x-STADIUM.x)/(STADIUM.straight+STADIUM.radius+margin+2);
  const ez=(z-STADIUM.z)/(STADIUM.radius+margin+2);
  if(ex*ex+ez*ez<=1)return false;
  for(const lot of PARCEL_BOUNDS){
   if(x>=lot.x0-margin&&x<=lot.x1+margin&&z>=lot.z0-margin&&z<=lot.z1+margin)return false;
  }
  for(const box of reservedBoxes){
   if(Math.abs(x-box.x)<=box.hw+margin&&Math.abs(z-box.z)<=box.hd+margin)return false;
  }
  for(const p of sceneryPlacements){
   if(Math.hypot(x-p.x,z-p.z)<margin+4.0)return false;
  }
  for(const {a,b}of roadSegs){
   if(pointToSegmentDist(x,z,a,b)<margin+3.8)return false;
  }
  return true;
 }

 // 7. Warm Campus Street Lamps along south boulevard and cross avenues (InstancedMesh)
 const lampCandidates=[];
 for(let i=0;i<=14;i++){
  const px=ROUTE[0].x-145+i*24;
  for(const pz of [145*S-12,145*S+12])if(isClear(px,pz,1.8))lampCandidates.push({x:px,z:pz});
 }
 for(let i=0;i<=8;i++){
  const pz=-100+i*28;
  for(const px of [88*S-12,88*S+12])if(isClear(px,pz,1.8))lampCandidates.push({x:px,z:pz});
 }
 if(lampCandidates.length){
  const postGeo=trackGeo(new T.CylinderGeometry(.22,.32,7.6,8));
  const globeGeo=trackGeo(new T.SphereGeometry(.72,12,8));
  const postMat=trackMat(new T.MeshStandardMaterial({color:'#1d5669',roughness:.55}));
  const globeMat=trackMat(new T.MeshStandardMaterial({color:'#fff5cf',emissive:'#ffd878',emissiveIntensity:.7,roughness:.3}));
  const posts=new T.InstancedMesh(postGeo,postMat,lampCandidates.length);
  const globes=new T.InstancedMesh(globeGeo,globeMat,lampCandidates.length);
  posts.castShadow=true;
  const dummy=new T.Object3D();
  lampCandidates.forEach((l,i)=>{
   dummy.position.set(l.x,4.5,l.z);dummy.scale.setScalar(1);dummy.updateMatrix();posts.setMatrixAt(i,dummy.matrix);
   dummy.position.set(l.x,8.6,l.z);dummy.updateMatrix();globes.setMatrixAt(i,dummy.matrix);
  });
  world.add(posts,globes);
  worldNodes.push(posts,globes);
  disposables.push(posts,globes);
 }

 // 8. Instanced Courtyard Trees & Flowering Shrubs distributed evenly across the campus
 const treePts=[],bushPts=[];
 let rng=4242;
 const nextRand=()=>{rng=(rng*1664525+1013904223)>>>0;return rng/4294967296;};
 for(let gx=-280*S;gx<=230*S;gx+=28){
  for(let gz=-168*S;gz<=178*S;gz+=28){
   const jx=gx+(nextRand()-.5)*14,jz=gz+(nextRand()-.5)*14;
   if(isClear(jx,jz,3.0)&&treePts.every(t=>Math.hypot(t.x-jx,t.z-jz)>16)){
    treePts.push({x:jx,z:jz,s:.78+nextRand()*.42,r:nextRand()*Math.PI*2});
   }
  }
 }
 for(let gx=-270*S;gx<=225*S;gx+=22){
  for(let gz=-162*S;gz<=172*S;gz+=22){
   const jx=gx+(nextRand()-.5)*12,jz=gz+(nextRand()-.5)*12;
   if(isClear(jx,jz,1.5)&&treePts.every(t=>Math.hypot(t.x-jx,t.z-jz)>4.5)){
    bushPts.push({x:jx,z:jz,s:.75+nextRand()*.55,r:nextRand()*Math.PI*2,colorIdx:bushPts.length%4});
   }
  }
 }
 // Add welcoming flowerbeds flanking the entrance plaza & gate pillars
 for(const ang of [-2.4,-1.95,-1.2,-.85,.85,1.2,1.95,2.4]){
  const fx=ROUTE[0].x+Math.sin(ang)*26,fz=ROUTE[0].z+Math.cos(ang)*26;
  if(pointToSegmentDist(fx,fz,ROUTE[0],ROUTE[1])>5.5){
   bushPts.push({x:fx,z:fz,s:1.05,r:ang,colorIdx:bushPts.length%4});
  }
 }

 // Bunting lives only in clearance-checked outer lawns, leaving route and lots untouched.
 const bunting=new T.Group();bunting.name='perimeter-bunting';env.add(bunting);
  const buntingGeo=trackGeo(new T.BufferGeometry());
  buntingGeo.setAttribute('position',new T.Float32BufferAttribute([-.78,0,0,.78,0,0,0,-1.5,0],3));
  buntingGeo.computeVertexNormals();
  const buntingMat=trackMat(new T.MeshStandardMaterial({color:'#ffffff',side:T.DoubleSide,roughness:.78}));
  const poleGeo=trackGeo(new T.CylinderGeometry(.14,.18,9,6));
  const poleMat=trackMat(new T.MeshStandardMaterial({color:'#f4dfad',roughness:.85}));
  const strands=[];
  for(const z of [-155*S,171*S])for(let x=-255*S;x<=195*S&&strands.length<7;x+=45*S){
   if(Array.from({length:9},(_,i)=>x+(i-4)*2.2).every(px=>isClear(px,z,2.1)&&treePts.every(t=>Math.hypot(t.x-px,t.z-z)>5)))strands.push({x,z});
  }
  const pennants=new T.InstancedMesh(buntingGeo,buntingMat,strands.length*9);
  const poles=new T.InstancedMesh(poleGeo,poleMat,strands.length*2);
  pennants.name='perimeter-pennants';poles.name='perimeter-poles';
  const poleDummy=new T.Object3D(),flagColors=['#f36d72','#ffd36b','#3cb8b2','#90a3e6','#fff3d5'];
  strands.forEach((strand,sIdx)=>{
   for(let i=0;i<9;i++){
    poleDummy.position.set(strand.x+(i-4)*2.2,10.35-Math.sin(i/8*Math.PI)*.48,strand.z);
    poleDummy.rotation.set(0,0,0);poleDummy.scale.setScalar(1);poleDummy.updateMatrix();
    pennants.setMatrixAt(sIdx*9+i,poleDummy.matrix);pennants.setColorAt(sIdx*9+i,new T.Color(flagColors[(sIdx+i)%flagColors.length]));
   }
   for(const side of [-1,1]){
    poleDummy.position.set(strand.x+side*10.1,5.5,strand.z);poleDummy.updateMatrix();poles.setMatrixAt(sIdx*2+(side+1)/2,poleDummy.matrix);
   }
  });
  bunting.add(pennants,poles);disposables.push(pennants,poles);

 let crownHighlights;
 if(treePts.length){
  const trunkGeo=trackGeo(curvedTube([[0,0,0],[-.18,2.2,0],[.20,4.6,.08]],.38));
  const crownGeo=trackGeo(organicCrown(2.5,3));
  const trunkMat=trackMat(new T.MeshStandardMaterial({color:'#9b724b',roughness:.85}));
  const crownMat=trackMat(new T.MeshStandardMaterial({color:'#5ea978',roughness:.78}));
  const trunks=new T.InstancedMesh(trunkGeo,trunkMat,treePts.length);
  const crowns=new T.InstancedMesh(crownGeo,crownMat,treePts.length);
  trunks.castShadow=true;crowns.castShadow=true;crowns.receiveShadow=true;
  const dummy=new T.Object3D();
  treePts.forEach((t,i)=>{
   dummy.position.set(t.x,1,t.z);dummy.rotation.set(0,t.r,0);dummy.scale.setScalar(t.s);dummy.updateMatrix();
   trunks.setMatrixAt(i,dummy.matrix);
   dummy.position.set(t.x,1+5.6*t.s,t.z);dummy.scale.set(t.s*1.05,t.s*.92,t.s);dummy.updateMatrix();
   crowns.setMatrixAt(i,dummy.matrix);
  });
   crownHighlights=new T.InstancedMesh(crownGeo,trackMat(new T.MeshStandardMaterial({color:'#8bc78d',roughness:.83})),treePts.length);
   treePts.forEach((t,i)=>{
    dummy.position.set(t.x-.35*t.s,1+7.05*t.s,t.z+.2*t.s);dummy.scale.set(t.s*.69,t.s*.51,t.s*.63);dummy.updateMatrix();
    crownHighlights.setMatrixAt(i,dummy.matrix);
   });
   world.add(trunks,crowns,crownHighlights);
   worldNodes.push(trunks,crowns,crownHighlights);
   disposables.push(trunks,crowns,crownHighlights);
 }

 if(bushPts.length){
  const bushGeo=trackGeo(organicCrown(1.25,5));
  const flowerGeo=trackGeo(new T.DodecahedronGeometry(.36,0));
  const bushMat=trackMat(new T.MeshStandardMaterial({color:'#57b476',roughness:.82}));
  const flowerColors=['#ff7b89','#ffd24d','#a892f0','#fff6d9'];
  const bushes=new T.InstancedMesh(bushGeo,bushMat,bushPts.length);
  bushes.castShadow=true;bushes.receiveShadow=true;
  const dummy=new T.Object3D();
  const buckets=[[],[],[],[]];
  bushPts.forEach((b,i)=>{
   dummy.position.set(b.x,1.45,b.z);dummy.rotation.set(0,b.r,0);dummy.scale.set(b.s*1.2,b.s*.72,b.s);dummy.updateMatrix();
   bushes.setMatrixAt(i,dummy.matrix);
   buckets[b.colorIdx].push(b);
  });
  world.add(bushes);
  worldNodes.push(bushes);
  disposables.push(bushes);
  buckets.forEach((items,cIdx)=>{
   if(!items.length)return;
   const fMat=trackMat(new T.MeshStandardMaterial({color:flowerColors[cIdx],roughness:.6,emissive:flowerColors[cIdx],emissiveIntensity:.14}));
   const flowers=new T.InstancedMesh(flowerGeo,fMat,items.length*2);
   items.forEach((b,k)=>{
    for(let m=0;m<2;m++){
     const ang=b.r+m*2.1;
     dummy.position.set(b.x+Math.cos(ang)*.65*b.s,1.9+.35*b.s,b.z+Math.sin(ang)*.65*b.s);
     dummy.rotation.set(m,ang,0);dummy.scale.setScalar(b.s);dummy.updateMatrix();
     flowers.setMatrixAt(k*2+m,dummy.matrix);
    }
   });
   world.add(flowers);
   worldNodes.push(flowers);
   disposables.push(flowers);
  });
 }

 const flowerMeadow=addCampusFlowers(world,{ROUTE,PARCEL_BOUNDS,STADIUM,CAMPUS_LANDMARKS,S,sceneryPlacements});
 return {
  update(t,reduced){
   if(reduced)return;
   const sec=t*.001;
    bunting.rotation.z=Math.sin(sec*1.4)*.0018;
   for(const c of clouds){
    const a=c.ang+sec*c.speed*.08;
    c.node.position.x=-25*S+Math.cos(a)*c.r;
    c.node.position.z=8*S+Math.sin(a)*c.r;
    c.node.position.y=c.baseY+Math.sin(sec*.4+c.ang)*1.8;
   }
   for(const b of balloons){
    const a=b.ang+sec*.012;
    b.node.position.x=-25*S+Math.cos(a)*b.r;
    b.node.position.z=8*S+Math.sin(a)*b.r;
    b.node.position.y=b.baseY+Math.sin(sec*.7+b.phase)*2.6;
    b.node.rotation.y=sec*.25;
   }
  },
  dispose(){
   flowerMeadow.dispose();
   for(const n of worldNodes)world.remove(n);
   for(const d of disposables)d.dispose?.();
   scene.remove(env);
  }
 };
}
