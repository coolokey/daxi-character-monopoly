import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BALL_R,
  BARREL_BUMPERS,
  CHEST_POCKETS,
  FIXED_DT,
  MAX_SHOTS,
  RACK_CENTER_Y,
  TABLE_HALF_H,
  TABLE_HALF_W,
  computePoolReward,
  createPoolSimulation,
  fastResolvePool,
  findSafeCueSpot,
  shootCueBall,
  stepPoolSimulation,
} from '../src/pool-physics.js';
import { MINIGAME_COIN_CAP, MINIGAME_TIERS } from '../src/minigames/booth-tiles.js';

test('initial rack has 7 target balls around y=2.15 with zero overlap and 1 black star ball', () => {
  const sim = createPoolSimulation({ seed: 101, shielded: false });
  assert.equal(sim.balls.length, 7);
  assert.equal(sim.cue.x, 0);
  assert.equal(sim.cue.y, -2.85);
  assert.equal(sim.shotsLeft, MAX_SHOTS);
  assert.equal(sim.phase, 'aiming');

  const blackStars = sim.balls.filter(b => b.isBlackStar);
  const colorBalls = sim.balls.filter(b => !b.isBlackStar);
  assert.equal(blackStars.length, 1);
  assert.equal(colorBalls.length, 6);
  assert.equal(blackStars[0].points, 2);
  assert.equal(blackStars[0].y, RACK_CENTER_Y);
  for (const cb of colorBalls) {
    assert.equal(cb.points, 1);
  }

  const avgY = sim.balls.reduce((sum, b) => sum + b.y, 0) / sim.balls.length;
  assert.ok(Math.abs(avgY - RACK_CENTER_Y) < 1e-6);

  const allBalls = [sim.cue, ...sim.balls];
  const minRequired = BALL_R * 2 + 0.015 - 1e-9;
  for (let i = 0; i < allBalls.length; i++) {
    for (let j = i + 1; j < allBalls.length; j++) {
      const d = Math.hypot(allBalls[i].x - allBalls[j].x, allBalls[i].y - allBalls[j].y);
      assert.ok(d >= minRequired, `Expected spacing >= ${minRequired}, got ${d} between ${allBalls[i].id} and ${allBalls[j].id}`);
    }
  }
});

test('high-speed break keeps all active balls strictly bounded and prevents tunneling', () => {
  const sim = createPoolSimulation({ seed: 2026, shielded: false });
  const shotOk = shootCueBall(sim, Math.PI / 2, 1.0);
  assert.equal(shotOk, true);
  assert.equal(sim.phase, 'rolling');

  let hitOccurred = false;
  for (let step = 0; step < 600 && sim.phase === 'rolling'; step++) {
    const evs = stepPoolSimulation(sim, FIXED_DT);
    if (evs.some(e => e.type === 'ball_hit')) hitOccurred = true;

    const active = [sim.cue, ...sim.balls].filter(b => !b.pocketed);
    for (const b of active) {
      assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y), 'Ball position must remain finite');
      assert.ok(Number.isFinite(b.vx) && Number.isFinite(b.vy), 'Ball velocity must remain finite');
      assert.ok(
        Math.abs(b.x) <= TABLE_HALF_W - BALL_R + 1e-6,
        `Ball ${b.id} escaped X bounds: ${b.x}`,
      );
      assert.ok(
        Math.abs(b.y) <= TABLE_HALF_H - BALL_R + 1e-6,
        `Ball ${b.id} escaped Y bounds: ${b.y}`,
      );
    }

    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const d = Math.hypot(active[i].x - active[j].x, active[i].y - active[j].y);
        assert.ok(d >= BALL_R * 2 - 1e-4, `Ball overlap detected: ${d}`);
      }
    }
  }

  assert.equal(hitOccurred, true, 'High-speed break should collide with rack without tunneling through');
  assert.notEqual(sim.phase, 'rolling', 'Break shot should settle cleanly without stalling');
});

test('findSafeCueSpot restores scratched cue ball without overlapping remaining balls or obstacles', () => {
  const sim = createPoolSimulation({ seed: 77, shielded: false });
  // Occupy default cue spot and immediate neighborhood with target balls
  sim.balls[0].x = 0;
  sim.balls[0].y = -2.85;
  sim.balls[1].x = -0.5;
  sim.balls[1].y = -2.85;
  sim.balls[2].x = 0.5;
  sim.balls[2].y = -2.85;
  sim.cue.pocketed = true;
  sim.cue.x = -2.62;
  sim.cue.y = -4.42;

  const spot = findSafeCueSpot(sim);
  assert.equal(sim.cue.pocketed, false);
  assert.equal(sim.cue.vx, 0);
  assert.equal(sim.cue.vy, 0);
  assert.ok(Math.abs(spot.x) <= TABLE_HALF_W - BALL_R);
  assert.ok(Math.abs(spot.y) <= TABLE_HALF_H - BALL_R);

  for (const ball of sim.balls) {
    if (ball.pocketed) continue;
    const d = Math.hypot(sim.cue.x - ball.x, sim.cue.y - ball.y);
    assert.ok(d >= BALL_R * 2, `Cue spot overlaps ball ${ball.id} (dist=${d})`);
  }
  for (const bumper of BARREL_BUMPERS) {
    const d = Math.hypot(sim.cue.x - bumper.x, sim.cue.y - bumper.y);
    assert.ok(d >= bumper.r + BALL_R, `Cue spot overlaps bumper ${bumper.id}`);
  }
  for (const pocket of CHEST_POCKETS) {
    const d = Math.hypot(sim.cue.x - pocket.x, sim.cue.y - pocket.y);
    assert.ok(d > pocket.r + BALL_R, `Cue spot inside pocket ${pocket.id}`);
  }
});

