import test from 'node:test';
import assert from 'node:assert/strict';
import {getSceneryPlacements} from '../src/scenery-layout.js';
import {SCENERY_TYPES} from '../src/scenery-props.js';
import {createSceneryProp} from '../src/scenery-props.js';
import * as THREE from 'three';
import {ROUTE,ROUTE_EDGES,PARCEL_BOUNDS,STADIUM} from '../src/data.js';

function shape(p,margin=0){const f=SCENERY_TYPES.find(t=>t.id===p.type).footprint,c=Math.cos(p.yaw),s=Math.sin(p.yaw),u={x:c,z:-s},v={x:s,z:c};return{center:p,u,v,hw:f.width/2+margin,hd:f.depth/2+margin};}
function project(a,axis){return{center:a.center.x*axis.x+a.center.z*axis.z,r:a.hw*Math.abs(a.u.x*axis.x+a.u.z*axis.z)+a.hd*Math.abs(a.v.x*axis.x+a.v.z*axis.z)};}
function overlaps(a,b){return[a.u,a.v,b.u,b.v].every(axis=>{const x=project(a,axis),y=project(b,axis);return Math.abs(x.center-y.center)<x.r+y.r-1e-7;});}
function roadIntersects(p,a,b){const r=shape(p,4.1),c=Math.cos(p.yaw),s=Math.sin(p.yaw),local=q=>({x:c*(q.x-p.x)-s*(q.z-p.z),z:s*(q.x-p.x)+c*(q.z-p.z)});a=local(a);b=local(b);let lo=0,hi=1;for(const [axis,half]of [['x',r.hw],['z',r.hd]]){const d=b[axis]-a[axis];if(Math.abs(d)<1e-9){if(Math.abs(a[axis])>=half)return false;}else{let u=(-half-a[axis])/d,v=(half-a[axis])/d;if(u>v)[u,v]=[v,u];lo=Math.max(lo,u);hi=Math.min(hi,v);if(lo>=hi)return false;}}return true;}
function corners(p){const a=shape(p);return[-1,1].flatMap(x=>[-1,1].map(z=>({x:p.x+a.u.x*a.hw*x+a.v.x*a.hd*z,z:p.z+a.u.z*a.hw*x+a.v.z*a.hd*z})));}

test('deterministic pocket layout covers all fourteen models with at least two instances',()=>{
 const a=getSceneryPlacements(SCENERY_TYPES);assert.deepEqual(a,getSceneryPlacements([...SCENERY_TYPES].reverse()));
 assert.ok(a.length>=50&&a.length<=75,`count ${a.length}`);assert.equal(new Set(a.map(p=>p.id)).size,a.length);
 for(const t of SCENERY_TYPES)assert.ok(a.filter(p=>p.type===t.id).length>=2,t.id);
 assert.ok(new Set(a.map(p=>p.area)).size>=8);
});
test('every rotated footprint clears all road segments and classroom parcels',()=>{
 const a=getSceneryPlacements(SCENERY_TYPES);
 for(const p of a){
  for(const [ia,ib]of ROUTE_EDGES)assert.ok(!roadIntersects(p,ROUTE[ia],ROUTE[ib]),`${p.id} road ${ia}->${ib}`);
  for(const lot of PARCEL_BOUNDS){const b={center:{x:(lot.x0+lot.x1)/2,z:(lot.z0+lot.z1)/2},u:{x:1,z:0},v:{x:0,z:1},hw:(lot.x1-lot.x0)/2,hd:(lot.z1-lot.z0)/2};assert.ok(!overlaps(shape(p,1.2),b),`${p.id} parcel ${lot.id}`);}
 }
 for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++)assert.ok(!overlaps(shape(a[i],.4),shape(a[j],.4)),`${a[i].id} overlaps ${a[j].id}`);
});
test('entrance has five to eight different models near the third-person arrival, without blocking gate pillars',()=>{
 const a=getSceneryPlacements(SCENERY_TYPES).filter(p=>Math.hypot(p.x-ROUTE[0].x,p.z-ROUTE[0].z)<45);
 assert.ok(a.length>=5&&a.length<=8,`entrance count ${a.length}`);assert.equal(new Set(a.map(p=>p.type)).size,a.length);
 assert.ok(a.filter(p=>SCENERY_TYPES.find(t=>t.id===p.type).category==='food').length>=4);
 for(const p of a)for(const side of [-1,1]){const gate={center:{x:ROUTE[0].x+side*18.06,z:209.72},u:{x:1,z:0},v:{x:0,z:1},hw:4,hd:4};assert.ok(!overlaps(shape(p,1),gate));}
});
test('scenery stays on the campus board and outside the complete stadium interior',()=>{
 for(const p of getSceneryPlacements(SCENERY_TYPES)){
  for(const q of corners(p)){assert.ok(q.x>=-430&&q.x<=360&&q.z>=-255&&q.z<=280,p.id);assert.ok(((q.x-STADIUM.x)/(STADIUM.straight+STADIUM.radius+2))**2+((q.z-STADIUM.z)/(STADIUM.radius+2))**2>1,p.id);}
  assert.ok(((p.x-STADIUM.x)/(STADIUM.straight+STADIUM.radius+2))**2+((p.z-STADIUM.z)/(STADIUM.radius+2))**2>1,p.id);
  const edges=corners(p),ordered=[edges[0],edges[2],edges[3],edges[1]].map(q=>({x:(q.x-STADIUM.x)/(STADIUM.straight+STADIUM.radius+2),z:(q.z-STADIUM.z)/(STADIUM.radius+2)}));
  for(let i=0;i<4;i++){const a=ordered[i],b=ordered[(i+1)%4],dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,-(a.x*dx+a.z*dz)/(dx*dx+dz*dz)));assert.ok(Math.hypot(a.x+t*dx,a.z+t*dz)>1,p.id);}
 }
});
test('real rotated model bounds stay inside the metadata footprints used by placement',()=>{
 for(const p of getSceneryPlacements(SCENERY_TYPES)){
  const prop=createSceneryProp(p.type);prop.position.set(p.x,1,p.z);prop.rotation.y=p.yaw;
  const actual=new THREE.Box3().setFromObject(prop),points=corners(p);
  assert.ok(actual.min.x>=Math.min(...points.map(p=>p.x))-.001&&actual.max.x<=Math.max(...points.map(p=>p.x))+.001,p.id);
  assert.ok(actual.min.z>=Math.min(...points.map(p=>p.z))-.001&&actual.max.z<=Math.max(...points.map(p=>p.z))+.001,p.id);
 }
});
test('empty or unusable metadata does not create invalid placements',()=>{
 assert.deepEqual(getSceneryPlacements([]),[]);assert.throws(()=>getSceneryPlacements([{id:'broken',footprint:{width:NaN,depth:2}}]),/footprint/);
});
