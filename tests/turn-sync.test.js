import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, roll, advance, restore, endTurn } from '../src/engine.js';
import { ROUTE } from '../src/data.js';
import { configureBattleClientDeps, syncMyBattlePlayer } from '../src/battle-client.js';

test('resume a paid visit without charging again or carrying it into another turn',()=>{
 const g=createGame();
 const tile=ROUTE.find(t=>t.roomId&&ROUTE[t.index-1]?.roomId);
 g.players[0].position=tile.index-1;
 g.properties[tile.roomId]={owner:1,level:0,style:null};
 roll(g,1);advance(g);
 assert.ok(g.lastPenaltyVisit?.canAppeal);
 const resumed=restore(JSON.stringify(g));
 assert.deepEqual(resumed.pendingPenaltyVisit,g.lastPenaltyVisit);
 assert.equal(resumed.players[0].coins,g.players[0].coins);
 endTurn(resumed);
 assert.ok(!resumed.pendingPenaltyVisit);
});

test('slower movement updates cannot overwrite a later battle position',async t=>{
 const writes=[];
 let release;
 const slow=new Promise(resolve=>{release=resolve;});
 const client={from:()=>({update:patch=>({eq:()=>({eq:async()=>{
   if(patch.position===1)await slow;
   writes.push(patch.position);return {};
 }})})})};
 configureBattleClientDeps({getSupabaseClient:()=>client,getOnlineMode:()=> 'supabase',getProfile:()=>({userId:'a'})});
 t.after(()=>configureBattleClientDeps());
 const one=syncMyBattlePlayer('ABCDE',{position:1});
 const two=syncMyBattlePlayer('ABCDE',{position:2});
 await new Promise(resolve=>setImmediate(resolve));
 release();await Promise.all([one,two]);
 assert.deepEqual(writes,[1,2]);
});
