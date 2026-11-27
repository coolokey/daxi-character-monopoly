import test from 'node:test';
import assert from 'node:assert/strict';
import {ROUTE, ZONES, TRACK_START, TRACK_END} from '../src/data.js';
import {createGame, roll, advance, resolveEvent, endTurn, buy, restore, drawCard} from '../src/engine.js';

test('route crosses all 11 actual building IDs and a full track circuit',()=>{
 assert.equal(ZONES.filter(z=>z.building).length,11);
 for(const z of ZONES.filter(z=>z.building)) assert.ok(ROUTE.some(p=>p.checkpoint===z.id),z.id);
 assert.ok(TRACK_END-TRACK_START>=24);
 const a=ROUTE[TRACK_START], b=ROUTE[TRACK_END];
 assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<0.01);
 const track=ROUTE.slice(TRACK_START,TRACK_END);
 assert.ok(Math.max(...track.map(p=>p.x))-Math.min(...track.map(p=>p.x))>38);
 assert.ok(Math.max(...track.map(p=>p.z))-Math.min(...track.map(p=>p.z))>19);
});
test('two to four players, turns cannot skip a pending event',()=>{
 const g=createGame(2); assert.equal(g.players.length,2);
 assert.throws(()=>createGame(1));
 roll(g,6); assert.throws(()=>roll(g,3));
 while(g.phase==='moving') advance(g);
 if(g.phase==='event') {assert.throws(()=>endTurn(g)); while(g.phase==='event') resolveEvent(g);}
 endTurn(g); assert.equal(g.current,1);
});
test('crossing checkpoints registers visits even when dice does not land on them',()=>{
 const g=createGame(2); roll(g,6); while(g.phase==='moving') advance(g);
 assert.ok(g.players[0].visited.length>0);
 const before=g.players[0].coins;
 while(g.phase==='event') resolveEvent(g);
 assert.ok(g.players[0].coins>before);
 const after=g.players[0].coins; assert.throws(()=>resolveEvent(g)); assert.equal(g.players[0].coins,after);
});
test('public facilities cost coins once and support all players',()=>{
 const g=createGame(2); g.phase='end';
 const before=g.players[0].coins; buy(g,'admin');
 assert.equal(g.players[0].coins,before-40); assert.equal(g.facilities.admin,0);
 assert.throws(()=>buy(g,'admin')); assert.throws(()=>buy(g,'missing'));
});
test('chance and destiny never teleport, coins cannot fall below zero',()=>{
 const g=createGame(2); const pos=g.players[0].position;
 drawCard(g,{id:'c',coins:80,title:'機會'}); assert.equal(g.players[0].coins,380);
 drawCard(g,{id:'d',coins:-999,title:'命運'}); assert.equal(g.players[0].coins,0);
 assert.equal(g.players[0].position,pos);
});
test('save restore validates corrupted or tampered schema and safe phases',()=>{
 const g=createGame(3); assert.deepEqual(restore(JSON.stringify(g)),g);
 assert.equal(restore('{broken'),null); assert.equal(restore(JSON.stringify({...g,version:999})),null);
 assert.equal(restore(JSON.stringify({...g,current:8})),null);
 g.players[0].position=-1; assert.equal(restore(JSON.stringify(g)),null);
});
test('prototype names and impossible moving phases are rejected by save validation',()=>{
 const g=createGame(2);g.phase='event';g.queue=[{kind:'quest',zone:'constructor',eventIndex:0,id:'first-bad'}];
 assert.equal(restore(JSON.stringify(g)),null);
 g.phase='moving';g.queue=[];g.remaining=0;assert.equal(restore(JSON.stringify(g)),null);
});
test('previously rewarded landing quests do not falsely offer a repeated reward',()=>{
 const g=createGame(2);g.players[0].completed=['visit-admin-1'];
 const index=ROUTE.findIndex((p,i)=>i>0&&p.zone==='admin'&&p.type==='quest'&&!p.checkpoint);
 g.players[0].position=index-1;roll(g,1);advance(g);
 assert.equal(g.phase,'end');
});
test('every player completes all buildings and full track, no early winner or repeated reward',()=>{
 const g=createGame(2); let turns=0;
 while(g.phase!=='finished'&&turns<400){
  if(g.phase==='roll')roll(g,6);
  while(g.phase==='moving')advance(g);
  while(g.phase==='event')resolveEvent(g);
  if(g.phase==='end')endTurn(g);
  turns++;
 }
 assert.equal(g.phase,'finished');
 for(const p of g.players){assert.equal(p.position,ROUTE.length-1);assert.equal(p.trackComplete,true);for(const z of ZONES.filter(z=>z.building))assert.ok(p.visited.includes(z.id));assert.equal(new Set(p.completed).size,p.completed.length);}
});
