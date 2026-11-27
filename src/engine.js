import {ROUTE,ZONE_MAP,AVATARS,TRACK_END} from './data.js';
export const SAVE_KEY='daxi-kindness-v1';
export function randomInt(n){const v=new Uint32Array(1);const limit=Math.floor(4294967296/n)*n;do{globalThis.crypto.getRandomValues(v);}while(v[0]>=limit);return v[0]%n;}
export function createGame(count=2){
 if(!Number.isInteger(count)||count<2||count>4)throw Error('請選擇 2～4 位玩家');
 return {version:1,players:AVATARS.slice(0,count).map((a,id)=>({id,name:a.name,position:0,coins:300,visited:[],completed:[],stars:0,trackComplete:false})),current:0,phase:'roll',dice:1,remaining:0,queue:[],facilities:{},turn:1,history:[],decks:{chance:[],destiny:[]}};
}
function requirePhase(g,phase){if(g.phase!==phase)throw Error('目前不能進行這個動作');}
export function log(g,text){g.history.push({turn:g.turn,player:g.players[g.current].name,text});if(g.history.length>400)g.history.shift();}
export function roll(g,value=1+randomInt(6)){
 requirePhase(g,'roll');if(!Number.isInteger(value)||value<1||value>6)throw Error('骰子點數錯誤');
 g.dice=value;g.remaining=value;g.phase='moving';g.players[g.current].coins+=15;log(g,`擲出 ${value} 點，收到 15 枚行動補給。`);return value;
}
export function advance(g){
 requirePhase(g,'moving');const p=g.players[g.current];p.position=Math.min(p.position+1,ROUTE.length-1);g.remaining--;
 const tile=ROUTE[p.position];
 if(tile.checkpoint&&!p.visited.includes(tile.checkpoint)){
  p.visited.push(tile.checkpoint);g.queue.push({kind:'quest',zone:tile.checkpoint,eventIndex:p.id%2,id:`first-${tile.checkpoint}`});
  log(g,`抵達${ZONE_MAP[tile.checkpoint].name}：${ZONE_MAP[tile.checkpoint].theme}。`);
 }
 if(p.position>=TRACK_END)p.trackComplete=true;
 if(Object.hasOwn(g.facilities,tile.zone)&&tile.checkpoint){p.coins+=10;log(g,'使用大家建設的公共設施，獲得 10 枚補給。');}
 if(g.remaining<=0||p.position===ROUTE.length-1){
  g.remaining=0;
  if(tile.type==='chance'||tile.type==='destiny')g.queue.push({kind:tile.type,zone:tile.zone,id:`card-${g.turn}-${g.current}`});
  else if(tile.type==='coin'){p.coins+=25;log(g,'補給站送上 25 枚金幣，繼續出發！');}
  else if(tile.type==='quest'&&!g.queue.length){const id=`visit-${tile.zone}-${(g.turn+p.id)%2}`;if(!p.completed.includes(id))g.queue.push({kind:'quest',zone:tile.zone,eventIndex:(g.turn+p.id)%2,id});}
  g.phase=g.queue.length?'event':'end';
 }
 return tile;
}
export function resolveEvent(g){
 requirePhase(g,'event');const e=g.queue.shift(),p=g.players[g.current];
 if(e.kind==='quest'&&!p.completed.includes(e.id)){
  p.completed.push(e.id);p.stars++;p.coins+=30;log(g,`完成${ZONE_MAP[e.zone].name}的友善行動，獲得一顆行動星與 30 枚金幣。`);
 }
 g.phase=g.queue.length?'event':'end';return e;
}
export function buy(g,zone){
 requirePhase(g,'end');const p=g.players[g.current];
 if(!Object.hasOwn(ZONE_MAP,zone)||!ZONE_MAP[zone].building||Object.hasOwn(g.facilities,zone)||p.coins<40)throw Error('這裡目前無法建設');
 p.coins-=40;g.facilities[zone]=p.id;log(g,`投入 40 枚金幣，在${ZONE_MAP[zone].name}建設共用補給站。`);
}
export function drawCard(g,card){const p=g.players[g.current];p.coins=Math.max(0,p.coins+card.coins);log(g,`${card.title}：${card.coins>=0?'+':''}${card.coins} 金幣。`);}
export function nextCard(g,type,cards){
 const deck=g.decks[type];if(!deck.length){deck.push(...cards.map((_,i)=>i));for(let i=deck.length-1;i>0;i--){const j=randomInt(i+1);[deck[i],deck[j]]=[deck[j],deck[i]];}}
 return cards[deck.pop()];
}
export function endTurn(g){
 requirePhase(g,'end');
 if(g.players.every(p=>p.position===ROUTE.length-1)){g.phase='finished';return;}
 do{g.current=(g.current+1)%g.players.length;}while(g.players[g.current].position===ROUTE.length-1);
 g.turn++;g.phase='roll';
}
export function restore(raw){
 try{
  const g=JSON.parse(raw);if(!g||g.version!==1||!Array.isArray(g.players)||g.players.length<2||g.players.length>4)return null;
  const phases=['roll','moving','event','end','finished'];
  if(!Number.isInteger(g.current)||g.current<0||g.current>=g.players.length||!phases.includes(g.phase)||!Number.isInteger(g.turn)||g.turn<1||!Number.isInteger(g.dice)||g.dice<1||g.dice>6||!Number.isInteger(g.remaining)||g.remaining<0||g.remaining>6)return null;
  for(const [i,p]of g.players.entries()){
   if(p.id!==i||p.name!==AVATARS[i].name||!Number.isInteger(p.position)||p.position<0||p.position>=ROUTE.length||!Number.isFinite(p.coins)||p.coins<0||p.coins>1e7||!Number.isInteger(p.stars)||p.stars<0||typeof p.trackComplete!=='boolean'||!Array.isArray(p.visited)||p.visited.some(id=>!Object.hasOwn(ZONE_MAP,id))||!Array.isArray(p.completed)||p.completed.some(id=>typeof id!=='string'))return null;
  }
  if(!Array.isArray(g.queue)||g.queue.length>20||g.queue.some(e=>!e||!['quest','chance','destiny'].includes(e.kind)||!Object.hasOwn(ZONE_MAP,e.zone)||typeof e.id!=='string'||(e.kind==='quest'&&![0,1].includes(e.eventIndex))))return null;
  if(g.phase==='moving'&&g.remaining<1)return null;
  if((g.phase==='event')!==Boolean(g.queue.length)&&g.phase!=='moving')return null;
  if(!g.facilities||Array.isArray(g.facilities)||Object.entries(g.facilities).some(([k,v])=>!Object.hasOwn(ZONE_MAP,k)||!ZONE_MAP[k].building||!Number.isInteger(v)||v<0||v>=g.players.length))return null;
  if(!g.decks||['chance','destiny'].some(k=>!Array.isArray(g.decks[k])||g.decks[k].some(v=>!Number.isInteger(v)||v<0||v>7)))return null;
  if(!Array.isArray(g.history)||g.history.some(h=>!h||typeof h.text!=='string'||typeof h.player!=='string'||!Number.isInteger(h.turn)))return null;
  if(g.phase==='finished'&&!g.players.every(p=>p.position===ROUTE.length-1))return null;
  return g;
 }catch{return null;}
}
