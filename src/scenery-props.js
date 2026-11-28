import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {planBody,curvedRoof,vessel,leafRoof,curvedTube,fabricCanopy,organicCrown,archGeometry} from './model-shapes.js';

const type=(id,name,category,width,depth,height,description)=>({id,name,category,footprint:{width,depth,height},description});
export const SCENERY_TYPES=[
 type('takoyaki','丸丸章魚燒車','food',4.6,3.6,5.1,'紅木攤車、章魚燒圓盤、金黃丸子與小醬瓶。'),
 type('squid','海風烤魷魚車','food',4.6,3.6,5.1,'綠色斜棚、烤網、三尾立體魷魚與調味瓶。'),
 type('sweetpotato','暖暖地瓜爐','food',3.6,3.6,4.1,'黑圓桶爐、掀起的爐蓋、地瓜與獨立小秤臺。'),
 type('pepperbun','圓圓胡椒餅車','food',5.0,3.8,5.2,'紅棚綠櫃、雙圓窯與金黃餅盤。'),
 type('corn','金穗烤玉米車','food',4.6,3.6,5.1,'黃車條紋棚、烤網與帶玉米粒紋理的玉米。'),
 type('drinks','元氣飲料小車','food',4.6,3.6,5.4,'藍白傘、彩色飲料杯、吸管與圓弧服務檯。'),
 type('bookswap','故事交換書車','learning',4.6,3.6,4.8,'雙層書架、彩色書脊、翻開大書招牌與推車把手。'),
 type('plants','小小盆栽攤','garden',4.8,3.6,4.4,'階梯木架、多種葉形、花朵與小屋形吊牌。'),
 type('ringtoss','友誼套圈圈','game',4.8,4.0,4.9,'條紋頂棚、目標瓶、彩色套圈與展示星章。'),
 type('duckpond','快樂釣鴨池','game',6.6,4.8,4.5,'淺藍水池、漂浮黃鴨、短釣竿與遮陽傘。'),
 type('windmill','微風旋轉風車','landmark',5.5,4.8,8.5,'木紋塔身、四片彩色葉片與圓形園圃。'),
 type('starfountain','星願小噴泉','landmark',7.0,7.0,5.4,'雙層圓池、星形水柱、立體水滴與彩色花邊。'),
 type('rainbowgate','彩虹拍照門','landmark',8.0,2.8,6.8,'六色拱門、雲朵底座、星星與拍照腳印。'),
 type('benchgarden','樹蔭長椅花園','garden',8.0,5.0,6.8,'雙樹樹蔭、實體長椅、花圃與小小友善牌。'),
];

