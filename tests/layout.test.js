import test from 'node:test';
import assert from 'node:assert/strict';
import {ROOMS,ROUTE,PARCEL_BOUNDS,CAMPUS_LANDMARKS} from '../src/data.js';

function intersects(a,b,r,margin=0){
 let lo=0,hi=1;
 for(const axis of ['x','z']){
  const delta=b[axis]-a[axis],min=r[axis+'0']-margin,max=r[axis+'1']+margin;
  if(Math.abs(delta)<1e-8){if(a[axis]<=min||a[axis]>=max)return false;}
  else{let s=(min-a[axis])/delta,t=(max-a[axis])/delta;if(s>t)[s,t]=[t,s];lo=Math.max(lo,s);hi=Math.min(hi,t);if(lo>=hi)return false;}
 }return true;
}
test('different-sized parcels never overlap each other',()=>{
 for(let i=0;i<PARCEL_BOUNDS.length;i++)for(let j=i+1;j<PARCEL_BOUNDS.length;j++){
  const a=PARCEL_BOUNDS[i],b=PARCEL_BOUNDS[j];assert.ok(a.x1<=b.x0||a.x0>=b.x1||a.z1<=b.z0||a.z0>=b.z1,`${a.id} overlaps ${b.id}`);
 }
});
test('every route segment leaves the actual buildings clear of the road',()=>{
 for(let i=1;i<ROUTE.length;i++)for(const lot of PARCEL_BOUNDS){
  // Half-width 3.1 road plus the .7 margin between each model and its lot edge.
  assert.ok(!intersects(ROUTE[i-1],ROUTE[i],lot,2.4),`road ${i-1}→${i} crosses parcel ${lot.id}`);
 }
});
test('all rooms retain a road frontage beyond their model footprint',()=>{
 for(const r of ROOMS)assert.ok(Math.hypot(r.x-r.parcelX,r.z-r.parcelZ)>=r.modelDepth/2+3.59,r.id);
});
test('route clears basketball courts, pavilion pond, volleyball courts and platform',()=>{
 const landmarks=[
  {id:'basketball',x0:CAMPUS_LANDMARKS.basketball.x-CAMPUS_LANDMARKS.basketball.width/2,x1:CAMPUS_LANDMARKS.basketball.x+CAMPUS_LANDMARKS.basketball.width/2,z0:CAMPUS_LANDMARKS.basketball.bleacherZ-2,z1:CAMPUS_LANDMARKS.basketball.z+CAMPUS_LANDMARKS.basketball.depth/2},
  {id:'pavilion',x0:CAMPUS_LANDMARKS.pavilion.x-CAMPUS_LANDMARKS.pavilion.width/2,x1:CAMPUS_LANDMARKS.pavilion.x+CAMPUS_LANDMARKS.pavilion.width/2,z0:CAMPUS_LANDMARKS.pavilion.z-CAMPUS_LANDMARKS.pavilion.depth/2,z1:CAMPUS_LANDMARKS.pavilion.z+CAMPUS_LANDMARKS.pavilion.depth/2},
  {id:'volleyball',x0:CAMPUS_LANDMARKS.volleyball.x-CAMPUS_LANDMARKS.volleyball.width/2,x1:CAMPUS_LANDMARKS.volleyball.x+CAMPUS_LANDMARKS.volleyball.width/2,z0:CAMPUS_LANDMARKS.volleyball.z-CAMPUS_LANDMARKS.volleyball.depth/2,z1:CAMPUS_LANDMARKS.volleyball.z+CAMPUS_LANDMARKS.volleyball.depth/2},
  {id:'platform',x0:CAMPUS_LANDMARKS.platform.x-CAMPUS_LANDMARKS.platform.width/2,x1:CAMPUS_LANDMARKS.platform.x+CAMPUS_LANDMARKS.platform.width/2,z0:CAMPUS_LANDMARKS.platform.z-CAMPUS_LANDMARKS.platform.depth/2,z1:CAMPUS_LANDMARKS.platform.z+CAMPUS_LANDMARKS.platform.depth/2}
 ];
 for(let i=1;i<ROUTE.length;i++)for(const lm of landmarks){
  assert.ok(!intersects(ROUTE[i-1],ROUTE[i],lm,2),`road ${i-1}→${i} crosses ${lm.id}`);
 }
});
