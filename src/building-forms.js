import * as T from 'three';
import {planBody,archGeometry,curvedRoof,vessel,leafRoof,curvedTube} from './model-shapes.js';

// Main masses carry the identity; ornaments are attached later by the existing factory.
// All forms share the original local building envelope and face +Z.
export function addBuildingForm(g,t,h){
 const {mesh,box,ball,cyl,rod,torus}=h;
 const C={cream:'#fff1d5',white:'#fff9ec',glass:'#b5e2e7',frame:'#47747b',wood:'#986d48',gold:'#f6cf71',ink:'#3c5465',green:'#7eab78'};
 const body=(kind,x,z,w,d,height=2.45,c=C.cream,y=.35)=>mesh(g,planBody(kind,w,d,height),c,x,y,z);
 const roof=(x,y,z,w,d,rise=.6,c=t.color)=>mesh(g,curvedRoof(w,d,rise),c,x,y,z);
 const leaf=(x,y,z,w,d,c=t.color,tilt=0)=>{const m=mesh(g,leafRoof(w,d,.65),c,x,y,z);m.rotation.z=tilt;return m;};
 const tube=(c,points,r=.06)=>mesh(g,curvedTube(points,r),c,0,0,0);
 const arch=(x,y,z,w,height,c=C.frame)=>{mesh(g,archGeometry(w,height,.14,.10),c,x,y,z);mesh(g,archGeometry(w-.22,height-.18,.06),C.glass,x,y+.08,z-.02);};
 const port=(w=1.0,z=1.3)=>{arch(0,.4,z,w,1.8,t.color);ball(g,C.gold,w*.26,1.13,z+.12,.055);body('oval',0,z+.20,w*1.55,.55,.12,C.white,.20);};
 const roundWindows=(xs=[-1.03,1.03],z=1.18,y=1.75,r=.38)=>{for(const x of xs){torus(g,C.frame,x,y,z,r,.065);const pane=cyl(g,C.glass,x,y,z,r*.86,.07);pane.rotation.x=Math.PI/2;rod(g,C.white,[x-r*.8,y,z+.07],[x+r*.8,y,z+.07],.028);}};
 body('oval',0,0,3.98,3.43,.14,'#e3d9bd',0);
 body('oval',0,0,3.77,3.22,.13,C.white,.17);
 const id=t.id;
 if(id==='grade7'){
  body('cloud',-.79,-.05,1.91,2.36,2.36);body('cloud',.79,-.05,1.91,2.36,2.36);body('oval',0,-.12,1.2,2.6,2.3);
  for(const s of [-1,1]){ball(g,C.white,s*1.03,2.99,-.08,.80,.38,1.3);roundWindows([s*1.07],1.10,1.75,.34);}
  port(1.05,1.34);
 }else if(id==='grade8'){
  mesh(g,vessel(1.38,2.55,'trunk'),C.wood,0,.34,-.14,1,1,.88);
  for(let i=0;i<9;i++){const a=i/9*Math.PI*2;rod(g,t.color,[Math.cos(a)*1.30,.42,Math.sin(a)*1.15-.14],[Math.cos(a)*1.15,2.78,Math.sin(a)*1.02-.14],.065);}
  for(const s of [-1,1]){leaf(s*.55,2.98,-.1,2.6,2.55,s<0?t.color:C.green,s*.23);tube(C.gold,[[s*1.64,3.05,1.0],[s*.85,3.51,1.07],[0,3.65,1.08]],.035);}
  ball(g,t.color,0,2.96,-.14,1.52,.52,1.28);
  roundWindows([-1,1],.89,1.7,.29);port(.95,1.08);
 }else if(id==='grade9'){
  body('oval',0,-.13,2.68,2.65,2.62,'#6885c7');roof(0,2.91,-.12,2.87,2.78,.70,'#5263a4');port(1.08,1.26);
  for(const s of [-1,1])arch(s*.78,1.48,1.12,.42,.79);torus(g,C.gold,0,3.73,.82,.40,.075,Math.PI*1.6);
 }else if(id==='academic'||id==='library'){
  const big=id==='library';body('oval',0,-.18,.83,2.75,2.82,t.color);
  for(const s of [-1,1]){const wing=body('bean',s*.95,-.15,1.75,2.60,2.35,C.cream);wing.rotation.z=-s*.06;roof(s*.78,2.76,-.12,1.78,2.86,.45,t.color).rotation.z=s*.14;
   for(let i=0;i<(big?4:3);i++)arch(s*(.47+i*.29),.74,1.20,.21,1.42,C.wood);
   for(let j=0;j<4;j++)tube(C.white,[[s*.14,3.04+j*.04,-1.34],[s*.88,3.28+j*.04,-1.34],[s*1.68,2.91+j*.04,-1.34]],.02);
  }port(.91,1.43);
 }else if(id==='student-affairs'){
  body('fan',0,-.10,3.2,2.5,2.42);for(const s of [-1,1]){body('oval',s*1.28,.20,.85,2.5,2.21,t.color);roof(s*1.1,2.75,.18,1.25,2.62,.40);}
  tube(C.white,[[-1.62,1.0,1.25],[-1.38,2.85,1.36],[0,3.16,1.39],[1.38,2.85,1.36],[1.62,1.0,1.25]],.10);port(1.05,1.39);
 }else if(id==='general'||id==='woodwork'){
  body('bean',-.44,-.10,2.5,2.51,2.35);body('oval',1.03,-.23,1.20,2.45,2.68,C.wood);
  for(const s of [-1,1])tube(C.wood,[[s*1.45,.4,1.19],[s*1.47,2.46,1.20],[s*.71,3.35,1.20],[0,3.55,1.20]],.10);
  roof(-.3,2.91,-.08,3.42,2.90,.70);roundWindows([1.08],1.08,1.80,.34);port(.96,1.27);
 }else if(id==='principal'||id==='meeting'){
  body('oval',0,-.22,3.13,2.69,2.53);body('fan',0,.70,3.57,1.45,.17,C.white,.31);
  for(let i=0;i<7;i++){const a=Math.PI*.14+i/6*Math.PI*.72,x=Math.cos(a)*1.55,z=Math.sin(a)*1.40;cyl(g,C.white,x,1.64,z,.095,2.45);ball(g,C.gold,x,2.92,z,.13,.09,.13);}
  for(const s of [-1,1])arch(s*.92,1.07,1.13,.46,1.03);port(1.04,1.30);
 }else if(id==='personnel'||id==='community'||id==='language'){
  for(const s of [-1,1]){body('bean',s*.78,-.14,1.70,2.50,s<0?2.35:2.55,s<0?C.cream:t.color);roof(s*.79,2.87+(s>0?.18:0),-.14,1.86,2.7,.46);roundWindows([s*1.02],.99,1.73,.30);}
  tube(C.white,[[-.73,2.0,1.28],[-.5,2.74,1.35],[.5,2.74,1.35],[.73,2.0,1.28]],.13);port(.86,1.39);
 }else if(id==='accounting'){
  body('fan',0,-.13,3.22,2.68,2.40);roof(0,2.90,-.15,3.52,2.83,.54);for(let i=-1;i<=1;i++)arch(i*.92,1.51,1.22,.44,.86,C.wood);port(.91,1.46);
  for(const s of [-1,1]){torus(g,C.gold,s*1.12,2.75,.22,.49,.11);}
 }else if(id==='counseling'||id==='inclusive'){
  body('heart',0,-.08,3.10,2.88,2.39);for(const s of [-1,1]){leaf(s*.53,2.86,-.15,2.36,2.52,s<0?t.color:C.white,s*.13);arch(s*.93,1.20,.99,.49,.98);}
  port(id==='inclusive'?1.30:1.04,1.28);if(id==='inclusive'){const ramp=box(g,'#e3d9bd',0,.20,1.51,1.54,.12,.83);ramp.rotation.x=.18;}
 }else if(id==='health'){
  body('oval',0,-.10,3.25,2.65,2.46,C.white);for(const s of [-1,1]){arch(s*1.05,1.10,1.02,.55,1.24);body('oval',s*1.30,-.49,.54,1.73,2.35,t.color);}
  roof(0,2.91,-.08,3.50,2.88,.49,C.white);port(1.11,1.32);
 }else if(id==='shop'){
  body('bean',0,-.25,3.28,2.30,2.31);body('oval',0,.83,3.27,.79,1.02,t.color,.35);for(let i=0;i<4;i++)arch(-1.07+i*.70,1.57,1.03,.48,1.08);port(.84,1.27);
 }else if(id==='music'){
  body('bean',-.17,-.08,3.47,2.66,2.45);const lid=body('bean',-.17,-.08,3.66,2.87,.16,t.color,3.0);lid.rotation.z=.12;
  for(let i=-1;i<=1;i++)arch(i*1.01,1.15,1.13,.44,1.22,C.ink);port(.96,1.35);
 }else if(id==='art'){
  body('bean',-.35,-.10,2.6,2.65,2.40);body('oval',1.12,-.12,.89,2.35,2.70,t.color);leaf(-.1,2.97,-.12,3.65,2.87,t.color,.07);
  for(const s of [-1,1])arch(s*.99,.96,1.17,.65,1.44,C.wood);port(.94,1.35);
 }else if(id==='computer'||id==='office'||id==='infrastructure'){
  body('oval',-.39,-.08,2.71,2.60,2.39);body('oval',1.03,-.30,1.23,2.18,2.64,t.color);roof(-.34,2.83,-.08,3.19,2.85,.42);
  for(let i=0;i<3;i++)arch(-1.06+i*.66,1.09,1.10,.41,1.29);port(.93,1.32);
  if(id==='infrastructure')tube(C.frame,[[1.26,.50,-1.03],[1.61,1.09,-1.03],[1.61,2.52,-1.03],[.84,2.84,-1.03]],.11);
 }else if(id==='laboratory'){
  mesh(g,vessel(1.32,2.91,'flask'),C.cream,0,.35,-.15,1,1,.93);for(const s of [-1,1]){body('oval',s*1.17,-.26,.74,1.82,2.20,t.color);arch(s*1.12,1.13,.73,.36,.90);}
  for(let i=0;i<2;i++)torus(g,C.frame,0,1.14+i*.79,1.01,.32,.045);port(.91,1.11);
 }else if(id==='cooking'){
  mesh(g,vessel(1.46,2.48),t.color,0,.34,-.13,1,1,.85);for(const s of [-1,1]){torus(g,C.wood,s*1.48,1.98,-.12,.30,.10);arch(s*.91,1.30,.95,.45,.83);}
  torus(g,C.white,0,2.80,-.13,1.43,.09).rotation.x=Math.PI/2;port(.93,1.25);
 }else if(id==='technology'){
  body('oval',-.74,-.19,1.9,2.46,2.81);body('bean',.78,-.14,1.75,2.55,2.11,t.color);roof(-.74,3.21,-.19,2.05,2.67,.37);roof(.77,2.52,-.14,1.91,2.72,.34);roundWindows([-.9],1.00,1.9,.43);port(.94,1.29);
 }else if(id==='storage'){
  body('oval',0,-.16,3.10,2.48,2.39);roof(0,2.81,-.16,3.50,2.89,.87);for(let i=0;i<5;i++)tube(C.wood,[[-1.60,.50,-1.24+i*.57],[-1.48,2.85,-1.24+i*.57],[0,3.63,-1.24+i*.57],[1.48,2.85,-1.24+i*.57],[1.60,.5,-1.24+i*.57]],.045);port(1.25,1.29);
 }else if(id==='kindergarten'){
  for(const [x,w,c,height]of [[-1.08,1.28,'#eda5b4',2.25],[0,1.18,'#f6cf71',2.76],[1.12,1.25,t.color,2.25]]){body('oval',x,-.14,w,2.43,height,c);roundWindows([x],1.10,1.61,.27);}
  port(1.04,1.32);
 }else if(id==='gym'||id==='sports'){
  body('oval',0,-.15,3.50,2.80,2.72);roof(0,3.08,-.15,3.73,3.06,1.10,C.white);
  for(let i=0;i<5;i++)tube(t.color,[[-1.78,1.01,-1.46+i*.66],[-1.58,3.02,-1.46+i*.66],[0,4.12,-1.46+i*.66],[1.58,3.02,-1.46+i*.66],[1.78,1.01,-1.46+i*.66]],.06);
  for(const s of [-1,1])arch(s*1.02,.83,1.16,.54,1.7);port(1.0,1.44);
 }else if(id==='recycling'){
  for(const s of [-1,1]){body('oval',s*1.36,-.2,.54,2.40,2.46,C.wood);leaf(s*.57,2.94,-.13,2.70,2.77,t.color,s*.18);}body('bean',0,-.74,2.56,.74,2.1);port(.92,.11);
 }else if(id==='media'){
  body('fan',0,-.18,3.38,2.77,2.45);roof(0,2.88,-.12,3.68,2.99,.55);mesh(g,archGeometry(2.5,2.63,.16,.15),C.wood,0,.37,1.19);
  for(const s of [-1,1]){body('oval',s*1.31,.65,.55,.65,2.35,t.color);for(let i=0;i<3;i++)cyl(g,'#eda5b4',s*(.96+i*.10),1.68,1.30,.10,2.13);}port(.92,1.39);
 }else if(id==='boardgame'){
  body('fan',0,-.12,2.92,2.71,2.37);for(const s of [-1,1]){mesh(g,vessel(.48,2.60,'bell'),t.color,s*1.30,.35,-.33);ball(g,C.gold,s*1.30,3.03,-.33,.28);}roof(0,2.88,-.13,3.53,2.88,.58);port(.93,1.35);
 }else if(id==='history'){
  body('oval',0,-.13,2.26,2.48,2.70);for(const s of [-1,1]){body('bean',s*1.13,-.1,.99,2.30,2.17);arch(s*1.11,1.0,.99,.37,.96);}
  for(let i=0;i<10;i++){const a=i*.55;tube(C.gold,[[Math.cos(a)*1.15,.54+i*.22,Math.sin(a)*1.16-.13],[Math.cos(a+.40)*1.15,.70+i*.22,Math.sin(a+.40)*1.16-.13]],.045);}port(.95,1.29);
 }
 // Attach to the actual rear wall, before ornaments are added. Curved shells have
 // different back depths and tangents; a shared Z plane would float or bury panes.
 g.updateMatrixWorld(true);const walls=[...g.children];
 for(const s of [-1,1]){
  const ray=new T.Raycaster(new T.Vector3(s*.62,1.575,-6),new T.Vector3(0,0,1)),hit=ray.intersectObjects(walls,true)[0];
  if(!hit)continue;
  const normal=hit.face.normal.clone().transformDirection(hit.object.matrixWorld);normal.y=0;normal.normalize();
  const rear=new T.Group();rear.position.copy(hit.point).addScaledVector(normal,.045);rear.rotation.y=Math.atan2(normal.x,normal.z);g.add(rear);
  mesh(rear,archGeometry(.40,.99,.14,.10),C.frame,0,-.495,0);
  mesh(rear,archGeometry(.18,.81,.06),C.glass,0,-.415,.035);
 }
}

