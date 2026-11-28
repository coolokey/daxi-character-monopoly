import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

import {BUILDING_THEMES,classifyRoom} from './building-catalog.js';
export {BUILDING_THEMES,classifyRoom,getBuildingTheme} from './building-catalog.js';
const THEME_MAP=Object.fromEntries(BUILDING_THEMES.map(t=>[t.id,t]));

const materials=new Map(),templates=new Map();
const rounded=new RoundedBoxGeometry(1,1,1,2,.09),sphere=new THREE.SphereGeometry(1,16,10),cylinder=new THREE.CylinderGeometry(1,1,1,16),cone=new THREE.ConeGeometry(1,1,12);
const C={cream:'#fff1d5',white:'#fff9ec',glass:'#b5e2e7',frame:'#47747b',wood:'#986d48',gold:'#f6cf71',ink:'#3c5465',pink:'#eda5b4',green:'#7eab78'};
function material(c){if(!materials.has(c))materials.set(c,new THREE.MeshStandardMaterial({color:c,roughness:.73}));return materials.get(c);}
function mesh(g,geo,c,x,y,z,sx=1,sy=1,sz=1){const m=new THREE.Mesh(geo,material(c));m.position.set(x,y,z);m.scale.set(sx,sy,sz);g.add(m);return m;}
const box=(g,c,x,y,z,w,h,d)=>mesh(g,rounded,c,x,y,z,w,h,d);
const ball=(g,c,x,y,z,r,ry=r,rz=r)=>mesh(g,sphere,c,x,y,z,r,ry,rz);
const cyl=(g,c,x,y,z,r,h)=>mesh(g,cylinder,c,x,y,z,r,h,r);
const roofcone=(g,c,x,y,z,r,h)=>mesh(g,cone,c,x,y,z,r,h,r);
function torus(g,c,x,y,z,r,t=.07,arc=Math.PI*2){const m=new THREE.Mesh(new THREE.TorusGeometry(r,t,7,24,arc),material(c));m.position.set(x,y,z);g.add(m);return m;}
function rod(g,c,a,b,r=.07){const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),d=B.clone().sub(A);const m=cyl(g,c,...A.add(B).multiplyScalar(.5),r,d.length());m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());return m;}
function star(g,c,x,y,z,r=.38){const s=new THREE.Shape();for(let i=0;i<10;i++){const a=Math.PI/2+i*Math.PI/5,rad=i%2?r*.44:r;i?s.lineTo(Math.cos(a)*rad,Math.sin(a)*rad):s.moveTo(Math.cos(a)*rad,Math.sin(a)*rad);}s.closePath();return mesh(g,new THREE.ExtrudeGeometry(s,{depth:.10,bevelEnabled:false}),c,x,y,z);}
function heart(g,c,x,y,z,r=.38){const h=new THREE.Shape();h.moveTo(0,-r);h.bezierCurveTo(-r*1.8,0,-r*.9,r*1.4,0,r*.45);h.bezierCurveTo(r*.9,r*1.4,r*1.8,0,0,-r);return mesh(g,new THREE.ExtrudeGeometry(h,{depth:.10,bevelEnabled:false}),c,x,y,z);}
function gear(g,c,x,y,z,r=.63){const ring=torus(g,c,x,y,z,r,.16);for(let i=0;i<10;i++){const a=i*Math.PI/5;const tooth=box(g,c,x+Math.cos(a)*r,y+Math.sin(a)*r,z,.30,.27,.23);tooth.rotation.z=a;}return ring;}
function book(g,c,x,y,z,scale=1){const group=new THREE.Group();group.position.set(x,y,z);group.scale.setScalar(scale);g.add(group);for(const side of [-1,1]){const page=box(group,C.white,side*.40,0,0,.75,.17,.78);page.rotation.z=side*.19;const cover=box(group,c,side*.4,-.13,0,.80,.12,.84);cover.rotation.z=side*.19;}box(group,c,0,-.12,0,.13,.27,.85);return group;}
function pitched(g,c,y=3.4){
 const attic=new THREE.Shape();attic.moveTo(-1.64,0);attic.lineTo(1.64,0);attic.lineTo(0,.76);attic.closePath();mesh(g,new THREE.ExtrudeGeometry(attic,{depth:2.52,bevelEnabled:false}),C.cream,0,y-.40,-1.26);
 for(const s of [-1,1]){const r=box(g,c,s*.78,y,0,1.93,.28,2.8);r.rotation.z=-s*.42;}box(g,c,0,y+.37,0,.24,.18,2.91);
}
function dome(g,c,x,y,z,r=1.6,h=.9){const geo=new THREE.SphereGeometry(1,20,10,0,Math.PI*2,0,Math.PI/2);return mesh(g,geo,c,x,y,z,r,h,r*.75);}
function window(g,x,y,z,w=.65,h=.80){box(g,C.frame,x,y,z,w+.15,h+.15,.12);box(g,C.glass,x,y,z+.08,w,h,.06);box(g,C.white,x,y,z+.13,.055,h,.025);box(g,C.white,x,y,z+.14,w,.05,.025);}
function house(g,t,{body=true,door=true,windows=true}={}){
 box(g,'#e3d9bd',0,.11,0,3.95,.22,3.45);box(g,C.white,0,.28,0,3.65,.17,3.18);
 if(body)box(g,C.cream,0,1.62,-.12,3.18,2.58,2.53);
 box(g,t.color,0,2.90,-.12,3.48,.28,2.80);
 if(door){box(g,C.frame,0,1.15,1.21,.96,1.67,.17);box(g,t.color,0,1.15,1.33,.73,1.45,.10);ball(g,C.gold,.23,1.12,1.40,.055);box(g,C.white,0,.41,1.42,1.45,.14,.35);box(g,'#d4c6a2',0,.27,1.60,1.68,.14,.28);}
 if(windows){for(const s of [-1,1])window(g,s*1.05,1.65,1.22,.58,.95);for(const s of [-1,1])box(g,C.glass,s*1.60,1.72,-.22,.07,1.10,1.30);}
}
function plaque(g,c,symbol){box(g,C.white,0,2.62,1.33,1.12,.64,.12);symbol?.(g,c,0,2.64,1.42);}
function person(g,c,x,y,z,r=.14){ball(g,c,x,y+.20,z,r);const m=box(g,c,x,y-.04,z,r*1.8,.30,.10);return m;}

