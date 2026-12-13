import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattleGame,answerRoom,canBuy,resolveEvent} from '../src/engine.js';
import {ROUTE,ROOM_MAP} from '../src/data.js';
import {drawZoneQuestion,drawRoomQuestion} from '../src/question-deck.js';
import {captureBattleTurn,restoreBattleTurn} from '../src/battle-resume.js';

const room={startedAt:'test-start'};
const make=(position,userId='A')=>createBattleGame({roomCode:'ABCDE',players:[{userId,position}]});
test('reconnect keeps the active question, not another seat, balance or match',()=>{
 const tile=ROUTE.find(t=>t.type==='quest'),g=make(tile.index);
 g.phase='event';g.turn=8;g.players[0].coins=123;g.diceCount=2;g.diceValues=[2,5];
 const q={kind:'quest',id:'tile-'+tile.index,zone:tile.zone,eventIndex:1};
 g.queue=[q];
 const event=drawZoneQuestion(g,q);
 const saved=JSON.parse(JSON.stringify(captureBattleTurn(g,room,{hadWrong:true})));
 for(const [other,match] of [[make(tile.index,'B'),room],[make(tile.index+1),room],[make(tile.index),{startedAt:'other'}]]){
  assert.equal(restoreBattleTurn(other,match,saved),false);
  assert.equal(other.phase,'roll');
 }
 const live=make(tile.index);
 assert.ok(restoreBattleTurn(live,room,saved));
 assert.equal(live.players[0].coins,600);
 assert.equal(live.dice,7);
 assert.equal(drawZoneQuestion(live,live.queue[0]).id,event.id);
 resolveEvent(live);
 const after=make(tile.index);
 restoreBattleTurn(after,room,captureBattleTurn(live,room,null));
 assert.equal(after.phase,'end');
 assert.throws(()=>resolveEvent(after));
 assert.deepEqual(after.players[0].completed,[q.id]);
});
test('reconnect preserves classroom question and permits only unclaimed land',()=>{
 const tile=ROUTE.find(t=>t.roomId),g=make(tile.index),land=ROOM_MAP[tile.roomId];
 g.phase='room';
 const event=drawRoomQuestion(g,land),live=make(tile.index);
 restoreBattleTurn(live,room,captureBattleTurn(g,room,null));
 assert.equal(drawRoomQuestion(live,land).id,event.id);
 answerRoom(live,true);
 const saved=captureBattleTurn(live,room,null);
 const next=make(tile.index);
 restoreBattleTurn(next,room,saved);
 assert.ok(canBuy(next,tile.roomId));
 const taken=make(tile.index);
 taken.properties[tile.roomId]={owner:1,level:0};
 restoreBattleTurn(taken,room,saved);
 assert.equal(taken.permit,null);
});
