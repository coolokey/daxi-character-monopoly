import test from 'node:test';
import assert from 'node:assert/strict';
import LEGACY from '../src/legacy-route-v3.json' with {type:'json'};
import {createGame,restore,SAVE_KEY} from '../src/engine.js';
import {ROUTE,TRACK_START,TRACK_END,ZONE_MAP,ROOMS} from '../src/data.js';
import {QUESTION_BANK} from '../src/room-questions.js';
import * as migrations from '../src/save-migration.js';

const legacy=()=>({...createGame(2),version:3});
const run=g=>migrations.migrateV3?.(JSON.stringify(g))??null;
const oldRoom=LEGACY.findIndex(t=>t.roomId),id=LEGACY[oldRoom].roomId,oldTrack=LEGACY.findIndex(t=>t.checkpoint==='track');
test('v4 owns a separate save key and cannot directly restore obsolete route indices',()=>{
 assert.equal(createGame().version,4);assert.equal(SAVE_KEY,'daxi-kindness-v4');assert.equal(restore(JSON.stringify(legacy())),null);
});
test('v3 rooms retain stable identity, assets, dice faces and recent questions on the shorter route',()=>{
 const g=legacy();g.players[0].position=oldRoom;g.players[0].coins=901;g.players[0].visited=['admin'];g.players[0].completed=[`room-${id}`];g.players[0].stars=1;g.properties[id]={owner:0,level:2,style:'garden'};
 g.diceCount=2;g.diceValues=[6,5];g.dice=11;
 const recent=QUESTION_BANK.slice(0,20).map(q=>q.id);g.questionState={recent,active:{key:JSON.stringify(['room',1,0,oldRoom,id]),id:recent.at(-1)}};
 const before=JSON.stringify(g),next=run(g);assert.ok(next);assert.equal(next.version,4);assert.equal(ROUTE[next.players[0].position].roomId,id);assert.notEqual(next.players[0].position,oldRoom);
 assert.deepEqual(next.players[0],{...g.players[0],position:ROUTE.findIndex(t=>t.roomId===id)});assert.deepEqual(next.properties,g.properties);assert.deepEqual(next.diceValues,[6,5]);assert.equal(next.dice,11);assert.equal(next.diceCount,2);
 assert.deepEqual(next.questionState,{recent,active:null});assert.ok(restore(JSON.stringify(next)));assert.equal(JSON.stringify(g),before);
});
test('old connectors use a preceding room or entrance while all track points retain lap progress',()=>{
 for(const position of [0,oldRoom+1,LEGACY.findIndex((t,i)=>i>oldRoom&&!t.roomId&&!t.checkpoint&&LEGACY[i-1].roomId)]){
  const g=legacy();g.players[0].position=position;const next=run(g);assert.ok(next);
  if(position===0)assert.equal(next.players[0].position,0);else{let at=position;while(at>0&&!LEGACY[at].roomId&&!LEGACY[at].checkpoint)at--;if(LEGACY[at].roomId)assert.equal(ROUTE[next.players[0].position].roomId,LEGACY[at].roomId);}
 }
 for(let step=0;step<=48;step++){const g=legacy();g.players[0].position=oldTrack+step;g.players[0].trackComplete=step===48;const next=run(g);assert.ok(next);assert.equal(next.players[0].position,TRACK_START+step);}
 const g=legacy();g.players[0].position=oldTrack+49;g.players[0].trackComplete=true;assert.equal(run(g).players[0].position,TRACK_END);
});
test('valid in-flight dice, classroom and queued events validate before restarting safely',()=>{
 const g=legacy();g.phase='moving';g.diceCount=2;g.diceValues=[6,6];g.dice=12;g.remaining=7;g.players[0].position=oldRoom;
 let next=run(g);assert.ok(next);assert.equal(next.phase,'roll');assert.equal(next.remaining,0);assert.deepEqual(next.queue,[]);assert.equal(next.permit,null);assert.equal(next.players[0].coins,600);
 g.phase='room';g.remaining=0;next=run(g);assert.ok(next);assert.equal(next.phase,'roll');
 g.phase='end';g.players[0].completed=[`room-${id}`];g.permit={roomId:id,player:0,turn:1};assert.equal(run(g).permit,null);
 const queued=legacy();queued.phase='event';queued.queue=[{kind:'quest',zone:'admin',id:'visit-admin-0',eventIndex:0}];assert.equal(run(queued).phase,'roll');assert.deepEqual(run(queued).queue,[]);
});
test('v3 deployments before question history normalize without losing their existing progress',()=>{
 const g=legacy();delete g.questionState;g.players[0].position=oldRoom;const next=run(g);assert.ok(next);assert.deepEqual(next.questionState,{recent:[],active:null});assert.equal(ROUTE[next.players[0].position].roomId,id);
});
test('completed v3 players reach the new endpoint and are skipped or finish together',()=>{
 const g=legacy();g.phase='end';Object.assign(g.players[0],{position:LEGACY.length-1,trackComplete:true,visited:Object.keys(ZONE_MAP)});
 const next=run(g);assert.ok(next);assert.equal(next.current,1);assert.equal(next.turn,2);assert.equal(next.players[0].position,ROUTE.length-1);
 for(const p of g.players)Object.assign(p,{position:LEGACY.length-1,trackComplete:true,visited:Object.keys(ZONE_MAP)});g.phase='finished';assert.equal(run(g).phase,'finished');assert.ok(run(g).players.every(p=>p.position===ROUTE.length-1));
});
test('malformed v3 phase, permit, dice, history and endpoint cannot be hidden by migration',()=>{
 const mutations=[g=>g.version=4,g=>g.players[0].position=LEGACY.length,g=>g.players[0].position=-1,g=>g.players[0].coins=-1,g=>g.players[0].name='x',g=>g.diceCount=3,g=>g.diceValues=[0],g=>g.diceValues=[7],g=>g.diceValues=['1'],g=>g.dice=2,g=>g.remaining=7,g=>{g.phase='moving';g.remaining=0;},g=>{g.phase='event';g.queue=[];},g=>{g.phase='room';g.players[0].position=0;},g=>{g.phase='room';g.players[0].position=oldRoom;g.properties[id]={owner:0,level:0,style:null};},g=>g.permit={roomId:id,player:0,turn:1},g=>{g.phase='end';g.players[0].position=0;g.permit={roomId:id,player:0,turn:1};g.players[0].completed=[`room-${id}`];},g=>{g.phase='finished';},g=>g.properties.unknown={owner:0,level:0,style:null},g=>g.properties[ROOMS[0].id]={owner:9,level:0,style:null},g=>g.history=[{turn:'one',player:'玩家 1',text:'x'}],g=>g.decks.chance=[99],g=>g.questionState={recent:['missing'],active:null},g=>delete g.diceValues,g=>{delete g.diceValues;delete g.diceCount;},g=>{g.phase='moving';g.remaining=1;g.players[0].position=LEGACY.length-1;g.players[0].trackComplete=true;g.players[0].visited=Object.keys(ZONE_MAP);}];
 mutations.push(
  g=>{g.dice=6;g.diceValues=[6];g.remaining=1;},
  g=>{g.phase='moving';g.diceCount=2;g.diceValues=[2,3];g.dice=5;g.remaining=6;},
  g=>{g.phase='end';g.players[0].position=LEGACY.length-1;g.players[0].trackComplete=false;g.players[0].visited=Object.keys(ZONE_MAP);},
  g=>{g.phase='end';g.players[0].position=LEGACY.length-1;g.players[0].trackComplete=true;g.players[0].visited=['track'];},
  g=>{const question=QUESTION_BANK[0].id;g.questionState={recent:[question],active:{key:'not a key',id:question}};},
 );
 for(const mutate of mutations){const g=legacy();mutate(g);assert.equal(run(g),null,String(mutate));}
 for(const raw of ['{bad','null','[]','{}'])assert.equal(migrations.migrateV3?.(raw)??null,null);
});