function decorate(g,t){
 const id=t.id;
 if(id==='grade7'){
  dome(g,t.color,0,2.98,-.12,1.73,.74);for(const[i,c]of ['#ee9198','#f2c05d','#91bb7b','#77c1cf','#ab99d3'].entries())torus(g,c,0,3.67,.06,1.30-i*.16,.085,Math.PI);
  for(const s of [-1,1]){ball(g,C.white,s*1.22,3.66,.06,.34,.22,.25);star(g,C.gold,s*1.12,2.76,1.44,.20);}plaque(g,t.color,(g,c,x,y,z)=>star(g,c,x,y,z,.23));
 }else if(id==='grade8'){
  pitched(g,'#5b9667',3.45);for(const s of [-1,1]){box(g,C.wood,s*1.42,1.60,1.28,.16,2.65,.18);rod(g,C.wood,[s*1.42,2.8,1.34],[0,3.53,1.34],.075);}gear(g,C.gold,0,3.83,1.42,.53);plaque(g,t.color,(g,c,x,y,z)=>gear(g,c,x,y,z,.19));
 }else if(id==='grade9'){
  box(g,'#5676b4',0,3.13,0,2.7,.55,2.60);for(const s of [-1,1]){cyl(g,t.color,s*1.38,2.65,-.10,.48,4.65);roofcone(g,'#5263a4',s*1.38,5.0,-.10,.68,1.05);ball(g,C.gold,s*1.38,5.6,-.10,.12);window(g,s*1.38,3.23,.35,.32,.66);}star(g,C.gold,0,4.00,1.36,.57);plaque(g,t.color,(g,c,x,y,z)=>star(g,c,x,y,z,.23));
 }else if(id==='academic'){
  book(g,t.color,0,3.28,0,2.02);cyl(g,C.wood,1.21,3.83,-.65,.15,1.58);roofcone(g,C.gold,1.21,4.79,-.65,.17,.40);plaque(g,t.color,(g,c,x,y,z)=>{box(g,c,x,y,z,.48,.28,.06);box(g,C.white,x,y,z+.06,.04,.30,.03);});
 }else if(id==='student-affairs'){
  pitched(g,t.color,3.39);for(const s of [-1,1]){cyl(g,C.white,s*1.50,1.48,1.23,.12,2.40);ball(g,C.gold,s*1.50,2.77,1.23,.17);}const shield=new THREE.Shape();shield.moveTo(-.82,.7);shield.lineTo(.82,.7);shield.lineTo(.68,-.17);shield.lineTo(0,-.8);shield.lineTo(-.68,-.17);shield.closePath();mesh(g,new THREE.ExtrudeGeometry(shield,{depth:.12,bevelEnabled:false}),t.color,0,3.75,.55);heart(g,C.white,0,3.83,.71,.34);plaque(g,t.color,(g,c,x,y,z)=>heart(g,c,x,y,z,.19));
 }else if(id==='general'){
  pitched(g,t.color,3.41);for(const s of [-1,1])box(g,C.wood,s*1.10,3.75,-.6,.42,.97,.47);rod(g,C.frame,[-.54,3.35,1.33],[.47,4.36,1.33],.10);box(g,C.frame,.51,4.36,1.33,.57,.24,.22);rod(g,C.gold,[-.46,4.32,1.47],[.46,3.40,1.47],.07);plaque(g,t.color,(g,c,x,y,z)=>gear(g,c,x,y,z,.19));
 }else if(id==='principal'){
  dome(g,t.color,0,2.98,-.12,1.67,1.08);cyl(g,C.white,0,4.10,-.12,.27,.27);star(g,C.gold,0,4.66,-.04,.49);for(const s of [-1,1])cyl(g,C.white,s*1.32,1.63,1.39,.10,2.48);box(g,t.color,0,2.91,1.34,3.09,.25,.47);plaque(g,t.color,(g,c,x,y,z)=>star(g,c,x,y,z,.23));
 }else if(id==='personnel'){
  box(g,t.color,0,3.33,0,2.8,.56,2.57);for(let i=0;i<3;i++)box(g,['#c7b9e6',C.white,t.color][i],-.78+i*.79,3.70,-.22,.63,.24,1.36);person(g,C.white,-.31,4.07,.16,.20);person(g,C.gold,.30,4.07,.16,.20);plaque(g,t.color,(g,c,x,y,z)=>{person(g,c,x-.18,y,z,.08);person(g,c,x+.18,y,z,.08);});
 }else if(id==='accounting'){
  pitched(g,t.color,3.4);for(let i=-1;i<=1;i++){rod(g,C.wood,[i*.45,3.70,.3],[i*.45,4.46,.3],.035);for(let j=0;j<2;j++)ball(g,j?t.color:C.gold,i*.45,3.84+j*.38,.34,.13,.13,.08);}box(g,C.wood,0,3.60,.30,1.46,.12,.12);box(g,C.wood,0,4.55,.30,1.46,.12,.12);cyl(g,C.gold,1.12,3.74,-.5,.35,.12).rotation.x=Math.PI/2;plaque(g,t.color,(g,c,x,y,z)=>{const coin=cyl(g,c,x,y,z,.22,.05);coin.rotation.x=Math.PI/2;});
 }else if(id==='counseling'){
  for(const s of [-1,1])dome(g,s<0?'#e9b4c6':'#c0c5dd',s*.67,3.02,-.15,1.12,.94);heart(g,C.white,0,3.92,.46,.50);box(g,'#e8d8cd',0,.52,1.44,1.6,.13,.3);plaque(g,t.color,(g,c,x,y,z)=>heart(g,c,x,y,z,.21));
 }else if(id==='health'){
  dome(g,C.white,0,2.98,0,1.75,1.02);box(g,t.color,0,3.55,.82,.38,1.12,.15);box(g,t.color,0,3.55,.82,1.12,.38,.16);plaque(g,t.color,(g,c,x,y,z)=>{box(g,c,x,y,z,.16,.45,.07);box(g,c,x,y,z,.45,.16,.07);});
 }else if(id==='shop'){
  box(g,t.color,0,3.16,-.1,3.36,.30,2.70);for(let i=0;i<7;i++){const awning=box(g,i%2?C.white:t.color,-1.44+i*.48,2.50,1.18,.48,.16,1.08);awning.rotation.x=.18;ball(g,i%2?C.white:t.color,-1.44+i*.48,2.35,1.69,.22,.18,.11);}box(g,t.color,.85,3.60,-.10,.95,.90,.36);torus(g,C.white,.85,4.13,-.10,.25,.06,Math.PI);plaque(g,t.color,(g,c,x,y,z)=>box(g,c,x,y,z,.43,.28,.07));
 }else if(id==='music'){
  const lid=box(g,t.color,0,3.31,-.12,3.48,.22,2.68);lid.rotation.z=.18;for(let i=0;i<8;i++){box(g,C.white,-1.40+i*.40,.49,1.24,.36,.25,.94);if(i<7&&![2,6].includes(i))box(g,C.ink,-1.20+i*.40,.66,1.0,.19,.18,.51);}for(const[x,y]of [[-.61,4.04],[.57,4.35]]){ball(g,C.gold,x-.15,y-.52,.35,.28,.18,.12);box(g,C.gold,x+.08,y-.02,.35,.09,1.04,.10);}rod(g,C.gold,[-.52,4.54,.35],[.67,4.85,.35],.09);plaque(g,t.color,(g,c,x,y,z)=>{ball(g,c,x-.12,y-.10,z,.12,.08,.05);box(g,c,x,y+.06,z,.06,.35,.05);});
 }else if(id==='art'){
  pitched(g,'#bc776a',3.38);const palette=ball(g,'#f5d6a5',-.10,4.07,0,1.04,.66,.18);palette.rotation.z=.16;for(const[i,c]of ['#e99286','#82ad76','#78b5cf','#bf8cc5'].entries())ball(g,c,-.68+i*.42,4.20+(i%2)*.15,.20,.16,.13,.05);rod(g,C.wood,[1.00,3.08,.23],[1.30,4.78,.23],.10);roofcone(g,'#a9b9cc',1.32,4.97,.23,.14,.36);for(const s of [-1,1])rod(g,C.wood,[s*.49,.50,1.30],[s*.27,2.42,1.30],.045);box(g,C.white,0,1.83,1.50,.78,.63,.09);star(g,t.color,0,1.83,1.57,.22);plaque(g,t.color,(g,c,x,y,z)=>ball(g,c,x,y,z,.25,.14,.05));
 }else if(id==='library'){
  for(const s of [-1,1]){box(g,t.color,s*1.12,1.83,-.17,.86,2.78,2.56);window(g,s*1.12,2.06,1.22,.55,1.65);}book(g,t.color,0,3.53,-.1,2.05);box(g,C.gold,0,3.20,-.2,.34,1.07,2.72);for(let i=0;i<3;i++)box(g,['#e8c18c','#9ab9b4','#c29ed0'][i],-1.31+i*.35,.85,1.25,.27,.90,.39);plaque(g,t.color,(g,c,x,y,z)=>{box(g,c,x,y,z,.50,.30,.07);box(g,C.white,x,y,z+.05,.04,.32,.025);});
 }else if(id==='computer'){
  box(g,t.color,0,3.13,0,3.38,.36,2.65);box(g,C.ink,0,4.02,-.03,2.32,1.57,.27);box(g,'#9dd5de',0,4.02,.13,2.03,1.27,.05);box(g,C.white,-.30,4.11,.18,.46,.10,.025);box(g,C.white,.18,3.89,.18,.83,.10,.025);box(g,C.ink,0,3.24,-.03,.29,.48,.30);for(let i=0;i<6;i++)for(let j=0;j<2;j++)box(g,j?C.frame:C.white,-1.16+i*.46,.54,1.14+j*.22,.38,.10,.18);rod(g,C.gold,[1.30,3.30,-.78],[1.30,4.76,-.78],.045);ball(g,C.gold,1.30,4.86,-.78,.13);plaque(g,t.color,(g,c,x,y,z)=>box(g,c,x,y,z,.46,.29,.06));
 }else if(id==='laboratory'){
  dome(g,'#d2e6df',0,2.98,-.13,1.72,.90);for(const[x,r,h,c]of [[-1.0,.21,1.51,'#7bb8c2'],[-.39,.17,1.09,'#c3a0d1']]){cyl(g,C.white,x,3.94,-.13,r,h);cyl(g,c,x,3.59,-.13,r*.84,.53);torus(g,C.frame,x,3.94+h/2,-.13,r,.035).rotation.x=Math.PI/2;}ball(g,t.color,.79,3.94,-.13,.55,.56,.43);cyl(g,C.white,.79,4.61,-.13,.18,.69);cyl(g,t.color,.79,4.98,-.13,.25,.12);plaque(g,t.color,(g,c,x,y,z)=>{ball(g,c,x,y-.10,z,.18,.15,.07);box(g,c,x,y+.08,z,.10,.25,.06);});
 }else if(id==='woodwork'){
  pitched(g,C.wood,3.44);for(const s of [-1,1]){box(g,'#b78d63',s*1.44,1.62,1.32,.21,2.65,.22);rod(g,'#b78d63',[s*1.44,2.88,1.32],[0,3.60,1.32],.09);}box(g,C.wood,0,3.82,0,1.68,.29,.69);box(g,'#c2a97a',0,4.06,0,.76,.30,.59);box(g,C.frame,.27,4.22,0,.12,.13,.71);plaque(g,t.color,(g,c,x,y,z)=>{box(g,c,x,y,z,.55,.13,.08);box(g,c,x,y+.14,z,.22,.16,.08);});
 }else if(id==='cooking'){
  cyl(g,C.white,0,3.52,0,.72,.66);for(const[x,y,z,r]of [[-.65,4.0,0,.58],[0,4.23,0,.73],[.65,4.0,0,.58],[0,4.03,-.5,.56]])ball(g,C.white,x,y,z,r,r*.76,r);box(g,t.color,0,3.16,-.1,3.39,.30,2.66);const pot=cyl(g,'#789398',.93,3.51,.75,.43,.54);torus(g,C.white,.93,3.8,.75,.44,.05).rotation.x=Math.PI/2;for(const s of [-1,1])box(g,C.ink,.93+s*.52,3.57,.75,.25,.12,.18);plaque(g,t.color,(g,c,x,y,z)=>{box(g,c,x,y,z,.44,.26,.08);ball(g,c,x,y+.17,z,.13,.05,.05);});
 }else if(id==='technology'){
  box(g,t.color,-.67,3.40,-.20,1.86,.88,2.37);box(g,'#6f969a',.79,3.07,-.08,1.26,.34,2.58);gear(g,C.gold,-.66,4.04,1.09,.69);box(g,C.frame,.77,3.49,-.22,1.19,.08,1.45).rotation.x=.3;for(let i=0;i<3;i++)box(g,'#85c4d0',.40+i*.32,3.57,-.18,.25,.05,1.20).rotation.x=.3;rod(g,C.wood,[1.2,3.1,.63],[1.2,4.1,.63],.09);rod(g,C.wood,[1.2,4.1,.63],[.8,4.55,.63],.09);ball(g,C.gold,.8,4.55,.63,.17);plaque(g,t.color,(g,c,x,y,z)=>gear(g,c,x,y,z,.19));
 }else if(id==='meeting'){
  const hall=cyl(g,t.color,0,2.03,-.1,1.46,3.3);hall.scale.z=.84;dome(g,'#b8c8ce',0,3.70,-.10,1.68,.81);for(const s of [-1,1]){box(g,C.white,s*1.44,1.77,-.10,.73,2.76,2.14);window(g,s*1.44,1.92,1.02,.42,1.25);}box(g,C.frame,0,1.11,1.19,.95,1.49,.12);box(g,C.glass,0,1.11,1.29,.73,1.28,.08);torus(g,C.gold,0,4.65,-.10,.37,.09).rotation.x=Math.PI/2;plaque(g,t.color,(g,c,x,y,z)=>{torus(g,c,x,y,z,.21,.04);});
 }else if(id==='office'){
  box(g,t.color,0,3.16,0,3.37,.34,2.72);box(g,'#b9c1d5',1.19,3.59,-.40,.72,1.10,1.01);for(let i=0;i<3;i++)box(g,C.white,1.19,3.28+i*.32,.13,.48,.06,.035);box(g,C.white,-.18,2.94,1.36,2.53,.18,.63);plaque(g,t.color,(g,c,x,y,z)=>{box(g,c,x,y,z,.42,.32,.07);for(let i=0;i<2;i++)box(g,C.white,x,y+.07-i*.13,z+.05,.29,.025,.01);});
 }else if(id==='community'){
  for(const s of [-1,1]){box(g,s<0?'#abc492':'#cfbc8e',s*.83,1.75,-.16,1.42,2.76,2.52);const r=box(g,t.color,s*.83,3.31,-.16,1.77,.30,2.76);r.rotation.z=s*.17;}torus(g,C.white,-.31,4.02,0,.46,.11);torus(g,C.gold,.31,4.02,.11,.46,.11);plaque(g,t.color,(g,c,x,y,z)=>heart(g,c,x,y,z,.20));
 }else if(id==='storage'){
  const roof=new THREE.Mesh(new THREE.CylinderGeometry(1,1,2.68,20,1,false,0,Math.PI),material(t.color));roof.rotation.z=Math.PI/2;roof.position.set(0,2.93,-.12);roof.scale.set(1,1,1.49);g.add(roof);for(let i=0;i<3;i++)box(g,C.wood,-1.14+i*1.14,.87,1.22,.72,.89,.63);box(g,C.white,-1.14,1.44,1.22,.54,.12,.55);plaque(g,t.color,(g,c,x,y,z)=>{box(g,c,x,y,z,.46,.30,.06);box(g,C.white,x,y+.03,z+.05,.04,.26,.02);});
 }else if(id==='inclusive'){
  for(const s of [-1,1]){const leaf=ball(g,s<0?'#8fbf91':'#c2d4a1',s*.62,3.47,-.1,1.0,.45,.95);leaf.rotation.z=s*.20;}rod(g,C.wood,[0,3.52,.15],[0,4.53,.15],.07);for(const s of [-1,1]){const leaf=ball(g,t.color,s*.28,4.24,.15,.32,.17,.07);leaf.rotation.z=s*.4;}star(g,C.gold,0,4.75,.15,.35);const ramp=box(g,'#cfddc9',0,.43,1.16,1.54,.18,1.0);ramp.rotation.x=.15;box(g,C.glass,0,1.30,1.32,1.06,1.65,.11);plaque(g,t.color,(g,c,x,y,z)=>star(g,c,x,y,z,.21));
 }else if(id==='kindergarten'){
  for(const[x,y,c]of [[-1.14,3.18,'#eea0a4'],[0,3.72,'#f5cd71'],[1.14,3.18,'#9ec4b3']]){box(g,c,x,y,0,1.05,1.12,2.75);ball(g,C.white,x,y+.75,0,.29);}for(const s of [-1,1]){const rim=cyl(g,C.white,s*1.08,1.65,1.29,.37,.10);rim.rotation.x=Math.PI/2;const pane=cyl(g,C.glass,s*1.08,1.65,1.37,.27,.07);pane.rotation.x=Math.PI/2;}plaque(g,t.color,(g,c,x,y,z)=>{ball(g,c,x,y,z,.23);});
 }else if(id==='gym'){
  box(g,t.color,0,1.90,-.14,3.50,3.05,2.68);dome(g,C.white,0,3.43,-.14,1.84,1.17);for(const s of [-1,1]){for(let i=0;i<3;i++)box(g,s<0?'#e6bc8d':'#a3b5b4',s*1.59,.55+i*.26,-.65+i*.37,.58,.27,.49);window(g,s*1.12,1.83,1.25,.64,1.22);}ball(g,C.gold,0,4.89,-.14,.46);torus(g,C.wood,0,4.89,-.14,.47,.025);box(g,C.white,0,2.23,1.35,.71,.54,.08);torus(g,t.color,0,2.04,1.52,.25,.05).rotation.x=Math.PI/2;plaque(g,t.color,(g,c,x,y,z)=>star(g,c,x,y,z,.21));
 }else if(id==='sports'){
  box(g,t.color,0,3.17,0,3.3,.32,2.68);box(g,C.ink,0,3.82,-.1,1.95,.85,.18);for(let i=0;i<2;i++)box(g,C.gold,-.47+i*.94,3.82,.02,.45,.42,.035);for(const s of [-1,1])rod(g,C.white,[s*.73,3.3,-.1],[s*.73,4.33,-.1],.045);ball(g,'#eabf70',1.22,3.73,.35,.44);torus(g,C.white,1.22,3.73,.35,.45,.035);plaque(g,t.color,(g,c,x,y,z)=>star(g,c,x,y,z,.20));
 }else if(id==='recycling'){
  pitched(g,t.color,3.43);for(const s of [-1,1]){const leaf=ball(g,'#9fc77c',s*.34,4.08,.16,.58,.25,.10);leaf.rotation.z=s*.38;}for(let i=0;i<3;i++){cyl(g,['#6a9ab3','#d9b56b','#8cb078'][i],-1.0+i,1.02,1.12,.35,1.18);cyl(g,C.white,-1.0+i,1.65,1.12,.37,.11);}plaque(g,t.color,(g,c,x,y,z)=>{for(let i=0;i<3;i++){const a=i*Math.PI*2/3;roofcone(g,c,x+Math.cos(a)*.16,y+Math.sin(a)*.16,z,.08,.18).rotation.z=a-Math.PI/2;}});
 }else if(id==='media'){
  box(g,t.color,0,3.14,0,3.35,.32,2.70);box(g,C.ink,0,3.80,-.12,2.42,1.10,.24);for(const s of [-1,1]){const curtain=box(g,'#bf718d',s*.90,3.80,.06,.50,.98,.09);curtain.rotation.z=s*.08;cyl(g,C.gold,s*1.34,4.18,-.1,.18,.44).rotation.z=s*.5;}box(g,C.white,0,3.86,.07,1.28,.64,.07);plaque(g,t.color,(g,c,x,y,z)=>{const play=roofcone(g,c,x,y,z,.18,.36);play.rotation.z=-Math.PI/2;});
 }else if(id==='language'){
  pitched(g,t.color,3.42);for(const[s,c]of [[-1,'#ecbd92'],[1,'#b3cfcb']]){box(g,c,s*.64,4.02,0,1.13,.65,.20);const tail=roofcone(g,c,s*.78,3.64,.03,.15,.28);tail.rotation.z=s*.30;}plaque(g,t.color,(g,c,x,y,z)=>{box(g,c,x,y+.03,z,.47,.22,.06);roofcone(g,c,x-.08,y-.12,z,.08,.15);});
 }else if(id==='boardgame'){
  pitched(g,t.color,3.42);const dice=box(g,C.white,0,4.09,-.12,1.10,1.10,1.10);dice.rotation.y=.20;for(const[x,y]of [[-.23,3.86],[0,4.09],[.23,4.32]])ball(g,C.ink,x,y,.47,.07,.07,.025);for(let i=0;i<4;i++)for(let j=0;j<2;j++)box(g,(i+j)%2?C.frame:C.white,-1.2+i*.8,.50,.95+j*.38,.75,.10,.33);plaque(g,t.color,(g,c,x,y,z)=>{box(g,c,x,y,z,.30,.30,.04);ball(g,C.white,x,y,z+.05,.035);});
 }else if(id==='history'){
  for(let i=0;i<3;i++)box(g,i%2?t.color:C.cream,0,3.20+i*.33,-.11,2.8-i*.6,.34,2.5-i*.5);const clock=cyl(g,C.white,0,4.47,-.11,.53,.15);clock.rotation.x=Math.PI/2;torus(g,C.gold,0,4.47,-.02,.55,.065);rod(g,C.frame,[0,4.47,.08],[0,4.81,.08],.035);rod(g,C.frame,[0,4.47,.08],[.25,4.32,.08],.035);for(const s of [-1,1])cyl(g,C.white,s*1.27,1.64,1.34,.11,2.45);plaque(g,t.color,(g,c,x,y,z)=>star(g,c,x,y,z,.20));
 }else if(id==='infrastructure'){
  box(g,t.color,0,3.13,-.1,3.34,.32,2.67);for(let i=0;i<3;i++){box(g,C.frame,-.95+i*.95,3.66,-.28,.64,.68,.61);for(let j=0;j<3;j++)box(g,C.glass,-.95+i*.95,3.43+j*.20,.05,.48,.055,.04);}cyl(g,C.gold,1.24,4.16,.35,.14,.56);ball(g,'#e69b7c',1.24,4.52,.35,.20);plaque(g,t.color,(g,c,x,y,z)=>{roofcone(g,c,x,y,z,.25,.41);});
 }
}

