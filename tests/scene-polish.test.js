import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {ROOMS,ROUTE,PARCEL_BOUNDS,STADIUM,MAP_SCALE} from '../src/data.js';
import {createGame} from '../src/engine.js';
import {addCampusLighting} from '../src/scene-lighting.js';
import {createPropertyMarkers} from '../src/scene-property-markers.js';
import {addCampusEnvironment} from '../src/scene-environment.js';

test('campus light rig uses one warm shadow sun and a fitted campus target',()=>{
 const scene=new T.Scene(),rig=addCampusLighting(scene);
 const shadows=[];scene.traverse(o=>{if(o.isLight&&o.castShadow)shadows.push(o);});
 assert.equal(shadows.length,1);
 assert.equal(shadows[0],rig.sun);
 assert.ok(rig.sun.isDirectionalLight);
 assert.ok(rig.sun.shadow.mapSize.x>=1024);
 assert.ok(rig.sun.shadow.camera.right-rig.sun.shadow.camera.left>=600);
 assert.ok(scene.children.includes(rig.sun.target));
 assert.ok(rig.ambient.isHemisphereLight);
 assert.ok(rig.sun.color.r>rig.sun.color.b,'warm daylight should favor red over blue');
 rig.dispose();
 assert.equal(scene.children.length,0);
});

test('owned classroom markers share instanced meshes and follow saved owners',()=>{
 const world=new T.Group(),markers=createPropertyMarkers(world),game=createGame(2);
 const [first,second]=ROOMS;
 game.properties[first.id]={owner:0,level:0,style:null};
 game.properties[second.id]={owner:1,level:3,style:'garden'};
 markers.update(game);
 const fill=markers.group.getObjectByName('owner-parcel-fill');
 const border=markers.group.getObjectByName('owner-parcel-border');
 const flags=markers.group.getObjectByName('owner-parcel-flags');
 assert.equal(fill.count,2);
 assert.equal(border.count,8);
 assert.equal(flags.count,2);
 assert.ok(fill.isInstancedMesh&&border.isInstancedMesh&&flags.isInstancedMesh);
 assert.equal(fill.material.vertexColors,false,'instance colors must not be multiplied by missing geometry vertex colors');
 assert.equal(border.material.vertexColors,false);
 assert.equal(flags.material.vertexColors,false);
 const a=new T.Color(),b=new T.Color();fill.getColorAt(0,a);fill.getColorAt(1,b);
 assert.ok(Math.hypot(a.r-b.r,a.g-b.g,a.b-b.b)>.1,'different owners should remain distinguishable');
 game.properties[first.id].level=3;markers.update(game);
 assert.equal(fill.count,2,'level changes must not change ownership');
 delete game.properties[first.id];markers.update(game);assert.equal(fill.count,1);
 delete game.properties[second.id];markers.update(game);assert.equal(fill.count,0);
 let released=0;for(const mesh of [fill,border,flags,markers.group.getObjectByName('owner-parcel-poles')])mesh.addEventListener('dispose',()=>released++);
 markers.dispose();assert.equal(world.children.length,0);assert.equal(released,4,'instance buffers should be released');
});

test('perimeter bunting is instanced and reduced motion freezes its sway',()=>{
 const scene=new T.Scene(),world=new T.Group();
 const env=addCampusEnvironment(scene,world,{ROUTE,PARCEL_BOUNDS,STADIUM,S:MAP_SCALE/1.8,sceneryPlacements:[]});
 const bunting=scene.getObjectByName('perimeter-bunting');
 assert.ok(bunting,'campus perimeter should have carnival pennants');
 const flags=[];bunting.traverse(o=>{if(o.isInstancedMesh)flags.push(o);});
 assert.ok(flags.length>=1&&flags.some(m=>m.count>=12),'pennants should use few shared draw calls');
 assert.equal(flags.find(m=>m.name==='perimeter-pennants').material.vertexColors,false);
 const before=bunting.rotation.z;env.update(1000,true);assert.equal(bunting.rotation.z,before);
 env.update(2000,false);assert.notEqual(bunting.rotation.z,before);
 env.dispose();assert.equal(scene.getObjectByName('campus-environment'),undefined);
});