export function buildingVariant(room,id){
 const n=String(room?.name||room?.label||'');
 if(id==='laboratory')return /生物/.test(n)?'biology':'chemistry';
 if(id==='storage')return /油印|教材製作/.test(n)?'print':/檔案/.test(n)?'archive':'equipment';
 if(id==='community')return /教師會/.test(n)?'teachers':/志工|校友/.test(n)?'volunteers':'parents';
 if(id==='office')return /自造/.test(n)?'maker':/特教/.test(n)?'support':/專任/.test(n)?'faculty':'mentors';
 return '';
}

export function addUseVariant(g,variant,h){
 const {box,ball,cyl,rod,torus}=h,C={wood:'#986d48',white:'#fff9ec',green:'#7eab78',glass:'#b5e2e7',gold:'#f6cf71',ink:'#3c5465'};
 if(variant==='biology'){
  for(const s of [-1,1])for(let i=0;i<3;i++){const leaf=ball(g,C.green,s*(.20+i*.12),3.4+i*.22,-.73,.32,.12,.15);leaf.rotation.z=s*.4;}
  rod(g,C.wood,[0,3.10,-.73],[0,4.06,-.73],.04);
 }else if(variant==='chemistry'){
  for(let i=0;i<3;i++){const a=i*Math.PI/3;const ring=torus(g,C.gold,0,3.62,-.72,.54,.035);ring.rotation.y=a;ring.rotation.x=.44;}ball(g,C.gold,0,3.62,-.72,.13);
 }else if(variant==='archive'){
  for(let i=0;i<4;i++){box(g,C.wood,-1.08,1.06+i*.32,1.24,.63,.25,.30);box(g,C.white,-1.08,1.06+i*.32,1.41,.29,.08,.04);}
 }else if(variant==='equipment'){
  for(let i=0;i<3;i++){ball(g,[C.gold,C.white,C.green][i],1.09,.73+i*.47,1.27,.22);torus(g,C.wood,-1.14,1.48,1.34,.25,.04);}
 }else if(variant==='print'){
  box(g,C.ink,1.09,1.01,1.27,.71,.62,.57);for(let i=0;i<6;i++)box(g,C.white,1.09,1.34+i*.035,1.39,.57,.025,.45);
 }else if(variant==='parents'){
  for(const [x,r,y]of [[-.32,.17,3.3],[.32,.17,3.3],[0,.12,3.1]]){ball(g,C.gold,x,y,1.26,r);cyl(g,C.white,x,y-.32,1.26,r*.85,.42);}
 }else if(variant==='teachers'){
  box(g,C.wood,0,3.36,1.21,1.20,.77,.14);box(g,C.green,0,3.36,1.32,1.04,.60,.06);for(let i=0;i<3;i++)box(g,C.white,-.12,3.55-i*.17,1.36,.61,.025,.025);
 }else if(variant==='volunteers'){
  for(const s of [-1,1]){const leaf=ball(g,C.green,s*.32,3.33,1.30,.44,.17,.10);leaf.rotation.z=s*.5;}rod(g,C.gold,[0,2.85,1.31],[0,3.66,1.31],.045);ball(g,C.gold,0,3.74,1.31,.16);
 }else if(variant==='maker'){
  for(let i=0;i<3;i++){rod(g,C.wood,[1.32,1.20+i*.35,-.74],[1.66,1.37+i*.35,-.74],.06);ball(g,C.gold,1.66,1.37+i*.35,-.74,.12);}
 }else if(variant==='support'){
  torus(g,C.gold,1.17,1.72,1.07,.31,.06);ball(g,C.green,1.17,1.72,1.09,.14);
 }else if(variant==='faculty'){
  for(let i=0;i<3;i++)box(g,[C.gold,C.green,C.wood][i],1.05+i*.14,1.8,1.11,.11,.55+i*.11,.16);
 }
}
