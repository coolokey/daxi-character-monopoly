import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ATTRACT_RADIUS,
  BITE_WINDOW_S,
  CAST_LANES,
  FIXED_DT,
  FISHING_ENTITY_TYPES,
  INPUT_DEBOUNCE_S,
  MAX_HARD_TIME,
  POND,
  REEL_TARGET,
  ROUND_DURATION,
  TENSION,
  castFishingLine,
  computeFishingReward,
  createFishingSimulation,
  fastResolveFishing,
  hookBitingFish,
  selectCastLane,
  setReelingHeld,
  stepFishingSimulation,
} from '../src/fishing-physics.js';
import { fishingAdapter } from '../src/minigames/adapters/fishing.js';

function advanceUntil(sim, predicate, maxSeconds = ROUND_DURATION) {
  const maxSteps = Math.ceil(maxSeconds / FIXED_DT);
  for (let i = 0; i < maxSteps; i++) {
    if (predicate(sim)) return true;
    stepFishingSimulation(sim, FIXED_DT);
  }
  return predicate(sim);
}

test('fishing entities stay strictly within pond bounds across swimming, 2.1s pull, and reeling', () => {
  const sim = createFishingSimulation({ seed: 2026, shielded: false });
  assert.equal(sim.entities.length, 8);
  selectCastLane(sim, 0);
  castFishingLine(sim);

  // Step through cast, waiting (>2.1s pull), and biting
  for (let i = 0; i < 360; i++) {
    stepFishingSimulation(sim, FIXED_DT);
    for (const e of sim.entities) {
      assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), `Entity ${e.id} has non-finite coords`);
      assert.ok(e.x >= POND.xMin + e.r - 1e-6, `Entity ${e.id} x=${e.x} below min bound`);
      assert.ok(e.x <= POND.xMax - e.r + 1e-6, `Entity ${e.id} x=${e.x} above max bound`);
      assert.ok(e.y >= POND.yBottom + e.r - 1e-6, `Entity ${e.id} y=${e.y} below bottom bound`);
      assert.ok(e.y <= POND.ySurface - e.r + 1e-6, `Entity ${e.id} y=${e.y} above surface bound`);
    }
    if (sim.phase === 'biting') {
      hookBitingFish(sim);
    }
  }
  assert.ok(ATTRACT_RADIUS === 2.45 && BITE_WINDOW_S === 1.45);
});

test('bite-to-reel transition enforces INPUT_DEBOUNCE_S (0.12s) double-tap debounce', () => {
  const sim = createFishingSimulation({ seed: 77, shielded: false });
  selectCastLane(sim, 1);
  assert.equal(castFishingLine(sim), true);

  const gotBite = advanceUntil(sim, s => s.phase === 'biting', 6);
  assert.equal(gotBite, true, 'Expected a fish to bite within 6s');

  assert.equal(hookBitingFish(sim), true);
  assert.equal(sim.phase, 'reeling');

  // Immediate double-tap within < INPUT_DEBOUNCE_S must be debounced
  assert.equal(setReelingHeld(sim, true), false);
  assert.equal(sim.reelingHeld, false);

  stepFishingSimulation(sim, 0.06);
  assert.equal(setReelingHeld(sim, true), false);
  assert.equal(sim.reelingHeld, false);

  // After passing INPUT_DEBOUNCE_S (0.12s), holding reel succeeds
  stepFishingSimulation(sim, INPUT_DEBOUNCE_S);
  assert.equal(setReelingHeld(sim, true), true);
  assert.equal(sim.reelingHeld, true);
});

