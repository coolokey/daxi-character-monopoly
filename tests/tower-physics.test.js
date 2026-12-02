import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_WIDTH,
  BLOCK_HEIGHT,
  COMBO_EXPAND_STEP,
  FIXED_DT,
  FLOOR_THEMES,
  MAX_DURATION,
  MIN_SLICE_WIDTH,
  PERFECT_TOLERANCE,
  TARGET_FLOORS,
  computeTowerReward,
  createTowerSimulation,
  dropTowerBlock,
  fastResolveTower,
  stepTowerSimulation,
  swingSpeed,
} from '../src/tower-physics.js';
import { MINIGAME_COIN_CAP, MINIGAME_TIERS } from '../src/minigames/booth-tiles.js';

function settleCurrentDrop(sim) {
  for (let i = 0; i < 60 && sim.phase === 'dropping' && !sim.finished; i++) {
    stepTowerSimulation(sim, FIXED_DT);
  }
}

test('tower initial state, floor themes, and dropTowerBlock debounce', () => {
  const sim = createTowerSimulation({ seed: 101, shielded: false });
  assert.equal(sim.phase, 'swinging');
  assert.equal(sim.floor, 0);
  assert.equal(sim.stack.length, 1);
  assert.deepEqual(sim.stack[0], { x: 0, y: 0, w: BASE_WIDTH, perfect: true, kind: 'base', floor: 0 });
  assert.equal(FLOOR_THEMES.length, TARGET_FLOORS);
  assert.equal(swingSpeed(0), 2.45);
  assert.equal(swingSpeed(4), 3.45);

  assert.equal(dropTowerBlock(sim), true);
  assert.equal(sim.phase, 'dropping');
  // Duplicate drops while dropping are debounced
  assert.equal(dropTowerBlock(sim), false);
});

test('narrow overhang below MIN_SLICE_WIDTH collapses cleanly without NaN', () => {
  const sim = createTowerSimulation({ seed: 202, shielded: false });
  // Force active block just short of MIN_SLICE_WIDTH overlap on the right
  // top is at x=0, w=3.4 -> topRight=1.7. For overlapW = 0.25 (< 0.45), activeLeft = 1.45 -> active.x = 1.45 + 1.7 = 3.15
  sim.active.x = 3.15;
  assert.equal(dropTowerBlock(sim), true);
  settleCurrentDrop(sim);

  assert.equal(sim.phase, 'finished');
  assert.equal(sim.finished, true);
  assert.equal(sim.collapsed, true);
  assert.equal(sim.floor, 0);
  assert.ok(sim.fallingFragments.length >= 1);
  for (const frag of sim.fallingFragments) {
    assert.ok(Number.isFinite(frag.x) && Number.isFinite(frag.y) && Number.isFinite(frag.w));
  }
  assert.equal(dropTowerBlock(sim), false);
});

test('PERFECT_TOLERANCE snaps cleanly and combo streak expands width capped at BASE_WIDTH', () => {
  const sim = createTowerSimulation({ seed: 303, shielded: false });

  // First slice slightly off to shrink width below BASE_WIDTH
  sim.active.x = 0.6;
  dropTowerBlock(sim);
  settleCurrentDrop(sim);
  assert.equal(sim.floor, 1);
  const afterSliceW = sim.stack[1].w;
  assert.ok(afterSliceW < BASE_WIDTH && afterSliceW >= MIN_SLICE_WIDTH);
  assert.equal(sim.perfectStreak, 0);

  // First Perfect snap within tolerance: streak=1, no expansion yet
  sim.active.x = sim.stack[1].x + PERFECT_TOLERANCE * 0.8;
  dropTowerBlock(sim);
  settleCurrentDrop(sim);
  assert.equal(sim.floor, 2);
  assert.equal(sim.perfectCount, 1);
  assert.equal(sim.perfectStreak, 1);
  assert.equal(sim.stack[2].x, sim.stack[1].x);
  assert.equal(sim.stack[2].w, afterSliceW);

  // Second consecutive Perfect snap: expands by COMBO_EXPAND_STEP
  sim.active.x = sim.stack[2].x - PERFECT_TOLERANCE * 0.5;
  dropTowerBlock(sim);
  settleCurrentDrop(sim);
  assert.equal(sim.floor, 3);
  assert.equal(sim.perfectCount, 2);
  assert.equal(sim.perfectStreak, 2);
  assert.ok(Math.abs(sim.stack[3].w - (afterSliceW + COMBO_EXPAND_STEP)) < 1e-9);

  // Cap check: when starting at BASE_WIDTH with 2+ streak, width never exceeds BASE_WIDTH
  const fullSim = createTowerSimulation({ seed: 304, shielded: false });
  for (let i = 0; i < 3; i++) {
    fullSim.active.x = fullSim.stack[fullSim.stack.length - 1].x;
    dropTowerBlock(fullSim);
    settleCurrentDrop(fullSim);
  }
  assert.equal(fullSim.perfectCount, 3);
  assert.equal(fullSim.stack[fullSim.stack.length - 1].w, BASE_WIDTH);
});