const META=new Map(SCENERY_TYPES.map(t=>[t.id,t])),templates=new Map(),materials=new Map(),geometryCache=new Map();
const C={cream:'#fff1ce',white:'#fff9e8',ink:'#30485c',metal:'#8aa5ad',wood:'#b57649',lightwood:'#dfb171',gold:'#f4bf55',red:'#dd675b',green:'#4b9a70',blue:'#4aacc9',pink:'#e8a2aa',leaf:'#74b96c',water:'#75d4de',purple:'#a48ac9'};
const cube=new RoundedBoxGeometry(1,1,1,2,.07),sphere=new T.SphereGeometry(1,12,8),cylinder=new T.CylinderGeometry(1,1,1,16),cone=new T.ConeGeometry(1,1,16);
function mat(color){if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,roughness:color===C.metal?.35:color===C.water?.27:.78,metalness:color===C.metal?.28:0}));return materials.get(color);}
function mesh(g,geometry,color,x,y,z,sx=1,sy=1,sz=1){const m=new T.Mesh(geometry,mat(color));m.position.set(x,y,z);m.scale.set(sx,sy,sz);g.add(m);return m;}
const box=(g,c,x,y,z,w,h,d)=>mesh(g,cube,c,x,y,z,w,h,d);
const ball=(g,c,x,y,z,r,ry=r,rz=r)=>mesh(g,sphere,c,x,y,z,r,ry,rz);
const cyl=(g,c,x,y,z,r,h)=>mesh(g,cylinder,c,x,y,z,r,h,r);
function ring(g,c,x,y,z,r,t=.06,arc=Math.PI*2){const key=`ring-${r}-${t}-${arc}`;if(!geometryCache.has(key))geometryCache.set(key,new T.TorusGeometry(r,t,6,32,arc));return mesh(g,geometryCache.get(key),c,x,y,z);}
function rod(g,c,a,b,r=.055){const A=new T.Vector3(...a),B=new T.Vector3(...b),d=B.clone().sub(A);const m=cyl(g,c,...A.add(B).multiplyScalar(.5).toArray(),r,d.length());m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return m;}
function star(g,c,x,y,z,r=.35){
 if(!geometryCache.has('star')){const s=new T.Shape();for(let i=0;i<10;i++){const a=Math.PI/2+i*Math.PI/5,rad=i%2?.43:1;i?s.lineTo(Math.cos(a)*rad,Math.sin(a)*rad):s.moveTo(Math.cos(a)*rad,Math.sin(a)*rad);}s.closePath();geometryCache.set('star',new T.ExtrudeGeometry(s,{depth:.15,bevelEnabled:false}));}
 return mesh(g,geometryCache.get('star'),c,x,y,z,r,r,r);
}
function label(g,text,c,x,y,z,w=3.25,h=.62){
 box(g,c,x,y,z,w+.15,h+.14,.16);box(g,C.cream,x,y,z+.095,w,h,.06);
 if(typeof document==='undefined')return;
 const canvas=document.createElement('canvas');canvas.width=768;canvas.height=192;const ctx=canvas.getContext('2d');if(!ctx)return;ctx.fillStyle=C.cream;ctx.fillRect(0,0,768,192);ctx.fillStyle=C.ink;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`900 ${text.length>6?70:84}px "Microsoft JhengHei","Noto Sans TC",sans-serif`;ctx.fillText(text,384,104,720);const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
 const face=new T.Mesh(new T.PlaneGeometry(w*.97,h*.92),new T.MeshBasicMaterial({map:texture,toneMapped:false}));face.position.set(x,y,z+.132);face.userData.isLabel=true;g.add(face);
}
function wheel(g,x,z){const tire=cyl(g,C.ink,x,.42,z,.42,.16);tire.rotation.z=Math.PI/2;const cap=cyl(g,C.metal,x+Math.sign(x)*.09,.42,z,.19,.035);cap.rotation.z=Math.PI/2;for(let i=0;i<6;i++){const a=i*Math.PI/3;rod(g,C.metal,[x+Math.sign(x)*.10,.42,z],[x+Math.sign(x)*.10,.42+Math.cos(a)*.32,z+Math.sin(a)*.32],.022);}}
function canopy(g,color,{striped=false}={}){
 for(const x of [-1.72,1.72])for(const z of [-1.12,1.12])rod(g,C.wood,[x,.74,z],[x,4.1,z],.075);
 for(const z of [-1.12,1.12])rod(g,C.wood,[-1.72,.74,z],[1.72,.74,z],.06);
 for(const x of [-1.72,1.72])rod(g,C.wood,[x,.74,-1.12],[x,.74,1.12],.06);
 for(let i=0;i<10;i++){
  const c=striped&&i%2?C.cream:color,x=-1.86+i*.414;
  mesh(g,fabricCanopy(.416,3.12,.38),c,x,4.45,0);
  const fringe=new T.Shape();fringe.moveTo(-.208,0);fringe.lineTo(.208,0);fringe.lineTo(.208,-.12);fringe.quadraticCurveTo(0,-.46,-.208,-.12);fringe.closePath();
  mesh(g,new T.ExtrudeGeometry(fringe,{depth:.05,bevelEnabled:false,curveSegments:8}),c,x,3.99,1.56);
 }
 rod(g,C.lightwood,[-2.10,4.44,0],[2.10,4.44,0],.065);
 for(const s of [-1,1])mesh(g,curvedTube([[s*1.73,4.04,-1.3],[s*1.73,4.47,0],[s*1.73,4.04,1.3]],.045),C.wood,0,0,0);
}
function cart(g,color,{roof=true,roofColor=color,striped=false,slats=false}={}){
 for(const x of [-1.65,1.65])for(const z of [-.84,.84])wheel(g,x,z);
 mesh(g,planBody('bean',3.2,2.10,.17),C.wood,0,.64,0);mesh(g,planBody('bean',3.25,2.08,1.04),color,0,.80,0);mesh(g,planBody('bean',3.72,2.50,.16),C.lightwood,0,1.88,0);
 if(slats){for(let i=0;i<8;i++)box(g,C.wood,-1.43+i*.41,1.33,1.075,.08,.88,.055);}
 for(const side of [-1,1])box(g,C.wood,side*1.57,1.35,1.10,.12,1.03,.10);
 if(roof)canopy(g,roofColor,{striped});
}
function grill(g,x=0,z=0,w=2.5,d=1.45){box(g,C.ink,x,2.18,z,w,.20,d);for(let i=0;i<9;i++)rod(g,C.metal,[x-w/2+.15+i*(w-.3)/8,2.31,z-d/2+.06],[x-w/2+.15+i*(w-.3)/8,2.31,z+d/2-.06],.024);for(let j=-1;j<=1;j++)rod(g,C.metal,[x-w/2+.06,2.31,z+j*d*.30],[x+w/2-.06,2.31,z+j*d*.30],.023);}
function bottle(g,c,x,y,z){cyl(g,c,x,y+.20,z,.14,.40);cyl(g,C.cream,x,y+.46,z,.09,.15);box(g,C.cream,x,y+.20,z+.135,.17,.15,.02);}
function bun(g,x,y,z,r=.22){ball(g,C.gold,x,y,z,r,r*.6,r);for(let i=0;i<4;i++)ball(g,C.cream,x-.08+i*.053,y+r*.53,z,.016,.012,.04);}
function pot(g,x,y,z,r=.30,flower=false){mesh(g,vessel(r,r*1.15),C.wood,x,y,z);cyl(g,C.lightwood,x,y+r*1.16,z,r*1.06,.09);rod(g,C.leaf,[x,y+r*1.18,z],[x,y+r*3.7,z],.035);for(const s of [-1,1]){const leaf=mesh(g,leafRoof(r*1.6,r*.7,r*.25),C.leaf,x+s*r*.42,y+r*2.1,z);leaf.rotation.z=s*.50;}if(flower){for(let i=0;i<6;i++){const a=i/6*Math.PI*2;ball(g,C.pink,x+Math.cos(a)*r*.48,y+r*3.4+Math.sin(a)*r*.48,z,r*.30,r*.30,r*.16);}ball(g,C.gold,x,y+r*3.4,z+.05,r*.24);}}
function duck(g,x,y,z,s=1){const d=new T.Group();d.position.set(x,y,z);d.scale.setScalar(s);g.add(d);ball(d,C.gold,0,.10,0,.25,.17,.33);ball(d,C.gold,0,.36,.17,.17);box(d,C.red,0,.34,.37,.20,.07,.19);for(const side of [-1,1])ball(d,C.ink,side*.11,.40,.29,.022);return d;}
function umbrella(g,x,y,z,color){rod(g,C.wood,[x,.35,z],[x,y,z],.08);for(let i=0;i<8;i++){const a=i*Math.PI/4;const panel=new T.SphereGeometry(1,6,5,a,Math.PI/4,0,Math.PI*.46);mesh(g,panel,i%2?C.cream:color,x,y-.65,z,1.7,.90,1.7);rod(g,C.wood,[x,y+.18,z],[x+Math.cos(a)*1.7,y-.54,z+Math.sin(a)*1.7],.025);}ball(g,C.gold,x,y+.28,z,.12);}

