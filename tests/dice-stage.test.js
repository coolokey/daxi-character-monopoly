import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {DICE_FACE_NORMALS,DICE_PIPS,validateDiceValues,getDiceOrientation,getDiePose} from '../src/dice-stage.js';

test('every announced face finishes on top and opposite faces sum to seven',()=>{
 for(let value=1;value<=6;value++){
  const q=getDiceOrientation(value),normal=new T.Vector3(...DICE_FACE_NORMALS[value]).applyQuaternion(q);
  assert.ok(normal.distanceTo(new T.Vector3(0,1,0))<1e-10,`face ${value} must point upward`);
  assert.equal(new T.Vector3(...DICE_FACE_NORMALS[value]).dot(new T.Vector3(...DICE_FACE_NORMALS[7-value])),-1);
  assert.equal(DICE_PIPS[value].length,value);
 }
});
test('one or two legal dice are required, including rejection of sparse arrays',()=>{
 assert.deepEqual(validateDiceValues([1]),[1]);assert.deepEqual(validateDiceValues([2,6]),[2,6]);
 for(const value of [[],[0],[7],[1,2,3],1,null,[2.2],Array(1)])assert.throws(()=>validateDiceValues(value));
});
test('both dice land separately with a finite trajectory and their real selected face',()=>{
 for(const count of [1,2])for(let i=0;i<count;i++)for(let value=1;value<=6;value++){
  for(const p of [0,.1,.3,.55,.8,1]){
   const pose=getDiePose(value,i,count,p);assert.ok(pose.position.every(Number.isFinite));assert.ok(pose.quaternion.every(Number.isFinite));assert.ok(pose.position[1]>=1.18);
  }
  const final=getDiePose(value,i,count,1),normal=new T.Vector3(...DICE_FACE_NORMALS[value]).applyQuaternion(new T.Quaternion(...final.quaternion));
  assert.ok(normal.distanceTo(new T.Vector3(0,1,0))<1e-10);
  assert.equal(final.position[0],count===1?0:(i===0?-1.65:1.65));assert.equal(final.position[1],1.18);
 }
});
