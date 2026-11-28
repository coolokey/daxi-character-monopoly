import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {SCENERY_TYPES,createSceneryProp} from '../src/scenery-props.js';
test('fourteen original scenery types have distinct footprints and complete metadata',()=>{
 assert.ok(SCENERY_TYPES.length>=14);assert.equal(new Set(SCENERY_TYPES.map(t=>t.id)).size,SCENERY_TYPES.length);
 for(const t of SCENERY_TYPES){assert.ok(t.name&&t.description&&t.category);for(const dimension of Object.values(t.footprint))assert.ok(dimension>0&&dimension<=9);}
});
test('all scenery models fit their declared footprints, stand on y=0 and stay below 18 draw calls',()=>{
 for(const t of SCENERY_TYPES){const model=createSceneryProp(t.id),bounds=new T.Box3().setFromObject(model),size=bounds.getSize(new T.Vector3()),f=t.footprint;assert.ok(size.x<=f.width+.001,t.id);assert.ok(size.z<=f.depth+.001,t.id);assert.ok(size.y<=f.height+.001,t.id);assert.ok(Math.abs(bounds.min.y)<.001,t.id);assert.ok(Math.abs(bounds.min.x+bounds.max.x)<.001,t.id);assert.ok(model.children.length<=18,`${t.id}: ${model.children.length}`);model.traverse(o=>{if(o.isMesh)assert.equal(o.material.map,null,'Node geometry uses no external texture');});}
});
test('models are distinct while repeat instances share immutable cached geometry',()=>{
 const signatures=[];for(const t of SCENERY_TYPES){const a=createSceneryProp(t.id),b=createSceneryProp(t.id);assert.notEqual(a,b);assert.equal(a.children[0].geometry,b.children[0].geometry);assert.equal(a.children[0].material,b.children[0].material);signatures.push(a.children.map(m=>m.geometry.attributes.position.count).join(','));}assert.equal(new Set(signatures).size,SCENERY_TYPES.length);assert.throws(()=>createSceneryProp('unknown'));
});