test('shield rescues one scratch, sets consumedShield & shieldSaved, and grants +1 bonus shot', () => {
  const sim = createPoolSimulation({ seed: 9, shielded: true });
  assert.equal(sim.shieldScratchAvailable, true);
  assert.equal(sim.shotsLeft, 3);

  // Aim directly into bottom-left chest pocket (-2.62, -4.42) from (0, -2.85)
  const scratchAngle = Math.atan2(-4.42 - sim.cue.y, -2.62 - sim.cue.x);
  assert.equal(shootCueBall(sim, scratchAngle, 0.8), true);
  assert.equal(sim.shotsLeft, 2);

  while (sim.phase === 'rolling') {
    stepPoolSimulation(sim, FIXED_DT);
  }

  assert.equal(sim.scratches, 1);
  assert.equal(sim.shieldSaved, true);
  assert.equal(sim.consumedShield, true);
  assert.equal(sim.shieldScratchAvailable, false);
  assert.equal(sim.shotsLeft, 3, 'Shield rescue should grant +1 bonus shot');
  assert.equal(sim.cue.pocketed, false);
  assert.equal(sim.phase, 'aiming');

  // Second scratch must NOT rescue again
  const scratchAngle2 = Math.atan2(-4.42 - sim.cue.y, 2.62 - sim.cue.x);
  assert.equal(shootCueBall(sim, scratchAngle2, 0.8), true);
  while (sim.phase === 'rolling') {
    stepPoolSimulation(sim, FIXED_DT);
  }
  assert.equal(sim.scratches, 2);
  assert.equal(sim.shotsLeft, 2);
});

test('fastResolvePool converges cleanly from aiming or mid-roll states', () => {
  for (const seed of [1, 17, 42, 999]) {
    const sim = createPoolSimulation({ seed, shielded: seed % 2 === 1 });
    const reward = fastResolvePool(sim);
    assert.equal(sim.finished, true);
    assert.equal(sim.phase, 'finished');
    assert.ok(Number.isFinite(sim.score));
    assert.ok(reward.coins >= MINIGAME_TIERS.bronze && reward.coins <= MINIGAME_COIN_CAP);
  }

  const midRoll = createPoolSimulation({ seed: 55, shielded: false });
  shootCueBall(midRoll, Math.PI / 2 + 0.04, 0.9);
  stepPoolSimulation(midRoll, 0.25);
  const rewardMid = fastResolvePool(midRoll);
  assert.equal(midRoll.finished, true);
  assert.ok(rewardMid.coins >= MINIGAME_TIERS.bronze && rewardMid.coins <= MINIGAME_COIN_CAP);
});

test('deterministic replay yields identical state, score, and rewards', () => {
  const runSequence = () => {
    const sim = createPoolSimulation({ seed: 1234, shielded: true });
    const shots = [
      [Math.PI / 2 + 0.03, 0.95],
      [Math.PI / 2 - 0.25, 0.72],
      [Math.PI / 2 + 0.18, 0.65],
    ];
    for (const [ang, pwr] of shots) {
      if (sim.finished || sim.phase !== 'aiming') break;
      shootCueBall(sim, ang, pwr);
      while (sim.phase === 'rolling') {
        stepPoolSimulation(sim, FIXED_DT);
      }
    }
    return {
      score: sim.score,
      pottedCount: sim.pottedCount,
      blackStarPotted: sim.blackStarPotted,
      doubleShot: sim.doubleShot,
      cue: { x: sim.cue.x, y: sim.cue.y },
      balls: sim.balls.map(b => ({ x: b.x, y: b.y, pocketed: b.pocketed })),
      reward: computePoolReward(sim),
    };
  };

  const a = runSequence();
  const b = runSequence();
  assert.deepEqual(a, b);
});

test('computePoolReward aligns with MINIGAME_TIERS and enforces <= 60 coin cap', () => {
  const cases = [
    { score: 0, shielded: false, tier: 'bronze', coins: 15, bonus: 0 },
    { score: 1, shielded: false, tier: 'silver', coins: 25, bonus: 0 },
    { score: 2, shielded: true, tier: 'silver', coins: 35, bonus: 10 },
    { score: 4, shielded: false, tier: 'gold', coins: 35, bonus: 0 },
    { score: 5, shielded: true, tier: 'master', coins: 60, bonus: 10 },
    { score: 7, shielded: false, tier: 'ace', coins: 55, bonus: 0 },
    { score: 8, shielded: true, tier: 'ace', coins: 60, bonus: 5 },
  ];

  for (const c of cases) {
    const sim = createPoolSimulation({ seed: 1, shielded: c.shielded });
    sim.score = c.score;
    const res = computePoolReward(sim);
    assert.equal(res.tier, c.tier);
    assert.equal(res.coins, c.coins);
    assert.equal(res.shieldBonus, c.bonus);
    assert.ok(res.coins <= MINIGAME_COIN_CAP);
  }
});
