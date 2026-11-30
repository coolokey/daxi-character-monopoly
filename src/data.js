import SOURCE from './campus-source.json' with {type:'json'};
import {getBuildingTheme} from './building-catalog.js';
export const ZONES = [
 {id:'admin',building:true,sourceId:'admin-front',name:'行政大樓',theme:'冰雪禮貌城',color:'#54cbe9',dark:'#2b80a7',x:-28,z:-21,style:'ice',tag:'體貼・禮貌',intro:'企鵝站長邀請你放輕腳步，也把關心留給別人。'},
 {id:'grade8front',building:true,sourceId:'grade8-front',name:'八年級南棟',theme:'糖果合作坊',color:'#ff9ac1',dark:'#be5480',x:-14,z:-21,style:'candy',tag:'合作・分工',intro:'糖果搬運隊需要的超能力，是一起把事情完成。'},
 {id:'grade8mid',building:true,sourceId:'grade8-mid',name:'八年級中棟',theme:'叢林責任館',color:'#7edc89',dark:'#338259',x:0,z:-21,style:'jungle',tag:'負責・服務',intro:'跟著猴子工匠照顧工具，也照顧大家共用的空間。'},
 {id:'grade9',building:true,sourceId:'grade9-back',name:'九年級教學棟',theme:'星空誠實堡',color:'#aa9bea',dark:'#6952a7',x:14,z:-21,style:'castle',tag:'誠實・勇氣',intro:'星空騎士的祕密武器，是勇於說明事情並提出補救。'},
 {id:'new7',building:true,sourceId:'new-grade7',name:'七年級新大樓',theme:'彩虹友善島',color:'#ffd262',dark:'#a87335',x:28,z:-21,style:'rainbow',tag:'尊重・共融',intro:'每個人的步調與需要都不同，友善讓大家一起參與。'},
 {id:'health',building:true,sourceId:'health-bld',name:'健康中心・合作社',theme:'海洋關懷站',color:'#64d8c8',dark:'#2e8e99',x:28,z:0,style:'ocean',tag:'關懷・求助',intro:'泡泡護理師提醒：關心別人，也要知道何時請成人協助。'},
 {id:'tech',building:true,sourceId:'tech-building',name:'科技館',theme:'太空修理局',color:'#8bb8ff',dark:'#446eae',x:14,z:0,style:'space',tag:'愛物・安全',intro:'機器人會出錯，人也會。一起安全處理，比偷偷遮住更有效。'},
 {id:'art',building:true,sourceId:'art-building',name:'藝術館',theme:'音樂奇想屋',color:'#f4a16e',dark:'#ae6149',x:0,z:0,style:'music',tag:'聆聽・表達',intro:'章魚樂團正在練習：讓每一個聲音都有被聽見的機會。'},
 {id:'multi',building:true,sourceId:'multi-building',name:'綜合大樓・圖書室',theme:'魔法閱讀塔',color:'#c4a3ed',dark:'#79549f',x:-14,z:0,style:'magic',tag:'尊重・成長',intro:'魔法書不替你施法，而是陪你找到下一次能做到的行動。'},
 {id:'recycle',building:true,sourceId:'recycle-bld',name:'資源回收室',theme:'森林再生所',color:'#9cce67',dark:'#577d3b',x:-28,z:0,style:'forest',tag:'環保・公益',intro:'落葉國王正在招募夥伴，讓資源回到合適的位置。'},
 {id:'gym',building:true,sourceId:'gym-bld',name:'學生活動中心',theme:'陽光運動城',color:'#ffbc65',dark:'#a16a36',x:-29,z:25,style:'sports',tag:'公平・互助',intro:'真正精采的比賽，是每個人都有機會參加、努力並被鼓勵。'},
 {id:'basketball',building:false,name:'籃球場群',theme:'熱血籃球廣場',color:'#4aa8f0',dark:'#2667a8',x:68,z:-104,style:'sports',tag:'團隊・運動家',intro:'三座籃球場熱鬧開打！快攻傳球之外，更要記得互相擊掌與輪流上場。'},
 {id:'pavilion',building:false,name:'蘭亭・訓平池',theme:'蘭亭靜心池畔',color:'#54c6b8',dark:'#2d7c74',x:-4,z:-168,style:'garden',tag:'愛護環境・靜心',intro:'紅瓦蘭亭與清澈訓平池是校園最美的角落，一起放慢腳步守護自然。'},
 {id:'volleyball',building:false,name:'戶外排球場',theme:'飛躍排球沙龍',color:'#ef8c5c',dark:'#a8512b',x:-18,z:-98,style:'sports',tag:'互助・接球補位',intro:'排球是一場不能靠一個人的比賽，大聲喊出「我來！」就是最棒的默契。'},
 {id:'track',building:false,name:'操場完整一圈',theme:'奇想運動嘉年華',color:'#f49579',dark:'#a15d55',x:8,z:27,style:'track',tag:'運動精神・合作',intro:'跑道沒有捷徑！一起經過叢林、冰雪、太空與海洋加油區。'}
];
export const MAP_SCALE=2.5;
export const CAMPUS_SOURCE=SOURCE;
export const STADIUM={x:-84*MAP_SCALE,z:-25*MAP_SCALE,straight:25*MAP_SCALE,radius:30*MAP_SCALE};
export const CAMPUS_LANDMARKS={
 basketball:{x:68,z:-104,width:76,depth:64,bleacherZ:-139.5},
 pavilion:{x:-4,z:-168,width:58,depth:34,gazeboX:-20,pondX:10},
 volleyball:{x:-18,z:-98,width:40,depth:58},
 platform:{x:-148,z:26,width:28,depth:16}
};
export const ROOMS=[];
for(const zone of ZONES.filter(z=>z.building)){
 const b=SOURCE.buildings.find(b=>b.id===zone.sourceId);zone.x=(b.bounds.x0+b.bounds.x1)/2*MAP_SCALE;zone.z=(b.bounds.z0+b.bounds.z1)/2*MAP_SCALE;
 zone.name=b.name.replace(/\s*\/\s*/g,'・');zone.floors=b.floors;zone.horizontal=b.width>=b.depth;zone.rooms=[];zone.cells=[];
 zone.columns=Math.max(...Array.from({length:b.floors},(_,i)=>b.rooms.filter(r=>r.floor===i+1).length));
 const footprints=b.rooms.map(r=>getBuildingTheme(r).footprint);zone.pitchAlong=Math.max(...footprints.map(f=>f.width))+2.8;zone.pitchAcross=Math.max(...footprints.map(f=>f.depth))+9.5;
 for(let f=1;f<=b.floors;f++){
  const list=b.rooms.filter(r=>r.floor===f).sort((a,c)=>zone.horizontal?a.sourceCenter.x-c.sourceCenter.x:a.sourceCenter.z-c.sourceCenter.z);
  for(const [j,r]of list.entries()){
   const along=(j-(zone.columns-1)/2)*zone.pitchAlong,across=(f-(b.floors+1)/2)*zone.pitchAcross;
   const theme=getBuildingTheme(r),offset=theme.footprint.depth/2+3.6;
   const x=zone.x+(zone.horizontal?along:across),z=zone.z+(zone.horizontal?across:along);
   const room={...r,code:r.spaceCode,zone:zone.id,x,z,modelId:theme.id,modelWidth:theme.footprint.width,modelDepth:theme.footprint.depth,modelHeight:theme.footprint.height,parcelX:x-(zone.horizontal?0:offset),parcelZ:z-(zone.horizontal?offset:0),yaw:zone.horizontal?0:Math.PI/2,lotWidth:theme.footprint.width+1.4,lotDepth:theme.footprint.depth+1.4,price:80+f*10,sourceCenter:r.sourceCenter};
   ROOMS.push(room);zone.rooms.push(room.id);
  }
  for(let j=0;j<zone.columns;j++){const along=(j-(zone.columns-1)/2)*zone.pitchAlong,across=(f-(b.floors+1)/2)*zone.pitchAcross;zone.cells.push({floor:f,x:zone.x+(zone.horizontal?along:across),z:zone.z+(zone.horizontal?across:along),roomId:list[j]?.id});}
 }
 const group=ROOMS.filter(r=>r.zone===zone.id);zone.width=Math.max(...group.map(r=>r.x))-Math.min(...group.map(r=>r.x))+(zone.horizontal?zone.pitchAlong:zone.pitchAcross);zone.depth=Math.max(...group.map(r=>r.z))-Math.min(...group.map(r=>r.z))+(zone.horizontal?zone.pitchAcross:zone.pitchAlong);
}
Object.assign(ZONES.find(z=>z.id==='track'),{x:STADIUM.x,z:STADIUM.z});
export const ZONE_MAP=Object.fromEntries(ZONES.map(z=>[z.id,z]));
export const ROOM_MAP=Object.fromEntries(ROOMS.map(r=>[r.id,r]));
const points=[];
function add(x,z,zone,type,more={}){points.push({x,z,zone,type:type||(['coin','chance','quest','coin','destiny','coin'][points.length%6]),...more});}
export const PARCEL_BOUNDS=ROOMS.map(r=>({id:r.id,x0:r.parcelX-(ZONE_MAP[r.zone].horizontal?r.lotWidth:r.lotDepth)/2,x1:r.parcelX+(ZONE_MAP[r.zone].horizontal?r.lotWidth:r.lotDepth)/2,z0:r.parcelZ-(ZONE_MAP[r.zone].horizontal?r.lotDepth:r.lotWidth)/2,z1:r.parcelZ+(ZONE_MAP[r.zone].horizontal?r.lotDepth:r.lotWidth)/2}));
const obstacles=[
 ...ZONES.filter(z=>z.building).map(z=>{const lots=PARCEL_BOUNDS.filter(r=>ROOM_MAP[r.id].zone===z.id);return{x0:Math.min(...z.cells.map(c=>c.x-3),...lots.map(r=>r.x0))-2.7,x1:Math.max(...z.cells.map(c=>c.x+3),...lots.map(r=>r.x1))+2.7,z0:Math.min(...z.cells.map(c=>c.z-3),...lots.map(r=>r.z0))-2.7,z1:Math.max(...z.cells.map(c=>c.z+3),...lots.map(r=>r.z1))+2.7};}),
 {x0:CAMPUS_LANDMARKS.basketball.x-CAMPUS_LANDMARKS.basketball.width/2-3,x1:CAMPUS_LANDMARKS.basketball.x+CAMPUS_LANDMARKS.basketball.width/2+3,z0:CAMPUS_LANDMARKS.basketball.bleacherZ-4,z1:CAMPUS_LANDMARKS.basketball.z+CAMPUS_LANDMARKS.basketball.depth/2+3},
 {x0:CAMPUS_LANDMARKS.pavilion.x-CAMPUS_LANDMARKS.pavilion.width/2-3,x1:CAMPUS_LANDMARKS.pavilion.x+CAMPUS_LANDMARKS.pavilion.width/2+3,z0:CAMPUS_LANDMARKS.pavilion.z-CAMPUS_LANDMARKS.pavilion.depth/2-3,z1:CAMPUS_LANDMARKS.pavilion.z+CAMPUS_LANDMARKS.pavilion.depth/2+3},
 {x0:CAMPUS_LANDMARKS.volleyball.x-CAMPUS_LANDMARKS.volleyball.width/2-3,x1:CAMPUS_LANDMARKS.volleyball.x+CAMPUS_LANDMARKS.volleyball.width/2+3,z0:CAMPUS_LANDMARKS.volleyball.z-CAMPUS_LANDMARKS.volleyball.depth/2-3,z1:CAMPUS_LANDMARKS.volleyball.z+CAMPUS_LANDMARKS.volleyball.depth/2+3},
 {x0:CAMPUS_LANDMARKS.platform.x-CAMPUS_LANDMARKS.platform.width/2-3,x1:CAMPUS_LANDMARKS.platform.x+CAMPUS_LANDMARKS.platform.width/2+3,z0:CAMPUS_LANDMARKS.platform.z-CAMPUS_LANDMARKS.platform.depth/2-3,z1:CAMPUS_LANDMARKS.platform.z+CAMPUS_LANDMARKS.platform.depth/2+3}
];
function blocked(a,b){return obstacles.some(r=>{let lo=0,hi=1;for(const axis of ['x','z']){const delta=b[axis]-a[axis],min=r[axis+'0'],max=r[axis+'1'];if(Math.abs(delta)<1e-8){if(a[axis]<min||a[axis]>max)return false;}else{let s=(min-a[axis])/delta,t=(max-a[axis])/delta;if(s>t)[s,t]=[t,s];lo=Math.max(lo,s);hi=Math.min(hi,t);if(lo>hi)return false;}}return true;});}
function pathBetween(a,b){
 if(!blocked(a,b))return[a,b];const nodes=[a,b,...obstacles.flatMap(r=>[{x:r.x0-.4,z:r.z0-.4},{x:r.x0-.4,z:r.z1+.4},{x:r.x1+.4,z:r.z0-.4},{x:r.x1+.4,z:r.z1+.4}])].filter((p,i)=>i<2||!obstacles.some(r=>p.x>=r.x0&&p.x<=r.x1&&p.z>=r.z0&&p.z<=r.z1));
 const distances=nodes.map(()=>Infinity),previous=[],used=new Set();distances[0]=0;
 for(let n=0;n<nodes.length;n++){let k=-1;for(let i=0;i<nodes.length;i++)if(!used.has(i)&&(k<0||distances[i]<distances[k]))k=i;if(k<0||!Number.isFinite(distances[k]))break;if(k===1){const route=[];for(let at=1;at!==undefined;at=previous[at])route.unshift(nodes[at]);return route;}used.add(k);for(let j=0;j<nodes.length;j++)if(j!==k&&!used.has(j)&&!blocked(nodes[k],nodes[j])){const d=distances[k]+Math.hypot(nodes[j].x-nodes[k].x,nodes[j].z-nodes[k].z);if(d<distances[j]){distances[j]=d;previous[j]=k;}}}
 throw Error('校園連接路線無法避開教室');
}
// Shorter transfer stretches: preserve the campus path while reducing filler stops.
function connect(x,z,zone){const start=points.at(-1);if(!start)return;const path=pathBetween(start,{x,z});for(let k=1;k<path.length;k++){const a=path[k-1],b=path[k],n=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/13));for(let i=1;i<=n;i++){if(k===path.length-1&&i===n)continue;add(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n,zone);}}}
function addBuilding(id){
 const zone=ZONE_MAP[id];const order=[];for(let f=1;f<=zone.floors;f++){const row=zone.cells.filter(c=>c.floor===f);order.push(...(f%2?row:[...row].reverse()));}
 const edge=zone.pitchAlong/2+5.2,first=order[0],entry={x:first.x-(zone.horizontal?edge:0),z:first.z-(zone.horizontal?0:edge)};connect(entry.x,entry.z,zone.id);add(entry.x,entry.z,zone.id,'coin');
 for(const [i,r]of order.entries()){
  if(i&&order[i-1].floor!==r.floor){const previous=order[i-1],direction=previous.floor%2?1:-1;add(previous.x+(zone.horizontal?edge*direction:0),previous.z+(zone.horizontal?0:edge*direction),zone.id,'coin');add(r.x+(zone.horizontal?edge*direction:0),r.z+(zone.horizontal?0:edge*direction),zone.id,'chance');}
  add(r.x,r.z,zone.id,r.roomId?'room':'coin',{...(r.roomId?{roomId:r.roomId}:{}),...(i===0?{checkpoint:zone.id}:{})});
 }
 const last=order.at(-1),direction=zone.floors%2?1:-1;add(last.x+(zone.horizontal?edge*direction:0),last.z+(zone.horizontal?0:edge*direction),zone.id,'coin');
}
// Main Gate plaza south of central courtyard -> counterclockwise campus loop.
add(-68,220,'admin','start');
connect(-54,38,'admin');add(-54,38,'admin','coin');
for(const id of ['admin','grade9','grade8mid','grade8front','art','tech','multi','new7']){
 addBuilding(id);
}
// Northern sports & scenic belt: Basketball Courts -> Lanting Pavilion & Pond -> Volleyball Courts.
connect(226,-166,'basketball');add(226,-166,'basketball','chance');
connect(148,-166,'basketball');add(148,-166,'basketball','coin');
connect(106,-151,'basketball');
add(106,-151,'basketball','quest',{checkpoint:'basketball'});
add(86,-151,'basketball','coin');
add(66,-151,'basketball','chance');
add(46,-151,'basketball','quest');
connect(24,-146,'pavilion');
add(24,-146,'pavilion','quest',{checkpoint:'pavilion'});
add(2,-146,'pavilion','coin');
add(-20,-146,'pavilion','destiny');
add(-38,-146,'pavilion','quest');
connect(-47,-128,'volleyball');
add(-47,-128,'volleyball','quest',{checkpoint:'volleyball'});
add(-47,-104,'volleyball','coin');
add(-47,-80,'volleyball','chance');
add(-42,-56,'volleyball','quest');
// Health & Co-op -> Southwest Gym & Recycling -> Grand Track Finale -> Celebration Plaza.
addBuilding('health');
connect(-66,22,'gym');add(-66,22,'gym','destiny');
connect(-118,66,'gym');add(-118,66,'gym','coin');
addBuilding('gym');
addBuilding('recycle');
connect(-325,130,'track');add(-325,130,'track','coin');
connect(-358,30,'track');add(-358,30,'track','chance');
connect(STADIUM.x-STADIUM.straight-STADIUM.radius-10,STADIUM.z,'track');add(STADIUM.x-STADIUM.straight-STADIUM.radius-10,STADIUM.z,'track','chance');
export const TRACK_START=points.length;
for(let i=0;i<=48;i++){
 const a=Math.PI+i/48*Math.PI*2;
 const x=STADIUM.x+Math.cos(a)*(STADIUM.straight+STADIUM.radius),z=STADIUM.z+Math.sin(a)*STADIUM.radius;
 add(x,z,'track',i%12===0?'quest':undefined,i===0?{checkpoint:'track'}:{});
}
export const TRACK_END=points.length-1;
connect(STADIUM.x-STADIUM.straight-STADIUM.radius-10,STADIUM.z+22,'track');add(STADIUM.x-STADIUM.straight-STADIUM.radius-10,STADIUM.z+22,'track','coin');
connect(STADIUM.x-80,70,'track');add(STADIUM.x-80,70,'track','finish');
export const ROUTE=points.map((p,i)=>({...p,index:i}));
export const AVATARS=[{name:'溪羽',heroId:'basketball-ace',color:'#f47a48'},{name:'崁迅',heroId:'track-sprinter',color:'#5aafcf'},{name:'桃樂',heroId:'street-dancer',color:'#c18ae2'},{name:'嵙森',heroId:'nature-researcher',color:'#74b879'}];
export const TILE_LABELS={start:'啟程',coin:'補給',chance:'機會',destiny:'命運',quest:'行動',room:'教室土地',finish:'慶典'};
export const DECORATIONS=[{id:'garden',name:'花園小天地',description:'花盆、綠樹與休憩座椅',color:'#75b583'},{id:'library',name:'閱讀分享角',description:'書架、閱讀桌與知識看板',color:'#679fc5'},{id:'studio',name:'創作夢工坊',description:'畫架、展示臺與彩色裝飾',color:'#b38ace'}];
