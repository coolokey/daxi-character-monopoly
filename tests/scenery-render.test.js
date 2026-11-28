import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {addCampusScenery} from '../src/scene-scenery.js';

test('66 scenery objects share instanced rendering and retain their individual pick identities',()=>{
 const world=new T.Group(),clickable=[],scenery=addCampusScenery(world,clickable);world.updateMatrixWorld(true);
 assert.equal(scenery.placements.length,66);assert.ok(clickable.length<200,'repeated props should not each need their own draw calls');
 const ids=new Set(clickable.flatMap(m=>m.userData.sceneryInstances.map(p=>p.id)));assert.equal(ids.size,66);
 const p=scenery.placements.find(p=>p.type==='takoyaki');const origin=new T.Vector3(p.x+Math.sin(p.yaw)*12,2.4,p.z+Math.cos(p.yaw)*12),target=new T.Vector3(p.x,2.4,p.z);
 const ray=new T.Raycaster(origin,target.sub(origin).normalize());const hits=ray.intersectObjects(clickable,false);
 assert.ok(hits.some(h=>h.object.userData.sceneryInstances[h.instanceId]?.id===p.id),'the cart must be independently clickable after instancing');
 scenery.update(1000,false);scenery.update(2000,true);scenery.dispose();assert.equal(world.children.length,0);
});
