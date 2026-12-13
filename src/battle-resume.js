import {ROUTE} from './data.js';
import {isValidQuestionState} from './question-deck.js';

// One tab, one match. Never replace the authenticated seat or server balances.
export function captureBattleTurn(game,room,draft){
 if(game?.mode!=='battle-realtime'||!room?.startedAt||game.phase==='finished')return null;
 const p=game.players[game.current];
 if(!p.userId||game.current!==game.localIndex)return null;
 const {roomCode,turn,phase,diceValues,diceCount,questionState,permit}=game;
 const {userId,position,completed,completedBranches,activeBranch}=p;
 const question=phase==='room'||(phase==='event'&&game.queue[0]?.kind==='quest');
 return {roomCode,startedAt:room.startedAt,userId,position,turn,phase,diceValues,diceCount,
  completed,completedBranches,activeBranch,permit,
  questionState:question?questionState:null,quest:question?game.queue[0]:null,
  draft:question&&draft?{solved:draft.solved,hadWrong:draft.hadWrong,feedback:draft.feedback,
   doorForce:draft.doorForce,techStep:draft.techStep,order:draft.choicesList?.map(c=>c.text)}:null};
}

export function restoreBattleTurn(game,room,saved){
 const p=game.players[game.current];
 if(!saved||game.mode!=='battle-realtime'||game.current!==game.localIndex||!p.userId||
    saved.userId!==p.userId||saved.roomCode!==game.roomCode||!room.startedAt||room.startedAt!==saved.startedAt||
    p.position!==saved.position||!Number.isSafeInteger(saved.turn)||saved.turn<1)return false;
 game.turn=saved.turn;
 if([1,2].includes(saved.diceCount)&&saved.diceValues?.length===saved.diceCount&&
    Array.isArray(saved.diceValues)&&saved.diceValues.every(n=>Number.isInteger(n)&&n>=1&&n<=6)){
  game.diceCount=saved.diceCount;game.diceValues=saved.diceValues;game.dice=saved.diceValues.reduce((a,b)=>a+b,0);
 }
 if(Array.isArray(saved.completed)&&saved.completed.every(id=>typeof id==='string'))p.completed=saved.completed;
 if(saved.completedBranches&&Object.values(saved.completedBranches).every(Array.isArray)){
  p.completedBranches=saved.completedBranches;p.activeBranch=saved.activeBranch??null;
 }
 const tile=ROUTE[p.position];
 if(saved.phase==='end'){
  game.phase='end';
  if(tile.roomId&&!game.properties[tile.roomId]&&saved.permit?.roomId===tile.roomId&&
     saved.permit.turn===game.turn&&saved.permit.player===game.current&&p.completed.includes('room-'+tile.roomId))game.permit=saved.permit;
  return true;
 }
 const q=saved.quest,qs=saved.questionState;
 if(!qs?.active||!isValidQuestionState(qs))return true;
 const classroom=saved.phase==='room'&&tile.roomId&&!game.properties[tile.roomId];
 const outdoor=saved.phase==='event'&&q?.kind==='quest'&&['quest','coin'].includes(tile.type)&&
  q.id==='tile-'+tile.index&&q.zone===tile.zone&&[0,1].includes(q.eventIndex)&&!game.booths[tile.index];
 if(!classroom&&!outdoor)return true;
 const subject=classroom?tile.roomId:[q.zone,q.eventIndex,q.id].join(':');
 if(qs.active.key!==JSON.stringify([classroom?'room':'zone',game.turn,game.current,p.position,subject]))return true;
 game.phase=saved.phase;game.questionState=qs;
 if(outdoor)game.queue=[q];
 return true;
}
