import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARENA_BOTTOM_Y,
  ARENA_HALF_W,
  BALL_R,
  BASE_BALL_SPEED,
  BLITZ_DURATION,
  FIXED_DT,
  MAX_BALL_LIVES,
  MAX_BALL_SPEED,
  MIN_SIN_ANGLE,
  PADDLE_HALF_H,
  PADDLE_HALF_W,
  PADDLE_Y,
  SHIELD_BARRIER_Y,
  SLIME_COMBO_DURATION,
  SUBSTEPS,
  UFO_COOLDOWN,
  UFO_H,
  UFO_W,
  UFO_Y,
  computeBrickReward,
  createBrickSimulation,
  fastResolveBrick,
  launchBrickBall,
  normalizeBallVelocity,
  setPaddleTarget,
  stepBrickSimulation,
} from '../src/brick-physics.js';
import { MINIGAME_COIN_CAP, MINIGAME_TIERS } from '../src/minigames/booth-tiles.js';
import { brickAdapter } from '../src/minigames/adapters/brick.js';

test('brick layout has 24 bricks (16 neon 1HP + 8 slime 2HP) inside y in [1.8, 4.4] and cruising UFO', () => {
  const sim = createBrickSimulation({ seed: 101, shielded: false });
  assert.equal(sim.bricks.length, 24);
  const neon = sim.bricks.filter(b => b.kind === 'neon');
  const slime = sim.bricks.filter(b => b.kind === 'slime');
  assert.equal(neon.length, 16);
  assert.equal(slime.length, 8);
  for (const b of neon) {
    assert.equal(b.hp, 1);
    assert.ok(b.y - b.h / 2 >= 1.8 - 1e-9 && b.y + b.h / 2 <= 4.4 + 1e-9);
  }
  for (const b of slime) {
    assert.equal(b.hp, 2);
    assert.ok(b.y - b.h / 2 >= 1.8 - 1e-9 && b.y + b.h / 2 <= 4.4 + 1e-9);
  }
  assert.equal(sim.ufo.y, UFO_Y);
  assert.equal(sim.ufo.w, UFO_W);
  assert.equal(sim.ufo.h, UFO_H);
  assert.equal(sim.ufo.hp, 2);
  assert.equal(sim.ballsLeft, MAX_BALL_LIVES);
  assert.equal(brickAdapter.id, 'b21');
  assert.equal(brickAdapter.title, 'B21｜Zorblitz 外星打磚塊');
});

test('normalizeBallVelocity and hundreds of bounces preserve MIN_SIN_ANGLE anti-stall invariant', () => {
  const shallow = normalizeBallVelocity({ vx: 10, vy: 0 }, BASE_BALL_SPEED);
  assert.ok(Math.abs(shallow.vy) >= BASE_BALL_SPEED * MIN_SIN_ANGLE - 1e-9);
  assert.ok(Math.abs(Math.hypot(shallow.vx, shallow.vy) - BASE_BALL_SPEED) < 1e-9);

  const zero = normalizeBallVelocity({ vx: 0, vy: 0 }, MAX_BALL_SPEED);
  assert.ok(Math.abs(zero.vy) >= MAX_BALL_SPEED * MIN_SIN_ANGLE - 1e-9);

  const sim = createBrickSimulation({ seed: 777, shielded: true });
  launchBrickBall(sim);
  // Force near-horizontal velocity to stress-test correction
  sim.ball.vx = BASE_BALL_SPEED;
  sim.ball.vy = 0.001;

  let bounceCount = 0;
  for (let step = 0; step < 3000 && !sim.finished; step++) {
    setPaddleTarget(sim, sim.ball.x);
    const events = stepBrickSimulation(sim, FIXED_DT);
    for (const ev of events) {
      if (ev.type === 'wall' || ev.type === 'paddle' || ev.type === 'brick_hit' || ev.type === 'brick_break' || ev.type === 'ufo_hit') {
        bounceCount++;
      }
    }
    if (!sim.ballAttached && !sim.finished) {
      const speed = Math.hypot(sim.ball.vx, sim.ball.vy);
      assert.ok(speed >= BASE_BALL_SPEED - 1e-6 && speed <= MAX_BALL_SPEED + 1e-6);
      assert.ok(
        Math.abs(sim.ball.vy) >= speed * MIN_SIN_ANGLE - 1e-9,
        `Ball stalled horizontally: vx=${sim.ball.vx}, vy=${sim.ball.vy}`,
      );
    }
    if (sim.ballAttached && !sim.finished) {
      launchBrickBall(sim);
    }
  }
  assert.ok(bounceCount >= 20, `Expected many bounces, got ${bounceCount}`);
});

