import LEGACY_V2 from './legacy-route-v2.json' with {type:'json'};
import LEGACY_V3 from './legacy-route-v3.json' with {type:'json'};
import {ROUTE,TRACK_START,TRACK_END,ZONE_MAP,JUNCTIONS} from './data.js';
import {restore} from './engine.js';

const roomPositions=new Map(ROUTE.flatMap((t,i)=>t.roomId?[[t.roomId,i]]:[]));
const checkpoints=new Map(ROUTE.flatMap((t,i)=>t.checkpoint?[[t.checkpoint,i]]:[]));

// Stable identities are shared across maps; numeric connector indices are not.
function mapPosition(position,legacy){
 if(position===legacy.length-1)return ROUTE.length-1;
 const trackStart=legacy.findIndex(t=>t.checkpoint==='track');
 if(position>=trackStart){
  if(position>=trackStart+48)return TRACK_END;
  return TRACK_START+position-trackStart;
 }
 for(let i=position;i>=0;i--){
  const t=legacy[i];
  if(t.roomId)return roomPositions.get(t.roomId);
  if(t.checkpoint)return checkpoints.get(t.checkpoint);
 }
 return 0;
}

function migrate(raw,version,legacy){
 try{
  const old=JSON.parse(raw);
  if(!old||old.version!==version||!Array.isArray(old.players)||old.players.some(p=>!p||!Number.isInteger(p.position)||p.position<0||p.position>=legacy.length))return null;
  if(!Number.isInteger(old.current)||old.current<0||old.current>=old.players.length)return null;
  if(version===2){
   if(Object.hasOwn(old,'diceCount')||Object.hasOwn(old,'diceValues')||!Number.isInteger(old.dice)||old.dice<1||old.dice>6)return null;
  }else if(!Object.hasOwn(old,'diceCount')||!Object.hasOwn(old,'diceValues'))return null;

  const current=old.players[old.current],oldRoom=legacy[current.position].roomId;
  // Verify old phase semantics before mapping or clearing transient state.
  if(old.phase==='room'&&(!oldRoom||Object.hasOwn(old.properties||{},oldRoom)))return null;
  if(old.permit!==null&&(!old.permit||old.permit.roomId!==oldRoom))return null;
  if(old.phase!=='moving'&&old.remaining!==0)return null;
  const legacyCheckpoints=new Set(legacy.flatMap(t=>t.checkpoint?[t.checkpoint]:[]));
  for(const player of old.players)if(player.position===legacy.length-1&&(!player.trackComplete||!Array.isArray(player.visited)||![...legacyCheckpoints].every(id=>player.visited.includes(id))))return null;
  if(current.position===legacy.length-1&&!['end','finished'].includes(old.phase))return null;
  if(old.phase==='finished'&&!old.players.every(p=>p.position===legacy.length-1))return null;

  const allBranches=Object.fromEntries(JUNCTIONS.map(j=>[j.id,j.branches.map(b=>b.id)]));
  const candidate={...old,version:4,...(version===2?{diceCount:1,diceValues:[old.dice]}:{}),players:old.players.map(p=>({...p,position:mapPosition(p.position,legacy),visited:p.position===legacy.length-1?Object.keys(ZONE_MAP):p.visited,completedBranches:p.position===legacy.length-1?allBranches:{},activeBranch:null}))};
  // Full restore validates dice, pending events, permits, properties, history and questions.
  // Keep those values until validation succeeds so invalid data cannot be hidden.
  const valid=restore(JSON.stringify(candidate));
  if(!valid)return null;
  valid.remaining=0;valid.queue=[];valid.permit=null;
  valid.questionState.active=null; // Saved active keys contain an obsolete position.
  if(valid.players.every(p=>p.position===ROUTE.length-1))valid.phase='finished';
  else{
   valid.phase='roll';
   if(valid.players[valid.current].position===ROUTE.length-1){
    do{valid.current=(valid.current+1)%valid.players.length;}while(valid.players[valid.current].position===ROUTE.length-1);
    valid.turn++;
   }
  }
  valid.history.push({turn:valid.turn,player:valid.players[valid.current].name,text:'升級至精簡路線棋盤：依原教室或操場進度接續；未完成回合重新擲骰，金幣、土地與最近出題紀錄保留。'});
  if(valid.history.length>1500)valid.history.shift();
  return restore(JSON.stringify(valid));
 }catch{return null;}
}

/** No storage writes; callers retain original v2/v3 save keys and files. */
export const migrateV2=raw=>migrate(raw,2,LEGACY_V2);
export const migrateV3=raw=>migrate(raw,3,LEGACY_V3);
