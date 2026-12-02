import {
  MINIGAME_COIN_CAP,
  MINIGAME_SHIELD_BONUS,
  MINIGAME_TIERS,
} from './minigames/booth-tiles.js';

export const FIXED_DT = 1 / 60;
export const SUBSTEPS = 2;
export const ARENA_HALF_W = 4.5;
export const ARENA_TOP_Y = 6.2;
export const ARENA_BOTTOM_Y = -6.2;
export const PADDLE_Y = -5.05;
export const PADDLE_HALF_W = 1.12;
export const PADDLE_HALF_H = 0.22;
export const PADDLE_MAX_SPEED = 14.5;
export const BALL_R = 0.22;
export const BASE_BALL_SPEED = 8.6;
export const MAX_BALL_SPEED = 10.8;
export const BLITZ_DURATION = 20.0;
export const MAX_BALL_LIVES = 2;
export const MIN_SIN_ANGLE = 0.25;

export const SHIELD_BARRIER_Y = -5.78;
export const SLIME_COMBO_DURATION = 3.0;
export const UFO_Y = 5.35;
export const UFO_W = 1.2;
export const UFO_H = 0.48;
export const UFO_MAX_HITS = 2;
export const UFO_COOLDOWN = 1.5;

const BRICK_ROWS = 4;
const BRICK_COLS = 6;
const BRICK_W = 1.18;
const BRICK_H = 0.48;
const BRICK_X_STEP = 1.32;
const BRICK_Y_BASE = 2.04;
const BRICK_Y_STEP = 0.7;

const NEON_PALETTES = ['cyan', 'coral', 'mint', 'lavender', 'gold'];

function seededPrng(seed) {
  let state = (Number(seed) || 1) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clampPaddleX(x) {
  const minX = -ARENA_HALF_W + PADDLE_HALF_W;
  const maxX = ARENA_HALF_W - PADDLE_HALF_W;
  const num = Number(x);
  if (!Number.isFinite(num)) return 0;
  return Math.max(minX, Math.min(maxX, num));
}

export function normalizeBallVelocity(ball, targetSpeed = BASE_BALL_SPEED) {
  const speed = Math.max(1e-4, Number(targetSpeed) || BASE_BALL_SPEED);
  let vx = Number(ball.vx) || 0;
  let vy = Number(ball.vy) || 0;
  const mag = Math.hypot(vx, vy);
  if (mag < 1e-8) {
    vx = 0.35 * speed;
    vy = Math.sqrt(Math.max(0, speed * speed - vx * vx));
  } else {
    vx = (vx / mag) * speed;
    vy = (vy / mag) * speed;
  }
  const minVy = speed * MIN_SIN_ANGLE;
  if (Math.abs(vy) < minVy) {
    const signY = vy < 0 ? -1 : 1;
    const signX = vx < 0 ? -1 : 1;
    vy = signY * minVy;
    vx = signX * Math.sqrt(Math.max(0, speed * speed - vy * vy));
  }
  ball.vx = vx;
  ball.vy = vy;
  return ball;
}

function getTargetBallSpeed(sim) {
  const ratio = Math.min(1, (sim.clearedBricks || 0) / 24);
  const comboBoost = sim.slimeComboTimer > 0 ? 0.65 : 0;
  return Math.min(MAX_BALL_SPEED, BASE_BALL_SPEED + ratio * 1.45 + comboBoost);
}

function createBricksLayout() {
  const bricks = [];
  let id = 0;
  for (let row = 0; row < BRICK_ROWS; row++) {
    for (let col = 0; col < BRICK_COLS; col++) {
      const isSlime = (row + col) % 3 === 1;
      const x = (col - (BRICK_COLS - 1) / 2) * BRICK_X_STEP;
      const y = BRICK_Y_BASE + row * BRICK_Y_STEP;
      bricks.push({
        id: `brick-${id++}`,
        row,
        col,
        x,
        y,
        w: BRICK_W,
        h: BRICK_H,
        kind: isSlime ? 'slime' : 'neon',
        colorKey: isSlime ? 'slime' : NEON_PALETTES[(row * 2 + col) % NEON_PALETTES.length],
        hp: isSlime ? 2 : 1,
        maxHp: isSlime ? 2 : 1,
        alive: true,
      });
    }
  }
  return bricks;
}

function testCircleAABB(ball, cxBox, cyBox, hw, hh) {
  const minX = cxBox - hw;
  const maxX = cxBox + hw;
  const minY = cyBox - hh;
  const maxY = cyBox + hh;
  const closestX = Math.max(minX, Math.min(maxX, ball.x));
  const closestY = Math.max(minY, Math.min(maxY, ball.y));
  const dx = ball.x - closestX;
  const dy = ball.y - closestY;
  const dist2 = dx * dx + dy * dy;
  if (dist2 >= BALL_R * BALL_R) return null;
  return { minX, maxX, minY, maxY, dx, dy, dist2 };
}

function resolveCircleAABB(ball, hit) {
  let nx;
  let ny;
  if (hit.dist2 < 1e-10) {
    const leftPen = ball.x - hit.minX;
    const rightPen = hit.maxX - ball.x;
    const bottomPen = ball.y - hit.minY;
    const topPen = hit.maxY - ball.y;
    const minPen = Math.min(leftPen, rightPen, bottomPen, topPen);
    if (minPen === leftPen) {
      nx = -1;
      ny = 0;
      ball.x = hit.minX - BALL_R;
    } else if (minPen === rightPen) {
      nx = 1;
      ny = 0;
      ball.x = hit.maxX + BALL_R;
    } else if (minPen === bottomPen) {
      nx = 0;
      ny = -1;
      ball.y = hit.minY - BALL_R;
    } else {
      nx = 0;
      ny = 1;
      ball.y = hit.maxY + BALL_R;
    }
  } else {
    const dist = Math.sqrt(hit.dist2);
    nx = hit.dx / dist;
    ny = hit.dy / dist;
    const overlap = BALL_R - dist;
    ball.x += nx * overlap;
    ball.y += ny * overlap;
  }
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    ball.vx -= 2 * vn * nx;
    ball.vy -= 2 * vn * ny;
  }
}

