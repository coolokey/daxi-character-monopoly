import {ROUTE,ROUTE_EDGES,PARCEL_BOUNDS,STADIUM,CAMPUS_LANDMARKS,MAP_SCALE} from './data.js';

const SCALE=MAP_SCALE/1.8,ROAD_CLEARANCE=4.1;
const WORLD={x0:-430,x1:360,z0:-255,z1:280};
const start=ROUTE[0];
const rect=(x,z,width,depth)=>({x0:x-width/2,x1:x+width/2,z0:z-depth/2,z1:z+depth/2});
const roads=ROUTE_EDGES.map(([ia,ib])=>{const a=ROUTE[ia],b=ROUTE[ib];return{a,b,x0:Math.min(a.x,b.x)-ROAD_CLEARANCE,x1:Math.max(a.x,b.x)+ROAD_CLEARANCE,z0:Math.min(a.z,b.z)-ROAD_CLEARANCE,z1:Math.max(a.z,b.z)+ROAD_CLEARANCE};});

// Existing campus surfaces and fixed scenery stay available for their original use.
const reserved=[
 rect(-65*SCALE,145*SCALE,355*SCALE+2,15*SCALE+2),
 rect(88*SCALE,20*SCALE,16*SCALE+2,265*SCALE+2),
 {x0:CAMPUS_LANDMARKS.basketball.x-CAMPUS_LANDMARKS.basketball.width/2-2,x1:CAMPUS_LANDMARKS.basketball.x+CAMPUS_LANDMARKS.basketball.width/2+2,z0:CAMPUS_LANDMARKS.basketball.bleacherZ-4,z1:CAMPUS_LANDMARKS.basketball.z+CAMPUS_LANDMARKS.basketball.depth/2+2},
 rect(CAMPUS_LANDMARKS.pavilion.x,CAMPUS_LANDMARKS.pavilion.z,CAMPUS_LANDMARKS.pavilion.width+4,CAMPUS_LANDMARKS.pavilion.depth+4),
 rect(CAMPUS_LANDMARKS.volleyball.x,CAMPUS_LANDMARKS.volleyball.z,CAMPUS_LANDMARKS.volleyball.width+4,CAMPUS_LANDMARKS.volleyball.depth+4),
 rect(CAMPUS_LANDMARKS.platform.x+4,CAMPUS_LANDMARKS.platform.z,CAMPUS_LANDMARKS.platform.width+14,CAMPUS_LANDMARKS.platform.depth+4),
 rect(CAMPUS_LANDMARKS.guardhouse.x,CAMPUS_LANDMARKS.guardhouse.z,CAMPUS_LANDMARKS.guardhouse.width+6,CAMPUS_LANDMARKS.guardhouse.depth+6),
 rect(CAMPUS_LANDMARKS.scooterPark.x,CAMPUS_LANDMARKS.scooterPark.z,CAMPUS_LANDMARKS.scooterPark.width+6,CAMPUS_LANDMARKS.scooterPark.depth+6),
 rect(CAMPUS_LANDMARKS.bikePark.x,CAMPUS_LANDMARKS.bikePark.z+4,CAMPUS_LANDMARKS.bikePark.width+6,CAMPUS_LANDMARKS.bikePark.depth+14),
 rect(CAMPUS_LANDMARKS.eastParking.x,CAMPUS_LANDMARKS.eastParking.z,CAMPUS_LANDMARKS.eastParking.width+6,CAMPUS_LANDMARKS.eastParking.depth+6),
 rect(CAMPUS_LANDMARKS.frontParking.x,CAMPUS_LANDMARKS.frontParking.z,CAMPUS_LANDMARKS.frontParking.width+6,CAMPUS_LANDMARKS.frontParking.depth+6),
 rect(CAMPUS_LANDMARKS.statuePlaza.x,CAMPUS_LANDMARKS.statuePlaza.z,CAMPUS_LANDMARKS.statuePlaza.width+6,CAMPUS_LANDMARKS.statuePlaza.depth+6),
 ...[-1,1].map(side=>rect(start.x+side*13*SCALE,151*SCALE,8,8)),
 rect(STADIUM.x-106*SCALE,STADIUM.z,19,16),
 rect(STADIUM.x,STADIUM.z-62*SCALE,23,18),
 rect(STADIUM.x+92*SCALE,STADIUM.z-42*SCALE,19,16),
 rect(STADIUM.x,STADIUM.z+62*SCALE,19,18),
];
for(let i=0;i<52;i++)reserved.push(rect((-250+i%26*18)*SCALE,(i<26?-153:178)*SCALE,12,12));
for(let i=0;i<18;i++)reserved.push(rect(-265*SCALE,(-135+i*18)*SCALE,10,10));
for(let i=0;i<16;i++)reserved.push(rect(205*SCALE,(-135+i*20)*SCALE,10,10));
for(let i=0;i<13;i++)reserved.push(rect((-239+i*13)*SCALE,-142*SCALE,12*SCALE,3));
for(let i=0;i<8;i++)reserved.push(rect((-75+i*13)*SCALE,113*SCALE,9,9));

