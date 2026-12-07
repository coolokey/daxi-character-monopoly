import test from 'node:test';import assert from 'node:assert/strict';
import {createGame,roll,advance,resolveEvent,answerRoom,endTurn,restore,drawCard} from '../src/engine.js';import {ROUTE,ROOMS} from '../src/data.js';
import * as engine from '../src/engine.js';
test('turn lock and pending questions prevent premature handover',()=>{const g=createGame(2);roll(g,6);assert.throws(()=>roll(g,2));assert.throws(()=>endTurn(g));while(g.phase==='moving')advance(g);if(g.phase==='room'){assert.throws(()=>endTurn(g));answerRoom(g,true);}while(g.phase==='event'){assert.throws(()=>endTurn(g));resolveEvent(g);}endTurn(g);assert.equal(g.current,1);});
test('cards alter only game coins and clamp losses to zero',()=>{const g=createGame(2);drawCard(g,{title:'補給',coins:80});assert.equal(g.players[0].coins,680);drawCard(g,{title:'風雨',coins:-9999});assert.equal(g.players[0].coins,0);assert.equal(g.players[0].position,0);});
test('invalid save phases and inherited names are rejected',()=>{const g=createGame(2);assert.deepEqual(restore(JSON.stringify(g)),g);assert.equal(restore('{bad'),null);assert.equal(restore(JSON.stringify({...g,current:20})),null);g.phase='event';g.queue=[{kind:'quest',zone:'constructor',id:'bad',eventIndex:0}];assert.equal(restore(JSON.stringify(g)),null);g.phase='moving';g.queue=[];g.remaining=0;assert.equal(restore(JSON.stringify(g)),null);});
test('completion rewards cannot be collected twice',()=>{const g=createGame(2);const at=ROUTE.findIndex(t=>t.roomId===ROOMS[0].id);g.players[0].position=at-1;roll(g,1);advance(g);answerRoom(g,true);const coins=g.players[0].coins;assert.throws(()=>answerRoom(g,true));assert.equal(g.players[0].coins,coins);});
test('hero selection enforces distinct valid characters',()=>{assert.throws(()=>createGame(1));assert.throws(()=>createGame(2,['basketball-ace','basketball-ace']));assert.throws(()=>createGame(2,['missing','track-sprinter']));assert.equal(createGame(4).players.length,4);});

test('dice settings default to one and can select either legal count before rolling',()=>{
 const g=createGame(2);assert.equal(g.version,4);assert.equal(g.diceCount,1);assert.deepEqual(g.diceValues,[1]);assert.equal(g.dice,1);
 engine.setDiceCount(g,2);assert.equal(g.diceCount,2);assert.deepEqual(g.diceValues,[1,1]);assert.equal(g.dice,2);assert.equal(g.remaining,0);
 engine.setDiceCount(g,1);assert.equal(g.diceCount,1);assert.deepEqual(g.diceValues,[1]);assert.equal(g.dice,1);
 for(const count of [0,3,-1,1.5,'2',null])assert.throws(()=>engine.setDiceCount(g,count));
});

test('single and double rolls retain each face and return the movement total',()=>{
 const single=createGame(2);assert.equal(roll(single,[4]),4);assert.deepEqual(single.diceValues,[4]);assert.equal(single.remaining,4);
 const legacyCall=createGame(2);assert.equal(roll(legacyCall,6),6);assert.deepEqual(legacyCall.diceValues,[6]);
 const double=createGame(2);engine.setDiceCount(double,2);assert.equal(roll(double,[3,5]),8);assert.deepEqual(double.diceValues,[3,5]);assert.equal(double.dice,8);assert.equal(double.remaining,8);
});

test('random double rolls always produce two individual faces from one to six',()=>{
 for(let i=0;i<60;i++){
  const g=createGame(2);engine.setDiceCount(g,2);const result=roll(g);
  assert.equal(g.diceValues.length,2);assert.ok(g.diceValues.every(v=>Number.isInteger(v)&&v>=1&&v<=6));assert.equal(result,g.diceValues[0]+g.diceValues[1]);assert.ok(result>=2&&result<=12);
 }
});

test('invalid roll faces, array sizes, or a supplied double total cannot mutate a turn',()=>{
 for(const [count,values]of [[1,[0]],[1,[7]],[1,[2.5]],[1,['4']],[1,[]],[1,[2,3]],[1,12],[2,12],[2,6],[2,[3]],[2,[1,2,3]],[2,[0,5]],[2,[7,1]],[2,[3,NaN]],[2,[3,Infinity]],[2,null]]){
  const g=createGame(2);engine.setDiceCount(g,count);const before=JSON.stringify(g);assert.throws(()=>roll(g,values),`${count} / ${JSON.stringify(values)}`);assert.equal(JSON.stringify(g),before);
 }
});

