import {QUESTION_BANK,getRoomQuestionCandidates} from './room-questions.js';
import {EVENTS} from './content.js';
import {FUN_QUESTIONS} from './fun-questions.js';

export const QUESTION_COOLDOWN=20;
const allQuestions=[...QUESTION_BANK,...Object.values(EVENTS).flat(),...FUN_QUESTIONS];
const questionById=new Map(allQuestions.map(q=>[q.id,q]));
const universal=[...QUESTION_BANK.filter(q=>q.tags.includes('universal')),...FUN_QUESTIONS];
export const createQuestionState=()=>({recent:[],active:null});
const clone=q=>({...q,options:q.options.map(o=>({...o})),tags:[...(q.tags||[])]});

function validKey(key){
 if(typeof key!=='string'||key.length>512)return false;
 try{const a=JSON.parse(key);return Array.isArray(a)&&a.length===5&&['room','zone'].includes(a[0])&&Number.isInteger(a[1])&&a[1]>0&&Number.isInteger(a[2])&&a[2]>=0&&a[2]<=3&&Number.isInteger(a[3])&&a[3]>=0&&typeof a[4]==='string'&&a[4].length>0&&a[4].length<=200;}catch{return false;}
}

/** Imported save metadata is bounded and can refer only to actual questions. */
export function isValidQuestionState(state){
 if(!state||typeof state!=='object'||Array.isArray(state)||!Array.isArray(state.recent)||state.recent.length>QUESTION_COOLDOWN||new Set(state.recent).size!==state.recent.length||state.recent.some(id=>typeof id!=='string'||!questionById.has(id)))return false;
 return state.active===null||Boolean(state.active&&typeof state.active==='object'&&!Array.isArray(state.active)&&validKey(state.active.key)&&questionById.has(state.active.id)&&state.recent.at(-1)===state.active.id);
}

function randomIndex(length){
 const bytes=new Uint32Array(1),limit=Math.floor(4294967296/length)*length;
 do{globalThis.crypto.getRandomValues(bytes);}while(bytes[0]>=limit);
 return bytes[0]%length;
}

function draw(game,kind,subject,preferred){
 game.questionState??=createQuestionState();
 const state=game.questionState;
 if(!isValidQuestionState(state))throw Error('出題紀錄格式不正確，請使用有效遊戲備份。');
 const key=JSON.stringify([kind,game.turn,game.current,game.players[game.current].position,subject]);
 if(state.active?.key===key)return clone(questionById.get(state.active.id));
 const recent=new Set(state.recent);
 let choices=preferred.filter(q=>!recent.has(q.id));
 if(!choices.length)choices=universal.filter(q=>!recent.has(q.id));
 // 24 universal questions exceed a 20-question cooldown, so exhaustion is impossible.
 if(!choices.length)throw Error('目前沒有可用的新題目。');
 const selected=choices[randomIndex(choices.length)];
 state.recent.push(selected.id);state.recent=state.recent.slice(-QUESTION_COOLDOWN);state.active={key,id:selected.id};
 return clone(selected);
}

/** Merge room-wide recent question IDs while preserving QUESTION_COOLDOWN and active-question invariants. */
export function mergeSharedRecentQuestions(game,sharedIds=[]){
 if(!game||!Array.isArray(sharedIds)||!sharedIds.length)return;
 game.questionState??=createQuestionState();
 const state=game.questionState;
 const activeId=state.active?.id&&questionById.has(state.active.id)?state.active.id:null;
 const merged=[];
 const add=id=>{
  if(typeof id!=='string'||!questionById.has(id)||id===activeId)return;
  const idx=merged.indexOf(id);
  if(idx>=0)merged.splice(idx,1);
  merged.push(id);
 };
 for(const id of state.recent)add(id);
 for(const id of sharedIds)add(id);
 if(activeId){
  state.recent=[...merged.slice(-(QUESTION_COOLDOWN-1)),activeId];
 }else{
  state.recent=merged.slice(-QUESTION_COOLDOWN);
 }
}

/** Draw once when presenting a room; call save() after this function. */
export function drawRoomQuestion(game,room){
 if(game.phase!=='room')throw Error('目前不是教室答題階段。');
 const roomPool=getRoomQuestionCandidates(room);
 const preferred=randomIndex(100)<30?FUN_QUESTIONS:roomPool;
 return draw(game,'room',String(room?.id||room?.name||'classroom'),preferred);
}

/** Outdoor quests share the same cooldown as all room questions and all players. */
export function drawZoneQuestion(game,event){
 if(game.phase!=='event'||event?.kind!=='quest'||!Object.hasOwn(EVENTS,event.zone)||![0,1].includes(event.eventIndex))throw Error('目前不是可用的戶外情境。');
 const isBoardTile=typeof event.id==='string'&&event.id.startsWith('tile-');
 const preferred=isBoardTile&&randomIndex(100)<50?FUN_QUESTIONS:[EVENTS[event.zone][event.eventIndex]];
 return draw(game,'zone',`${event.zone}:${event.eventIndex}:${event.id}`,preferred);
}