test('paddle target clamps inside arena and paddle bounce forces vy > 0 and y clamp', () => {
  const sim = createBrickSimulation({ seed: 303, shielded: false });
  const maxPaddleX = ARENA_HALF_W - PADDLE_HALF_W;
  assert.equal(setPaddleTarget(sim, 999), maxPaddleX);
  assert.equal(setPaddleTarget(sim, -999), -maxPaddleX);

  setPaddleTarget(sim, 0);
  for (let i = 0; i < 60; i++) stepBrickSimulation(sim, FIXED_DT);
  assert.ok(sim.paddle.x >= -maxPaddleX - 1e-9 && sim.paddle.x <= maxPaddleX + 1e-9);

  launchBrickBall(sim);
  // Position ball descending directly into top of paddle
  sim.ball.x = sim.paddle.x + 0.35;
  sim.ball.y = PADDLE_Y + PADDLE_HALF_H + BALL_R - 0.05;
  sim.ball.vx = 1.2;
  sim.ball.vy = -8.5;

  const events = stepBrickSimulation(sim, FIXED_DT);
  assert.ok(events.some(e => e.type === 'paddle'));
  assert.ok(sim.ball.vy > 0, 'Paddle bounce must force vy > 0');
  assert.ok(
    sim.ball.y >= PADDLE_Y + PADDLE_HALF_H + BALL_R + 0.01 - 1e-6,
    `Ball y=${sim.ball.y} must be clamped above paddle surface`,
  );
});

test('single-brick-per-substep bounce prevents double-hit corner tunneling', () => {
  const sim = createBrickSimulation({ seed: 42, shielded: false });
  launchBrickBall(sim);
  // Pick two horizontally adjacent bricks in the bottom row (row 0)
  const b0 = sim.bricks[0];
  const b1 = sim.bricks[1];
  const seamX = (b0.x + b1.x) / 2;
  // Place ball overlapping BOTH b0 and b1 slightly if gap were closed, or place right at seam edge
  b1.x = b0.x + b0.w; // Make them flush so ball at seam overlaps both AABBs simultaneously
  sim.ball.x = b0.x + b0.w / 2;
  sim.ball.y = b0.y - b0.h / 2 - BALL_R * 0.4;
  sim.ball.vx = 0;
  sim.ball.vy = BASE_BALL_SPEED;

  // Step a single FIXED_DT (which runs SUBSTEPS = 2 substeps);
  // on substep 1 only 1 brick should be hit and ball bounces away downward, so total brick hits <= 1.
  const events = stepBrickSimulation(sim, FIXED_DT);
  const brickHits = events.filter(e => e.type === 'brick_hit' || e.type === 'brick_break');
  assert.equal(brickHits.length, 1, `Expected 1 brick hit per substep bounce, got ${brickHits.length}`);
  assert.ok(sim.ball.vy < 0, 'Ball should reflect cleanly downward without double inversion');
});

test('bubble bottom barrier saves once when shielded, then subsequent misses lose lives and respawn', () => {
  const sim = createBrickSimulation({ seed: 55, shielded: true });
  assert.equal(sim.shieldBarrierActive, true);
  assert.equal(sim.shieldSaved, false);
  launchBrickBall(sim);

  // Move paddle out of the way and send ball straight down onto bubble barrier
  setPaddleTarget(sim, -3.38);
  for (let i = 0; i < 60; i++) stepBrickSimulation(sim, FIXED_DT);
  sim.ball.x = 2.5;
  sim.ball.y = SHIELD_BARRIER_Y + BALL_R - 0.01;
  sim.ball.vx = 1.0;
  sim.ball.vy = -8.6;

  const ev1 = stepBrickSimulation(sim, FIXED_DT);
  assert.ok(ev1.some(e => e.type === 'shield_barrier'));
  assert.equal(sim.shieldBarrierActive, false);
  assert.equal(sim.shieldSaved, true);
  assert.equal(sim.ballsLeft, MAX_BALL_LIVES);
  assert.ok(sim.ball.vy > 0, 'Bubble barrier must bounce ball upward');

  // Now shield is consumed: dropping past bottom loses 1 ball and respawns on paddle
  sim.ball.x = 2.5;
  sim.ball.y = ARENA_BOTTOM_Y + BALL_R - 0.01;
  sim.ball.vx = 0.5;
  sim.ball.vy = -8.6;
  const ev2 = stepBrickSimulation(sim, FIXED_DT);
  assert.ok(ev2.some(e => e.type === 'ball_lost'));
  assert.ok(ev2.some(e => e.type === 'ball_respawn'));
  assert.equal(sim.ballsLeft, 1);
  assert.equal(sim.ballAttached, true);
  assert.equal(sim.finished, false);

  // Final ball lost terminates cleanly
  launchBrickBall(sim);
  sim.ball.x = 2.5;
  sim.ball.y = ARENA_BOTTOM_Y + BALL_R - 0.01;
  sim.ball.vx = 0.5;
  sim.ball.vy = -8.6;
  const ev3 = stepBrickSimulation(sim, FIXED_DT);
  assert.ok(ev3.some(e => e.type === 'ball_lost'));
  assert.equal(sim.ballsLeft, 0);
  assert.equal(sim.finished, true);
  assert.equal(sim.finishReason, 'out_of_balls');
});