test('dice count cannot be changed to bypass movement, questions, events, or turn ending',()=>{
 for(const phase of ['moving','room','event','end','finished']){
  const g=createGame(2);g.phase=phase;const before=JSON.stringify(g);assert.throws(()=>engine.setDiceCount(g,2));assert.equal(JSON.stringify(g),before);
 }
 const pending=createGame(2);pending.queue=[{kind:'chance',zone:'admin',id:'pending'}];assert.throws(()=>engine.setDiceCount(pending,2));assert.equal(pending.diceCount,1);
});

test('a double six advances all twelve steps while checking every crossed entrance',()=>{
 const g=createGame(2);engine.setDiceCount(g,2);roll(g,[6,6]);let steps=0;
 while(g.phase==='moving'){advance(g);steps++;}
 assert.equal(steps,12);assert.equal(g.players[0].position,12);assert.equal(g.remaining,0);
 for(const t of ROUTE.slice(1,13).filter(t=>t.checkpoint))assert.ok(g.players[0].visited.includes(t.checkpoint));
});

test('a double roll loops past the final tile back to tile zero and awards lap bonus',()=>{
 const g=createGame(2);assert.equal(g.loopMap,true);g.players[0].position=ROUTE.length-4;
 g.players[0].completedBranches={'junc-courtyard':['teaching']};g.players[0].activeBranch={junctionId:'junc-courtyard',branchId:'front-gym'};
 const beforeCoins=g.players[0].coins,beforeStars=g.players[0].stars;
 engine.setDiceCount(g,2);roll(g,[6,6]);let steps=0;
 while(g.phase==='moving'){advance(g);steps++;}
 assert.equal(steps,12);assert.equal(g.players[0].position,8);assert.equal(g.players[0].laps,1);
 assert.equal(g.players[0].stars,beforeStars+1);assert.equal(g.players[0].coins,beforeCoins+120);
 assert.deepEqual(g.players[0].completedBranches,{});assert.equal(g.players[0].activeBranch,null);
 assert.equal(g.remaining,0);assert.equal(g.dice,12);assert.deepEqual(g.diceValues,[6,6]);assert.equal(g.phase,'event');
});

test('same-map version four saves without dice fields normalize without losing movement',()=>{
 const g=createGame(2);roll(g,6);advance(g);delete g.diceCount;delete g.diceValues;
 const restored=restore(JSON.stringify(g));assert.ok(restored);assert.equal(restored.diceCount,1);assert.deepEqual(restored.diceValues,[6]);assert.equal(restored.remaining,5);assert.equal(restored.players[0].position,1);
 g.remaining=7;assert.equal(restore(JSON.stringify(g)),null);g.remaining=5;g.dice=12;assert.equal(restore(JSON.stringify(g)),null);
});

test('new double saves resume the exact remaining steps and validate the sum and count',()=>{
 const g=createGame(2);engine.setDiceCount(g,2);roll(g,[6,6]);advance(g);advance(g);
 const restored=restore(JSON.stringify(g));assert.deepEqual(restored,g);while(restored.phase==='moving')advance(restored);assert.equal(restored.players[0].position,12);
 for(const change of [{diceCount:1},{diceCount:3},{diceValues:[6]},{diceValues:[6,7]},{diceValues:[6,0]},{diceValues:[6,2.5]},{diceValues:[6,'6']},{dice:11},{remaining:13}])assert.equal(restore(JSON.stringify({...g,...change})),null,JSON.stringify(change));
 const partial={...g};delete partial.diceValues;assert.equal(restore(JSON.stringify(partial)),null);
 const tooManySteps={...g,diceValues:[1,2],dice:3,remaining:4};assert.equal(restore(JSON.stringify(tooManySteps)),null);
});

test('coin and repeat quest tiles trigger scenario questions',()=>{
 const g=createGame(2),coinTile=ROUTE.find(t=>t.type==='coin');
 g.players[0].position=coinTile.index-1;
 const beforeCoin=g.players[0].coins;
 roll(g,1);while(g.phase==='moving')advance(g);
 assert.equal(g.players[0].coins,beforeCoin+45);
 assert.equal(g.phase,'event');assert.equal(g.queue[0]?.kind,'quest');
 resolveEvent(g);assert.equal(g.phase,'end');assert.equal(g.players[0].stars,1);
 assert.equal(g.players[0].coins,beforeCoin+75);

 const zone=ROUTE.find(t=>t.type==='quest').zone;
 const questTiles=ROUTE.filter(t=>t.type==='quest'&&t.zone===zone);
 assert.ok(questTiles.length>=2);
 g.players[0].completed.push(`visit-${zone}-0`,`visit-${zone}-1`);
 g.players[0].position=questTiles[0].index-1;
 endTurn(g);g.current=0;g.phase='roll';
 roll(g,1);while(g.phase==='moving')advance(g);
 assert.equal(g.phase,'event');assert.equal(g.queue[0]?.kind,'quest');
});
