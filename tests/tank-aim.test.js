import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateTankShot,fireLocalTank,tankDistance} from '../src/duel/tank.js';
import {createDuelState,submitDuelAnswer} from '../src/duel/state.js';
import {createDuelClient} from '../src/duel/client.js';
const questions=Array.from({length:5},()=>({answerIndex:0}));
test('坦克答對只取得砲彈，必須親手發射才能造成傷害並換題',()=>{
  let s=createDuelState(questions,{gameMode:'tank'});
  assert.equal(fireLocalTank(s,0,45,49),s);
  s=submitDuelAnswer(s,0,0);
  assert.deepEqual(s.health,[50,50]);assert.equal(s.questionIndex,0);assert.equal(s.pendingShot.seat,0);
  assert.equal(submitDuelAnswer(s,1,0),s);assert.equal(fireLocalTank(s,1,45,49),s);
  s=fireLocalTank(s,0,45,30);assert.deepEqual(s.health,[50,50]);assert.equal(s.questionIndex,1);
  s=submitDuelAnswer(s,0,0);s=fireLocalTank(s,0,45,Math.sqrt(tankDistance(1)*9.8));
  assert.deepEqual(s.health,[50,40]);assert.equal(s.lastAnswer.damage,10);
});
test('角度與火力會改變落點，中心／擦邊／落空確實有不同傷害',()=>{
  assert.equal(calculateTankShot(45,Math.sqrt(240*9.8)).damage,10);
  assert.equal(calculateTankShot(45,Math.sqrt(260*9.8)).damage,5);
  assert.equal(calculateTankShot(15,30).damage,0);
  assert.notEqual(calculateTankShot(15,50).landing,calculateTankShot(45,50).landing);
  assert.throws(()=>calculateTankShot(NaN,50));assert.throws(()=>calculateTankShot(90,90));
});
test('三款網路建房及發射 RPC 明確傳玩法／角度火力，不傳傷害或答案',async()=>{
  const calls=[];const client=createDuelClient({getSupabase:()=>({rpc:async(name,args)=>{calls.push({name,args});return{data:{ok:true}};}})});
  for(const mode of ['duel','tug','tank']){await client.createPractice('QA','hero',mode);assert.equal(calls.at(-1).args.p_game_mode,mode);}
  await client.fire('id',40,55);assert.deepEqual(calls.at(-1),{name:'duel_tank_fire',args:{p_id:'id',p_angle:40,p_power:55}});
});
