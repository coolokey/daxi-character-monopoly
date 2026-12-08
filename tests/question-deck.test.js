import test from 'node:test';
import assert from 'node:assert/strict';
import {QUESTION_BANK,getRoomQuestionCandidates} from '../src/room-questions.js';
import {FUN_QUESTIONS} from '../src/fun-questions.js';
import {createGame,createBattleGame,HERO_IDS,restore} from '../src/engine.js';
import {ROOMS,ROUTE} from '../src/data.js';
import {drawRoomQuestion,drawZoneQuestion,mergeSharedRecentQuestions,isValidQuestionState} from '../src/question-deck.js';
test('expanded bank offers four per purpose and at least twenty-four universal situations',()=>{
 assert.ok(QUESTION_BANK.length>=120);
 for(const tag of new Set(QUESTION_BANK.flatMap(q=>q.tags)))assert.ok(QUESTION_BANK.filter(q=>q.tags.includes(tag)).length>= (tag==='universal'?24:4),tag);
 assert.equal(new Set(QUESTION_BANK.map(q=>q.id)).size,QUESTION_BANK.length);
});
test('sixty multiplayer room turns never repeat a question within the preceding twenty',()=>{
 const g=createGame(4),seen=[],room=ROOMS.find(r=>/圖書/.test(r.name));
 for(let i=0;i<80;i++){
  g.turn=i+1;g.current=i%4;g.phase='room';g.players[g.current].position=ROUTE.findIndex(t=>t.roomId===room.id);
  const q=drawRoomQuestion(g,room);assert.ok(!seen.slice(-20).includes(q.id));seen.push(q.id);
  assert.ok(q.tags.includes('library')||q.tags.includes('universal'));
 }
 assert.equal(g.questionState.recent.length,20);
});
test('reopening and save restore keep the active question and shared history',()=>{
 const g=createGame(2),room=ROOMS[0];g.phase='room';g.players[0].position=ROUTE.findIndex(t=>t.roomId===room.id);
 const q=drawRoomQuestion(g,room),history=[...g.questionState.recent];
 q.options[0].text='changed';assert.notEqual(drawRoomQuestion(g,room).options[0].text,'changed');
 assert.deepEqual(g.questionState.recent,history);
 const restored=restore(JSON.stringify(g));assert.ok(restored);assert.equal(drawRoomQuestion(restored,room).id,q.id);assert.deepEqual(restored.questionState.recent,history);
});
test('exhausted suitable room pool falls back to universal without violating cooldown',()=>{
 const g=createGame(),room={id:'lib',name:'圖書室'};g.phase='room';g.questionState.recent=getRoomQuestionCandidates(room).map(q=>q.id);
 assert.ok(drawRoomQuestion(g,room).tags.includes('universal'));
});
test('outdoor questions participate in the same shared cooldown and resume stably',()=>{
 const g=createGame(),e={kind:'quest',zone:'admin',eventIndex:0,id:'outdoor-test'};g.phase='event';g.queue=[e];
 const q=drawZoneQuestion(g,e);assert.equal(q.id,'admin-door');assert.equal(drawZoneQuestion(g,e).id,q.id);
 g.turn++;g.current=1;const next=drawZoneQuestion(g,e);assert.ok(next.tags.includes('universal'));assert.notEqual(next.id,q.id);
});
test('missing legacy state normalizes while malformed or unknown question metadata rejects',()=>{
 const g=createGame();delete g.questionState;assert.deepEqual(restore(JSON.stringify(g)).questionState,{recent:[],active:null});
 for(const state of [{recent:Array(21).fill('fake'),active:null},{recent:['fake'],active:null},{recent:[],active:{key:'x',id:'fake'}},{recent:[],active:{key:7,id:'room-library-quiet'}}]){
  g.questionState=state;assert.equal(restore(JSON.stringify(g)),null);
 }
});
test('fun brain teasers and riddles bank is complete, balanced, and interleaves cleanly with cooldown and saves',()=>{
 assert.equal(FUN_QUESTIONS.length,40);
 assert.equal(FUN_QUESTIONS.filter(q=>q.funType==='brain-teaser').length,20);
 assert.equal(FUN_QUESTIONS.filter(q=>q.funType==='riddle').length,20);
 const ids=new Set(QUESTION_BANK.map(q=>q.id));
 for(const q of FUN_QUESTIONS){
  assert.ok(!ids.has(q.id),`duplicate id ${q.id}`);ids.add(q.id);
  for(const k of ['id','title','speaker','story','action','reflection'])assert.equal(typeof q[k],'string');
  assert.equal(q.options.length,3);
  assert.equal(q.options.filter(o=>o.good===true).length,1);
  assert.ok(q.options.every(o=>typeof o.good==='boolean'&&o.text.length>=2&&o.feedback.length>=12),q.id);
  assert.ok(q.tags.includes('universal'));
 }
 const g=createGame(2);
 let funHits=0,classicHits=0;
 const seen=[];
 for(let i=0;i<60;i++){
  g.turn=i+1;g.current=i%2;g.phase='event';
  const tileIdx=3+(i%20);
  g.players[g.current].position=tileIdx;
  const e={kind:'quest',zone:'admin',eventIndex:i%2,id:`tile-${tileIdx}`};
  g.queue=[e];
  const q=drawZoneQuestion(g,e);
  assert.ok(!seen.slice(-20).includes(q.id),'no repeat within 20-question cooldown');
  seen.push(q.id);
  if(q.funType)funHits++;else classicHits++;
 }
 assert.ok(funHits>=6,`expected fun questions to interleave, got ${funHits}`);
 assert.ok(classicHits>=12,`expected classic questions to remain present, got ${classicHits}`);
 const restored=restore(JSON.stringify(g));
 assert.ok(restored,'save with fun question active/recent must restore cleanly');
 assert.equal(isValidQuestionState(restored.questionState),true);
 mergeSharedRecentQuestions(restored,['fun-teaser-01','fun-riddle-01']);
 assert.equal(isValidQuestionState(restored.questionState),true);

 const battle30=createBattleGame({
  mode:'battle-realtime',
  players:Array.from({length:30},(_,i)=>({userId:`u${i}`,nickname:`玩家${i+1}`,heroId:HERO_IDS[i%HERO_IDS.length]})),
 });
 battle30.current=29;
 battle30.phase='event';
 const e29={kind:'quest',zone:'admin',eventIndex:0,id:'tile-10'};
 battle30.queue=[e29];
 const q29=drawZoneQuestion(battle30,e29);
 assert.ok(q29&&isValidQuestionState(battle30.questionState),'30-player seat 29 must produce valid questionState');
});