function shape(x,z,yaw,width,depth,margin=0){
 const c=Math.cos(yaw),s=Math.sin(yaw),hw=width/2+margin,hd=depth/2+margin;
 return{x,z,yaw,c,s,hw,hd,u:{x:c,z:-s},v:{x:s,z:c},x0:x-Math.abs(c)*hw-Math.abs(s)*hd,x1:x+Math.abs(c)*hw+Math.abs(s)*hd,z0:z-Math.abs(s)*hw-Math.abs(c)*hd,z1:z+Math.abs(s)*hw+Math.abs(c)*hd};
}
const aabbShape=r=>shape((r.x0+r.x1)/2,(r.z0+r.z1)/2,0,r.x1-r.x0,r.z1-r.z0);
const disjoint=(a,b)=>a.x1<=b.x0||a.x0>=b.x1||a.z1<=b.z0||a.z0>=b.z1;
const projection=(a,n)=>({c:a.x*n.x+a.z*n.z,r:a.hw*Math.abs(a.u.x*n.x+a.u.z*n.z)+a.hd*Math.abs(a.v.x*n.x+a.v.z*n.z)});
function overlaps(a,b){
 if(disjoint(a,b))return false;
 return[a.u,a.v,b.u,b.v].every(n=>{const p=projection(a,n),q=projection(b,n);return Math.abs(p.c-q.c)<p.r+q.r-1e-8;});
}
function segmentHitsShape(a,b,r,margin){
 const local=p=>({x:r.c*(p.x-r.x)-r.s*(p.z-r.z),z:r.s*(p.x-r.x)+r.c*(p.z-r.z)});a=local(a);b=local(b);let lo=0,hi=1;
 for(const [axis,half]of [['x',r.hw+margin],['z',r.hd+margin]]){
  const delta=b[axis]-a[axis];
  if(Math.abs(delta)<1e-9){if(Math.abs(a[axis])>=half)return false;}
  else{let p=(-half-a[axis])/delta,q=(half-a[axis])/delta;if(p>q)[p,q]=[q,p];lo=Math.max(lo,p);hi=Math.min(hi,q);if(lo>=hi)return false;}
 }return true;
}
function stadiumOverlap(r){
 // Scale the whole footprint into the stadium's unit ellipse, then test the circle.
 const rx=STADIUM.straight+STADIUM.radius+2,rz=STADIUM.radius+2;
 const points=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>({x:(r.x+r.u.x*r.hw*u+r.v.x*r.hd*v-STADIUM.x)/rx,z:(r.z+r.u.z*r.hw*u+r.v.z*r.hd*v-STADIUM.z)/rz}));
 let positive=false,negative=false;
 for(let i=0;i<4;i++){
  const a=points[i],b=points[(i+1)%4],cross=a.x*b.z-a.z*b.x;positive||=cross>0;negative||=cross<0;
  const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,-(a.x*dx+a.z*dz)/(dx*dx+dz*dz||1)));
  if(Math.hypot(a.x+t*dx,a.z+t*dz)<=1)return true;
 }return!(positive&&negative);
}
const lotShapes=PARCEL_BOUNDS.map(aabbShape),reservedShapes=reserved.map(aabbShape);

function nearestRoad(x,z){
 let best={distance:Infinity,x:start.x,z:start.z};
 for(const {a,b}of roads){const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1))),px=a.x+t*dx,pz=a.z+t*dz,distance=Math.hypot(x-px,z-pz);if(distance<best.distance)best={distance,x:px,z:pz};}
 return best;
}

