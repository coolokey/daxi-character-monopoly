import test from 'node:test';import assert from 'node:assert/strict';
import {EVENTS,CHANCE,DESTINY} from '../src/content.js';import {ZONES} from '../src/data.js';
import {createGame,nextCard} from '../src/engine.js';import fs from 'node:fs';
test('every zone has reviewed, positive scenarios and a usable correct response',()=>{
 const ids=new Set();for(const z of ZONES){assert.equal(EVENTS[z.id].length,2);for(const e of EVENTS[z.id]){assert.ok(!ids.has(e.id));ids.add(e.id);assert.equal(e.options.filter(o=>o.good).length,1);assert.ok(e.options.every(o=>o.feedback.length>10));assert.ok(['C1','C2'].includes(e.competency));assert.ok(e.reflection);}}
});
test('chance and destiny decks exhaust without repeating before reshuffle',()=>{
 const g=createGame(2);for(const[type,cards]of [['chance',CHANCE],['destiny',DESTINY]]){assert.equal(cards.length,8);const drawn=Array.from({length:8},()=>nextCard(g,type,cards).id);assert.equal(new Set(drawn).size,8);assert.ok(nextCard(g,type,cards));assert.ok(cards.every(c=>Number.isFinite(c.coins)&&Math.abs(c.coins)<=80));}
});
test('bundled sound assets have Ogg headers and original CC0 license',()=>{
 for(const f of ['dice-shake-1','dice-throw-1','card-slide-1','card-place-1','chip-lay-1'])assert.equal(fs.readFileSync(`public/audio/${f}.ogg`).subarray(0,4).toString(),'OggS');
 assert.match(fs.readFileSync('public/audio/License.txt','utf8'),/CC0/);
});
