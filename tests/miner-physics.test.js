import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARENA,
  FIXED_DT,
  HOOK_RADIUS,
  INPUT_DEBOUNCE_S,
  MAX_HARD_TIME,
  MINER_ENTITY_TYPES,
  ROPE_MAX_LEN,
  ROPE_MIN_LEN,
  ROUND_DURATION,
  SWING_MAX_ANGLE,
  computeMinerReward,
  createMinerSimulation,
  fastResolveMiner,
  generateMinerLayout,
  getLoadedRetractSpeed,
  launchHook,
  setPowerReel,
  stepMinerSimulation,
} from '../src/miner-physics.js';
import {
  CARNIVAL_BOOTH_TILES,
  MINIGAME_COIN_CAP,
  MINIGAME_TIERS,
} from '../src/minigames/booth-tiles.js';
import { createGame, resolveMinigame } from '../src/engine.js';
import { minerAdapter } from '../src/minigames/adapters/miner.js';

test('generateMinerLayout produces deterministic, non-overlapping entities across 3 strata', () => {
  const layoutA = generateMinerLayout(2026);
  const layoutB = generateMinerLayout(2026);
  assert.deepEqual(layoutA, layoutB);
  assert.equal(layoutA.length, 13);

  for (let seed = 1; seed <= 40; seed++) {
    const layout = generateMinerLayout(seed * 37);
    const strataSeen = new Set();
    for (let i = 0; i < layout.length; i++) {
      const a = layout[i];
      strataSeen.add(a.stratum);
      assert.ok(a.x >= ARENA.xMin + a.r && a.x <= ARENA.xMax - a.r, `x out of bounds for seed ${seed}`);
      assert.ok(a.y >= ARENA.yBottom + a.r && a.y < ARENA.pivotY, `y out of bounds for seed ${seed}`);

      const dx = a.x - ARENA.pivotX;
      const dy = ARENA.pivotY - a.y;
      const distFromPivot = Math.hypot(dx, dy);
      assert.ok(distFromPivot <= ROPE_MAX_LEN - a.r, `unreachable depth for seed ${seed}`);
      assert.ok(Math.abs(Math.atan2(dx, dy)) <= SWING_MAX_ANGLE, `unreachable angle for seed ${seed}`);

      for (let j = i + 1; j < layout.length; j++) {
        const b = layout[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        assert.ok(
          dist >= a.r + b.r + 0.35 - 1e-6,
          `overlap detected at seed ${seed}: ${a.id} & ${b.id} dist=${dist}`,
        );
      }
    }
    assert.deepEqual([...strataSeen].sort(), [0, 1, 2]);
  }
});

test('deterministic replay with identical seed and inputs produces identical state and reward', () => {
  const runScript = seed => {
    const sim = createMinerSimulation({ seed, shielded: false });
    const trace = [];
    for (let tick = 0; tick < 900 && !sim.finished; tick++) {
      if (tick === 12 || tick === 145 || tick === 320 || tick === 510) {
        launchHook(sim);
      }
      setPowerReel(sim, tick % 90 > 45);
      stepMinerSimulation(sim, FIXED_DT);
      if (tick % 120 === 0) {
        trace.push({ x: sim.hookX, y: sim.hookY, score: sim.score, state: sim.state });
      }
    }
    return {
      trace,
      score: sim.score,
      events: sim.events,
      reward: computeMinerReward(sim),
    };
  };

  const run1 = runScript(9001);
  const run2 = runScript(9001);
  assert.deepEqual(run1, run2);
});

test('launchHook enforces INPUT_DEBOUNCE_S and only fires while swinging', () => {
  const sim = createMinerSimulation({ seed: 77, shielded: false });
  assert.equal(sim.state, 'swinging');
  assert.equal(launchHook(sim), true);
  assert.equal(sim.state, 'extending');

  // Immediate double-tap fails because state is extending and within debounce
  assert.equal(launchHook(sim), false);

  // Even if state were swinging before INPUT_DEBOUNCE_S elapses, debounce blocks it
  sim.state = 'swinging';
  stepMinerSimulation(sim, INPUT_DEBOUNCE_S * 0.4);
  assert.equal(launchHook(sim), false);

  // Once past INPUT_DEBOUNCE_S, launch works again
  stepMinerSimulation(sim, INPUT_DEBOUNCE_S);
  assert.equal(launchHook(sim), true);
});

test('boundary miss triggers retract and returns cleanly to swinging', () => {
  const sim = createMinerSimulation({ seed: 1234, shielded: false });
  // Clear entities on the steep angle line so hook reaches boundary cleanly
  sim.entities = [];
  sim.angle = SWING_MAX_ANGLE;
  sim.state = 'swinging';
  assert.equal(launchHook(sim), true);

  let sawMiss = false;
  let returnedToSwing = false;
  for (let i = 0; i < 300; i++) {
    const evs = stepMinerSimulation(sim, FIXED_DT);
    if (evs.some(e => e.type === 'miss')) sawMiss = true;
    if (sawMiss && sim.state === 'swinging') {
      returnedToSwing = true;
      break;
    }
  }
  assert.equal(sawMiss, true);
  assert.equal(returnedToSwing, true);
  assert.equal(sim.ropeLen, ROPE_MIN_LEN);
  assert.equal(sim.score, 0);
});

test('shielded reduces obstacle weight and speeds up retraction, marking consumedShield', () => {
  const makeObstacleRun = shielded => {
    const sim = createMinerSimulation({ seed: 55, shielded });
    const stone = {
      id: 'test-stone',
      ...MINER_ENTITY_TYPES['stone-weight'],
      stratum: 1,
      x: 0,
      y: -1.5,
      tilt: 0,
      collected: false,
      delivered: false,
    };
    sim.entities = [stone];
    sim.angle = 0;
    assert.equal(launchHook(sim), true);

    for (let i = 0; i < 600 && sim.collectedCount === 0; i++) {
      stepMinerSimulation(sim, FIXED_DT);
    }
    return sim;
  };

  const plain = makeObstacleRun(false);
  const shielded = makeObstacleRun(true);

  assert.equal(plain.collectedCount, 1);
  assert.equal(shielded.collectedCount, 1);
  assert.ok(
    shielded.elapsed < plain.elapsed,
    `Expected shielded (${shielded.elapsed}s) to retract faster than plain (${plain.elapsed}s)`,
  );
  assert.equal(plain.shieldTriggered, false);
  assert.equal(shielded.shieldTriggered, true);
  assert.equal(computeMinerReward(plain).consumedShield, false);
  assert.equal(computeMinerReward(shielded).consumedShield, true);

  // Direct retract speed comparison with grabbed obstacle
  plain.grabbed = { ...MINER_ENTITY_TYPES['stone-weight'] };
  shielded.grabbed = { ...MINER_ENTITY_TYPES['stone-weight'] };
  assert.ok(getLoadedRetractSpeed(shielded) > getLoadedRetractSpeed(plain) * 1.4);
});

test('early clear finishes immediately when all non-obstacle valuables are collected', () => {
  const sim = createMinerSimulation({ seed: 88, shielded: false });
  sim.entities = [
    {
      id: 'only-coin',
      ...MINER_ENTITY_TYPES['star-coin'],
      stratum: 0,
      x: 0,
      y: 1.5,
      tilt: 0,
      collected: false,
      delivered: false,
    },
    {
      id: 'leftover-stone',
      ...MINER_ENTITY_TYPES['stone-weight'],
      stratum: 2,
      x: 3.2,
      y: -3.5,
      tilt: 0,
      collected: false,
      delivered: false,
    },
  ];
  sim.angle = 0;
  launchHook(sim);
  for (let i = 0; i < 300 && !sim.finished; i++) {
    stepMinerSimulation(sim, FIXED_DT);
  }
  assert.equal(sim.finished, true);
  assert.equal(sim.finishReason, 'cleared');
  assert.equal(sim.score, 14);
  assert.ok(sim.elapsed < ROUND_DURATION);
});

test('computeMinerReward matches MINIGAME_TIERS, MINIGAME_COIN_CAP, and engine resolveMinigame', () => {
  // Zero-score sympathy reward
  const zeroPlain = createMinerSimulation({ seed: 1, shielded: false });
  const rZeroPlain = computeMinerReward(zeroPlain);
  assert.equal(rZeroPlain.tier, 'bronze');
  assert.equal(rZeroPlain.coins, 15);
  assert.equal(rZeroPlain.grantItem, false);

  const zeroShield = createMinerSimulation({ seed: 1, shielded: true });
  const rZeroShield = computeMinerReward(zeroShield);
  assert.equal(rZeroShield.tier, 'bronze');
  assert.equal(rZeroShield.coins, 25);
  assert.equal(rZeroShield.shieldBonus, 10);

  // Mystery box < 60 -> gift track (20 + item, 30 w/ shield)
  const giftSim = createMinerSimulation({ seed: 1, shielded: true });
  giftSim.score = 46;
  giftSim.caughtMysteryBox = true;
  const rGift = computeMinerReward(giftSim);
  assert.equal(rGift.tier, 'gift');
  assert.equal(rGift.grantItem, true);
  assert.equal(rGift.coins, MINIGAME_TIERS.gift + 10);

  // High score >= 60 overrides mystery box to gold/master coins without grantItem so UI matches engine 100%
  const goldSim = createMinerSimulation({ seed: 1, shielded: true });
  goldSim.score = 68;
  goldSim.caughtMysteryBox = true;
  const rGold = computeMinerReward(goldSim);
  assert.equal(rGold.tier, 'gold');
  assert.equal(rGold.grantItem, false);
  assert.equal(rGold.coins, MINIGAME_TIERS.gold + 10);

  const masterSim = createMinerSimulation({ seed: 1, shielded: true });
  masterSim.score = 92;
  const rMaster = computeMinerReward(masterSim);
  assert.equal(rMaster.tier, 'master');
  assert.equal(rMaster.coins, MINIGAME_COIN_CAP);
  assert.equal(rMaster.shieldBonus, 10);

  // Verify exact parity with engine.js resolveMinigame
  for (const sample of [rZeroPlain, rZeroShield, rGift, rGold, rMaster]) {
    const g = createGame(2);
    g.players[0].effects.shield = sample.shielded;
    g.phase = 'event';
    g.queue.push({
      kind: 'minigame',
      gameId: 'b05',
      zone: 'entrance',
      id: 'mg-b05-check',
      tileIndex: CARNIVAL_BOOTH_TILES[0],
    });
    const engineRes = resolveMinigame(g, sample);
    assert.equal(engineRes.coins, sample.coins);
    assert.equal(engineRes.tier, sample.tier);
    assert.equal(engineRes.grantItem, sample.grantItem);
    assert.equal(engineRes.shieldBonus, sample.shieldBonus);
  }
});

test('fastResolveMiner converges cleanly within MAX_HARD_TIME and respects coin cap', () => {
  for (let seed = 10; seed <= 100; seed += 15) {
    const sim = createMinerSimulation({ seed, shielded: seed % 2 === 0 });
    const res = fastResolveMiner(sim);
    assert.equal(sim.finished, true);
    assert.ok(sim.elapsed <= MAX_HARD_TIME + FIXED_DT, `elapsed ${sim.elapsed} exceeded MAX_HARD_TIME`);
    assert.ok(res.coins >= MINIGAME_TIERS.bronze && res.coins <= MINIGAME_COIN_CAP);
    assert.ok(sim.score >= 35, `expected auto-aim fastResolveMiner to score treasures (got ${sim.score})`);
  }
});

test('minerAdapter metadata matches B05 host contract and avoids forbidden motifs', () => {
  assert.equal(minerAdapter.id, 'b05');
  assert.equal(minerAdapter.code, 'B05');
  assert.equal(minerAdapter.title, 'B05｜黃金尋寶');
  assert.equal(typeof minerAdapter.mount, 'function');
  assert.ok(minerAdapter.legendHtml.includes('校徽'));
  assert.equal(/banana|香蕉|tropical|熱帶/i.test(minerAdapter.legendHtml + minerAdapter.controlsHint), false);
});
