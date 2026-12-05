import test from 'node:test';
import assert from 'node:assert/strict';
import { ROUTE } from '../src/data.js';
import { createGame, roll, advance, resolveMarble, restore } from '../src/engine.js';
import {
  SLOTS,
  MARBLE_BOOTH_TILES,
  isMarbleBoothTile,
  createMarbleSimulation,
  stepMarbleSimulation,
  nudgeMarble,
  fastResolveMarble,
  computeSlotReward,
} from '../src/marble-physics.js';

test('MARBLE_BOOTH_TILES picks 4 valid coin tiles after the initial test coin tile', () => {
  assert.equal(MARBLE_BOOTH_TILES.length, 4);
  const firstCoin = ROUTE.find(t => t.type === 'coin');
  for (const idx of MARBLE_BOOTH_TILES) {
    assert.ok(idx > firstCoin.index);
    const tile = ROUTE[idx];
    assert.equal(tile.type, 'coin');
    assert.equal(Boolean(tile.junction), false);
    assert.equal(Boolean(tile.roomId), false);
    assert.equal(isMarbleBoothTile(idx), true);
  }
});

test('deterministic marble simulation completes cleanly from every gate without stalling or NaN', () => {
  const seenSlots = new Set();
  for (let gate = 0; gate < 5; gate++) {
    for (let s = 1; s <= 4; s++) {
      const sim = createMarbleSimulation({ gateIndex: gate, seed: s * 97, shielded: s % 2 === 0 });
      const res = fastResolveMarble(sim);
      assert.equal(sim.finished, true);
      assert.ok(Number.isFinite(sim.x) && Number.isFinite(sim.y));
      assert.ok(sim.slotIndex >= 0 && sim.slotIndex < SLOTS.length);
      assert.equal(res.slotIndex, sim.slotIndex);
      seenSlots.add(sim.slotIndex);
    }
  }
  assert.ok(seenSlots.size >= 3, `Expected varied slot coverage across gates, got ${[...seenSlots]}`);
});

test('nudgeMarble respects 2-nudge cap and cooldown, and glue pool respects shield', () => {
  const sim = createMarbleSimulation({ gateIndex: 2, seed: 42, shielded: false });
  assert.equal(nudgeMarble(sim, -1), true);
  assert.equal(sim.nudgesLeft, 1);
  // Cooldown active immediately after first nudge
  assert.equal(nudgeMarble(sim, 1), false);
  for (let i = 0; i < 110; i++) stepMarbleSimulation(sim, 1 / 60);
  assert.equal(nudgeMarble(sim, 1), true);
  assert.equal(sim.nudgesLeft, 0);
  for (let i = 0; i < 110; i++) stepMarbleSimulation(sim, 1 / 60);
  assert.equal(nudgeMarble(sim, -1), false);

  const rPlain = computeSlotReward(2, false);
  const rShield = computeSlotReward(2, true);
  assert.equal(rPlain.coins, 50);
  assert.equal(rShield.coins, 60);
});

test('former marble booth now queues math duel and legacy marble resolution remains compatible', () => {
  const g = createGame(2);
  const boothIdx = MARBLE_BOOTH_TILES[0];
  g.players[0].position = boothIdx - 1;
  const before = g.players[0].coins;
  roll(g, 1);
  advance(g);
  assert.equal(g.phase, 'event');
  assert.equal(g.queue[0]?.kind, 'duel');
  assert.equal(g.players[0].coins, before + 20); // 擲骰補給；對決金幣只給勝者

  const restored = restore(JSON.stringify(g));
  assert.ok(restored);
  assert.equal(restored.queue[0]?.kind, 'duel');

  restored.queue[0] = { kind: 'marble', zone: g.queue[0].zone, id: 'legacy-marble', tileIndex: boothIdx };

  const settled = resolveMarble(restored, { slotIndex: 4, shielded: true });
  assert.equal(settled.coins, 30); // gift slot 20 + shield 10
  assert.ok(settled.itemResult.granted);
  assert.equal(restored.players[0].coins, before + 20 + 30);
  assert.equal(restored.phase, 'end');
});