const POCKETS=[
 {id:'arrival-boulevard',x:-80,z:157,count:5,categories:['food','game']},
 {id:'administration-garden',x:-84,z:67,count:4,categories:['garden','learning']},
 {id:'shared-learning',x:-3,z:16,count:5,categories:['learning','garden']},
 {id:'sports-rest',x:-190,z:66,count:5,categories:['garden','game']},
 {id:'forest-market',x:-300,z:99,count:4,categories:['food','garden']},
 {id:'west-playground',x:-395,z:-47,count:4,categories:['game','landmark']},
 {id:'north-stadium-garden',x:-211,z:-169,count:5,categories:['garden','landmark']},
 {id:'makers-corner',x:151,z:3,count:5,categories:['learning','game']},
 {id:'reading-garden',x:250,z:-54,count:5,categories:['learning','garden']},
 {id:'rainbow-welcome',x:253,z:-146,count:5,categories:['landmark','food']},
 {id:'art-street',x:181,z:166,count:4,categories:['food','game']},
 {id:'east-pocket-park',x:270,z:70,count:4,categories:['garden','landmark']},
 {id:'south-promenade',x:-15,z:231,count:4,categories:['food','learning']},
];
const OFFSETS=[[0,0],[-10,-2],[10,2],[-5,10],[7,12],[1,-11],[-17,10],[19,10],[-18,-12],[18,-12],[-10,22],[10,24],[0,-23],[-27,0],[27,0],[-24,21],[25,22],[-25,-23],[26,-22],[0,30]];

/** Authored pocket plazas with deterministic collision rejection; no random scattering. */
export function getSceneryPlacements(types){
 if(!Array.isArray(types))throw Error('Scenery types must be an array.');
 const list=[...types].sort((a,b)=>String(a.id).localeCompare(String(b.id),'en'));
 if(!list.length)return[];
 if(new Set(list.map(t=>t.id)).size!==list.length||list.some(t=>typeof t.id!=='string'||!t.id||!t.footprint||!Number.isFinite(t.footprint.width)||t.footprint.width<=0||!Number.isFinite(t.footprint.depth)||t.footprint.depth<=0))throw Error('Invalid scenery footprint metadata.');
 const placements=[],placedShapes=[],counts=new Map(list.map(t=>[t.id,0]));
 function place(type,x,z,area,yaw){
  const closest=nearestRoad(x,z);yaw??=Math.atan2(closest.x-x,closest.z-z);
  const f=type.footprint,r=shape(x,z,yaw,f.width,f.depth),expanded=shape(x,z,yaw,f.width,f.depth,1.2);
  if(r.x0<WORLD.x0||r.x1>WORLD.x1||r.z0<WORLD.z0||r.z1>WORLD.z1||stadiumOverlap(expanded))return false;
  const near=Math.hypot(x-start.x,z-start.z);if(area==='entrance'?near>=44:near<45)return false;
  if(lotShapes.some(l=>overlaps(expanded,l))||reservedShapes.some(l=>overlaps(shape(x,z,yaw,f.width,f.depth,1),l)))return false;
  if(roads.some(road=>!disjoint(r,road)&&segmentHitsShape(road.a,road.b,r,ROAD_CLEARANCE)))return false;
  const spaced=shape(x,z,yaw,f.width,f.depth,.4);if(placedShapes.some(l=>overlaps(spaced,l)))return false;
  placements.push({id:`scenery-${area}-${type.id}-${counts.get(type.id)+1}`,type:type.id,x,z,yaw,area});placedShapes.push(spaced);counts.set(type.id,counts.get(type.id)+1);return true;
 }
 const food=list.filter(t=>t.category==='food'),garden=list.find(t=>t.id==='plants')||list.find(t=>t.category==='garden');
 const entryTypes=[...food.slice(0,6),...(garden&&!food.includes(garden)?[garden]:[])];
 for(const type of entryTypes){
  let success=false;
  for(const [dx,dz]of [[-11,-2],[11,-2],[-21,2],[21,2],[-11,10],[11,10],[0,15],[-32,-2],[32,-2],[-28,12],[28,12],[-35,23],[35,23]]){
   const x=start.x+dx,z=start.z+dz,yaw=Math.atan2(start.x-x,start.z+12-z);
   if(place(type,x,z,'entrance',yaw)){success=true;break;}
  }
  if(!success)for(const [dx,dz]of OFFSETS){const x=start.x+dx*1.2,z=start.z+12+dz*.7;if(place(type,x,z,'entrance',Math.atan2(start.x-x,start.z+12-z)))break;}
 }
 for(const pocket of POCKETS){
  for(let i=0;i<pocket.count;i++){
   const ranked=[...list].sort((a,b)=>counts.get(a.id)-counts.get(b.id)||Number(!pocket.categories.includes(a.category))-Number(!pocket.categories.includes(b.category))||a.id.localeCompare(b.id,'en'));
   let success=false;
   for(const type of ranked){for(const [dx,dz]of OFFSETS){if(place(type,pocket.x+dx,pocket.z+dz,pocket.id)){success=true;break;}}if(success)break;}
   if(!success)break;
  }
 }
 return placements;
}