function decorate(g,id){
 if(id==='takoyaki'){
  cart(g,C.red,{roofColor:C.red,slats:true});box(g,C.ink,0,2.17,0,2.72,.20,1.45);
  for(let i=0;i<4;i++)for(let j=0;j<3;j++){const x=-.96+i*.64,z=-.46+j*.46;ring(g,C.metal,x,2.29,z,.215,.028).rotation.x=Math.PI/2;ball(g,C.gold,x,2.34,z,.19,.15,.19);ball(g,C.leaf,x+.04,2.47,z+.02,.025);}
  bottle(g,C.red,-1.55,2.11,-.7);bottle(g,C.wood,1.51,2.11,-.7);rod(g,C.wood,[1.30,2.20,.48],[1.63,3.05,.48],.04);box(g,C.metal,1.34,2.28,.48,.27,.21,.06);label(g,'丸丸章魚燒',C.red,0,4.44,1.54);
 }else if(id==='squid'){
  cart(g,C.green,{roofColor:C.green});grill(g);
  for(let i=0;i<3;i++){const x=-.84+i*.84;ball(g,C.pink,x,2.47,-.18,.23,.10,.43);mesh(g,cone,C.pink,x,2.46,-.60,.23,.13,.25).rotation.x=-Math.PI/2;for(let j=0;j<5;j++){const dx=(j-2)*.085;rod(g,C.pink,[x+dx,2.45,.15],[x+dx*1.4,2.46,.55+Math.abs(j-2)*.05],.035);}rod(g,C.wood,[x,2.44,-.85],[x,2.44,.82],.025);}
  bottle(g,C.wood,-1.55,2.12,-.75);bottle(g,C.red,1.55,2.12,-.75);label(g,'海風烤魷魚',C.green,0,4.44,1.54);
 }else if(id==='sweetpotato'){
  for(const x of [-1.16,1.16])wheel(g,x,0);mesh(g,planBody('oval',2.38,2.00,.13),C.wood,0,.35,0);mesh(g,vessel(1.02,1.70),C.ink,-.30,.50,0);mesh(g,archGeometry(.77,.85,.12,.08),C.metal,-.30,.71,1.01);mesh(g,archGeometry(.60,.68,.04),C.wood,-.30,.79,1.08);
  for(const y of [.56,1.1,1.86,2.20])ring(g,C.metal,-.30,y,0,1.025,.045).rotation.x=Math.PI/2;cyl(g,C.wood,-.30,2.23,0,.88,.08);
  for(let i=0;i<6;i++){const a=i*Math.PI/3;const potato=ball(g,i%2?C.red:C.wood,-.30+Math.cos(a)*.57,2.34,Math.sin(a)*.57,.16,.13,.31);potato.rotation.y=a;}
  const lid=cyl(g,C.ink,-.30,2.75,-.76,1.02,.10);lid.rotation.x=-.9;rod(g,C.metal,[-.72,3.16,-.79],[.12,3.16,-.79],.05);
  box(g,C.lightwood,1.13,1.44,.16,1.01,.14,1.23);rod(g,C.wood,[1.13,.42,.16],[1.13,1.42,.16],.10);box(g,C.green,1.13,1.66,.16,.65,.33,.67);cyl(g,C.metal,1.13,1.91,.16,.43,.09);const dial=cyl(g,C.cream,1.13,1.69,.53,.22,.05);dial.rotation.x=Math.PI/2;rod(g,C.ink,[1.13,1.69,.57],[1.23,1.79,.57],.017);
  label(g,'暖暖地瓜',C.wood,-.30,3.51,-.75,2.70,.57);
 }else if(id==='pepperbun'){
  cart(g,C.green,{roofColor:C.red,striped:true});
  for(const x of [-.85,.85]){cyl(g,C.wood,x,2.65,-.15,.71,1.20);ball(g,C.wood,x,3.20,-.15,.71,.45,.71);const opening=cyl(g,C.ink,x,2.72,.55,.40,.05);opening.rotation.x=Math.PI/2;ring(g,C.lightwood,x,2.72,.60,.43,.07);}
  box(g,C.metal,0,2.18,1.00,2.45,.10,.62);for(let i=0;i<6;i++)bun(g,-.95+i*.38,2.35,1.00,.17);label(g,'圓圓胡椒餅',C.red,0,4.44,1.54);
 }else if(id==='corn'){
  cart(g,C.gold,{roofColor:C.gold,striped:true});grill(g,0,0,2.75,1.45);
  for(let i=0;i<5;i++){const x=-1.03+i*.52;const corn=cyl(g,C.gold,x,2.48,-.05,.15,1.06);corn.rotation.x=Math.PI/2;for(let j=0;j<8;j++){const kernel=ring(g,C.lightwood,x,2.48,-.5+j*.13,.145,.024);kernel.rotation.y=0;}rod(g,C.wood,[x,2.48,-.9],[x,2.48,.75],.025);}
  for(const s of [-1,1]){ball(g,C.gold,s*1.42,3.18,-.80,.20,.55,.20);const leaf=ball(g,C.leaf,s*1.57,2.92,-.80,.13,.40,.06);leaf.rotation.z=s*.45;}
  bottle(g,C.wood,1.55,2.13,.72);label(g,'金穗烤玉米',C.gold,0,4.44,1.54);
 }else if(id==='drinks'){
  cart(g,C.blue,{roof:false});umbrella(g,-.55,4.55,-.45,C.blue);box(g,C.white,0,1.34,1.08,2.9,.68,.06);
  for(let i=0;i<6;i++){const x=-1.1+i*.44;const cup=cyl(g,[C.pink,C.gold,C.green][i%3],x,2.40,.45,.16,.46);cyl(g,C.white,x,2.65,.45,.18,.05);rod(g,C.cream,[x,2.62,.45],[x+.05,3.00,.45],.022);}
  box(g,C.cream,.95,2.39,-.65,.71,.61,.72);ball(g,C.blue,.95,2.63,-.27,.17,.17,.03);label(g,'元氣飲料站',C.blue,.20,3.15,1.17,2.88,.55);
 }else if(id==='bookswap'){
  cart(g,C.green,{roof:false});for(const y of [2.10,3.05]){mesh(g,planBody('bean',3.45,1.65,.08),C.lightwood,0,y-.06,-.15);for(let i=0;i<9;i++){const h=.53+(i%3)*.10;const b=box(g,[C.red,C.blue,C.gold,C.purple][i%4],-1.44+i*.36,y+h/2+.06,-.15,.27,h,.78);b.rotation.z=(i===8?-.14:0);box(g,C.cream,-1.44+i*.36,y+h*.7,-.15+.405,.15,.045,.03);}}
  for(const x of [-1.67,1.67])box(g,C.wood,x,2.75,-.15,.12,1.58,1.75);rod(g,C.metal,[1.75,1.80,-.9],[1.75,2.45,-.9],.07);rod(g,C.metal,[-1.75,2.45,-.9],[1.75,2.45,-.9],.07);
  for(const side of [-1,1]){const book=box(g,C.cream,side*.53,3.84,-.25,1.03,.16,1.0);book.rotation.z=side*.20;const cover=box(g,C.red,side*.53,3.73,-.25,1.10,.09,1.06);cover.rotation.z=side*.20;}label(g,'故事交換車',C.green,0,1.48,1.16,2.80,.55);
 }else if(id==='plants'){
  for(const x of [-1.72,1.72])for(const z of [-.90,.90])wheel(g,x,z);for(let j=0;j<3;j++){const y=.68+j*.43,z=.72-j*.72;box(g,C.lightwood,0,y,z,3.5,.16,.75);for(let i=0;i<4;i++)pot(g,-1.30+i*.86,y+.08,z,.24+(i%2)*.04,(i+j)%3===0);}
  for(const x of [-1.72,1.72])rod(g,C.wood,[x,.45,-1.05],[x,3.45,-1.05],.08);mesh(g,curvedTube([[-1.85,2.80,-1.05],[-1.70,3.51,-1.05],[0,3.91,-1.05],[1.70,3.51,-1.05],[1.85,2.80,-1.05]],.08),C.wood,0,0,0);label(g,'小小盆栽攤',C.green,0,3.35,-1.0,2.90,.59);for(const s of [-1,1])mesh(g,leafRoof(.95,.42,.16),C.leaf,s*1.40,3.60,-1.00);
 }else if(id==='ringtoss'){
  cart(g,C.purple,{roofColor:C.purple,striped:true});box(g,C.wood,0,2.15,-.20,2.90,.10,1.48);for(let i=0;i<4;i++)for(let j=0;j<2;j++)bottle(g,[C.blue,C.green,C.pink,C.gold][i],-1.05+i*.70,2.21,-.57+j*.65);
  for(let i=0;i<3;i++)ring(g,[C.red,C.blue,C.gold][i],-1.05+i*.66,2.30,1.08,.30,.047).rotation.x=Math.PI/2;star(g,C.gold,0,4.35,1.56,.44);label(g,'友誼套圈圈',C.purple,0,3.65,1.57,3.30,.55);
 }else if(id==='duckpond'){
  mesh(g,planBody('oval',4.85,3.0,.50),C.blue,0,.02,.20);mesh(g,planBody('oval',4.69,2.85,.13),C.white,0,.53,.20);mesh(g,planBody('oval',4.44,2.60,.035),C.water,0,.69,.20);for(let i=0;i<7;i++)duck(g,-1.40+(i%4)*.9,.81,-.35+Math.floor(i/4)*.93,.80);
  umbrella(g,-1.93,3.75,-1.04,C.red);for(const side of [-1,1]){rod(g,C.wood,[side*1.83,.83,1.68],[side*.9,2.40,.15],.04);rod(g,C.cream,[side*.9,2.40,.15],[side*.72,.89,-.08],.015);}label(g,'快樂釣鴨池',C.blue,0,1.39,1.75,2.9,.55);
 }else if(id==='windmill'){
  cyl(g,C.leaf,0,.15,0,2.10,.30);mesh(g,vessel(.99,4.20,'bell'),C.lightwood,0,.15,0);mesh(g,curvedRoof(2.67,2.28,.81),C.red,0,4.26,0);mesh(g,archGeometry(.64,1.28,.10),C.wood,0,.32,.95);mesh(g,archGeometry(.59,.70,.10,.08),C.cream,0,2.70,.69);mesh(g,archGeometry(.43,.54,.05),C.blue,0,2.78,.74);
  const rotor=new T.Group();rotor.position.set(0,4.00,1.38);g.add(rotor);for(let i=0;i<4;i++){const arm=new T.Group();arm.rotation.z=i*Math.PI/2+.23;rotor.add(arm);box(arm,C.wood,0,1.07,0,.13,2.18,.13);box(arm,[C.red,C.blue,C.gold,C.green][i],.27,1.40,.02,.60,1.45,.10);for(let j=0;j<5;j++)box(arm,C.cream,.27,.86+j*.27,.09,.61,.035,.025);}ball(rotor,C.gold,0,0,.18,.24,.24,.15);pot(g,-1.35,.29,.60,.25,true);pot(g,1.35,.29,.60,.25,true);label(g,'微風風車',C.wood,0,1.16,1.10,1.55,.45);
 }else if(id==='starfountain'){
  cyl(g,C.lightwood,0,.16,0,2.45,.32);cyl(g,C.blue,0,.43,0,2.25,.38);cyl(g,C.water,0,.66,0,2.08,.12);cyl(g,C.cream,0,1.08,0,.38,1.00);cyl(g,C.blue,0,1.63,0,1.18,.20);cyl(g,C.water,0,1.77,0,1.07,.08);cyl(g,C.cream,0,2.12,0,.20,.65);star(g,C.gold,0,2.82,.01,.59);
  for(let i=0;i<8;i++){const a=i*Math.PI/4,x=Math.cos(a),z=Math.sin(a);mesh(g,curvedTube([[x*.84,1.84,z*.84],[x*1.20,2.11,z*1.20],[x*1.63,.77,z*1.63]],.035),C.water,0,0,0);ball(g,C.water,x*1.69,.77,z*1.69,.10,.17,.10);const petal=mesh(g,leafRoof(.60,.35,.09),i%2?C.pink:C.gold,x*2.18,.61,z*2.18);petal.rotation.y=-a;}label(g,'星願小噴泉',C.blue,0,.53,2.31,1.8,.35);
 }else if(id==='rainbowgate'){
  for(const s of [-1,1]){box(g,C.blue,s*2.25,.11,0,1.40,.22,1.65);for(const dx of [-.35,0,.35])ball(g,C.white,s*2.25+dx,.36,.05,.46,.34,.48);}
  const colors=[C.red,C.gold,C.green,C.blue,C.purple,C.pink];for(let i=0;i<6;i++){const r=2.78-i*.20;ring(g,colors[i],0,2.20,0,r,.12,Math.PI);for(const side of [-1,1])cyl(g,colors[i],side*r,1.23,0,.12,2.0);}
  for(const side of [-1,1]){star(g,C.gold,side*2.9,3.60,.15,.30);box(g,C.gold,side*.64,.035,1.10,.25,.05,.46).rotation.y=side*.20;}label(g,'彩虹拍照門',C.blue,0,4.79,.16,2.35,.47);
 }else if(id==='benchgarden'){
  mesh(g,planBody('bean',5.7,3.1,.12),C.lightwood,0,0,0);for(const side of [-1,1]){mesh(g,curvedTube([[side*2.05,.2,-.62],[side*1.98,1.65,-.58],[side*2.24,2.72,-.56]],.15),C.wood,0,0,0);rod(g,C.wood,[side*2.01,1.61,-.58],[side*2.69,2.51,-.48],.10);mesh(g,organicCrown(1.12,side),C.leaf,side*2.05,3.23,-.62,1,1.12,.9);mesh(g,organicCrown(.79,2),C.green,side*2.65,2.89,-.48);mesh(g,planBody('bean',1.12,.66,.50),C.wood,side*2.06,.18,.95);for(let i=0;i<3;i++)pot(g,side*2.06-.32+i*.32,.77,.95,.14,true);}
  for(const x of [-1.20,1.20])for(const z of [-.05,.75])rod(g,C.ink,[x,.16,z],[x,1.00,z],.065);for(let i=0;i<5;i++)box(g,C.wood,0,1.02,-.10+i*.22,3.0,.12,.17);for(let i=0;i<3;i++)box(g,C.wood,0,1.34+i*.23,-.20,3.0,.15,.12);for(const side of [-1,1])rod(g,C.ink,[side*1.3,1.01,-.18],[side*1.3,1.90,-.18],.06);label(g,'一起坐坐吧',C.green,0,.49,1.10,2.00,.44);
 }
}

