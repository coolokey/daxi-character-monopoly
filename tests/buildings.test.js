import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import {BUILDING_THEMES,classifyRoom,getBuildingTheme} from '../src/building-catalog.js';
import {createRoomBuilding} from '../src/buildings.js';

const source=JSON.parse(fs.readFileSync(new URL('../src/campus-source.json',import.meta.url),'utf8'));
const rooms=source.buildings.flatMap(b=>b.rooms);

test('same grade keeps the same theme across buildings and room-name variations',()=>{
 for(const [grade,room] of [[7,'701 教室'],[8,'801 教室'],[9,'909 教室']]){
  assert.equal(classifyRoom({name:room}),`grade${grade}`);
  assert.equal(classifyRoom({cat:`grade${grade}`,name:'班級空間'}),`grade${grade}`);
 }
 assert.equal(classifyRoom({name:'706 質數研究室',cat:'grade7'}),'grade7');
 assert.equal(classifyRoom({name:'709 體育班',cat:'grade7'}),'grade7');
});
test('support classrooms and kindergarten are not misclassified as ordinary grades',()=>{
 assert.equal(classifyRoom({name:'資源班 3／4 教室',cat:'grade7'}),'inclusive');
 assert.equal(classifyRoom({name:'特教教室',cat:'grade8'}),'inclusive');
 assert.equal(classifyRoom({name:'特教辦公室',cat:'grade9'}),'office');
 assert.equal(classifyRoom({name:'非營利幼兒園',cat:'grade8'}),'kindergarten');
});
test('offices and specialist uses receive distinct model identities',()=>{
 const names=['教務處','學務處','總務處','校長室','人事室','會計室','輔導室','健康中心','合作社','音樂教室','美術教室','圖書室','電腦教室','理化實驗室','木藝教室','餐飲教室','科技創作教室'];
 const ids=names.map(name=>classifyRoom({name}));assert.equal(new Set(ids).size,names.length);
 assert.equal(classifyRoom({name:'教學設備器材室'}),'storage');
 assert.equal(classifyRoom({name:'檔案室（521）',cat:'sports'}),'storage');
});
test('all 95 original spaces have known model metadata and use-sized footprints',()=>{
 assert.equal(rooms.length,95);
 const known=new Set(BUILDING_THEMES.map(t=>t.id));for(const room of rooms)assert.ok(known.has(classifyRoom(room)),room.name);
 const area=name=>{const f=getBuildingTheme({name}).footprint;return f.width*f.depth;};
 assert.ok(area('圖書室')>area('701 教室')*2);
 assert.ok(area('活動中心大禮堂')>area('圖書室'));
 assert.ok(area('理化實驗室')>area('人事室'));
});
test('every source room model fits its advertised footprint and stands on the ground',()=>{
 for(const room of rooms){
  const g=createRoomBuilding(room),f=getBuildingTheme(room).footprint,bounds=new THREE.Box3().setFromObject(g),size=bounds.getSize(new THREE.Vector3());
  assert.ok(size.x<=f.width+.001,room.name);assert.ok(size.z<=f.depth+.001,room.name);assert.ok(size.y<=f.height+.001,room.name);
  assert.ok(Math.abs(bounds.min.y)<.001,room.name);assert.ok(Math.abs((bounds.min.x+bounds.max.x)/2)<.001,room.name);
  assert.ok(g.children.length<=16,`${room.name} draw calls ${g.children.length}`);
 }
});
test('grade models have different geometry while same-grade instances share cached resources',()=>{
 const a=createRoomBuilding({name:'701 教室'}),b=createRoomBuilding({name:'702 教室'}),c=createRoomBuilding({name:'801 教室'}),d=createRoomBuilding({name:'901 教室'});
 assert.notEqual(a,b);assert.equal(a.children[0].geometry,b.children[0].geometry);
 const signature=g=>g.children.map(m=>m.geometry.attributes.position.count).join(',');
 assert.equal(new Set([signature(a),signature(c),signature(d)]).size,3);
});
