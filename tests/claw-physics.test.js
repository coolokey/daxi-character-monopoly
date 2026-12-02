import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AIM_MAX_X,
  AIM_MIN_X,
  CABINET,
  CLAW,
  CLAW_PRIZE_TYPES,
  FIXED_DT,
  INPUT_DEBOUNCE_S,
  MAX_HARD_TIME,
  MAX_TRIES,
  ROUND_DURATION,
  computeClawReward,
  createClawSimulation,
  dropClaw,
  fastResolveClaw,
  generateClawPrizes,
  setClawMove,
  stepClawSimulation,
} from '../src/claw-physics.js';
import { MINIGAME_COIN_CAP } from '../src/minigames/booth-tiles.js';

test('generateClawPrizes places 8 prizes inside [-1.75, 3.55] deterministically', () => {
  const a = generateClawPrizes(2026);
  const b = generateClawPrizes(2026);
  assert.equal(a.length, 8);
  assert.deepEqual(a, b);
  for (const p of a) {
    assert.ok(p.x >= -1.75 && p.x <= 3.55, `prize x out of range: ${p.x}`);
    assert.ok(p.y >= CABINET.yFloor + p.r - 1e-6 && p.y <= -1.5, `prize y out of range: ${p.y}`);
    assert.ok(CLAW_PRIZE_TYPES[p.type]);
  }
});

test('claw horizontal aiming respects AIM_MIN_X and AIM_MAX_X bounds and generates pendulum sway', () => {
  const sim = createClawSimulation({ seed: 77, shielded: false });
  setClawMove(sim, -1);
  let maxAbsPhi = 0;
  for (let i = 0; i < 180; i++) {
    stepClawSimulation(sim, FIXED_DT);
    maxAbsPhi = Math.max(maxAbsPhi, Math.abs(sim.phi));
    assert.ok(sim.clawX >= AIM_MIN_X - 1e-9, `clawX below AIM_MIN_X: ${sim.clawX}`);
    assert.ok(sim.clawX <= AIM_MAX_X + 1e-9, `clawX above AIM_MAX_X: ${sim.clawX}`);
  }
  assert.ok(maxAbsPhi > 0.01, 'expected horizontal acceleration to excite pendulum sway');
  assert.equal(sim.clawX, AIM_MIN_X);

  setClawMove(sim, 1);
  for (let i = 0; i < 240; i++) {
    stepClawSimulation(sim, FIXED_DT);
    assert.ok(sim.clawX >= AIM_MIN_X - 1e-9);
    assert.ok(sim.clawX <= AIM_MAX_X + 1e-9);
  }
  assert.equal(sim.clawX, AIM_MAX_X);
});

test('duplicate dropClaw calls are debounced and blocked during active grab', () => {
  const sim = createClawSimulation({ seed: 101 });
  assert.equal(dropClaw(sim), true);
  assert.equal(sim.state, 'dropping');
  assert.equal(sim.triesLeft, MAX_TRIES - 1);

  // Blocked while dropping / active grab
  assert.equal(dropClaw(sim), false);
  assert.equal(sim.triesLeft, MAX_TRIES - 1);

  // Even if state were forced back to aiming inside INPUT_DEBOUNCE_S, debounce still rejects
  sim.state = 'aiming';
  stepClawSimulation(sim, INPUT_DEBOUNCE_S * 0.5);
  assert.equal(dropClaw(sim), false);
  assert.equal(sim.triesLeft, MAX_TRIES - 1);
});