export function createBrickSimulation({ seed = 2026, shielded = false } = {}) {
  const rnd = seededPrng(seed);
  const bricks = createBricksLayout();
  const initialBallY = PADDLE_Y + PADDLE_HALF_H + BALL_R + 0.01;
  return {
    seed: Number(seed) || 2026,
    shielded: Boolean(shielded),
    shieldBarrierActive: Boolean(shielded),
    shieldSaved: false,
    tickCount: 0,
    elapsed: 0,
    accumulator: 0,
    finished: false,
    finishReason: null,
    ballsLeft: MAX_BALL_LIVES,
    ballAttached: true,
    slimeComboTimer: 0,
    clearedBricks: 0,
    totalBricks: bricks.length,
    ufoHits: 0,
    paddle: {
      x: 0,
      y: PADDLE_Y,
      targetX: 0,
      halfW: PADDLE_HALF_W,
      halfH: PADDLE_HALF_H,
    },
    ball: {
      x: 0,
      y: initialBallY,
      vx: 0,
      vy: 0,
      r: BALL_R,
    },
    bricks,
    ufo: {
      x: (rnd() - 0.5) * 3.0,
      y: UFO_Y,
      w: UFO_W,
      h: UFO_H,
      vx: rnd() < 0.5 ? -2.25 : 2.25,
      hp: UFO_MAX_HITS,
      maxHp: UFO_MAX_HITS,
      hits: 0,
      cooldown: 0,
    },
    events: [],
    rnd,
  };
}

export function setPaddleTarget(sim, targetX) {
  if (!sim || !sim.paddle) return 0;
  const clamped = clampPaddleX(targetX);
  sim.paddle.targetX = clamped;
  return clamped;
}

