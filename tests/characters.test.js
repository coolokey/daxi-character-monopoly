import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import {HEROES,createCharacter,animateCharacter} from '../src/characters.js';
import {HERO_IDS} from '../src/engine.js';

test('all 12 HEROES keep exact IDs and existing portrait assets',()=>{
 assert.equal(HEROES.length,12);
 assert.deepEqual(HEROES.map(h=>h.id),HERO_IDS);
 for(const h of HEROES){
  const file=path.resolve('public',h.portrait);
  assert.ok(fs.existsSync(file),`Missing portrait ${file}`);
 }
});

test('all 12 sculpted characters stand on ground, fit cell bounds and stay distinct',()=>{
 const signatures=new Set();
 for(const h of HEROES){
  const char=createCharacter(h.id);
  assert.equal(char.name,`hero-${h.id}`);
  assert.equal(char.userData.heroId,h.id);
  assert.ok(char.userData.parts?.body&&char.userData.parts?.head);
  assert.equal(char.userData.parts.body.visible,true);
  assert.equal(char.userData.glbAnim,undefined);
  char.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(char),size=box.getSize(new THREE.Vector3());
  assert.ok(box.min.y>=-.12&&box.min.y<=.12,`${h.id} min.y=${box.min.y}`);
  assert.ok(size.y>=4.2&&size.y<=6.2,`${h.id} height=${size.y}`);
  assert.ok(size.x<=4.0&&size.z<=4.2,`${h.id} footprint=${size.x}x${size.z}`);
  let meshCount=0;const colors=new Set();
  char.traverse(o=>{if(o.isMesh){meshCount++;if(o.material?.color)colors.add(o.material.color.getHexString());}});
  assert.ok(meshCount>=25,`${h.id} too few meshes: ${meshCount}`);
  signatures.add(`${h.style}|${h.outfit}|${h.accessory}|${[...colors].sort().join(',')}`);
 }
 assert.equal(signatures.size,12);
});

test('animateCharacter preserves root position across walk, idle and reduced motion',()=>{
 for(const h of HEROES){
  const char=createCharacter(h.id);
  for(const [time,moving,reduced]of [[1200,true,false],[2400,false,false],[3000,true,true]]){
   animateCharacter(char,time,moving,reduced);
   assert.deepEqual(char.position.toArray(),[0,0,0]);
   assert.ok(Number.isFinite(char.userData.parts.body.position.y));
   assert.ok(Number.isFinite(char.userData.parts.leftLeg.rotation.x));
  }
 }
});
