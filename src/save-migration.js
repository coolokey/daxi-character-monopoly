import LEGACY_ROUTE from './legacy-route-v2.json' with {type:'json'};
import {ROUTE, TRACK_START, TRACK_END} from './data.js';
import {restore} from './engine.js';

const legacyTrackStart=LEGACY_ROUTE.findIndex(t=>t.checkpoint==='track');
const legacyTrackEnd=legacyTrackStart+48;
const roomPositions=new Map(ROUTE.flatMap((t,i)=>t.roomId?[[t.roomId,i]]:[]));
const checkpoints=new Map(ROUTE.flatMap((t,i)=>t.checkpoint?[[t.checkpoint,i]]:[]));

// Reuse stable room/checkpoint identities. Outdoor connector indices changed in v3.
function mapPosition(position){
 if(position===LEGACY_ROUTE.length-1)return ROUTE.length-1;
 if(position>=legacyTrackStart){
  if(position>=legacyTrackEnd)return TRACK_END;
  return TRACK_START+position-legacyTrackStart;
 }
 for(let i=position;i>=0;i--){
  const t=LEGACY_ROUTE[i];
  if(t.roomId)return roomPositions.get(t.roomId);
  if(t.checkpoint)return checkpoints.get(t.checkpoint);
 }
 return 0;
}

/** Validate a v2 save before adapting it. No storage writes; the original stays intact. */
export function migrateV2(raw){
 try{
  const old=JSON.parse(raw);
  if(!old||old.version!==2||Object.hasOwn(old,'diceCount')||Object.hasOwn(old,'diceValues')||!Array.isArray(old.players)||!Number.isInteger(old.dice)||old.dice<1||old.dice>6)return null;
  if(old.players.some(p=>!p||!Number.isInteger(p.position)||p.position<0||p.position>=LEGACY_ROUTE.length))return null;
  if(!Number.isInteger(old.current)||old.current<0||old.current>=old.players.length)return null;
  const oldRoom=LEGACY_ROUTE[old.players[old.current].position].roomId;
  // These conditions must be checked on the old tile, before connector anchoring.
  if(old.phase==='room'&&(!oldRoom||Object.hasOwn(old.properties||{},oldRoom)))return null;
  if(old.permit!==null&&(!old.permit||old.permit.roomId!==oldRoom))return null;
  if(old.phase==='finished'&&!old.players.every(p=>p.position===LEGACY_ROUTE.length-1))return null;
  const candidate={...old,version:3,diceCount:1,diceValues:[old.dice],players:old.players.map(p=>({...p,position:mapPosition(p.position)}))};
  // Validate all unmodified values, pending events and permits before clearing them.
  const valid=restore(JSON.stringify(candidate));
  if(!valid)return null;
  valid.remaining=0;valid.queue=[];valid.permit=null;
  if(valid.players.every(p=>p.position===ROUTE.length-1)){
   valid.phase='finished';
  }else{
   valid.phase='roll';
   if(valid.players[valid.current].position===ROUTE.length-1){
    do{valid.current=(valid.current+1)%valid.players.length;}while(valid.players[valid.current].position===ROUTE.length-1);
    valid.turn++;
   }
  }
  valid.history.push({turn:valid.turn,player:valid.players[valid.current].name,text:'升級至新版棋盤：依原教室或操場進度接續；未完成回合重新擲骰，原有金幣與土地保留。'});
  if(valid.history.length>1500)valid.history.shift();
  return restore(JSON.stringify(valid));
 }catch{return null;}
}