/** Merge raw parts by material once per type; labels retain generated canvas UVs. */
function templateFor(id){
 if(templates.has(id))return templates.get(id);const t=META.get(id),raw=new T.Group();decorate(raw,id);raw.updateMatrixWorld(true);
 const bounds=new T.Box3().setFromObject(raw,true),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
 const fit=new T.Matrix4().makeScale((t.footprint.width-.04)/size.x,(t.footprint.height-.04)/size.y,(t.footprint.depth-.04)/size.z).multiply(new T.Matrix4().makeTranslation(-center.x,-bounds.min.y,-center.z));
 const buckets=new Map(),labels=[];
 raw.traverse(o=>{if(!o.isMesh)return;if(o.userData.isLabel){const face=o.clone();face.geometry=o.geometry.clone();face.geometry.applyMatrix4(o.matrixWorld).applyMatrix4(fit);face.position.set(0,0,0);face.quaternion.identity();face.scale.set(1,1,1);face.castShadow=false;labels.push(face);return;}const geometry=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();geometry.applyMatrix4(o.matrixWorld).applyMatrix4(fit);geometry.deleteAttribute('uv');geometry.clearGroups();const list=buckets.get(o.material)||[];list.push(geometry);buckets.set(o.material,list);});
 const group=new T.Group();for(const [material,parts]of buckets){const geometry=mergeGeometries(parts,false);if(!geometry)throw Error(`模型合併失敗：${id}`);parts.forEach(p=>p.dispose());const m=new T.Mesh(geometry,material);m.castShadow=true;m.receiveShadow=true;group.add(m);}if(labels.length)group.add(...labels);group.name=`scenery-${id}`;templates.set(id,group);return group;
}
export function createSceneryProp(type){const id=typeof type==='string'?type:type?.id;if(!META.has(id))throw new TypeError(`未知的校園小物：${id}`);const t=META.get(id),group=templateFor(id).clone(true);group.userData={type:id,name:t.name,category:t.category,footprint:{...t.footprint}};return group;}