test('shieldAvailable rescues exactly once on narrow miss and sets consumedShield on settlement', () => {
  const sim = createTowerSimulation({ seed: 404, shielded: true });
  assert.equal(sim.shieldAvailable, true);

  // First miss: triggers emergency umbrella wind-brace rescue
  sim.active.x = 3.3;
  dropTowerBlock(sim);
  settleCurrentDrop(sim);

  assert.equal(sim.finished, false);
  assert.equal(sim.floor, 1);
  assert.equal(sim.shieldAvailable, false);
  assert.equal(sim.shieldSaved, true);
  assert.equal(sim.stack[1].rescued, true);
  assert.equal(sim.stack[1].x, 0);
  assert.equal(sim.stack[1].w, Math.max(0.95, BASE_WIDTH * 0.65));

  // Second miss: shield already spent -> collapses
  sim.active.x = 3.35;
  dropTowerBlock(sim);
  settleCurrentDrop(sim);

  assert.equal(sim.phase, 'finished');
  assert.equal(sim.collapsed, true);
  assert.equal(sim.floor, 1);

  const reward = computeTowerReward(sim);
  assert.equal(reward.tier, 'bronze');
  assert.equal(reward.consumedShield, true);
  assert.equal(reward.shieldBonus, 10);
  assert.equal(reward.coins, MINIGAME_TIERS.bronze + 10);
});

test('MAX_DURATION enforces clean settlement even without player drops', () => {
  const sim = createTowerSimulation({ seed: 505, shielded: false });
  const totalSteps = Math.ceil((MAX_DURATION + 0.5) / FIXED_DT);
  for (let i = 0; i < totalSteps && !sim.finished; i++) {
    stepTowerSimulation(sim, FIXED_DT);
  }
  assert.equal(sim.phase, 'finished');
  assert.equal(sim.finished, true);
  assert.equal(sim.timedOut, true);
  assert.ok(sim.elapsed >= MAX_DURATION);
  assert.equal(sim.active, null);
});

test('deterministic replay and fastResolveTower produce identical state and valid rewards', () => {
  const a = createTowerSimulation({ seed: 777, shielded: true });
  const b = createTowerSimulation({ seed: 777, shielded: true });

  const ra = fastResolveTower(a);
  const rb = fastResolveTower(b);

  assert.deepEqual(ra, rb);
  assert.equal(a.finished, true);
  assert.ok(ra.coins <= MINIGAME_COIN_CAP);
  assert.equal(a.stack.length, a.floor + 1);
  for (let i = 0; i < a.stack.length; i++) {
    assert.ok(Math.abs(a.stack[i].y - i * BLOCK_HEIGHT) < 1e-9);
  }
});

test('computeTowerReward maps all tiers cleanly and clamps ace + shield to MINIGAME_COIN_CAP (60)', () => {
  assert.equal(computeTowerReward({ floor: 2, perfectCount: 0, shielded: false, shieldSaved: false }).tier, 'bronze');
  assert.equal(computeTowerReward({ floor: 3, perfectCount: 0, shielded: false, shieldSaved: false }).tier, 'silver');
  assert.equal(computeTowerReward({ floor: 6, perfectCount: 1, shielded: false, shieldSaved: false }).tier, 'gold');

  const master = computeTowerReward({ floor: 8, perfectCount: 2, shielded: true, shieldSaved: false });
  assert.equal(master.tier, 'master');
  assert.equal(master.baseCoins, 50);
  assert.equal(master.coins, 60);
  assert.equal(master.shieldBonus, 10);

  const ace = computeTowerReward({ floor: 8, perfectCount: 3, shielded: true, shieldSaved: false });
  assert.equal(ace.tier, 'ace');
  assert.equal(ace.baseCoins, 55);
  assert.equal(ace.coins, MINIGAME_COIN_CAP);
  assert.equal(ace.shieldBonus, 5);
  assert.equal(ace.consumedShield, false);
});