export function launchBrickBall(sim) {
  if (!sim || sim.finished || !sim.ballAttached) return false;
  sim.ballAttached = false;
  const speed = getTargetBallSpeed(sim);
  const sign = sim.rnd() < 0.5 ? -1 : 1;
  const angle = sign * (0.28 + sim.rnd() * 0.24);
  sim.ball.x = sim.paddle.x;
  sim.ball.y = PADDLE_Y + PADDLE_HALF_H + BALL_R + 0.01;
  sim.ball.vx = speed * Math.sin(angle);
  sim.ball.vy = Math.abs(speed * Math.cos(angle));
  normalizeBallVelocity(sim.ball, speed);
  sim.ball.vy = Math.abs(sim.ball.vy);
  sim.events.push({ type: 'launch', at: sim.elapsed });
  return true;
}

function stepSubstep(sim, subDt) {
  const paddle = sim.paddle;
  const ball = sim.ball;

  // Move paddle smoothly toward targetX
  const maxStep = PADDLE_MAX_SPEED * subDt;
  const diff = paddle.targetX - paddle.x;
  if (Math.abs(diff) <= maxStep) {
    paddle.x = clampPaddleX(paddle.targetX);
  } else {
    paddle.x = clampPaddleX(paddle.x + Math.sign(diff) * maxStep);
  }

  // Decay slime combo timer
  if (sim.slimeComboTimer > 0) {
    sim.slimeComboTimer = Math.max(0, sim.slimeComboTimer - subDt);
  }

  // Move UFO
  if (sim.ufo.hp > 0) {
    sim.ufo.cooldown = Math.max(0, sim.ufo.cooldown - subDt);
    sim.ufo.x += sim.ufo.vx * subDt;
    const ufoLimit = ARENA_HALF_W - sim.ufo.w / 2 - 0.18;
    if (sim.ufo.x < -ufoLimit) {
      sim.ufo.x = -ufoLimit;
      sim.ufo.vx = Math.abs(sim.ufo.vx);
    } else if (sim.ufo.x > ufoLimit) {
      sim.ufo.x = ufoLimit;
      sim.ufo.vx = -Math.abs(sim.ufo.vx);
    }
  }

  if (sim.ballAttached) {
    ball.x = paddle.x;
    ball.y = PADDLE_Y + PADDLE_HALF_H + BALL_R + 0.01;
    ball.vx = 0;
    ball.vy = 0;
    return;
  }

  const targetSpeed = getTargetBallSpeed(sim);
  normalizeBallVelocity(ball, targetSpeed);

  ball.x += ball.vx * subDt;
  ball.y += ball.vy * subDt;

  // Arena walls
  let wallBounced = false;
  if (ball.x < -ARENA_HALF_W + BALL_R) {
    ball.x = -ARENA_HALF_W + BALL_R;
    ball.vx = Math.abs(ball.vx);
    wallBounced = true;
  } else if (ball.x > ARENA_HALF_W - BALL_R) {
    ball.x = ARENA_HALF_W - BALL_R;
    ball.vx = -Math.abs(ball.vx);
    wallBounced = true;
  }
  if (ball.y > ARENA_TOP_Y - BALL_R) {
    ball.y = ARENA_TOP_Y - BALL_R;
    ball.vy = -Math.abs(ball.vy);
    wallBounced = true;
  }
  if (wallBounced) {
    normalizeBallVelocity(ball, targetSpeed);
    sim.events.push({ type: 'wall', x: ball.x, y: ball.y, at: sim.elapsed });
  }

  // Paddle bounce
  const paddleHit = testCircleAABB(ball, paddle.x, PADDLE_Y, paddle.halfW, paddle.halfH);
  if (paddleHit && (ball.vy <= 0 || ball.y >= PADDLE_Y - paddle.halfH)) {
    const hitOffset = Math.max(-1, Math.min(1, (ball.x - paddle.x) / paddle.halfW));
    const maxAngle = 1.08;
    const angle = hitOffset * maxAngle;
    ball.vx = targetSpeed * Math.sin(angle);
    ball.vy = Math.abs(targetSpeed * Math.cos(angle));
    normalizeBallVelocity(ball, targetSpeed);
    ball.vy = Math.abs(ball.vy);
    ball.y = Math.max(ball.y, PADDLE_Y + PADDLE_HALF_H + BALL_R + 0.01);
    sim.events.push({ type: 'paddle', x: ball.x, y: ball.y, hitOffset, at: sim.elapsed });
  }

  // Brick collision: at most 1 brick hit per substep
  let bestBrick = null;
  let bestHit = null;
  let bestDist2 = Infinity;
  for (let i = 0; i < sim.bricks.length; i++) {
    const brick = sim.bricks[i];
    if (!brick.alive) continue;
    const hit = testCircleAABB(ball, brick.x, brick.y, brick.w / 2, brick.h / 2);
    if (hit && hit.dist2 < bestDist2) {
      bestDist2 = hit.dist2;
      bestBrick = brick;
      bestHit = hit;
    }
  }

  if (bestBrick && bestHit) {
    resolveCircleAABB(ball, bestHit);
    normalizeBallVelocity(ball, targetSpeed);
    bestBrick.hp -= 1;
    if (bestBrick.kind === 'slime') {
      sim.slimeComboTimer = SLIME_COMBO_DURATION;
    }
    if (bestBrick.hp <= 0) {
      bestBrick.alive = false;
      sim.clearedBricks += 1;
      sim.events.push({
        type: 'brick_break',
        id: bestBrick.id,
        kind: bestBrick.kind,
        colorKey: bestBrick.colorKey,
        x: bestBrick.x,
        y: bestBrick.y,
        at: sim.elapsed,
      });
    } else {
      sim.events.push({
        type: 'brick_hit',
        id: bestBrick.id,
        kind: bestBrick.kind,
        colorKey: bestBrick.colorKey,
        hp: bestBrick.hp,
        x: bestBrick.x,
        y: bestBrick.y,
        at: sim.elapsed,
      });
    }
  }

  // UFO collision
  if (sim.ufo.hp > 0 && sim.ufo.cooldown <= 0) {
    const ufoHit = testCircleAABB(ball, sim.ufo.x, sim.ufo.y, sim.ufo.w / 2, sim.ufo.h / 2);
    if (ufoHit) {
      resolveCircleAABB(ball, ufoHit);
      normalizeBallVelocity(ball, targetSpeed);
      sim.ufo.hp -= 1;
      sim.ufo.hits += 1;
      sim.ufoHits = sim.ufo.hits;
      sim.ufo.cooldown = UFO_COOLDOWN;
      sim.events.push({
        type: 'ufo_hit',
        x: sim.ufo.x,
        y: sim.ufo.y,
        hits: sim.ufoHits,
        destroyed: sim.ufo.hp <= 0,
        at: sim.elapsed,
      });
    }
  }

  // Shield bubble barrier / bottom miss check
  if (sim.shieldBarrierActive && ball.vy < 0 && ball.y <= SHIELD_BARRIER_Y + BALL_R) {
    ball.y = SHIELD_BARRIER_Y + BALL_R + 0.02;
    const aliveBricks = sim.bricks.filter(b => b.alive);
    if (aliveBricks.length > 0) {
      const targetBrick = aliveBricks[Math.floor(sim.rnd() * aliveBricks.length)];
      ball.vx = targetBrick.x - ball.x;
      ball.vy = Math.max(1.5, targetBrick.y - ball.y);
    } else {
      ball.vx = (sim.rnd() - 0.5) * 2;
      ball.vy = Math.abs(ball.vy) || targetSpeed;
    }
    normalizeBallVelocity(ball, targetSpeed);
    ball.vy = Math.abs(ball.vy);
    sim.shieldBarrierActive = false;
    sim.shieldSaved = true;
    sim.events.push({ type: 'shield_barrier', x: ball.x, y: SHIELD_BARRIER_Y, at: sim.elapsed });
  } else if (!sim.shieldBarrierActive && ball.y <= ARENA_BOTTOM_Y + BALL_R) {
    sim.ballsLeft -= 1;
    sim.events.push({ type: 'ball_lost', ballsLeft: sim.ballsLeft, at: sim.elapsed });
    if (sim.ballsLeft <= 0) {
      sim.finished = true;
      sim.finishReason = 'out_of_balls';
      sim.events.push({ type: 'finished', reason: 'out_of_balls', at: sim.elapsed });
      return;
    }
    sim.ballAttached = true;
    ball.x = paddle.x;
    ball.y = PADDLE_Y + PADDLE_HALF_H + BALL_R + 0.01;
    ball.vx = 0;
    ball.vy = 0;
    sim.events.push({ type: 'ball_respawn', ballsLeft: sim.ballsLeft, at: sim.elapsed });
  }

  // Wave clear check
  if (sim.clearedBricks >= sim.totalBricks) {
    sim.finished = true;
    sim.finishReason = 'cleared';
    sim.events.push({ type: 'finished', reason: 'cleared', at: sim.elapsed });
  }
}

