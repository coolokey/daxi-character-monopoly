import {ROUTE,ZONE_MAP,ROOM_MAP,AVATARS,TRACK_END,DECORATIONS,JUNCTIONS,JUNCTION_MAP,BATTLE_SPAWNS,pickBattleSpawn} from './data.js';
import {createQuestionState,isValidQuestionState} from './question-deck.js';
import {CHANCE,DESTINY} from './content.js';
import {ITEMS,ITEM_MAP,ITEM_IDS,MAX_BAG_SIZE,OVERFLOW_COINS,getItemPrice} from './items.js';
import {LANDMARK_MAP,LANDMARK_IDS,LANDMARK_GACHA_PRICE,STAR_MILESTONE_STEP,MAX_LANDMARK_CARDS,STAR_DOME_CAP} from './landmarks.js';
import {computeSlotReward} from './marble-physics.js';
import {ALL_MINIGAME_IDS,ALL_BOOTH_TILES,MINIGAME_TIERS,MINIGAME_COIN_CAP,MINIGAME_SHIELD_BONUS,isAnyBoothTile,normalizeBattleMinigameIds} from './minigames/booth-tiles.js';
import {CAMPUS_BOOTHS,CAMPUS_BOOTH_MAP,CAMPUS_BOOTH_IDS,MIN_BOOTH_PRICE,getBoothFee,getBoothOwnerBonus,getBoothUpgradeCost,isOpenBoothPlot} from './booths.js';
export {MINIGAME_TIERS,MINIGAME_COIN_CAP,MINIGAME_SHIELD_BONUS,ALL_MINIGAME_IDS,CAMPUS_BOOTHS,CAMPUS_BOOTH_MAP,CAMPUS_BOOTH_IDS,getBoothFee,getBoothOwnerBonus,getBoothUpgradeCost,isOpenBoothPlot};
export const DUEL_GAME_IDS=Object.freeze(['duel','tug','tank']);
export const SAVE_KEY='daxi-kindness-v4';
export const HERO_IDS=['basketball-ace','track-sprinter','street-dancer','kendo-captain','science-maker','code-maker','math-strategist','chess-tactician','astronomy-observer','puzzle-detective','language-magician','nature-researcher'];
export function normalizeDuelTiles(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 const rawKeys=Object.keys(raw);
 if(rawKeys.length!==DUEL_GAME_IDS.length||DUEL_GAME_IDS.some(k=>!Object.hasOwn(raw,k)))return null;
 const out={},seen=new Set();
 for(const k of DUEL_GAME_IDS){
  const idx=raw[k];
  if(!Number.isInteger(idx)||idx<=0||idx>=ROUTE.length)return null;
  const tile=ROUTE[idx];
  if(!tile||tile.junction||tile.roomId||seen.has(idx))return null;
  seen.add(idx);
  out[k]=idx;
 }
 return out;
}
export function randomInt(n){if(!Number.isInteger(n)||n<1)throw Error('隨機範圍錯誤');const v=new Uint32Array(1),limit=Math.floor(4294967296/n)*n;do{globalThis.crypto.getRandomValues(v);}while(v[0]>=limit);return v[0]%n;}
function makePlayerState(id,heroId,{name,position=0,coins=600,stars=0,userId=null,classCode=null,spawnId='admin',laps=0,helperCount=0}={}){
 return {id,heroId,name:name||`玩家 ${id+1}`,position,coins,visited:[],completed:[],stars,trackComplete:false,items:[],effects:{shield:false,doubleReward:false},shopBoughtTurn:0,landmarkCards:[],unlockedLandmarks:[],starDomeBonusEarned:0,balloonBonusTurn:0,completedBranches:{},activeBranch:null,playedMinigames:[],userId,classCode,spawnId,laps,helperCount};
}
export const CLASSROOM_GOAL_PRESETS=Object.freeze([
 {id:'none',kind:null,label:'自由探索模式（不限回合與時間）',summary:'完整繞行校園與操場，隨時查看學習總結'},
 {id:'time',kind:'time',label:'15 分鐘／20 回合課堂短局（4 人預設）',durationMinutes:15,maxTurns:20,summary:'4 人各約 5 輪，達 20 回合或 15 分鐘倒數結束即結算'},
 {id:'actions',kind:'actions',label:'先完成 5 次品德行動（行動星達 5 顆）',targetActions:5,summary:'任一位夥伴先累積 5 次友善行動即可全班歡呼結算'},
 {id:'coop-stars',kind:'coop-stars',label:'全班共同收集 30 顆行動星',targetStars:30,summary:'全員一起累積 30 顆行動星，共同達成合作目標'},
]);
export const TUTORIAL_STEPS=Object.freeze(['roll','answer','buy','decorate','done']);
export function createClassroomGoal(presetId='time',nowMs=Date.now()){
 const spec=CLASSROOM_GOAL_PRESETS.find(p=>p.id===presetId);
 if(!spec||!spec.kind)return null;
 return {
  presetId:spec.id,
  kind:spec.kind,
  label:spec.label,
  maxTurns:spec.maxTurns||null,
  durationMinutes:spec.durationMinutes||null,
  endsAt:spec.durationMinutes?nowMs+spec.durationMinutes*60000:null,
  targetActions:spec.targetActions||null,
  targetStars:spec.targetStars||null,
  startedAt:nowMs,
 };
}
export function evaluateClassroomGoal(g,nowMs=Date.now()){
 const goal=g?.classroomGoal;
 if(!goal||!goal.kind)return {active:false,reached:false};
 if(goal.kind==='time'){
  const remMs=goal.endsAt?Math.max(0,goal.endsAt-nowMs):null;
  const targetTurns=goal.maxTurns||20;
  const timeExpired=goal.endsAt?nowMs>=goal.endsAt:false;
  const turnsDone=g.turn>=targetTurns;
  return {
   active:true,
   kind:'time',
   label:goal.label,
   turn:g.turn,
   maxTurns:targetTurns,
   remainingMs:remMs,
   progressPct:Math.min(100,Math.round((g.turn/targetTurns)*100)),
   reached:timeExpired||turnsDone,
   reason:timeExpired?'time-up':turnsDone?'turn-limit':null,
  };
 }
 if(goal.kind==='actions'){
  const target=goal.targetActions||5;
  const best=Math.max(0,...(g.players||[]).map(p=>p.stars||0));
  return {
   active:true,
   kind:'actions',
   label:goal.label,
   current:best,
   target,
   progressPct:Math.min(100,Math.round((best/target)*100)),
   reached:best>=target,
   reason:best>=target?'target-actions':null,
  };
 }
 if(goal.kind==='coop-stars'){
  const target=goal.targetStars||30;
  const total=(g.players||[]).reduce((s,p)=>s+(p.stars||0),0);
  return {
   active:true,
   kind:'coop-stars',
   label:goal.label,
   current:total,
   target,
   progressPct:Math.min(100,Math.round((total/target)*100)),
   reached:total>=target,
   reason:total>=target?'coop-stars':null,
  };
 }
 return {active:false,reached:false};
}
export function computeCoopProgress(g){
 if(!g||!Array.isArray(g.players))return {title:'全班共同友善目標',current:0,target:16,pct:0,totalStars:0,litBuildings:0,totalHelpers:0,builtCount:0,isCoopStarsGoal:false};
 const totalStars=g.players.reduce((s,p)=>s+(p.stars||0),0);
 const litSet=new Set();
 for(const p of g.players){
  for(const zId of p.visited||[]){
   if(ZONE_MAP[zId]?.building)litSet.add(zId);
  }
 }
 const litBuildings=litSet.size;
 const totalHelpers=g.players.reduce((s,p)=>s+(p.helperCount||0),0);
 const builtCount=Object.keys(g.properties||{}).length+Object.keys(g.booths||{}).length;
 if(g.classroomGoal?.kind==='coop-stars'){
  const target=g.classroomGoal.targetStars||30;
  return {
   title:'🌟 全班共同收集 30 顆行動星',
   current:totalStars,
   target,
   pct:Math.min(100,Math.round((totalStars/target)*100)),
   totalStars,
   litBuildings,
   totalHelpers,
   builtCount,
   isCoopStarsGoal:true,
  };
 }
 const target=Math.max(12,g.players.length*4+8);
 const current=totalStars+litBuildings+totalHelpers+builtCount;
 return {
  title:'🌟 全班友善行動與點亮校舍',
  current,
  target,
  pct:Math.min(100,Math.round((current/target)*100)),
  totalStars,
  litBuildings,
  totalHelpers,
  builtCount,
  isCoopStarsGoal:false,
 };
}
export function createGame(count=2,heroes=AVATARS.map(a=>a.heroId),options={}){
 if(!Number.isInteger(count)||count<2||count>4||heroes.length<count||new Set(heroes.slice(0,count)).size!==count||heroes.slice(0,count).some(id=>!HERO_IDS.includes(id)))throw Error('請為 2～4 位玩家選擇不同角色');
 const g={version:4,loopMap:true,players:heroes.slice(0,count).map((heroId,id)=>makePlayerState(id,heroId,{name:`玩家 ${id+1}`,position:0})),current:0,phase:'roll',pendingJunction:null,diceCount:1,diceValues:[1],dice:1,remaining:0,queue:[],properties:{},booths:{},permit:null,turn:1,history:[],decks:{chance:[],destiny:[]},questionState:createQuestionState()};
 const goalObj=typeof options?.classroomGoal==='string'?createClassroomGoal(options.classroomGoal,options?.nowMs):options?.classroomGoal;
 if(goalObj)g.classroomGoal=goalObj;
 if(options?.tutorial)g.tutorial={step:'roll',completed:false,badgeEarned:false,rewardGranted:false,dismissed:false};
 return g;
}
export function createPracticeGame(heroId=HERO_IDS[0],options={}){
 const cleanHero=HERO_IDS.includes(heroId)?heroId:HERO_IDS[0];
 const g={version:4,mode:'practice',ranked:false,loopMap:true,players:[makePlayerState(0,cleanHero,{name:'練習探險家',position:0,spawnId:'admin'})],current:0,phase:'roll',pendingJunction:null,diceCount:1,diceValues:[1],dice:1,remaining:0,queue:[],properties:{},booths:{},permit:null,turn:1,history:[],decks:{chance:[],destiny:[]},questionState:createQuestionState()};
 if(options?.tutorial)g.tutorial={step:'roll',completed:false,badgeEarned:false,rewardGranted:false,dismissed:false};
 return g;
}
export function createBattleGame({mode='battle-realtime',players=[],maxTurns=15,durationMinutes=10,roomCode=null,endsAt=null,localIndex=0,seedOffset=0,minigameIds=[],duelTiles=null}={}){
 if(!['battle-turn','battle-realtime'].includes(mode))throw Error('無效的對戰模式');
 if(!Array.isArray(players)||players.length<1||players.length>30)throw Error('對戰玩家人數必須為 1～30 人');
 if(mode==='battle-turn'&&players.length>6)throw Error('經典輪流對戰最多支援 6 人');
 const mapped=players.map((pl,idx)=>{
  const heroId=HERO_IDS.includes(pl.heroId)?pl.heroId:HERO_IDS[idx%HERO_IDS.length];
  const assigned=Number.isInteger(pl.position)&&pl.position>=0&&pl.position<ROUTE.length
   ?{spawnId:pl.spawnId||'admin',tileIndex:pl.position}
   :(()=>{const p=pickBattleSpawn(idx,seedOffset);return {spawnId:p.spawn.id,tileIndex:p.tileIndex};})();
  const playerState=makePlayerState(idx,heroId,{
   name:pl.nickname||pl.name||`玩家 ${idx+1}`,
   position:assigned.tileIndex,
   coins:Number.isFinite(pl.coins)?pl.coins:600,
   stars:Number.isInteger(pl.stars)?pl.stars:0,
   userId:pl.userId||null,
   classCode:pl.classCode||null,
   spawnId:pl.spawnId||assigned.spawnId,
   laps:Number.isInteger(pl.laps)?pl.laps:0,
   helperCount:Number.isInteger(pl.helperCount)?pl.helperCount:0,
  });
  const baseSpawnTile=BATTLE_SPAWNS.find(s=>s.id===playerState.spawnId)?.tileIndex??assigned.tileIndex;
  playerState.spawnTile=Number.isInteger(pl.spawnTile)&&pl.spawnTile>=0&&pl.spawnTile<ROUTE.length?pl.spawnTile:baseSpawnTile;
  playerState.receivedCoins=Math.max(0,Number(pl.receivedCoins)||0);
  if(Array.isArray(pl.unlockedLandmarks))playerState.unlockedLandmarks=[...pl.unlockedLandmarks];
  return playerState;
 });
 const safeLocal=Math.max(0,Math.min(Number(localIndex)||0,mapped.length-1));
 return {
  version:4,
  mode,
  ranked:true,
  loopMap:true,
  maxTurns:Math.max(5,Math.min(40,Number(maxTurns)||15)),
  durationMinutes:Math.max(3,Math.min(60,Number(durationMinutes)||10)),
  roomCode,
  endsAt,
  minigameIds:mode==='battle-realtime'?normalizeBattleMinigameIds(minigameIds):[],
  duelTiles:mode==='battle-realtime'?normalizeDuelTiles(duelTiles):null,
  pendingPeerCoins:[],
  localIndex:safeLocal,
  players:mapped,
  current:mode==='battle-realtime'?safeLocal:0,
  phase:'roll',
  pendingJunction:null,
  diceCount:1,
  diceValues:[1],
  dice:1,
  remaining:0,
  queue:[],
  properties:{},
  booths:{},
  permit:null,
  turn:1,
  history:[],
  decks:{chance:[],destiny:[]},
  questionState:createQuestionState(),
 };
}
export function computeBattleScores(g){
 if(!g||!Array.isArray(g.players))return [];
 const rows=g.players.map((p,idx)=>{
  const owned=Object.values(g.properties||{}).filter(pr=>pr.owner===idx);
  const ownedRooms=owned.length;
  const decorationLevels=owned.reduce((sum,pr)=>sum+(Number(pr.level)||0),0);
  const landmarkCount=owned.filter(pr=>Boolean(pr.landmark)).length;
  const ownedBoothList=Object.values(g.booths||{}).filter(b=>b&&b.owner===idx);
  const ownedBooths=ownedBoothList.length;
  const boothLevels=ownedBoothList.reduce((sum,b)=>sum+(Number(b.level)||1),0);
  const stars=Number(p.stars)||0;
  const coins=Math.max(0,Number(p.coins)||0);
  const laps=Number(p.laps)||0;
  const helperCount=Math.max(0,Number(p.helperCount)||0);
  const score=stars*40+ownedRooms*50+decorationLevels*20+landmarkCount*35+ownedBooths*25+boothLevels*20+helperCount*20+Math.floor(coins/20)+laps*45;
  return {id:idx,userId:p.userId||null,name:p.name,classCode:p.classCode||null,heroId:p.heroId,spawnId:p.spawnId||'admin',stars,ownedRooms,ownedBooths,decorationLevels,landmarkCount,helperCount,coins,laps,score};
 });
 rows.sort((a,b)=>(b.score-a.score)||(b.stars-a.stars)||(b.ownedRooms-a.ownedRooms)||(b.coins-a.coins));
 return rows.map((r,idx)=>({...r,rank:idx+1}));
}
export function getAvailableBranches(g,playerIndex=g.current){
 const p=g.players?.[playerIndex],tile=p&&ROUTE[p.position];
 if(!tile?.junction)return [];
 const done=p.completedBranches?.[tile.junction]||[];
 return JUNCTION_MAP[tile.junction].branches.filter(b=>!done.includes(b.id));
}
export function chooseBranch(g,branchId){
 requirePhase(g,'branch');
 const p=g.players[g.current],jId=g.pendingJunction,tile=ROUTE[p.position];
 if(!jId||tile?.junction!==jId)throw Error('目前不在交叉口');
 const avail=getAvailableBranches(g),branch=avail.find(b=>b.id===branchId);
 if(!branch)throw Error('這條支線已經走過或不在此交叉口');
 p.activeBranch={junctionId:jId,branchId};
 g.pendingJunction=null;
 g.phase='moving';
 log(g,`在${JUNCTION_MAP[jId].name}選擇先探索「${branch.label}」！`);
 return branch;
}
function requirePhase(g,phase){if(g.phase!==phase)throw Error('目前不能進行這個動作');}
function logFor(g,player,text){g.history.push({turn:g.turn,player:player.name,text});if(g.history.length>1500)g.history.shift();}
export function log(g,text){logFor(g,g.players[g.current],text);}
export function grantItem(g,playerId,itemId){
 if(!Number.isInteger(playerId)||playerId<0||playerId>=g.players.length)throw Error('找不到指定玩家');
 if(!Object.hasOwn(ITEM_MAP,itemId))throw Error('找不到這個道具');
 const p=g.players[playerId];
 if(p.items.length<MAX_BAG_SIZE){p.items.push(itemId);logFor(g,p,`驚喜寶箱送來「${ITEM_MAP[itemId].name}」！`);return {granted:itemId,overflowCoins:0};}
 p.coins+=OVERFLOW_COINS;logFor(g,p,`道具袋已滿，驚喜寶箱改贈 ${OVERFLOW_COINS} 枚金幣補給。`);return {granted:null,overflowCoins:OVERFLOW_COINS};
}
export function grantRandomItem(g,playerId){return grantItem(g,playerId,ITEM_IDS[randomInt(ITEM_IDS.length)]);}
export function getDecorateCost(g,roomId){return g.properties[roomId]?.landmark==='wood-pavilion'?30:40;}
export function grantLandmarkCard(g,playerId,landmarkId){
 if(!Number.isInteger(playerId)||playerId<0||playerId>=g.players.length)throw Error('找不到指定玩家');
 const p=g.players[playerId];
 let id=landmarkId;
 if(id===undefined){
  const locked=LANDMARK_IDS.filter(k=>!p.unlockedLandmarks.includes(k));
  const unheld=LANDMARK_IDS.filter(k=>!p.landmarkCards.includes(k));
  const pool=locked.length?locked:unheld.length?unheld:LANDMARK_IDS;
  id=pool[randomInt(pool.length)];
 }else if(!Object.hasOwn(LANDMARK_MAP,id))throw Error('找不到這張地形卡');
 if(!p.unlockedLandmarks.includes(id))p.unlockedLandmarks.push(id);
 if(p.landmarkCards.length<MAX_LANDMARK_CARDS){
  p.landmarkCards.push(id);
  logFor(g,p,`獲得大溪金品獎地形卡「${LANDMARK_MAP[id].cardName}」（${LANDMARK_MAP[id].name}）！`);
  return {granted:id,overflowCoins:0};
 }
 p.coins+=OVERFLOW_COINS;
 logFor(g,p,`地形卡冊已滿，改贈 ${OVERFLOW_COINS} 枚金幣補給。`);
 return {granted:null,overflowCoins:OVERFLOW_COINS};
}
export function buyLandmarkGacha(g){
 if(!['roll','end'].includes(g.phase)||g.queue.length)throw Error('目前階段無法抽取大溪金品獎扭蛋');
 const p=g.players[g.current];
 if(p.landmarkCards.length>=MAX_LANDMARK_CARDS)throw Error(`地形卡冊已滿（上限 ${MAX_LANDMARK_CARDS} 張），請先布置到教室土地。`);
 if(p.coins<LANDMARK_GACHA_PRICE)throw Error(`金幣不足，大溪金品獎扭蛋需要 ${LANDMARK_GACHA_PRICE} 金幣。`);
 p.coins-=LANDMARK_GACHA_PRICE;
 const res=grantLandmarkCard(g,g.current);
 log(g,`在合作社花費 ${LANDMARK_GACHA_PRICE} 金幣轉動大溪金品獎扭蛋，抽中「${LANDMARK_MAP[res.granted].cardName}」！`);
 return {landmarkId:res.granted,price:LANDMARK_GACHA_PRICE};
}
export function applyLandmarkCard(g,roomId,cardIndex){
 requirePhase(g,'end');
 const p=g.players[g.current],prop=g.properties[roomId];
 if(!Object.hasOwn(ROOM_MAP,roomId)||!prop||prop.owner!==g.current)throw Error('只能將金品獎地形卡布置在自己的教室土地。');
 if(!Number.isInteger(cardIndex)||cardIndex<0||cardIndex>=p.landmarkCards.length)throw Error('找不到這張地形卡。');
 const landmarkId=p.landmarkCards.splice(cardIndex,1)[0];
 prop.landmark=landmarkId;
 if(!p.unlockedLandmarks.includes(landmarkId))p.unlockedLandmarks.push(landmarkId);
 log(g,`在${ROOM_MAP[roomId].name}布置了大溪金品獎地標「${LANDMARK_MAP[landmarkId].name}」！`);
 return {roomId,landmarkId};
}
export function buyItem(g,itemId){
 if(!['roll','end'].includes(g.phase)||g.queue.length)throw Error('目前階段無法購買道具');
 if(!Object.hasOwn(ITEM_MAP,itemId))throw Error('找不到這個道具');
 const p=g.players[g.current];
 if(p.shopBoughtTurn===g.turn)throw Error('本回合已經在合作社購買過道具了，下回合再來。');
 if(p.items.length>=MAX_BAG_SIZE)throw Error(`道具袋已滿（上限 ${MAX_BAG_SIZE} 件），請先使用後再購買。`);
 const zoneId=ROUTE[p.position].zone,price=getItemPrice(itemId,zoneId);
 if(p.coins<price)throw Error(`金幣不足，${ITEM_MAP[itemId].name}需要 ${price} 金幣。`);
 p.coins-=price;p.items.push(itemId);p.shopBoughtTurn=g.turn;
 log(g,`在合作社以 ${price} 金幣購買「${ITEM_MAP[itemId].name}」${zoneId==='health'?'（合作社優惠）':''}。`);
 return {itemId,price};
}
function queuePeerCoins(g,targetIndex,amount,reason){
 if(!['battle-realtime','battle-turn'].includes(g.mode)||amount<=0||targetIndex===g.current)return;
 if(!Array.isArray(g.pendingPeerCoins))g.pendingPeerCoins=[];
 g.pendingPeerCoins.push({targetIndex,amount,reason});
}
export function consumePendingPeerCoins(g){
 if(!Array.isArray(g?.pendingPeerCoins)||!g.pendingPeerCoins.length)return [];
 return g.pendingPeerCoins.splice(0,g.pendingPeerCoins.length);
}
export function useItem(g,itemIndex,payload={}){
 const p=g.players[g.current];
 if(!Number.isInteger(itemIndex)||itemIndex<0||itemIndex>=p.items.length)throw Error('找不到指定的道具');
 const itemId=p.items[itemIndex],spec=ITEM_MAP[itemId];
 const canRemoteDiceInRealtimeEnd=itemId==='remote-dice'&&g.mode==='battle-realtime'&&g.phase==='end'&&!g.queue.length;
 if(!spec||(!spec.phases.includes(g.phase)&&!canRemoteDiceInRealtimeEnd))throw Error(`目前階段無法使用「${spec?.name||'此道具'}」。`);
 if(itemId==='umbrella'){
  if(p.effects.shield)throw Error('已開啟泡泡晴天傘護盾，免重複使用。');
  p.items.splice(itemIndex,1);p.effects.shield=true;log(g,'撐起「泡泡晴天傘」，獲得 1 次友善護盾。');return {itemId,effect:'shield'};
 }
 if(itemId==='chicken-soup'){
  if(p.effects.doubleReward)throw Error('已啟用暖心雞湯加倍效果。');
  p.items.splice(itemIndex,1);p.effects.doubleReward=true;log(g,'喝下「暖心雞湯」，下次完成新情境題金幣加倍！');return {itemId,effect:'doubleReward'};
 }
 if(itemId==='magnifier'){
  p.items.splice(itemIndex,1);log(g,'拿出「偵探放大鏡」仔細觀察線索！');return {itemId,effect:'hint'};
 }
 if(itemId==='remote-dice'){
  if(g.queue.length)throw Error('請先完成目前待辦事件。');
  const step=payload.step;
  if(!Number.isInteger(step)||step<1||step>6)throw Error('遙控小骰子只能指定 1～6 步。');
  if(g.mode==='battle-realtime'&&g.phase==='end')endTurn(g);
  p.items.splice(itemIndex,1);g.diceCount=1;roll(g,[step]);log(g,`使用「遙控小骰子」，沿路線精準前進 ${step} 步！`);return {itemId,effect:'roll',step};
 }
 if(itemId==='toolkit'){
  const roomId=payload.roomId,prop=g.properties[roomId];
  if(!Object.hasOwn(ROOM_MAP,roomId)||!prop||prop.owner!==g.current)throw Error('只能使用工具箱布置自己的教室土地。');
  if(prop.level>=3)throw Error('這間教室已經達到最高 3 級布置了。');
  const style=payload.style||prop.style;
  if(!DECORATIONS.some(d=>d.id===style))throw Error('請選擇一種有效的教室布置風格。');
  p.items.splice(itemIndex,1);prop.style=style;prop.level++;log(g,`使用「教室美化工具箱」免費將${ROOM_MAP[roomId].name}布置為${DECORATIONS.find(d=>d.id===style).name}（${prop.level} 級）。`);
  return {itemId,effect:'decorate',roomId,level:prop.level,style};
 }
 if(itemId==='megaphone'){
  const targetId=payload.targetId;
  if(!Number.isInteger(targetId)||targetId<0||targetId>=g.players.length||targetId===g.current)throw Error('請選擇一位其他玩家一起加油。');
  const target=g.players[targetId],underdog=target.position<p.position||target.coins<p.coins,selfCoins=underdog?35:25,targetCoins=35;
  p.items.splice(itemIndex,1);target.coins+=targetCoins;p.coins+=selfCoins;
  queuePeerCoins(g,targetId,targetCoins,'megaphone');
  log(g,`用「友善大聲公」為 ${target.name} 加油！${target.name} ＋${targetCoins} 金幣，自己 ＋${selfCoins} 金幣${underdog?'（含落後互助打平 ＋10）':''}。`);
  return {itemId,effect:'cheer',targetId,selfCoins,targetCoins,underdog};
 }
 throw Error('不支援的道具類型');
}
export function setDiceCount(g,count){
 const canSwitchBeforeNextRealtimeRoll=g.mode==='battle-realtime'&&g.phase==='end';
 if(!canSwitchBeforeNextRealtimeRoll)requirePhase(g,'roll');
 if(![1,2].includes(count)||g.queue.length)throw Error('僅能在沒有待辦事件的擲骰前，選擇 1 顆或 2 顆骰子。');
 g.diceCount=count;g.diceValues=Array(count).fill(1);g.dice=count;g.remaining=0;return count;
}
export function roll(g,value){
 requirePhase(g,'roll');if(![1,2].includes(g.diceCount)||g.queue.length)throw Error('目前骰子設定無法擲骰');
 const values=value===undefined?Array.from({length:g.diceCount},()=>1+randomInt(6)):Array.isArray(value)?[...value]:g.diceCount===1?[value]:[];
 if(values.length!==g.diceCount||values.some(v=>!Number.isInteger(v)||v<1||v>6))throw Error('每顆骰子必須是 1～6 點，且顆數符合目前設定。');
 const total=values.reduce((sum,v)=>sum+v,0);g.diceValues=values;g.dice=total;g.remaining=total;g.phase='moving';g.permit=null;g.players[g.current].coins+=20;log(g,`擲出 ${values.join('＋')} 點${values.length===2?`，合計 ${total} 點`:''}，獲得 20 枚補給。`);return total;
}
export function getExpectedQuestionBonus(g){
 const p=g.players[g.current],base=p.effects?.doubleReward?60:30;
 const hasDome=p.starDomeBonusEarned<STAR_DOME_CAP&&Object.values(g.properties).some(pr=>pr.owner===p.id&&pr.landmark==='star-dome');
 const starDome=hasDome?Math.min(10,STAR_DOME_CAP-p.starDomeBonusEarned):0;
 return {base,starDome,total:base+starDome};
}
function awardQuestProgress(g,p){
 const bonus=p.effects.doubleReward?60:30;
 let totalBonus=bonus;
 if(p.effects.doubleReward){p.effects.doubleReward=false;log(g,'暖心雞湯生效！首次獎勵金幣加倍為 60 枚。');}
 p.stars++;p.coins+=bonus;
 if(p.starDomeBonusEarned<STAR_DOME_CAP&&Object.values(g.properties).some(pr=>pr.owner===p.id&&pr.landmark==='star-dome')){
  const extra=Math.min(10,STAR_DOME_CAP-p.starDomeBonusEarned);
  p.starDomeBonusEarned+=extra;p.coins+=extra;totalBonus+=extra;
  log(g,`星光觀測儀閃耀！額外獲得 ${extra} 枚探索金幣。`);
 }
 if(p.stars%STAR_MILESTONE_STEP===0)grantLandmarkCard(g,p.id);
 return totalBonus;
}
export function advance(g){
 requirePhase(g,'moving');const p=g.players[g.current],curr=ROUTE[p.position];
 let nextIndex;
 if(curr.junction){
  const j=JUNCTION_MAP[curr.junction],unvisited=getAvailableBranches(g);
  if(p.activeBranch?.junctionId===curr.junction){
   const picked=j.branches.find(b=>b.id===p.activeBranch.branchId);
   nextIndex=picked?picked.entryIndex:j.exitIndex;
  }else if(unvisited.length>=2){
   g.phase='branch';g.pendingJunction=curr.junction;return curr;
  }else if(unvisited.length===1){
   const only=unvisited[0];
   p.activeBranch={junctionId:curr.junction,branchId:only.id};
   log(g,`回到${j.name}！接著一定走另一條還沒逛過的「${only.label}」。`);
   nextIndex=only.entryIndex;
  }else{
   p.activeBranch=null;
   log(g,`${j.name}兩條支線都繞完囉，繼續往下一區前進！`);
   nextIndex=j.exitIndex;
  }
 }else{
  if(!g.loopMap&&p.position===ROUTE.length-1){
   nextIndex=ROUTE.length-1;
  }else if(curr.next!==undefined){
   nextIndex=curr.next;
  }else if(p.position+1<ROUTE.length){
   nextIndex=p.position+1;
  }else if(g.loopMap){
   nextIndex=0;
  }else{
   nextIndex=ROUTE.length-1;
  }
  const lapHomeTile=Number.isInteger(p.spawnTile)?p.spawnTile:(BATTLE_SPAWNS.find(s=>s.id===p.spawnId)?.tileIndex??0);
  if(nextIndex===0&&p.position!==0&&g.loopMap){
   p.completedBranches={};
   p.activeBranch=null;
   if(lapHomeTile===0){
    p.laps=(p.laps||0)+1;
    p.coins+=100;
    p.stars+=1;
    log(g,`繞行大溪校園完成第 ${p.laps} 圈！獲得 ＋100 金幣與 ＋1 行動星！`);
   }else{
    log(g,'經過校門口・行政大樓！繼續前進回到自己的起點即可完成整圈繞校。');
   }
  }else if(lapHomeTile>0&&nextIndex===lapHomeTile&&p.position!==lapHomeTile&&g.loopMap){
   p.laps=(p.laps||0)+1;
   p.coins+=100;
   p.stars+=1;
   log(g,`繞行大溪校園完成第 ${p.laps} 圈！獲得 ＋100 金幣與 ＋1 行動星！`);
  }
  if(curr.completesBranch){
   const cb=curr.completesBranch;
   if(!p.completedBranches)p.completedBranches={};
   if(!Array.isArray(p.completedBranches[cb.junction]))p.completedBranches[cb.junction]=[];
   if(!p.completedBranches[cb.junction].includes(cb.branch))p.completedBranches[cb.junction].push(cb.branch);
   p.activeBranch=null;
  }
 }
 p.position=nextIndex;g.remaining--;
 const tile=ROUTE[p.position];if(tile.checkpoint&&!p.visited.includes(tile.checkpoint)){p.visited.push(tile.checkpoint);log(g,`經過${ZONE_MAP[tile.checkpoint].name}，登錄校園到訪。`);grantRandomItem(g,p.id);}if(p.position===TRACK_END)p.trackComplete=true;
 if(p.balloonBonusTurn!==g.turn&&(tile.checkpoint||(tile.zone==='track'&&tile.type==='quest'))&&Object.values(g.properties).some(pr=>pr.owner===p.id&&pr.landmark==='balloon')){
  p.balloonBonusTurn=g.turn;p.coins+=25;log(g,`校慶熱氣球迎風祝福！經過${ZONE_MAP[tile.zone].name}獲得 25 枚慶典補給。`);
 }
 if(g.remaining<=0||(!g.loopMap&&p.position===ROUTE.length-1)){
  g.remaining=0;
  if(tile.roomId){
   const prop=g.properties[tile.roomId];
   if(prop&&prop.owner!==p.id){
    const extraLines=[];
    let feePaid=0,shielded=false;
    if(p.effects.shield){
     p.effects.shield=false;
     shielded=true;
     p.coins+=15;
     log(g,`撐起泡泡晴天傘向${ROOM_MAP[tile.roomId].name}主人禮貌問候，免付使用費並獲 ＋15 禮貌紅利！`);
    }else{
     const baseFee=10+prop.level*5,amount=Math.min(p.coins,prop.landmark==='wishing-well'?Math.floor(baseFee/2):baseFee);
     feePaid=amount;
     p.coins-=amount;g.players[prop.owner].coins+=amount;
     queuePeerCoins(g,prop.owner,amount,'rent');
     log(g,`使用${ROOM_MAP[tile.roomId].name}，支付 ${amount} 枚遊戲使用費${prop.landmark==='wishing-well'?'（校園許願井減半）':''}。`);
    }
    // Fee protection does not cancel the independent, positive landmark reward.
    if(prop.landmark==='wishing-well'){
     p.coins+=15;g.players[prop.owner].coins+=15;
     queuePeerCoins(g,prop.owner,15,'wishing-well');
     extraLines.push('🪣 校園許願井發光！使用費減半，雙方各獲 ＋15 許願金幣');
     log(g,'校園許願井發光！雙方各獲 15 枚許願金幣。');
    }
    if(prop.landmark==='vine-arch'){p.coins+=10;g.players[prop.owner].coins+=10;queuePeerCoins(g,prop.owner,10,'vine-arch');extraLines.push('🌿 穿過藤中寶花拱門，雙方各獲 ＋10 友善金幣');log(g,'穿過藤中寶花拱門，雙方各獲 10 枚友善金幣！');}
    if(prop.landmark==='wood-pavilion'&&prop.level>=3){p.coins+=10;g.players[prop.owner].coins+=10;queuePeerCoins(g,prop.owner,10,'wood-pavilion');extraLines.push('🪵 滿級大溪木藝涼亭歇腳問候，雙方各獲 ＋10 歇腳金幣');log(g,'在滿級大溪木藝涼亭歇腳問候，雙方各獲 10 枚歇腳金幣！');}
    g.lastPenaltyVisit={kind:'room',tileIndex:tile.index,roomId:tile.roomId,title:ROOM_MAP[tile.roomId].name,owner:prop.owner,level:prop.level||0,feePaid,shielded,landmark:prop.landmark||null,extraLines,canAppeal:!shielded&&feePaid>0,appealed:false};
    g.phase='end';
   }else if(prop){
    if(prop.level>0&&!prop.landmark){p.coins+=10;log(g,`巡視自己的${ROOM_MAP[tile.roomId].name}，維持乾淨空間獲得 ＋10 維護金幣！`);}
    if(prop.landmark==='vine-arch'){p.coins+=10;log(g,`回到自己的${ROOM_MAP[tile.roomId].name}藤中寶花拱門，獲得 10 枚友善金幣。`);}
    g.phase='end';
   }else g.phase='room';
  }
  else if(tile.type==='junction'){p.coins+=15;log(g,`停在${JUNCTION_MAP[tile.junction].name}，獲得 ＋15 校園探索補給！`);g.phase='end';}
  else if(tile.type==='chance'||tile.type==='destiny'){g.queue.push({kind:tile.type,zone:tile.zone,id:`card-${g.turn}-${g.current}`});g.phase='event';}
  else if(tile.type==='quest'||tile.type==='coin'){
   const matchedMode=g.mode==='battle-realtime'&&g.duelTiles
    ?DUEL_GAME_IDS.find(id=>g.duelTiles[id]===tile.index)||null
    :null;
   if(matchedMode){
    const labels={duel:'⚡ 搶答對決',tug:'🪢 拔河競技',tank:'🛡️ 砲台對決'};
    log(g,`抵達「${labels[matchedMode]}」對決擂台，選一位夥伴進行快打對決！`);
    g.queue.push({kind:'duel',gameMode:matchedMode,zone:tile.zone,id:`duel-${g.turn}-${tile.index}`,tileIndex:tile.index});
    g.phase='event';
   }else if(!(g.mode==='battle-realtime'&&g.duelTiles)&&tile.type==='coin'&&isAnyBoothTile(tile.index)){
    log(g,'抵達「不打不相識」數學對決攤位，選一位夥伴進行 5 題快打！');
    g.queue.push({kind:'duel',zone:tile.zone,id:`duel-${g.turn}-${tile.index}`,tileIndex:tile.index});
    g.phase='event';
   }else if(g.booths&&Object.hasOwn(g.booths,String(tile.index))){
    const booth=g.booths[String(tile.index)],spec=CAMPUS_BOOTH_MAP[booth.type];
    if(spec&&booth.owner===p.id){
     const bonus=getBoothOwnerBonus(booth);
     p.coins+=bonus;
     g.lastBoothVisit={tileIndex:tile.index,owner:p.id,type:booth.type,level:booth.level,isOwner:true,bonus};
     log(g,`巡視自己的 ${spec.icon} ${spec.name}（Lv.${booth.level}），收穫 ＋${bonus} 營業紅利！`);
     g.phase='end';
    }else if(spec&&g.players[booth.owner]){
     const ownerPlayer=g.players[booth.owner];
     let feePaid=0,shielded=false,extraText='';
     if(p.effects.shield){
      p.effects.shield=false;
      shielded=true;
      p.coins+=15;
      log(g,`撐起泡泡晴天傘拜訪 ${ownerPlayer.name} 的 ${spec.icon} ${spec.name}，免付攤位費並獲 ＋15 禮貌紅利！`);
     }else{
      feePaid=Math.min(p.coins,getBoothFee(booth));
      p.coins-=feePaid;ownerPlayer.coins+=feePaid;
      queuePeerCoins(g,booth.owner,feePaid,'booth-fee');
      log(g,`光顧 ${ownerPlayer.name} 的 ${spec.icon} ${spec.name}（Lv.${booth.level}），支持 ${feePaid} 金幣！`);
     }
     if(booth.type==='milk-tea'){
      p.coins+=10;
      extraText='喝完珍奶元氣滿滿 ＋10 金幣';
      log(g,'喝完大溪珍珠奶茶元氣滿格！獲得 ＋10 鼓勵金幣。');
     }else if(booth.type==='book-swap'){
      p.coins+=10;ownerPlayer.coins+=10;
      ownerPlayer.helperCount=(ownerPlayer.helperCount||0)+1;
      queuePeerCoins(g,booth.owner,10,'booth-book');
      extraText='好書交換！雙方各獲 ＋10 書香金幣';
      log(g,'在二手書文具交換攤互相分享好書，雙方各獲 ＋10 書香回饋！');
     }else if(booth.type==='ring-toss'){
      const prize=[0,10,20][randomInt(3)];
      if(prize>0){
       p.coins+=prize;
       extraText=`套圈圈中大獎！返還 ＋${prize} 金幣`;
       log(g,`趣味套圈圈義賣攤神準套中！開心抱回 ＋${prize} 驚喜金幣！`);
      }else{
       extraText='差一點點套中！全場歡笑鼓勵';
       log(g,'套圈圈差一公分就套中，大家笑成一團為公益加油！');
      }
     }else if(booth.type==='tofu-craft'){
      if(!p.effects.shield){
       p.effects.shield=true;
       extraText='免費獲贈 ☂️ 泡泡晴天傘護盾！';
       log(g,'響應大溪豆干環保手作攤減塑行動，獲贈 ☂️ 泡泡晴天傘護盾！');
      }else{
       p.coins+=10;
       extraText='已持有護盾，改贈 ＋10 環保金幣';
       log(g,'響應環保手作減塑行動（已持有護盾），改贈 ＋10 環保金幣！');
      }
     }
     g.lastBoothVisit={tileIndex:tile.index,owner:booth.owner,type:booth.type,level:booth.level,isOwner:false,feePaid,shielded,extraText};
     g.lastPenaltyVisit={kind:'booth',tileIndex:tile.index,boothType:booth.type,title:`${spec.icon} ${spec.name}`,owner:booth.owner,level:booth.level||1,feePaid,shielded,landmark:null,extraLines:extraText?[extraText]:[],canAppeal:!shielded&&feePaid>0,appealed:false};
     g.phase='end';
    }else if(g.mode==='battle-realtime'&&tile.type==='coin'&&!isAnyBoothTile(tile.index)&&tile.index%2===1){
     p.coins+=30;
     log(g,'經過校園元氣補給格，直接獲得 ＋30 金幣！');
     g.phase='end';
    }else{
     if(tile.type==='coin'){p.coins+=25;log(g,'補給格獲得 25 枚金幣，順手挑戰校園情境題！');}
     g.queue.push({kind:'quest',zone:tile.zone,eventIndex:(g.turn+p.id+tile.index)%2,id:`tile-${tile.index}`});
     g.phase='event';
    }
   }else if(g.mode==='battle-realtime'&&tile.type==='coin'&&!isAnyBoothTile(tile.index)&&tile.index%2===1){
    p.coins+=30;
    log(g,'經過校園元氣補給格，直接獲得 ＋30 金幣！');
    g.phase='end';
   }else{
    if(tile.type==='coin'){p.coins+=25;log(g,'補給格獲得 25 枚金幣，順手挑戰校園情境題！');}
    g.queue.push({kind:'quest',zone:tile.zone,eventIndex:(g.turn+p.id+tile.index)%2,id:`tile-${tile.index}`});
    g.phase='event';
   }
  }
  else{g.phase='end';}
 }return tile;
}
export function answerRoom(g,correct){
 requirePhase(g,'room');const id=ROUTE[g.players[g.current].position].roomId;if(!id)throw Error('這裡不是教室土地');if(!correct){log(g,`在${ROOM_MAP[id].name}嘗試生活情境，獲得提示後再試。`);return false;}
 if(g.questionState)g.questionState.active=null;
 const p=g.players[g.current],key=`room-${id}`;let bonus=0;if(!p.completed.includes(key)){p.completed.push(key);bonus=awardQuestProgress(g,p);}g.permit={roomId:id,player:p.id,turn:g.turn};g.phase='end';log(g,bonus?`完成${ROOM_MAP[id].name}的生活情境（＋1 行動星、＋${bonus} 金幣），取得本回合購地資格。`:`完成${ROOM_MAP[id].name}的生活情境，取得本回合購地資格。`);return true;
}
export function canBuy(g,id){return Boolean(g.phase==='end'&&Object.hasOwn(ROOM_MAP,id)&&ROUTE[g.players[g.current].position].roomId===id&&!Object.hasOwn(g.properties,id)&&g.permit?.roomId===id&&g.permit.player===g.current&&g.permit.turn===g.turn&&g.players[g.current].coins>=ROOM_MAP[id].price);}
export function buyRoom(g,id){if(!canBuy(g,id))throw Error('需在本回合答對目前土地的情境，且金幣足夠，才能購買。');const p=g.players[g.current];p.coins-=ROOM_MAP[id].price;g.properties[id]={owner:p.id,level:0,style:null};g.permit=null;log(g,`以 ${ROOM_MAP[id].price} 金幣取得${ROOM_MAP[id].name}的遊戲土地權。`);}
export function decorateRoom(g,id,style){requirePhase(g,'end');const prop=g.properties[id],cost=getDecorateCost(g,id);if(!Object.hasOwn(ROOM_MAP,id)||!prop||prop.owner!==g.current||!DECORATIONS.some(d=>d.id===style)||prop.level>=3||g.players[g.current].coins<cost)throw Error(`只能布置自己的土地；每次 ${cost} 金幣，最高 3 級。`);g.players[g.current].coins-=cost;prop.style=style;prop.level++;log(g,`將${ROOM_MAP[id].name}布置為${DECORATIONS.find(d=>d.id===style).name}，提升至 ${prop.level} 級。`);}
export function canBuyBooth(g,tileIndex=g?.players?.[g.current]?.position,boothType=null){
 if(!g||g.phase!=='end')return false;
 const p=g.players?.[g.current];
 if(!p||p.position!==tileIndex)return false;
 const tile=ROUTE[tileIndex];
 if(!isOpenBoothPlot(tile,g))return false;
 if(g.booths&&Object.hasOwn(g.booths,String(tileIndex)))return false;
 if(boothType!==null){
  const spec=CAMPUS_BOOTH_MAP[boothType];
  return Boolean(spec&&p.coins>=spec.price);
 }
 return p.coins>=MIN_BOOTH_PRICE;
}
export function buyBooth(g,tileIndex,boothType){
 if(!canBuyBooth(g,tileIndex,boothType))throw Error('需停在未開發的校園空地、於回合結束階段且金幣足夠，才能買地擺攤。');
 const p=g.players[g.current],spec=CAMPUS_BOOTH_MAP[boothType];
 if(!g.booths)g.booths={};
 p.coins-=spec.price;
 g.booths[String(tileIndex)]={owner:p.id,type:boothType,level:1};
 log(g,`以 ${spec.price} 金幣買下${ZONE_MAP[ROUTE[tileIndex].zone].name}空地，擺設 ${spec.icon} ${spec.name}！`);
 return {tileIndex,type:boothType,level:1,price:spec.price};
}
export function canUpgradeBooth(g,tileIndex=g?.players?.[g.current]?.position){
 if(!g||g.phase!=='end')return false;
 const p=g.players?.[g.current],booth=g.booths?.[String(tileIndex)];
 if(!p||!booth||booth.owner!==g.current||booth.level>=3)return false;
 const cost=getBoothUpgradeCost(booth);
 return Number.isInteger(cost)&&p.coins>=cost;
}
export function upgradeBooth(g,tileIndex){
 if(!canUpgradeBooth(g,tileIndex))throw Error('只能升級自己的攤位，最高 Lv.3 且需金幣足夠。');
 const p=g.players[g.current],booth=g.booths[String(tileIndex)],cost=getBoothUpgradeCost(booth),spec=CAMPUS_BOOTH_MAP[booth.type];
 p.coins-=cost;
 booth.level++;
 log(g,`花費 ${cost} 金幣將 ${spec.icon} ${spec.name} 升級為 Lv.${booth.level}！`);
 return {tileIndex,type:booth.type,level:booth.level,cost};
}
const RPS_MOVES=['rock','paper','scissors'];
export function resolveTerritoryAppeal(g,visit,playerMove,forcedOwnerMove=null){
 requirePhase(g,'end');
 if(!visit||!visit.canAppeal||visit.appealed)throw Error('這次過路費目前無法再次求情反制。');
 if(!RPS_MOVES.includes(playerMove))throw Error('請選擇石頭、布或剪刀。');
 const p=g.players[g.current],ownerPlayer=g.players[visit.owner];
 const ownerMove=RPS_MOVES.includes(forcedOwnerMove)?forcedOwnerMove:RPS_MOVES[randomInt(3)];
 visit.appealed=true;visit.canAppeal=false;
 if(playerMove===ownerMove){
  const refund=0;
  log(g,`向 ${ownerPlayer?.name||'地主'} 猜拳求情打成平手！互相敬禮維持原價，無退費也不必加碼。`);
  return {outcome:'draw',playerMove,ownerMove,refund,bonus:0,extraPaid:0};
 }
 const playerWins=(playerMove==='rock'&&ownerMove==='scissors')||(playerMove==='paper'&&ownerMove==='rock')||(playerMove==='scissors'&&ownerMove==='paper');
 if(playerWins){
  const refund=Math.ceil(visit.feePaid/2),bonus=visit.feePaid<=15?5:0;
  p.coins+=refund+bonus;
  log(g,`向 ${ownerPlayer?.name||'地主'} 禮貌猜拳求情成功！退回半價 ${refund} 金幣${bonus?`再獲 ＋${bonus} 友善紅利`:''}！`);
  return {outcome:'win',playerMove,ownerMove,refund,bonus,extraPaid:0};
 }
 const extraPaid=Math.min(p.coins,Math.max(15,Math.ceil(visit.feePaid*0.5)));
 p.coins-=extraPaid;
 if(ownerPlayer){
  ownerPlayer.coins+=extraPaid;
  queuePeerCoins(g,visit.owner,extraPaid,'appeal-penalty');
 }
 log(g,`向 ${ownerPlayer?.name||'地主'} 猜拳求情太緊張輸掉啦！加碼賠罪 ${extraPaid} 金幣給地主。`);
 return {outcome:'lose',playerMove,ownerMove,refund:0,bonus:0,extraPaid};
}
export function counterPenaltyWithUmbrella(g,visit){
 requirePhase(g,'end');
 if(!visit||!visit.canAppeal||visit.appealed)throw Error('目前無法使用晴天傘反制。');
 const p=g.players[g.current],idx=p.items.indexOf('umbrella');
 if(idx<0)throw Error('背包裡沒有泡泡晴天傘。');
 p.items.splice(idx,1);
 visit.appealed=true;visit.canAppeal=false;visit.shielded=true;
 const refunded=visit.feePaid,bonus=15;
 p.coins+=refunded+bonus;
 log(g,`緊急撐起 ☂️ 泡泡晴天傘反制成功！全額退回 ${refunded} 金幣並獲 ＋${bonus} 禮貌紅利！`);
 return {refunded,bonus};
}
export function resolveEvent(g){requirePhase(g,'event');const e=g.queue.shift(),p=g.players[g.current];if(e.kind==='quest'){if(g.questionState)g.questionState.active=null;if(!p.completed.includes(e.id)){p.completed.push(e.id);const bonus=awardQuestProgress(g,p);log(g,`完成${ZONE_MAP[e.zone].name}友善行動，獲得 ${bonus} 金幣。`);}}g.phase=g.queue.length?'event':'end';return e;}
export function resolveMarble(g,{slotIndex=0,shielded=false}={}){
 requirePhase(g,'event');
 const e=g.queue[0],p=g.players[g.current];
 if(!e||e.kind!=='marble')throw Error('目前不是彈珠競速事件');
 g.queue.shift();
 const reward=computeSlotReward(slotIndex,shielded);
 p.coins+=reward.coins;
 let itemResult={granted:null,overflowCoins:0};
 if(reward.grantItem)itemResult=grantRandomItem(g,p.id);
 log(g,`校慶彈珠競速落入「${reward.slot.label}」${shielded?'（🛡️ 金品護盾加持）':''}，獲得 ＋${reward.coins} 金幣！`);
 g.phase=g.queue.length?'event':'end';
 return {...reward,itemResult,event:e};
}
export function resolveMinigame(g,{tier='bronze',shielded=false,grantItem=false,consumedShield=false,label='嘉年華攤位'}={}){
 requirePhase(g,'event');
 const e=g.queue[0],p=g.players[g.current];
 if(!e||e.kind!=='minigame')throw Error('目前不是嘉年華攤位小遊戲事件');
 g.queue.shift();
 const rawBase=grantItem?MINIGAME_TIERS.gift:(MINIGAME_TIERS[tier]??MINIGAME_TIERS.bronze);
 const bonusRaw=shielded?MINIGAME_SHIELD_BONUS:0;
 const coins=Math.min(MINIGAME_COIN_CAP,rawBase+bonusRaw);
 const shieldBonus=Math.max(0,coins-rawBase);
 p.coins+=coins;
 if(consumedShield&&p.effects?.shield)p.effects.shield=false;
 let itemResult={granted:null,overflowCoins:0};
 if(grantItem)itemResult=grantRandomItem(g,p.id);
 log(g,`校慶攤位「${label}」結算${shieldBonus?`（🛡️ 護盾 ＋${shieldBonus}）`:''}，獲得 ＋${coins} 金幣！`);
 g.phase=g.queue.length?'event':'end';
 return {gameId:e.gameId,tier:grantItem?'gift':tier,baseCoins:rawBase,shieldBonus,coins,consumedShield:Boolean(consumedShield),grantItem:Boolean(grantItem),itemResult,event:e};
}
export function resolveDuel(g,{winnerPlayerIndex=null,serverAwarded=false}={}){
 requirePhase(g,'event');
 const e=g.queue[0];
 if(!e||e.kind!=='duel')throw Error('目前不是數學對決事件');
 if(winnerPlayerIndex!==null&&(!Number.isInteger(winnerPlayerIndex)||winnerPlayerIndex<0||winnerPlayerIndex>=g.players.length))throw Error('無效的勝利玩家');
 g.queue.shift();
 if(winnerPlayerIndex!==null&&!serverAwarded&&g.mode!=='practice'){
  g.players[winnerPlayerIndex].coins+=30;
  log(g,`${g.players[winnerPlayerIndex].name}贏得數學對決，獲得 30 枚金幣！`);
 }else log(g,'數學對決結束，回到校園棋盤。');
 g.phase=g.queue.length?'event':'end';
 return {event:e,winnerPlayerIndex,coins:serverAwarded||g.mode==='practice'||winnerPlayerIndex===null?0:30};
}
export function drawCard(g,card){const p=g.players[g.current];let shielded=false,coinsDelta=card.coins;if(card.coins<0&&p.effects.shield){p.effects.shield=false;p.coins+=15;shielded=true;coinsDelta=15;log(g,`${card.title}：泡泡晴天傘擋下 ${Math.abs(card.coins)} 枚扣幣並獲 ＋15 禮貌紅利！`);}else{p.coins=Math.max(0,p.coins+card.coins);log(g,`${card.title}：${card.coins>=0?'+':''}${card.coins} 金幣。`);}let itemResult={granted:null,overflowCoins:0},lmResult={granted:null,overflowCoins:0};if(card.bonusItem)itemResult=grantRandomItem(g,p.id);if(card.bonusLandmark)lmResult=grantLandmarkCard(g,p.id);return {coinsDelta,shielded,grantedItem:itemResult.granted,grantedLandmark:lmResult.granted,overflowCoins:itemResult.overflowCoins+lmResult.overflowCoins};}
export function nextCard(g,type,cards){const deck=g.decks[type];if(!deck.length){deck.push(...cards.map((_,i)=>i));for(let i=deck.length-1;i>0;i--){const j=randomInt(i+1);[deck[i],deck[j]]=[deck[j],deck[i]];}}return cards[deck.pop()];}
function resetDiceForNewTurn(g,{resetCount=false}={}){
 const count=resetCount?1:([1,2].includes(g.diceCount)?g.diceCount:1);
 g.diceCount=count;
 g.diceValues=Array(count).fill(1);
 g.dice=count;
 g.remaining=0;
}
export function advanceTutorialState(g){
 const t=g?.tutorial;
 if(!t||t.completed||t.dismissed)return null;
 const p=g.players?.[g.current];
 const totalOwned=Object.keys(g.properties||{}).length+Object.keys(g.booths||{}).length;
 const anyDecorated=Object.values(g.properties||{}).some(pr=>pr&&pr.level>=1)||Object.values(g.booths||{}).some(b=>b&&b.level>=2);
 if(anyDecorated){
  t.step='done';t.completed=true;t.badgeEarned=true;
  let grantedBonus=false;
  if(!t.rewardGranted&&p){
   t.rewardGranted=true;
   p.coins+=25;
   grantedBonus=true;
   log(g,'🌟 完成 30 秒新手任務，獲頒「校園新手領航員徽章」與 ＋25 金幣！');
  }
  return {step:'done',completed:true,justCompleted:grantedBonus,coinsBonus:grantedBonus?25:0};
 }
 if(totalOwned>=1){t.step='decorate';return {step:'decorate',completed:false,justCompleted:false};}
 if(g.permit||(p&&p.stars>=1)||g.phase==='end'){t.step='buy';return {step:'buy',completed:false,justCompleted:false};}
 if(g.phase!=='roll'||(p&&p.position>0)){t.step='answer';return {step:'answer',completed:false,justCompleted:false};}
 t.step='roll';
 return {step:'roll',completed:false,justCompleted:false};
}
export function dismissTutorial(g){
 if(!g?.tutorial)return;
 g.tutorial.dismissed=true;
}
export function skipTeacherQuestion(g){
 if(!g||!['room','event'].includes(g.phase))throw Error('目前沒有進行中的情境題可跳過');
 if(g.phase==='room'){
  if(g.questionState)g.questionState.active=null;
  g.permit=null;
  g.phase='end';
  log(g,'📽️ 教師投影模式快速跳題：略過本間教室情境，直接回到回合收尾。');
  return {kind:'room'};
 }
 const ev=g.queue.shift();
 if(ev?.kind==='quest'&&g.questionState)g.questionState.active=null;
 g.phase=g.queue.length?'event':'end';
 log(g,'📽️ 教師投影模式快速跳題：略過本題互動。');
 return {kind:ev?.kind||'event'};
}
export function forceFinishClassroomGame(g,reason='time-up'){
 if(!g||g.phase==='finished')return false;
 g.queue.length=0;
 g.permit=null;
 if(g.questionState)g.questionState.active=null;
 g.phase='finished';
 g.finishedReason=reason;
 log(g,reason==='time-up'?'⏱️ 課堂 15 分鐘計時結束，全員進入品德旅程總結！':'🏁 課堂旅程目標達成，進入總結分享！');
 return true;
}
export function computeConclusionInsights(g){
 if(!g||!Array.isArray(g.players))return {players:[],reflections:[],coop:computeCoopProgress(g)};
 const propEntries=Object.values(g.properties||{}),boothEntries=Object.values(g.booths||{});
 const players=g.players.map((p,i)=>{
  const buildingsVisited=p.visited.filter(id=>ZONE_MAP[id]?.building).length;
  const ownedRooms=propEntries.filter(pr=>pr?.owner===i).length;
  const decoratedRooms=propEntries.filter(pr=>pr?.owner===i&&pr.level>0).length;
  const ownedBooths=boothEntries.filter(b=>b?.owner===i).length;
  const landmarkCount=(p.unlockedLandmarks||[]).length;
  const helperCount=Number(p.helperCount)||0;
  const playerLogs=(g.history||[]).filter(h=>h.player===p.name&&/(協助|幫忙|誠實|提醒|拾獲|加油|分享|許願|書香|涼亭|護理|禮貌|答對|照顧)/.test(h.text));
  let bestDeed='';
  if(playerLogs.length)bestDeed=playerLogs.at(-1).text;
  else if(helperCount>0)bestDeed=`主動互助與加油累積 ${helperCount} 次，是班上的暖心夥伴！`;
  else if(p.stars>0)bestDeed=`用心完成 ${p.stars} 次品德情境挑戰，展現正向行動力！`;
  else if(buildingsVisited>0)bestDeed=`探索並點亮了 ${buildingsVisited} 棟校園建築，用心認識校園環境！`;
  else bestDeed='與夥伴並肩踏出校園冒險第一步，準備持續累積品德行動！';
  return {
   id:i,
   name:p.name,
   heroId:p.heroId,
   buildingsVisited,
   trackComplete:Boolean(p.trackComplete),
   laps:p.laps||0,
   stars:p.stars||0,
   helperCount,
   ownedRooms,
   decoratedRooms,
   ownedBooths,
   landmarkCount,
   bestDeed,
  };
 });
 const coop=computeCoopProgress(g);
 return {players,coop,finishedReason:g.finishedReason||null};
}
export function endTurn(g,opts={}){
 requirePhase(g,'end');
 g.permit=null;
 if(g.mode==='battle-realtime'){
  g.turn++;
  resetDiceForNewTurn(g);
  g.phase='roll';
  return;
 }
 if(g.mode==='battle-turn'){
  g.turn++;
  if(g.turn>(g.maxTurns||15)*g.players.length){g.phase='finished';return;}
  g.current=(g.current+1)%g.players.length;
  resetDiceForNewTurn(g,{resetCount:true});
  g.phase='roll';
  return;
 }
 if(!g.mode&&g.classroomGoal){
  const check=evaluateClassroomGoal(g,opts.nowMs??Date.now());
  if(check.reached){
   g.phase='finished';
   g.finishedReason=check.reason||'classroom-goal';
   log(g,`🎉 達成課堂目標（${g.classroomGoal.label}），準備一起分享結算與反思！`);
   return;
  }
 }
 if(!g.loopMap&&g.players.every(p=>p.position===ROUTE.length-1)){g.phase='finished';return;}
 if(!g.loopMap){
  do{g.current=(g.current+1)%g.players.length;}while(g.players[g.current].position===ROUTE.length-1);
 }else{
  g.current=(g.current+1)%g.players.length;
 }
 g.turn++;resetDiceForNewTurn(g,{resetCount:true});g.phase='roll';
}
/** Complete already rolled travel, settle chance/destiny cards, forfeit unfinished interaction rewards, and reach the next legal roll. */
export function recoverInterruptedTurn(g){
 if(!g||!g.players?.[g.current])throw Error('目前沒有可救援的遊戲');
 const fromPhase=g.phase;
 if(fromPhase==='finished')return {fromPhase,movedSteps:0,skippedEvents:0,nextPhase:g.phase,settledCards:[]};
 const remainingBefore=g.remaining;
 let guard=0;
 while(g.phase==='moving'||g.phase==='branch'){
  if(++guard>g.dice+20)throw Error('路線狀態異常，請重新載入遊戲');
  if(g.phase==='branch'){
   const branch=getAvailableBranches(g)[0];
   if(!branch)throw Error('目前沒有可選的校園路線');
   chooseBranch(g,branch.id);
  }else advance(g);
 }
 const movedSteps=remainingBefore-g.remaining;
 const skippedEvents=g.phase==='event'?g.queue.length:0;
 const settledCards=[];
 if(g.phase==='event'||g.phase==='room'){
  for(const event of g.queue){
   if(event.kind!=='chance'&&event.kind!=='destiny')continue;
   const deck=event.kind==='chance'?CHANCE:DESTINY;
   const card=deck.find(candidate=>candidate.id===event.cardId)||nextCard(g,event.kind,deck);
   const res=drawCard(g,card);
   settledCards.push({
    kind:event.kind,
    id:card.id,
    title:card.title,
    coinsDelta:res.coinsDelta,
    shielded:Boolean(res.shielded),
    grantedItem:res.grantedItem||null,
    grantedLandmark:res.grantedLandmark||null,
    overflowCoins:res.overflowCoins||0,
   });
  }
  g.queue.length=0;
  g.permit=null;
  if(g.questionState)g.questionState.active=null;
  g.phase='end';
  log(g,settledCards.length
   ?'使用救援返回擲骰：已結算機會／命運卡，並結束本回合（未完成問答／小遊戲與購地資格不給獎勵）。'
   :'使用救援返回擲骰：未完成的問答、小遊戲與購地資格不給獎勵。');
 }
 if(g.phase==='end')endTurn(g);
 return {fromPhase,movedSteps,skippedEvents,nextPhase:g.phase,settledCards};
}
export function restore(raw){
 try{
  const g=JSON.parse(raw);if(!g||g.version!==4||!Array.isArray(g.players))return null;
  const isPractice=g.mode==='practice'&&g.players.length===1;
  if(!isPractice&&(g.players.length<2||g.players.length>4||Object.hasOwn(g,'mode')))return null;
  if(!Object.hasOwn(g,'questionState'))g.questionState=createQuestionState();else if(!isValidQuestionState(g.questionState))return null;
  const hasCount=Object.hasOwn(g,'diceCount'),hasValues=Object.hasOwn(g,'diceValues');
  if(!hasCount&&!hasValues){g.diceCount=1;g.diceValues=[g.dice];}else if(!hasCount||!hasValues)return null;
  if(![1,2].includes(g.diceCount)||!Array.isArray(g.diceValues)||g.diceValues.length!==g.diceCount||g.diceValues.some(v=>!Number.isInteger(v)||v<1||v>6)||!Number.isInteger(g.dice)||g.dice!==g.diceValues.reduce((sum,v)=>sum+v,0))return null;
  if(!Number.isInteger(g.current)||g.current<0||g.current>=g.players.length||!['roll','moving','branch','event','room','end','finished'].includes(g.phase)||!Number.isInteger(g.turn)||g.turn<1||!Number.isInteger(g.remaining)||g.remaining<0||g.remaining>g.dice)return null;
  if(!Object.hasOwn(g,'loopMap'))g.loopMap=true;else if(typeof g.loopMap!=='boolean')return null;
  if(Object.hasOwn(g,'duelTiles')){
   if(g.duelTiles!==null){
    const normalizedDuel=normalizeDuelTiles(g.duelTiles);
    if(!normalizedDuel)return null;
    g.duelTiles=normalizedDuel;
   }
  }
  if(!Object.hasOwn(g,'pendingJunction'))g.pendingJunction=null;
  else if(g.pendingJunction!==null&&!Object.hasOwn(JUNCTION_MAP,g.pendingJunction))return null;
  for(const [i,p]of g.players.entries()){
   if(p.id!==i||(isPractice?p.name!=='練習探險家':p.name!==`玩家 ${i+1}`)||!HERO_IDS.includes(p.heroId)||!Number.isInteger(p.position)||p.position<0||p.position>=ROUTE.length||!Number.isFinite(p.coins)||p.coins<0||p.coins>1e7||!Number.isInteger(p.stars)||p.stars<0||typeof p.trackComplete!=='boolean'||!Array.isArray(p.visited)||p.visited.some(id=>!Object.hasOwn(ZONE_MAP,id))||!Array.isArray(p.completed)||p.completed.length>450||p.completed.some(id=>typeof id!=='string'))return null;
   if(!Object.hasOwn(p,'items'))p.items=[];else if(!Array.isArray(p.items)||p.items.length>MAX_BAG_SIZE||p.items.some(id=>!ITEM_IDS.includes(id)))return null;
   if(!Object.hasOwn(p,'effects'))p.effects={shield:false,doubleReward:false};else if(!p.effects||typeof p.effects!=='object'||Array.isArray(p.effects)||typeof p.effects.shield!=='boolean'||typeof p.effects.doubleReward!=='boolean')return null;
   if(!Object.hasOwn(p,'shopBoughtTurn'))p.shopBoughtTurn=0;else if(!Number.isInteger(p.shopBoughtTurn)||p.shopBoughtTurn<0||p.shopBoughtTurn>g.turn)return null;
   if(!Object.hasOwn(p,'landmarkCards'))p.landmarkCards=[];else if(!Array.isArray(p.landmarkCards)||p.landmarkCards.length>MAX_LANDMARK_CARDS||p.landmarkCards.some(id=>!LANDMARK_IDS.includes(id)))return null;
   if(!Object.hasOwn(p,'unlockedLandmarks'))p.unlockedLandmarks=[];else if(!Array.isArray(p.unlockedLandmarks)||p.unlockedLandmarks.length>LANDMARK_IDS.length||p.unlockedLandmarks.some(id=>!LANDMARK_IDS.includes(id)))return null;
   if(!Object.hasOwn(p,'starDomeBonusEarned'))p.starDomeBonusEarned=0;else if(!Number.isInteger(p.starDomeBonusEarned)||p.starDomeBonusEarned<0||p.starDomeBonusEarned>STAR_DOME_CAP)return null;
   if(!Object.hasOwn(p,'balloonBonusTurn'))p.balloonBonusTurn=0;else if(!Number.isInteger(p.balloonBonusTurn)||p.balloonBonusTurn<0||p.balloonBonusTurn>g.turn)return null;
   if(!Object.hasOwn(p,'completedBranches'))p.completedBranches={};
   else if(!p.completedBranches||typeof p.completedBranches!=='object'||Array.isArray(p.completedBranches)||Object.entries(p.completedBranches).some(([jid,arr])=>!Object.hasOwn(JUNCTION_MAP,jid)||!Array.isArray(arr)||new Set(arr).size!==arr.length||arr.some(bid=>!JUNCTION_MAP[jid].branches.some(b=>b.id===bid))))return null;
   if(!Object.hasOwn(p,'activeBranch'))p.activeBranch=null;
   else if(p.activeBranch!==null&&(!p.activeBranch||typeof p.activeBranch!=='object'||!Object.hasOwn(JUNCTION_MAP,p.activeBranch.junctionId)||!JUNCTION_MAP[p.activeBranch.junctionId].branches.some(b=>b.id===p.activeBranch.branchId)))return null;
   if(!Object.hasOwn(p,'playedMinigames'))p.playedMinigames=[];
   else if(!Array.isArray(p.playedMinigames)||p.playedMinigames.length>ALL_MINIGAME_IDS.length||new Set(p.playedMinigames).size!==p.playedMinigames.length||p.playedMinigames.some(id=>!ALL_MINIGAME_IDS.includes(id)))return null;
  }
  if(new Set(g.players.map(p=>p.heroId)).size!==g.players.length)return null;
  const duelTileValues=g.duelTiles?Object.values(g.duelTiles):null;
  const isValidQueueEvent=e=>{
   if(!e||!['quest','chance','destiny','marble','minigame','duel'].includes(e.kind)||!Object.hasOwn(ZONE_MAP,e.zone)||typeof e.id!=='string')return false;
   if(e.kind==='quest')return [0,1].includes(e.eventIndex);
   if(e.kind==='minigame')return ALL_MINIGAME_IDS.includes(e.gameId)&&Number.isInteger(e.tileIndex)&&e.tileIndex>=0&&e.tileIndex<ROUTE.length;
   if(e.kind==='duel'){
    if(!Number.isInteger(e.tileIndex)||e.tileIndex<0||e.tileIndex>=ROUTE.length)return false;
    if(e.gameMode!==undefined&&!DUEL_GAME_IDS.includes(e.gameMode))return false;
    return duelTileValues?duelTileValues.includes(e.tileIndex):ALL_BOOTH_TILES.includes(e.tileIndex);
   }
   return true;
  };
  if(!Array.isArray(g.queue)||g.queue.length>20||!g.queue.every(isValidQueueEvent))return null;
  if(g.phase==='branch'&&(!g.pendingJunction||ROUTE[g.players[g.current].position].junction!==g.pendingJunction||g.remaining<1))return null;
  if(g.phase!=='branch'&&g.pendingJunction!==null)return null;
  if((g.phase==='moving'||g.phase==='branch')&&g.remaining<1||!['moving','branch'].includes(g.phase)&&g.remaining!==0||g.phase!=='event'&&g.queue.length||g.phase==='event'&&!g.queue.length)return null;
  if(g.phase==='room'&&(!ROUTE[g.players[g.current].position].roomId||Object.hasOwn(g.properties||{},ROUTE[g.players[g.current].position].roomId)))return null;
  if(!g.properties||typeof g.properties!=='object'||Array.isArray(g.properties)||Object.entries(g.properties).some(([id,p])=>!Object.hasOwn(ROOM_MAP,id)||!p||!Number.isInteger(p.owner)||p.owner<0||p.owner>=g.players.length||!Number.isInteger(p.level)||p.level<0||p.level>3||(p.level===0?p.style!==null:!DECORATIONS.some(d=>d.id===p.style))||(Object.hasOwn(p,'landmark')&&p.landmark!==null&&!LANDMARK_IDS.includes(p.landmark))))return null;
  if(!Object.hasOwn(g,'booths'))g.booths={};
  else if(!g.booths||typeof g.booths!=='object'||Array.isArray(g.booths)||Object.entries(g.booths).some(([k,b])=>{const idx=Number(k);return String(idx)!==k||!Number.isInteger(idx)||idx<=0||idx>=ROUTE.length-1||!isOpenBoothPlot(ROUTE[idx],g)||!b||!Number.isInteger(b.owner)||b.owner<0||b.owner>=g.players.length||!CAMPUS_BOOTH_IDS.includes(b.type)||!Number.isInteger(b.level)||b.level<1||b.level>3;}))return null;
  delete g.lastBoothVisit;
  delete g.lastPenaltyVisit;
  if(g.permit!==null&&(!g.permit||g.phase!=='end'||!Object.hasOwn(ROOM_MAP,g.permit.roomId)||g.permit.player!==g.current||g.permit.turn!==g.turn||ROUTE[g.players[g.current].position].roomId!==g.permit.roomId||!g.players[g.current].completed.includes(`room-${g.permit.roomId}`)))return null;
  if(!g.decks||['chance','destiny'].some(k=>!Array.isArray(g.decks[k])||g.decks[k].length>8||g.decks[k].some(v=>!Number.isInteger(v)||v<0||v>7)))return null;
  if(!Array.isArray(g.history)||g.history.length>1500||g.history.some(h=>!h||typeof h.text!=='string'||typeof h.player!=='string'||!Number.isInteger(h.turn)))return null;
  if(Object.hasOwn(g,'classroomGoal')&&g.classroomGoal!==null){
   const cg=g.classroomGoal;
   if(!cg||typeof cg!=='object'||Array.isArray(cg)||!['time','actions','coop-stars'].includes(cg.kind))return null;
  }
  if(Object.hasOwn(g,'tutorial')&&g.tutorial!==null){
   const tut=g.tutorial;
   if(!tut||typeof tut!=='object'||Array.isArray(tut)||!TUTORIAL_STEPS.includes(tut.step)||typeof tut.completed!=='boolean'||typeof tut.badgeEarned!=='boolean'||typeof tut.dismissed!=='boolean')return null;
  }
  const LEGACY_V4_END=406;
  if(g.phase==='finished'){
   const validEnd=p=>(p.position===ROUTE.length-1||p.position===LEGACY_V4_END)&&p.trackComplete&&Object.keys(ZONE_MAP).every(id=>p.visited.includes(id));
   if(!g.classroomGoal&&!g.mode&&!g.players.every(validEnd))return null;
   for(const p of g.players){if(!g.classroomGoal&&p.position===LEGACY_V4_END)p.position=ROUTE.length-1;}
  }
  return g;
 }catch{return null;}
}