/** Bake per material once per type: instances share immutable geometry and materials. */
function templateFor(id){
 if(templates.has(id))return templates.get(id);
 const t=THEME_MAP[id],raw=new THREE.Group();house(raw,t);decorate(raw,t);raw.updateMatrixWorld(true);
 const bounds=new THREE.Box3().setFromObject(raw),size=bounds.getSize(new THREE.Vector3());
 const sx=(t.footprint.width-.05)/size.x,sz=(t.footprint.depth-.05)/size.z,sy=(t.footprint.height-.04)/size.y;
 const center=bounds.getCenter(new THREE.Vector3());const normalization=new THREE.Matrix4().makeScale(sx,sy,sz).multiply(new THREE.Matrix4().makeTranslation(-center.x,-bounds.min.y,-center.z));
 const byMaterial=new Map();
 raw.traverse(o=>{if(!o.isMesh)return;const geometry=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();geometry.applyMatrix4(o.matrixWorld);geometry.applyMatrix4(normalization);geometry.deleteAttribute('uv');geometry.clearGroups();const list=byMaterial.get(o.material)||[];list.push(geometry);byMaterial.set(o.material,list);});
 const baked=new THREE.Group();for(const[mat,geometries]of byMaterial){const geometry=mergeGeometries(geometries,false);if(!geometry)throw Error(`無法合併模型：${id}`);for(const part of geometries)part.dispose();const m=new THREE.Mesh(geometry,mat);m.castShadow=true;m.receiveShadow=true;baked.add(m);}
 baked.name=`miniature-${id}`;templates.set(id,baked);return baked;
}

export function createRoomBuilding(room,{preview=false}={}){
 const id=classifyRoom(room),theme=THEME_MAP[id],group=templateFor(id).clone(true);
 group.userData={theme:id,themeName:theme.name,roomId:String(room?.id||''),footprint:{...theme.footprint},preview:Boolean(preview)};
 return group;
}
