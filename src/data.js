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
 {id:'track',building:false,name:'操場完整一圈',theme:'奇想運動嘉年華',color:'#f49579',dark:'#a15d55',x:8,z:27,style:'track',tag:'運動精神・合作',intro:'跑道沒有捷徑！一起經過叢林、冰雪、太空與海洋加油區。'}
];
export const ZONE_MAP=Object.fromEntries(ZONES.map(z=>[z.id,z]));
const points=[];
function add(x,z,zone,type){points.push({x,z,zone,type:type||(['coin','chance','quest','coin','destiny','quest','build'][points.length%7])});}
for(let i=0;i<=28;i++){const x=-35+i*2.5;add(x,-11,ZONES[Math.max(0,Math.min(4,Math.round((x+28)/14)))].id);}
for(let i=1;i<=7;i++)add(35,-11+i*2.7,'health');
for(let i=1;i<=28;i++){const x=35-i*2.5;add(x,7.9,ZONES[5+Math.max(0,Math.min(4,Math.round((28-x)/14)))].id);}
for(let i=1;i<=5;i++)add(-35,7.9+i*3.1,'gym');
for(let i=1;i<=8;i++)add(-35+i*2.75,23.4+(27-23.4)*i/8,'gym');
export const TRACK_START=points.length;
for(let i=0;i<=40;i++){const a=Math.PI+i/40*Math.PI*2;add(8+21*Math.cos(a),27+10.5*Math.sin(a),'track',i%10===0?'quest':undefined);}
export const TRACK_END=points.length-1;
add(-16,30,'track');add(-19,33,'track');add(-21,36,'track');add(-23,39,'track','finish');
for(const zone of ZONES.filter(z=>z.building)){
 const candidates=points.map((p,i)=>({p,i,d:Math.hypot(p.x-zone.x,p.z-(zone.z+9))})).filter(v=>v.p.zone===zone.id);
 const closest=candidates.sort((a,b)=>a.d-b.d)[0];closest.p.checkpoint=zone.id;closest.p.type='quest';
}
points[0].type='start';points[TRACK_START].checkpoint='track';
export const ROUTE=points.map((p,i)=>({...p,index:i}));
export const AVATARS=[{name:'勇氣小狐',color:'#f47a48',hat:'fox'},{name:'合作小熊',color:'#5aafcf',hat:'bear'},{name:'關懷小兔',color:'#c18ae2',hat:'rabbit'},{name:'誠實小蛙',color:'#74b879',hat:'frog'}];
export const TILE_LABELS={start:'啟程',coin:'補給',chance:'機會',destiny:'命運',quest:'行動',build:'建設',finish:'慶典'};