test('unshielded line snaps at tension 100 and recovers; shielded lowers tension rise 0.75x and saves once at 66', () => {
  const plain = createFishingSimulation({ seed: 101, shielded: false });
  const guard = createFishingSimulation({ seed: 101, shielded: true });

  // Drive both identically to biting -> reeling on the same fish
  castFishingLine(plain);
  castFishingLine(guard);
  assert.equal(advanceUntil(plain, s => s.phase === 'biting', 6), true);
  assert.equal(advanceUntil(guard, s => s.phase === 'biting', 6), true);

  hookBitingFish(plain);
  hookBitingFish(guard);

  // Clear debounce window
  for (let i = 0; i < 10; i++) {
    stepFishingSimulation(plain, FIXED_DT);
    stepFishingSimulation(guard, FIXED_DT);
  }

  // Hold both for 0.3s and verify shielded tension rise is slower (0.75x)
  const plainT0 = plain.tension;
  const guardT0 = guard.tension;
  assert.equal(setReelingHeld(plain, true), true);
  assert.equal(setReelingHeld(guard, true), true);
  for (let i = 0; i < 18; i++) {
    stepFishingSimulation(plain, FIXED_DT);
    stepFishingSimulation(guard, FIXED_DT);
  }
  const plainDelta = plain.tension - plainT0;
  const guardDelta = guard.tension - guardT0;
  assert.ok(guardDelta > 0 && plainDelta > 0);
  assert.ok(Math.abs(guardDelta / plainDelta - 0.75) < 0.05, `Expected ~0.75x tension rise, got ${guardDelta / plainDelta}`);

  // Keep holding plain until line snaps
  const snapped = advanceUntil(plain, s => s.phase === 'line_snap', 3);
  assert.equal(snapped, true);
  assert.equal(plain.tension, TENSION.snapAt);
  assert.ok(plain.events.some(ev => ev.type === 'line_snap'));
  // Recovers back to ready
  const recovered = advanceUntil(plain, s => s.phase === 'ready', 1.5);
  assert.equal(recovered, true);

  // Keep holding shielded until first carbon-fiber line save triggers
  const saved = advanceUntil(guard, s => s.shieldSaved === true, 4);
  assert.equal(saved, true);
  assert.equal(guard.phase, 'reeling');
  assert.equal(guard.tension, 66);
  assert.ok(guard.events.some(ev => ev.type === 'shield_save'));
  assert.equal(computeFishingReward(guard).consumedShield, true);

  // Continuing to hold relentlessly after shield save will snap on second overload
  const secondSnap = advanceUntil(guard, s => s.phase === 'line_snap', 3);
  assert.equal(secondSnap, true);
});

test('pointer release decays tension smoothly with a >= 0 floor and no NaN', () => {
  const sim = createFishingSimulation({ seed: 303, shielded: false });
  castFishingLine(sim);
  assert.equal(advanceUntil(sim, s => s.phase === 'biting', 6), true);
  hookBitingFish(sim);
  stepFishingSimulation(sim, 0.2);

  setReelingHeld(sim, false);
  for (let i = 0; i < 240; i++) {
    stepFishingSimulation(sim, FIXED_DT);
    assert.ok(Number.isFinite(sim.tension), 'Tension became NaN/Infinity');
    assert.ok(sim.tension >= TENSION.min, `Tension dropped below 0: ${sim.tension}`);
    if (sim.phase !== 'reeling') break;
  }
  assert.equal(sim.tension, 0);
});

test('sweet zone [30, 75] grants 1.35x reel progress multiplier', () => {
  const baseSim = createFishingSimulation({ seed: 55, shielded: false });
  const sweetSim = createFishingSimulation({ seed: 55, shielded: false });

  castFishingLine(baseSim);
  castFishingLine(sweetSim);
  advanceUntil(baseSim, s => s.phase === 'biting', 6);
  advanceUntil(sweetSim, s => s.phase === 'biting', 6);

  hookBitingFish(baseSim);
  hookBitingFish(sweetSim);
  stepFishingSimulation(baseSim, 0.2);
  stepFishingSimulation(sweetSim, 0.2);

  // Put baseSim outside sweet zone (< 30) and sweetSim inside sweet zone (45)
  baseSim.tension = 15;
  sweetSim.tension = 45;
  setReelingHeld(baseSim, true);
  setReelingHeld(sweetSim, true);
  stepFishingSimulation(baseSim, FIXED_DT);
  stepFishingSimulation(sweetSim, FIXED_DT);

  const ratio = sweetSim.reelProgress / baseSim.reelProgress;
  assert.ok(Math.abs(ratio - 1.35) < 1e-4, `Expected 1.35x reel progress in sweet zone, got ${ratio}`);
});

