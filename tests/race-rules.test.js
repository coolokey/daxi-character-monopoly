import test from 'node:test';
import assert from 'node:assert/strict';
import { raceTileCandidates, raceAwards } from '../src/race-rules.js';
import { ROUTE, BATTLE_SPAWNS } from '../src/data.js';

test('race tile candidates are ordinary event tiles away from all six starting points', () => {
  const candidates = raceTileCandidates();
  assert.ok(candidates.length > 20);
  for (const index of candidates) {
    assert.ok(['quest', 'coin'].includes(ROUTE[index].type));
    assert.ok(BATTLE_SPAWNS.every(spawn => Math.abs(spawn.tileIndex - index) > 3));
  }
});

test('race awards winner, one runner-up, and every other starting participant once', () => {
  assert.deepEqual(raceAwards(['a', 'b', 'c'], 'a', { a: 10, b: 8, c: 6 }), { a: 60, b: 30, c: 20 });
  assert.deepEqual(raceAwards(['a', 'b'], 'a', { a: 10, b: 0 }), { a: 60, b: 30 });
});
