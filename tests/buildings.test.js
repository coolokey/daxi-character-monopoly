import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import {BUILDING_THEMES,classifyRoom,getBuildingTheme} from '../src/building-catalog.js';
import {createRoomBuilding} from '../src/buildings.js';
import {addBuildingForm} from '../src/building-forms.js';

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

test('specialist and service subtypes have their own geometry without changing room classification',()=>{
 const signature=g=>g.children.map(m=>`${m.geometry.attributes.position.count}:${m.geometry.boundingBox?.max.x}`).join('|');
 for(const names of [['生物實驗室','理化實驗室'],['檔案室（521）','體育器材室','油印室'],['家長會辦公室','教師會辦公室','志工校友辦公室']]){
  const models=names.map(name=>createRoomBuilding({name}));
  assert.equal(new Set(names.map(name=>classifyRoom({name}))).size,1,'visual subtypes retain the existing use category');
  assert.equal(new Set(models.map(signature)).size,names.length,`${names.join('、')} must differ beyond color`);
  for(let i=0;i<names.length;i++)assert.equal(models[i].children[0].geometry,createRoomBuilding({name:names[i]}).children[0].geometry,'subtype templates remain cached');
 }
 const fixed=createRoomBuilding({name:'701 教室'}),named=createRoomBuilding({name:'706 質數研究室',cat:'grade7'});
 assert.equal(fixed.children[0].geometry,named.children[0].geometry,'ordinary grade rooms never vary by room name');
});

test('rear windows sit just outside the actual curved wall rather than floating or being buried',()=>{
 const mesh=(p,geometry,color,x=0,y=0,z=0,sx=1,sy=1,sz=1)=>{const m=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color}));m.position.set(x,y,z);m.scale.set(sx,sy,sz);p.add(m);return m;};
 const helpers={mesh,box:(p,c,x,y,z,w,h,d)=>mesh(p,new THREE.BoxGeometry(w,h,d),c,x,y,z),ball:(p,c,x,y,z,r,ry=r,rz=r)=>mesh(p,new THREE.SphereGeometry(1,16,10),c,x,y,z,r,ry,rz),cyl:(p,c,x,y,z,r,h)=>mesh(p,new THREE.CylinderGeometry(r,r,h,20),c,x,y,z),torus:(p,c,x,y,z,r,t=.07,arc=Math.PI*2)=>mesh(p,new THREE.TorusGeometry(r,t,7,24,arc),c,x,y,z)};
 helpers.rod=(p,c,a,b,r=.07)=>{const d=new THREE.Vector3(...b).sub(new THREE.Vector3(...a)),mid=new THREE.Vector3(...a).add(new THREE.Vector3(...b)).multiplyScalar(.5),m=helpers.cyl(p,c,...mid,r,d.length());m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());return m;};
 for(const name of ['801 教室','901 教室','餐飲教室','音樂教室']){
  const g=new THREE.Group(),theme=getBuildingTheme({name});addBuildingForm(g,theme,helpers);g.updateMatrixWorld(true);
  const panes=[],walls=[];g.traverse(o=>{if(!o.isMesh)return;const color='#'+o.material.color.getHexString(),center=new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());if(color==='#b5e2e7'&&center.z<-.45&&center.y>.8&&center.y<2.3)panes.push(o);if(['#fff1d5','#986d48',theme.color].includes(color))walls.push(o);});
  assert.equal(panes.length,2,name);
  for(const pane of panes){const p=new THREE.Box3().setFromObject(pane).getCenter(new THREE.Vector3()),ray=new THREE.Raycaster(new THREE.Vector3(p.x,p.y,-6),new THREE.Vector3(0,0,1)),glass=ray.intersectObject(pane)[0],wall=ray.intersectObjects(walls)[0];assert.ok(glass&&wall,name);const gap=wall.point.z-glass.point.z;assert.ok(gap>.01&&gap<.18,`${name} rear pane gap ${gap}`);}
 }
});