test('off-center align = 0.42 demonstrates shield rescue vs slip mid-lift', () => {
  const setupOffCenterSim = shielded => {
    const sim = createClawSimulation({ seed: 1, shielded });
    const spec = CLAW_PRIZE_TYPES['owl-plush']; // r=0.48, slipFactor=0.16, points=18
    const targetX = 1.0;
    const offset = (1 - 0.42) * (spec.r + 0.45); // exact align = 0.42
    sim.clawX = targetX + offset;
    sim.phi = 0;
    sim.phiVel = 0;
    sim.prizes = [
      {
        id: 'owl-test',
        type: 'owl-plush',
        name: spec.name,
        r: spec.r,
        mass: spec.mass,
        points: spec.points,
        slipFactor: spec.slipFactor,
        grantsItem: false,
        x: targetX,
        y: CABINET.yFloor + spec.r,
        vx: 0,
        vy: 0,
        tilt: 0,
        grabbed: false,
        falling: false,
        inChute: false,
        caught: false,
      },
    ];
    return sim;
  };

  // Unshielded: align(0.42) - slip(0.16) = 0.26 -> slips at y >= -0.3
  const plain = setupOffCenterSim(false);
  assert.equal(dropClaw(plain), true);
  for (let i = 0; i < 420 && plain.state !== 'aiming' && !plain.finished; i++) {
    stepClawSimulation(plain, FIXED_DT);
  }
  const slipEv = plain.events.find(e => e.type === 'slip');
  assert.ok(slipEv, 'expected unshielded align=0.42 owl-plush to slip mid-lift');
  assert.ok(slipEv.y >= -0.3 - 0.5, `expected slip near/above -0.3, got ${slipEv.y}`);
  assert.equal(plain.score, 0);
  assert.equal(computeClawReward(plain).consumedShield, false);

  // Shielded: align(0.42) - slip(0.16) + 0.25 = 0.51 >= 0.48 -> rescued & scored!
  const shieldedSim = setupOffCenterSim(true);
  assert.equal(dropClaw(shieldedSim), true);
  for (let i = 0; i < 600 && !shieldedSim.finished; i++) {
    stepClawSimulation(shieldedSim, FIXED_DT);
  }
  assert.equal(shieldedSim.score, 18);
  assert.equal(shieldedSim.shieldTriggered, true);
  const reward = computeClawReward(shieldedSim);
  assert.equal(reward.consumedShield, true);
  assert.equal(reward.coins, 25); // bronze 15 + shield 10
});

test('computeClawReward enforces tier thresholds, zero-score rewards, gift track, and 60-coin cap', () => {
  assert.equal(computeClawReward({ score: 0, shielded: false }).coins, 15);
  assert.equal(computeClawReward({ score: 0, shielded: true }).coins, 25);

  const silver = computeClawReward({ score: 22, shielded: false });
  assert.equal(silver.tier, 'silver');
  assert.equal(silver.coins, 25);

  const gift = computeClawReward({ score: 12, shielded: true, caughtToolPouch: true });
  assert.equal(gift.tier, 'gift');
  assert.equal(gift.grantItem, true);
  assert.equal(gift.coins, 30);

  const gold = computeClawReward({ score: 42, shielded: true, caughtToolPouch: true });
  assert.equal(gold.tier, 'gold');
  assert.equal(gold.grantItem, false);
  assert.equal(gold.coins, 45);

  const masterCapped = computeClawReward({ score: 65, shielded: true });
  assert.equal(masterCapped.tier, 'master');
  assert.equal(masterCapped.coins, MINIGAME_COIN_CAP);
  assert.equal(masterCapped.shieldBonus, 10);
});

test('fastResolveClaw terminates cleanly across seeds and respects MAX_HARD_TIME', () => {
  for (const seed of [1, 42, 2026, 9999]) {
    for (const shielded of [false, true]) {
      const sim = createClawSimulation({ seed, shielded });
      const reward = fastResolveClaw(sim);
      assert.equal(sim.finished, true);
      assert.equal(sim.state, 'finished');
      assert.ok(sim.elapsed <= MAX_HARD_TIME + FIXED_DT);
      assert.ok(Number.isFinite(sim.clawX) && Number.isFinite(sim.clawY) && Number.isFinite(sim.phi));
      assert.ok(reward.coins >= (shielded ? 25 : 15) && reward.coins <= MINIGAME_COIN_CAP);
    }
  }

  // Idle timeout finishes at ROUND_DURATION
  const idle = createClawSimulation({ seed: 5 });
  for (let i = 0; i < 1500 && !idle.finished; i++) {
    stepClawSimulation(idle, FIXED_DT);
  }
  assert.equal(idle.finished, true);
  assert.ok(idle.elapsed >= ROUND_DURATION - FIXED_DT && idle.elapsed <= MAX_HARD_TIME);
});

test('deterministic replay produces bit-identical simulation state and rewards', () => {
  const runReplay = () => {
    const sim = createClawSimulation({ seed: 31415, shielded: true });
    setClawMove(sim, 1);
    for (let i = 0; i < 24; i++) stepClawSimulation(sim, FIXED_DT);
    setClawMove(sim, 0);
    for (let i = 0; i < 10; i++) stepClawSimulation(sim, FIXED_DT);
    dropClaw(sim);
    for (let i = 0; i < 360; i++) stepClawSimulation(sim, FIXED_DT);
    setClawMove(sim, -1);
    for (let i = 0; i < 18; i++) stepClawSimulation(sim, FIXED_DT);
    dropClaw(sim);
    const reward = fastResolveClaw(sim);
    return {
      score: sim.score,
      clawX: sim.clawX,
      clawY: sim.clawY,
      phi: sim.phi,
      elapsed: sim.elapsed,
      events: sim.events,
      reward,
    };
  };

  const run1 = runReplay();
  const run2 = runReplay();
  assert.deepEqual(run1, run2);
});
