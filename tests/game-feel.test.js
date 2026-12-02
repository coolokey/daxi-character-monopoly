import test from 'node:test';
import assert from 'node:assert/strict';
import {hopHeight,elasticPop,celebrationZoom} from '../src/game-feel.js';

test('each step begins and ends on its tile, with one clear airborne arc',()=>{
 assert.equal(hopHeight(0),0);
 assert.equal(hopHeight(1),0);
 assert.ok(hopHeight(.5)>1);
 assert.ok(hopHeight(.25)>0);
 assert.ok(hopHeight(.75)>0);
});

test('property reveal rises from the ground, overshoots, and settles',()=>{
 assert.equal(elasticPop(0),0);
 assert.equal(elasticPop(1),1);
 assert.ok(elasticPop(.7)>1);
});

test('camera celebration stays subtle and returns to its prior framing',()=>{
 assert.equal(celebrationZoom(0),1);
 assert.equal(celebrationZoom(1),1);
 assert.ok(celebrationZoom(.5)<1);
 assert.ok(celebrationZoom(.5)>.9);
});
