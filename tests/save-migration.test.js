import test from 'node:test';
import assert from 'node:assert/strict';
import LEGACY_ROUTE from '../src/legacy-route-v2.json' with {type:'json'};
import {createGame,restore} from '../src/engine.js';
import {ROUTE,TRACK_START,TRACK_END,ZONE_MAP,ROOMS} from '../src/data.js';
import {migrateV2} from '../src/save-migration.js';

function legacy(){const g=createGame(2);g.version=2;delete g.diceCount;delete g.diceValues;return g;}
const run=g=>migrateV2(JSON.stringify(g));
const oldTrack=LEGACY_ROUTE.findIndex(t=>t.checkpoint==='track');
const oldRoom=LEGACY_ROUTE.findIndex(t=>t.roomId);

test('v2 room identities survive a changed route and retain owned land and learning',()=>{
 const g=legacy(),id=LEGACY_ROUTE[oldRoom].roomId;
 g.players[0].position=oldRoom;g.players[0].coins=837;g.players[0].stars=2;g.players[0].completed=[`room-${id}`];g.players[0].visited=['admin'];
 g.properties[id]={owner:0,level:2,style:'garden'};
 const next=run(g);
 assert.equal(next.version,3);assert.equal(ROUTE[next.players[0].position].roomId,id);assert.equal(next.players[0].coins,837);assert.equal(next.players[0].stars,2);assert.deepEqual(next.players[0].completed,g.players[0].completed);assert.deepEqual(next.properties,g.properties);assert.deepEqual(next.diceValues,[1]);assert.ok(restore(JSON.stringify(next)));
 assert.equal(g.version,2);assert.equal(g.history.length,0);
});

test('outdoor connectors anchor to their preceding stable classroom instead of reusing indices',()=>{
 const g=legacy();const position=LEGACY_ROUTE.findIndex((t,i)=>i>oldRoom&&!t.roomId&&!t.checkpoint&&LEGACY_ROUTE[i-1].roomId);
 assert.ok(position>0);g.players[0].position=position;
 const next=run(g);assert.equal(ROUTE[next.players[0].position].roomId,LEGACY_ROUTE[position-1].roomId);
});

test('all 49 track points preserve complete-loop progress and exit connectors stay after the loop',()=>{
 for(let i=0;i<=48;i++){
  const g=legacy();g.players[0].position=oldTrack+i;g.players[0].trackComplete=i===48;
  assert.equal(run(g).players[0].position,TRACK_START+i);
 }
 const g=legacy();g.players[0].position=oldTrack+49;g.players[0].trackComplete=true;
 assert.equal(run(g).players[0].position,TRACK_END);
});

test('movement, events and room permits are validated, then safely restart at roll',()=>{
 const moving=legacy();moving.phase='moving';moving.dice=6;moving.remaining=4;moving.players[0].position=oldRoom;
 const resumed=run(moving);assert.equal(resumed.phase,'roll');assert.equal(resumed.remaining,0);assert.deepEqual(resumed.queue,[]);assert.equal(resumed.permit,null);assert.equal(resumed.players[0].coins,600);
 const event=legacy();event.phase='event';event.queue=[{kind:'quest',zone:'admin',id:'visit-admin-0',eventIndex:0}];assert.equal(run(event).phase,'roll');assert.deepEqual(run(event).queue,[]);
 const permit=legacy(),id=LEGACY_ROUTE[oldRoom].roomId;permit.phase='end';permit.players[0].position=oldRoom;permit.players[0].completed=[`room-${id}`];permit.permit={roomId:id,player:0,turn:1};assert.equal(run(permit).permit,null);
});

test('finished players map to the new endpoint and are skipped when resuming another player',()=>{
 const g=legacy();g.players[0].position=LEGACY_ROUTE.length-1;g.players[0].trackComplete=true;g.players[0].visited=Object.keys(ZONE_MAP);g.phase='end';
 let next=run(g);assert.equal(next.players[0].position,ROUTE.length-1);assert.equal(next.current,1);assert.equal(next.turn,2);
 for(const p of g.players){p.position=LEGACY_ROUTE.length-1;p.trackComplete=true;p.visited=Object.keys(ZONE_MAP);}g.phase='finished';next=run(g);assert.equal(next.phase,'finished');assert.ok(next.players.every(p=>p.position===ROUTE.length-1));
});

test('malformed old values cannot be hidden by resetting phase, queue or permit',()=>{
 const mutations=[g=>g.version=1,g=>g.version=3,g=>g.players[0].position=LEGACY_ROUTE.length,g=>g.players[0].position=-1,g=>g.players[0].name='<script>',g=>g.players[0].coins=-1,g=>g.dice=12,g=>g.remaining=7,g=>{g.phase='moving';g.remaining=0;},g=>{g.phase='event';g.queue=[{kind:'quest',zone:'constructor',id:'bad',eventIndex:0}];},g=>{g.phase='event';g.queue=[];},g=>{g.phase='room';g.players[0].position=0;},g=>g.properties.unknown={owner:0,level:0,style:null},g=>g.properties[ROOMS[0].id]={owner:8,level:0,style:null},g=>g.permit={roomId:ROOMS[0].id,player:0,turn:1},g=>{g.phase='finished';},g=>g.history=[{turn:'one',player:'玩家 1',text:'x'}],g=>g.decks.chance=[99],g=>g.diceCount=2];
 for(const mutate of mutations){const g=legacy();mutate(g);assert.equal(run(g),null,String(mutate));}
 for(const raw of ['{bad','null','[]','{}'])assert.equal(migrateV2(raw),null);
});
