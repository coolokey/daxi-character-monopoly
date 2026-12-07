import test from 'node:test';import assert from 'node:assert/strict';
import {ROOMS,ROOM_MAP,ROUTE,ZONES,TRACK_START,TRACK_END} from '../src/data.js';
import {createGame,roll,advance,chooseBranch,getAvailableBranches,answerRoom,buyRoom,decorateRoom,endTurn,resolveEvent,restore,SAVE_KEY} from '../src/engine.js';
import * as engine from '../src/engine.js';
function land(g,id){const index=ROUTE.findIndex(t=>t.roomId===id);g.players[g.current].position=index-1;roll(g,1);while(g.phase==='moving')advance(g);return index;}
test('all 95 source spaces become distinct purchasable classroom tiles',()=>{
 assert.equal(ROOMS.length,95);assert.equal(new Set(ROOMS.map(r=>r.id)).size,95);
 for(const r of ROOMS){assert.equal(ROUTE.filter(t=>t.roomId===r.id).length,1);assert.ok(r.sourceCenter&&r.floor>=1&&r.price>0);}
 for(const z of ZONES.filter(z=>z.building))assert.ok(ROOMS.some(r=>r.zone===z.id));
 assert.ok(TRACK_END>TRACK_START);assert.ok(Math.hypot(ROUTE[TRACK_START].x-ROUTE[TRACK_END].x,ROUTE[TRACK_START].z-ROUTE[TRACK_END].z)<.01);
});
test('outdoor tiles do not visually overlap a classroom land tile',()=>{
 for(const tile of ROUTE.filter(t=>!t.roomId))for(const room of ROOMS){assert.ok(Math.abs(tile.x-room.x)>=5.23||Math.abs(tile.z-room.z)>=5.23,`outdoor ${tile.index} overlaps ${room.id}`);}
});
test('save permits must correspond to a completed classroom answer',()=>{
 const g=createGame(2);const r=ROOMS[0];g.players[0].position=ROUTE.findIndex(t=>t.roomId===r.id);g.phase='end';g.permit={roomId:r.id,player:0,turn:1};assert.equal(restore(JSON.stringify(g)),null);
});
test('buying requires a correct answer on the current tile in the same turn',()=>{
 const g=createGame(2);land(g,ROOMS[0].id);
 assert.equal(g.phase,'room');assert.throws(()=>buyRoom(g,ROOMS[0].id));
 const before=g.players[0].coins;assert.equal(answerRoom(g,false),false);assert.equal(g.players[0].coins,before);assert.equal(g.phase,'room');
 answerRoom(g,true);assert.equal(g.phase,'end');assert.throws(()=>buyRoom(g,ROOMS[1].id));
 buyRoom(g,ROOMS[0].id);assert.equal(g.properties[ROOMS[0].id].owner,0);assert.equal(g.players[0].coins,before+30-ROOMS[0].price);
 assert.throws(()=>buyRoom(g,ROOMS[0].id));
});
test('only the owner can decorate, charging once per tier with a cap',()=>{
 const g=createGame(2);land(g,ROOMS[0].id);answerRoom(g,true);buyRoom(g,ROOMS[0].id);
 const before=g.players[0].coins;decorateRoom(g,ROOMS[0].id,'garden');assert.equal(g.players[0].coins,before-40);assert.equal(g.properties[ROOMS[0].id].style,'garden');
 decorateRoom(g,ROOMS[0].id,'library');decorateRoom(g,ROOMS[0].id,'studio');assert.equal(g.properties[ROOMS[0].id].level,3);assert.throws(()=>decorateRoom(g,ROOMS[0].id,'garden'));
 endTurn(g);assert.throws(()=>decorateRoom(g,ROOMS[0].id,'garden'));
});
test('ownership and decoration survive versioned save, old saves stay separate',()=>{
 const g=createGame(2);land(g,ROOMS[0].id);answerRoom(g,true);buyRoom(g,ROOMS[0].id);decorateRoom(g,ROOMS[0].id,'garden');
 assert.equal(SAVE_KEY,'daxi-kindness-v4');assert.deepEqual(restore(JSON.stringify(g)),g);assert.equal(restore(JSON.stringify({...g,version:2})),null);assert.equal(restore(JSON.stringify({...g,version:1})),null);
 g.properties.constructor={owner:0,level:1,style:'garden'};assert.equal(restore(JSON.stringify(g)),null);
});
test('visitor fee is capped to available coins and never creates debt',()=>{
 const g=createGame(2);const id=ROOMS[0].id;land(g,id);answerRoom(g,true);buyRoom(g,id);endTurn(g);
 g.players[1].coins=0;land(g,id);assert.equal(g.phase,'end');assert.ok(g.players[1].coins>=0);assert.equal(g.properties[id].owner,0);
});
test('all players traverse every district, complete track lap, and loop continuously back through main gate',()=>{
 const g=createGame(2);let turn=0;while(g.players.some(p=>p.laps<1)&&turn++<1500){if(g.phase==='roll')roll(g,6);while(g.phase==='moving')advance(g);if(g.phase==='branch'){chooseBranch(g,getAvailableBranches(g)[0].id);continue;}if(g.phase==='room')answerRoom(g,true);while(g.phase==='event')resolveEvent(g);if(g.phase==='end')endTurn(g);}
 assert.notEqual(g.phase,'finished');for(const p of g.players){assert.ok(p.laps>=1);assert.equal(p.visited.length,ZONES.length);assert.equal(p.trackComplete,true);}
});

test('double dice preserve correct-answer purchasing and expiring turn permits',()=>{
 const g=createGame(2),id=ROOMS[0].id,index=ROUTE.findIndex(t=>t.roomId===id);g.players[0].position=index-2;
 engine.setDiceCount(g,2);roll(g,[1,1]);while(g.phase==='moving')advance(g);assert.equal(g.phase,'room');assert.throws(()=>buyRoom(g,id));
 answerRoom(g,true);assert.ok(engine.canBuy(g,id));assert.deepEqual(restore(JSON.stringify(g)),g);endTurn(g);assert.equal(g.permit,null);assert.equal(engine.canBuy(g,id),false);
 engine.setDiceCount(g,1);assert.equal(g.diceCount,1);assert.equal(g.current,1);
});
