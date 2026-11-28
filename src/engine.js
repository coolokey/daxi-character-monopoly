import {ROUTE,ZONE_MAP,ROOM_MAP,AVATARS,TRACK_END,DECORATIONS} from './data.js';
import {createQuestionState,isValidQuestionState} from './question-deck.js';
export const SAVE_KEY='daxi-kindness-v4';
export const HERO_IDS=['basketball-ace','track-sprinter','street-dancer','kendo-captain','science-maker','code-maker','math-strategist','chess-tactician','astronomy-observer','puzzle-detective','language-magician','nature-researcher'];
export function randomInt(n){if(!Number.isInteger(n)||n<1)throw Error('隨機範圍錯誤');const v=new Uint32Array(1),limit=Math.floor(4294967296/n)*n;do{globalThis.crypto.getRandomValues(v);}while(v[0]>=limit);return v[0]%n;}
export function createGame(count=2,heroes=AVATARS.map(a=>a.heroId)){
 if(!Number.isInteger(count)||count<2||count>4||heroes.length<count||new Set(heroes.slice(0,count)).size!==count||heroes.slice(0,count).some(id=>!HERO_IDS.includes(id)))throw Error('請為 2～4 位玩家選擇不同角色');
 return {version:4,players:heroes.slice(0,count).map((heroId,id)=>({id,heroId,name:`玩家 ${id+1}`,position:0,coins:600,visited:[],completed:[],stars:0,trackComplete:false})),current:0,phase:'roll',diceCount:1,diceValues:[1],dice:1,remaining:0,queue:[],properties:{},permit:null,turn:1,history:[],decks:{chance:[],destiny:[]},questionState:createQuestionState()};
}
function requirePhase(g,phase){if(g.phase!==phase)throw Error('目前不能進行這個動作');}
export function log(g,text){g.history.push({turn:g.turn,player:g.players[g.current].name,text});if(g.history.length>1500)g.history.shift();}
export function setDiceCount(g,count){
 requirePhase(g,'roll');if(![1,2].includes(count)||g.queue.length)throw Error('僅能在沒有待辦事件的擲骰前，選擇 1 顆或 2 顆骰子。');
 g.diceCount=count;g.diceValues=Array(count).fill(1);g.dice=count;g.remaining=0;return count;
}
export function roll(g,value){
 requirePhase(g,'roll');if(![1,2].includes(g.diceCount)||g.queue.length)throw Error('目前骰子設定無法擲骰');
 const values=value===undefined?Array.from({length:g.diceCount},()=>1+randomInt(6)):Array.isArray(value)?[...value]:g.diceCount===1?[value]:[];
 if(values.length!==g.diceCount||values.some(v=>!Number.isInteger(v)||v<1||v>6))throw Error('每顆骰子必須是 1～6 點，且顆數符合目前設定。');
 const total=values.reduce((sum,v)=>sum+v,0);g.diceValues=values;g.dice=total;g.remaining=total;g.phase='moving';g.permit=null;g.players[g.current].coins+=20;log(g,`擲出 ${values.join('＋')} 點${values.length===2?`，合計 ${total} 點`:''}，獲得 20 枚補給。`);return total;
}
export function advance(g){
 requirePhase(g,'moving');const p=g.players[g.current];p.position=Math.min(p.position+1,ROUTE.length-1);g.remaining--;
 const tile=ROUTE[p.position];if(tile.checkpoint&&!p.visited.includes(tile.checkpoint)){p.visited.push(tile.checkpoint);log(g,`經過${ZONE_MAP[tile.checkpoint].name}，登錄校園到訪。`);}if(p.position>=TRACK_END)p.trackComplete=true;
 if(g.remaining<=0||p.position===ROUTE.length-1){
  g.remaining=0;
  if(tile.roomId){const prop=g.properties[tile.roomId];if(prop&&prop.owner!==p.id){const amount=Math.min(p.coins,10+prop.level*5);p.coins-=amount;g.players[prop.owner].coins+=amount;log(g,`使用${ROOM_MAP[tile.roomId].name}，支付 ${amount} 枚遊戲使用費。`);g.phase='end';}else if(prop)g.phase='end';else g.phase='room';}
  else if(tile.type==='chance'||tile.type==='destiny'){g.queue.push({kind:tile.type,zone:tile.zone,id:`card-${g.turn}-${g.current}`});g.phase='event';}
  else if(tile.type==='quest'){const id=`visit-${tile.zone}-${(g.turn+p.id)%2}`;if(!p.completed.includes(id)){g.queue.push({kind:'quest',zone:tile.zone,eventIndex:(g.turn+p.id)%2,id});g.phase='event';}else g.phase='end';}
  else{if(tile.type==='coin'){p.coins+=25;log(g,'補給格獲得 25 枚金幣。');}g.phase='end';}
 }return tile;
}
export function answerRoom(g,correct){
 requirePhase(g,'room');const id=ROUTE[g.players[g.current].position].roomId;if(!id)throw Error('這裡不是教室土地');if(!correct){log(g,`在${ROOM_MAP[id].name}嘗試生活情境，獲得提示後再試。`);return false;}
 const p=g.players[g.current],key=`room-${id}`;if(!p.completed.includes(key)){p.completed.push(key);p.stars++;p.coins+=30;}g.permit={roomId:id,player:p.id,turn:g.turn};g.phase='end';log(g,`完成${ROOM_MAP[id].name}的生活情境，取得本回合購地資格。`);return true;
}
export function canBuy(g,id){return Boolean(g.phase==='end'&&Object.hasOwn(ROOM_MAP,id)&&ROUTE[g.players[g.current].position].roomId===id&&!Object.hasOwn(g.properties,id)&&g.permit?.roomId===id&&g.permit.player===g.current&&g.permit.turn===g.turn&&g.players[g.current].coins>=ROOM_MAP[id].price);}
export function buyRoom(g,id){if(!canBuy(g,id))throw Error('需在本回合答對目前土地的情境，且金幣足夠，才能購買。');const p=g.players[g.current];p.coins-=ROOM_MAP[id].price;g.properties[id]={owner:p.id,level:0,style:null};g.permit=null;log(g,`以 ${ROOM_MAP[id].price} 金幣取得${ROOM_MAP[id].name}的遊戲土地權。`);}
export function decorateRoom(g,id,style){requirePhase(g,'end');const prop=g.properties[id];if(!Object.hasOwn(ROOM_MAP,id)||!prop||prop.owner!==g.current||!DECORATIONS.some(d=>d.id===style)||prop.level>=3||g.players[g.current].coins<40)throw Error('只能布置自己的土地；每次 40 金幣，最高 3 級。');g.players[g.current].coins-=40;prop.style=style;prop.level++;log(g,`將${ROOM_MAP[id].name}布置為${DECORATIONS.find(d=>d.id===style).name}，提升至 ${prop.level} 級。`);}
export function resolveEvent(g){requirePhase(g,'event');const e=g.queue.shift(),p=g.players[g.current];if(e.kind==='quest'&&!p.completed.includes(e.id)){p.completed.push(e.id);p.stars++;p.coins+=30;log(g,`完成${ZONE_MAP[e.zone].name}友善行動，獲得 30 金幣。`);}g.phase=g.queue.length?'event':'end';return e;}
export function drawCard(g,card){const p=g.players[g.current];p.coins=Math.max(0,p.coins+card.coins);log(g,`${card.title}：${card.coins>=0?'+':''}${card.coins} 金幣。`);}
export function nextCard(g,type,cards){const deck=g.decks[type];if(!deck.length){deck.push(...cards.map((_,i)=>i));for(let i=deck.length-1;i>0;i--){const j=randomInt(i+1);[deck[i],deck[j]]=[deck[j],deck[i]];}}return cards[deck.pop()];}
export function endTurn(g){requirePhase(g,'end');g.permit=null;if(g.players.every(p=>p.position===ROUTE.length-1)){g.phase='finished';return;}do{g.current=(g.current+1)%g.players.length;}while(g.players[g.current].position===ROUTE.length-1);g.turn++;g.phase='roll';}
export function restore(raw){
 try{
  const g=JSON.parse(raw);if(!g||g.version!==4||!Array.isArray(g.players)||g.players.length<2||g.players.length>4)return null;
  if(!Object.hasOwn(g,'questionState'))g.questionState=createQuestionState();else if(!isValidQuestionState(g.questionState))return null;
  const hasCount=Object.hasOwn(g,'diceCount'),hasValues=Object.hasOwn(g,'diceValues');
  if(!hasCount&&!hasValues){g.diceCount=1;g.diceValues=[g.dice];}else if(!hasCount||!hasValues)return null;
  if(![1,2].includes(g.diceCount)||!Array.isArray(g.diceValues)||g.diceValues.length!==g.diceCount||g.diceValues.some(v=>!Number.isInteger(v)||v<1||v>6)||!Number.isInteger(g.dice)||g.dice!==g.diceValues.reduce((sum,v)=>sum+v,0))return null;
  if(!Number.isInteger(g.current)||g.current<0||g.current>=g.players.length||!['roll','moving','event','room','end','finished'].includes(g.phase)||!Number.isInteger(g.turn)||g.turn<1||!Number.isInteger(g.remaining)||g.remaining<0||g.remaining>g.dice)return null;
  for(const [i,p]of g.players.entries())if(p.id!==i||p.name!==`玩家 ${i+1}`||!HERO_IDS.includes(p.heroId)||!Number.isInteger(p.position)||p.position<0||p.position>=ROUTE.length||!Number.isFinite(p.coins)||p.coins<0||p.coins>1e7||!Number.isInteger(p.stars)||p.stars<0||typeof p.trackComplete!=='boolean'||!Array.isArray(p.visited)||p.visited.some(id=>!Object.hasOwn(ZONE_MAP,id))||!Array.isArray(p.completed)||p.completed.length>300||p.completed.some(id=>typeof id!=='string'))return null;
  if(new Set(g.players.map(p=>p.heroId)).size!==g.players.length)return null;
  if(!Array.isArray(g.queue)||g.queue.length>20||g.queue.some(e=>!e||!['quest','chance','destiny'].includes(e.kind)||!Object.hasOwn(ZONE_MAP,e.zone)||typeof e.id!=='string'||(e.kind==='quest'&&![0,1].includes(e.eventIndex))))return null;
  if(g.phase==='moving'&&g.remaining<1||g.phase!=='event'&&g.queue.length||g.phase==='event'&&!g.queue.length)return null;
  if(g.phase==='room'&&(!ROUTE[g.players[g.current].position].roomId||Object.hasOwn(g.properties||{},ROUTE[g.players[g.current].position].roomId)))return null;
  if(!g.properties||typeof g.properties!=='object'||Array.isArray(g.properties)||Object.entries(g.properties).some(([id,p])=>!Object.hasOwn(ROOM_MAP,id)||!p||!Number.isInteger(p.owner)||p.owner<0||p.owner>=g.players.length||!Number.isInteger(p.level)||p.level<0||p.level>3||(p.level===0?p.style!==null:!DECORATIONS.some(d=>d.id===p.style))))return null;
  if(g.permit!==null&&(!g.permit||g.phase!=='end'||!Object.hasOwn(ROOM_MAP,g.permit.roomId)||g.permit.player!==g.current||g.permit.turn!==g.turn||ROUTE[g.players[g.current].position].roomId!==g.permit.roomId||!g.players[g.current].completed.includes(`room-${g.permit.roomId}`)))return null;
  if(!g.decks||['chance','destiny'].some(k=>!Array.isArray(g.decks[k])||g.decks[k].length>8||g.decks[k].some(v=>!Number.isInteger(v)||v<0||v>7)))return null;
  if(!Array.isArray(g.history)||g.history.length>1500||g.history.some(h=>!h||typeof h.text!=='string'||typeof h.player!=='string'||!Number.isInteger(h.turn)))return null;
  if(g.phase==='finished'&&!g.players.every(p=>p.position===ROUTE.length-1&&p.trackComplete&&Object.keys(ZONE_MAP).every(id=>p.visited.includes(id))))return null;return g;
 }catch{return null;}
}