test('computeFishingReward matches MINIGAME_TIERS, zero-score 15/25, gift pouch, and 60 coin cap', () => {
  const zeroPlain = computeFishingReward({ score: 0, shielded: false, caughtPouch: false, shieldSaved: false, catches: [] });
  assert.equal(zeroPlain.tier, 'bronze');
  assert.equal(zeroPlain.coins, 15);
  assert.equal(zeroPlain.shieldBonus, 0);

  const zeroShield = computeFishingReward({ score: 0, shielded: true, caughtPouch: false, shieldSaved: false, catches: [] });
  assert.equal(zeroShield.tier, 'bronze');
  assert.equal(zeroShield.coins, 25);
  assert.equal(zeroShield.shieldBonus, 10);

  const silver = computeFishingReward({ score: 25, shielded: false, caughtPouch: false, shieldSaved: false, catches: [] });
  assert.equal(silver.tier, 'silver');
  assert.equal(silver.coins, 25);

  const pouchGift = computeFishingReward({ score: 30, shielded: true, caughtPouch: true, shieldSaved: true, catches: [] });
  assert.equal(pouchGift.tier, 'gift');
  assert.equal(pouchGift.grantItem, true);
  assert.equal(pouchGift.coins, 30);
  assert.equal(pouchGift.consumedShield, true);

  const gold = computeFishingReward({ score: 44, shielded: false, caughtPouch: true, shieldSaved: false, catches: [] });
  assert.equal(gold.tier, 'gold');
  assert.equal(gold.grantItem, false);
  assert.equal(gold.coins, 35);

  const masterCapped = computeFishingReward({ score: 65, shielded: true, caughtPouch: false, shieldSaved: false, catches: [] });
  assert.equal(masterCapped.tier, 'master');
  assert.equal(masterCapped.coins, 60);
  assert.equal(masterCapped.shieldBonus, 10);
});

test('fastResolveFishing converges within MAX_HARD_TIME across seeds and shield states', () => {
  for (const seed of [1, 42, 777, 2026]) {
    for (const shielded of [false, true]) {
      const sim = createFishingSimulation({ seed, shielded });
      const reward = fastResolveFishing(sim);
      assert.equal(sim.finished, true);
      assert.equal(sim.phase, 'finished');
      assert.ok(sim.elapsed >= ROUND_DURATION && sim.elapsed <= MAX_HARD_TIME + FIXED_DT);
      assert.ok(Number.isFinite(sim.score) && sim.score > 0, `Expected catches for seed=${seed}`);
      assert.ok(reward.coins >= 15 && reward.coins <= 60);
    }
  }
});

test('deterministic replay produces identical results and entity metadata matches spec', () => {
  const runScripted = () => {
    const sim = createFishingSimulation({ seed: 999, shielded: true });
    selectCastLane(sim, 2);
    castFishingLine(sim);
    for (let i = 0; i < 600; i++) {
      if (sim.phase === 'ready') {
        selectCastLane(sim, i % CAST_LANES.length);
        castFishingLine(sim);
      } else if (sim.phase === 'biting') {
        hookBitingFish(sim);
      } else if (sim.phase === 'reeling') {
        setReelingHeld(sim, sim.tension < 68);
      }
      stepFishingSimulation(sim, FIXED_DT);
    }
    return {
      score: sim.score,
      catches: sim.catches,
      tension: sim.tension,
      entities: sim.entities.map(e => ({ id: e.id, x: e.x, y: e.y })),
      events: sim.events,
    };
  };

  const runA = runScripted();
  const runB = runScripted();
  assert.deepEqual(runA, runB);

  assert.equal(FISHING_ENTITY_TYPES['golden-koi'].points, 32);
  assert.equal(FISHING_ENTITY_TYPES['treasure-pouch'].grantsItem, true);
  assert.equal(FISHING_ENTITY_TYPES['eco-bottle'].isEcoCleanup, true);
  assert.equal(REEL_TARGET, 100);
  assert.equal(fishingAdapter.id, 'b08');
  assert.equal(fishingAdapter.title, 'B08｜瘋狂釣魚');
});