test('slime brick sets 3.0s combo timer and UFO supports up to 2 hits with 1.5s cooldown', () => {
  const sim = createBrickSimulation({ seed: 88, shielded: false });
  launchBrickBall(sim);
  const slime = sim.bricks.find(b => b.kind === 'slime');
  sim.ball.x = slime.x;
  sim.ball.y = slime.y - slime.h / 2 - BALL_R + 0.02;
  sim.ball.vx = 0;
  sim.ball.vy = BASE_BALL_SPEED;

  const evSlime = stepBrickSimulation(sim, FIXED_DT);
  assert.ok(evSlime.some(e => e.type === 'brick_hit' && e.kind === 'slime'));
  assert.equal(slime.hp, 1);
  assert.ok(sim.slimeComboTimer > SLIME_COMBO_DURATION - FIXED_DT * 2);

  // Hit UFO once
  sim.ball.x = sim.ufo.x;
  sim.ball.y = sim.ufo.y - sim.ufo.h / 2 - BALL_R + 0.02;
  sim.ball.vx = 0;
  sim.ball.vy = BASE_BALL_SPEED;
  const evUfo1 = stepBrickSimulation(sim, FIXED_DT);
  assert.ok(evUfo1.some(e => e.type === 'ufo_hit'));
  assert.equal(sim.ufoHits, 1);
  assert.ok(sim.ufo.cooldown > UFO_COOLDOWN - FIXED_DT * 2);

  // Immediate second overlap during cooldown must NOT damage UFO
  sim.ball.x = sim.ufo.x;
  sim.ball.y = sim.ufo.y - sim.ufo.h / 2 - BALL_R + 0.02;
  sim.ball.vx = 0;
  sim.ball.vy = BASE_BALL_SPEED;
  const evUfoCooldown = stepBrickSimulation(sim, FIXED_DT);
  assert.equal(evUfoCooldown.some(e => e.type === 'ufo_hit'), false);
  assert.equal(sim.ufoHits, 1);
});

test('BLITZ_DURATION terminates cleanly at 20.0s and replay is deterministic', () => {
  const simA = createBrickSimulation({ seed: 2026, shielded: true });
  const simB = createBrickSimulation({ seed: 2026, shielded: true });
  const resA = fastResolveBrick(simA);
  const resB = fastResolveBrick(simB);
  assert.deepEqual(resA, resB);
  assert.equal(simA.finished, true);
  assert.ok(simA.elapsed <= BLITZ_DURATION);

  // Explicit 20.0s timer termination check (without losing balls or clearing all bricks)
  const simTimer = createBrickSimulation({ seed: 99, shielded: false });
  // Keep ball attached on paddle for 20.0s
  for (let i = 0; i < Math.round(BLITZ_DURATION / FIXED_DT); i++) {
    stepBrickSimulation(simTimer, FIXED_DT);
  }
  assert.equal(simTimer.finished, true);
  assert.equal(simTimer.finishReason, 'time_up');
  assert.equal(simTimer.elapsed, BLITZ_DURATION);
});

test('computeBrickReward matches MINIGAME_TIERS, adds +3 per UFO hit, and clamps to MINIGAME_COIN_CAP (60)', () => {
  const cases = [
    { clearedBricks: 0, ufoHits: 0, shielded: false, shieldSaved: false, tier: 'bronze', coins: MINIGAME_TIERS.bronze },
    { clearedBricks: 5, ufoHits: 0, shielded: true, shieldSaved: false, tier: 'bronze', coins: MINIGAME_TIERS.bronze + 10 },
    { clearedBricks: 3, ufoHits: 1, shielded: false, shieldSaved: false, tier: 'silver', coins: MINIGAME_TIERS.silver }, // 3 + 3 = 6
    { clearedBricks: 12, ufoHits: 0, shielded: false, shieldSaved: false, tier: 'gold', coins: MINIGAME_TIERS.gold },
    { clearedBricks: 15, ufoHits: 1, shielded: true, shieldSaved: true, tier: 'master', coins: MINIGAME_TIERS.master + 10 }, // 15 + 3 = 18
    { clearedBricks: 24, ufoHits: 2, shielded: true, shieldSaved: true, tier: 'ace', coins: MINIGAME_COIN_CAP }, // 55 + 10 -> 60
  ];

  for (const c of cases) {
    const r = computeBrickReward(c);
    assert.equal(r.tier, c.tier);
    assert.equal(r.coins, c.coins);
    assert.ok(r.coins <= MINIGAME_COIN_CAP);
    assert.equal(r.consumedShield, c.shieldSaved);
  }
});