function stepFixed(sim) {
  if (sim.finished) return;
  sim.tickCount += 1;
  sim.elapsed = Math.min(BLITZ_DURATION, sim.tickCount * FIXED_DT);

  const subDt = FIXED_DT / SUBSTEPS;
  for (let s = 0; s < SUBSTEPS; s++) {
    stepSubstep(sim, subDt);
    if (sim.finished) break;
  }

  if (!sim.finished && sim.elapsed >= BLITZ_DURATION) {
    sim.finished = true;
    sim.finishReason = 'time_up';
    sim.events.push({ type: 'finished', reason: 'time_up', at: sim.elapsed });
  }
}

export function stepBrickSimulation(sim, dt) {
  if (!sim || sim.finished) return [];
  const prevLen = sim.events.length;
  sim.accumulator = Math.min(0.25, sim.accumulator + Math.max(0, Number(dt) || 0));
  let steps = 0;
  while (sim.accumulator >= FIXED_DT && !sim.finished && steps < 8) {
    sim.accumulator -= FIXED_DT;
    stepFixed(sim);
    steps++;
  }
  return sim.events.slice(prevLen);
}

export function computeBrickReward(sim) {
  const clearedBricks = Math.max(0, Number(sim?.clearedBricks) || 0);
  const ufoHits = Math.max(0, Number(sim?.ufoHits) || 0);
  const effectiveScore = clearedBricks + ufoHits * 3;

  let tier = 'bronze';
  let label = '觀星練習獎';
  if (effectiveScore >= 24) {
    tier = 'ace';
    label = '星際神射手';
  } else if (effectiveScore >= 18) {
    tier = 'master';
    label = '天文社王牌';
  } else if (effectiveScore >= 12) {
    tier = 'gold';
    label = '彗星破陣手';
  } else if (effectiveScore >= 6) {
    tier = 'silver';
    label = '星光見習生';
  }

  const baseCoins = MINIGAME_TIERS[tier] ?? MINIGAME_TIERS.bronze;
  const shielded = Boolean(sim?.shielded);
  const bonusRaw = shielded ? MINIGAME_SHIELD_BONUS : 0;
  const coins = Math.min(MINIGAME_COIN_CAP, baseCoins + bonusRaw);
  const shieldBonus = Math.max(0, coins - baseCoins);
  const consumedShield = Boolean(sim?.shieldSaved);

  return {
    tier,
    baseCoins,
    shieldBonus,
    coins,
    shielded,
    consumedShield,
    grantItem: false,
    clearedBricks,
    ufoHits,
    effectiveScore,
    label,
    summary: `擊破 ${clearedBricks}/24 磚塊、飛碟 ${ufoHits} 擊（積分 ${effectiveScore}），獲得 ＋${coins} 金幣${shieldBonus ? `（含 🛡️ ＋${shieldBonus}）` : ''}！`,
  };
}

export function fastResolveBrick(sim) {
  if (!sim) return computeBrickReward(null);
  const aimOffset = (sim.rnd() - 0.5) * 0.45;
  while (!sim.finished) {
    if (sim.ballAttached) {
      launchBrickBall(sim);
    } else {
      setPaddleTarget(sim, sim.ball.x + aimOffset);
    }
    stepFixed(sim);
  }
  return computeBrickReward(sim);
}
