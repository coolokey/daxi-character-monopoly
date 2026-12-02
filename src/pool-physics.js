import {
  MINIGAME_TIERS,
  MINIGAME_COIN_CAP,
  MINIGAME_SHIELD_BONUS,
} from './minigames/booth-tiles.js';

export const FIXED_DT = 1 / 60;
export const SUBSTEPS = 4;
export const SUB_DT = FIXED_DT / SUBSTEPS;

export const TABLE_HALF_W = 2.85;
export const TABLE_HALF_H = 4.65;
export const BALL_R = 0.23;

export const MAX_SHOT_SPEED = 17.5;
export const MIN_SHOT_SPEED = 2.2;
export const STOP_SPEED = 0.08;
export const TABLE_DRAG_LINEAR = 1.65;

export const MAX_SHOTS = 3;
export const MAX_DURATION = 25.0;
export const ROLL_TIMEOUT_S = 5.5;

export const BALL_RESTITUTION = 0.92;
export const CUSHION_RESTITUTION = 0.85;
export const BARREL_RESTITUTION = 1.12;
export const BARREL_PUSH = 1.2;

export const RACK_CENTER_Y = 2.15;
export const CUE_START_X = 0;
export const CUE_START_Y = -2.85;

export const CHEST_POCKETS = Object.freeze([
  Object.freeze({ id: 'top-left', x: -2.62, y: 4.42, r: 0.48, corner: true }),
  Object.freeze({ id: 'top-right', x: 2.62, y: 4.42, r: 0.48, corner: true }),
  Object.freeze({ id: 'mid-left', x: -2.74, y: 0, r: 0.42, corner: false }),
  Object.freeze({ id: 'mid-right', x: 2.74, y: 0, r: 0.42, corner: false }),
  Object.freeze({ id: 'bot-left', x: -2.62, y: -4.42, r: 0.48, corner: true }),
  Object.freeze({ id: 'bot-right', x: 2.62, y: -4.42, r: 0.48, corner: true }),
]);

export const BARREL_BUMPERS = Object.freeze([
  Object.freeze({ id: 'barrel-left', x: -1.48, y: 1.35, r: 0.34 }),
  Object.freeze({ id: 'barrel-right', x: 1.48, y: 1.35, r: 0.34 }),
]);

export const POOL_BALL_COLORS = Object.freeze([
  Object.freeze({ id: 'coral', color: '#df4d3f', shade: '#992820', rim: '#ff9c8a' }),
  Object.freeze({ id: 'teal', color: '#2a9bb5', shade: '#175e72', rim: '#8ce3f5' }),
  Object.freeze({ id: 'amber', color: '#e89b2d', shade: '#9c5a0d', rim: '#ffd98e' }),
  Object.freeze({ id: 'plum', color: '#8b5bb8', shade: '#522c7a', rim: '#cfa9f5' }),
  Object.freeze({ id: 'jade', color: '#35a86b', shade: '#19663d', rim: '#90eab6' }),
  Object.freeze({ id: 'cobalt', color: '#3569c8', shade: '#1d3c7c', rim: '#93bcff' }),
]);

function seededPrng(seed) {
  let state = (Number(seed) || 1) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildInitialRack() {
  const spacing = BALL_R * 2 + 0.02;
  const dy = (spacing * Math.sqrt(3)) / 2;
  const layout = [
    { x: -spacing / 2, y: RACK_CENTER_Y - dy, isBlackStar: false, colorIdx: 0 },
    { x: spacing / 2, y: RACK_CENTER_Y - dy, isBlackStar: false, colorIdx: 1 },
    { x: -spacing, y: RACK_CENTER_Y, isBlackStar: false, colorIdx: 2 },
    { x: 0, y: RACK_CENTER_Y, isBlackStar: true, colorIdx: -1 },
    { x: spacing, y: RACK_CENTER_Y, isBlackStar: false, colorIdx: 3 },
    { x: -spacing / 2, y: RACK_CENTER_Y + dy, isBlackStar: false, colorIdx: 4 },
    { x: spacing / 2, y: RACK_CENTER_Y + dy, isBlackStar: false, colorIdx: 5 },
  ];
  return layout.map((slot, idx) => {
    const palette = slot.isBlackStar
      ? { id: 'black-star', color: '#1d2430', shade: '#0d1017', rim: '#ffd65c' }
      : POOL_BALL_COLORS[slot.colorIdx];
    return {
      id: slot.isBlackStar ? 'ball-black-star' : `ball-${idx}`,
      x: slot.x,
      y: slot.y,
      vx: 0,
      vy: 0,
      pocketed: false,
      pocketId: null,
      isCue: false,
      isBlackStar: slot.isBlackStar,
      points: slot.isBlackStar ? 2 : 1,
      color: palette.color,
      shade: palette.shade,
      rim: palette.rim,
    };
  });
}

export function createPoolSimulation({ seed = 1, shielded = false } = {}) {
  const rnd = seededPrng(seed);
  return {
    seed: Number(seed) || 1,
    shielded: Boolean(shielded),
    shieldScratchAvailable: Boolean(shielded),
    shieldSaved: false,
    consumedShield: false,
    phase: 'aiming', // 'aiming' | 'rolling' | 'finished'
    finished: false,
    shotsLeft: MAX_SHOTS,
    shotsTaken: 0,
    elapsed: 0,
    shotElapsed: 0,
    accumulator: 0,
    score: 0,
    pottedCount: 0,
    blackStarPotted: false,
    doubleShot: false,
    scratches: 0,
    shotPottedCount: 0,
    shotScratched: false,
    cue: {
      id: 'cue',
      x: CUE_START_X,
      y: CUE_START_Y,
      vx: 0,
      vy: 0,
      pocketed: false,
      pocketId: null,
      isCue: true,
      isBlackStar: false,
      points: 0,
    },
    balls: buildInitialRack(),
    bumperFlashes: {},
    pocketFlashes: {},
    lastBumperEventAt: {},
    lastBallHitAt: -1,
    lastCushionHitAt: -1,
    events: [],
    rnd,
  };
}

function isSpotSafe(sim, x, y) {
  const margin = 0.05;
  if (Math.abs(x) > TABLE_HALF_W - BALL_R - margin) return false;
  if (Math.abs(y) > TABLE_HALF_H - BALL_R - margin) return false;

  for (const p of CHEST_POCKETS) {
    if (Math.hypot(x - p.x, y - p.y) <= p.r + BALL_R + 0.05) return false;
  }
  for (const b of BARREL_BUMPERS) {
    if (Math.hypot(x - b.x, y - b.y) < b.r + BALL_R + 0.04) return false;
  }
  const minBallDist = BALL_R * 2 + 0.04;
  for (const ball of sim.balls) {
    if (ball.pocketed) continue;
    if (Math.hypot(x - ball.x, y - ball.y) < minBallDist) return false;
  }
  return true;
}

function minClearance(sim, x, y) {
  let best = Math.min(
    TABLE_HALF_W - BALL_R - Math.abs(x),
    TABLE_HALF_H - BALL_R - Math.abs(y),
  );
  for (const p of CHEST_POCKETS) {
    best = Math.min(best, Math.hypot(x - p.x, y - p.y) - p.r - BALL_R);
  }
  for (const b of BARREL_BUMPERS) {
    best = Math.min(best, Math.hypot(x - b.x, y - b.y) - b.r - BALL_R);
  }
  for (const ball of sim.balls) {
    if (ball.pocketed) continue;
    best = Math.min(best, Math.hypot(x - ball.x, y - ball.y) - BALL_R * 2);
  }
  return best;
}

export function findSafeCueSpot(sim) {
  if (!sim) return { x: CUE_START_X, y: CUE_START_Y };

  const candidates = [{ x: CUE_START_X, y: CUE_START_Y }];
  const xOffsets = [0, -0.5, 0.5, -1.0, 1.0, -1.5, 1.5, -2.0, 2.0];
  const yRows = [-2.85, -2.35, -3.35, -1.85, -1.2, -0.4, 0.4, -3.75, 1.35, 2.9];
  for (const cy of yRows) {
    for (const cx of xOffsets) {
      candidates.push({ x: cx, y: cy });
    }
  }
  // Fine deterministic grid fallback if needed
  for (let cy = -3.9; cy <= 3.9; cy += 0.35) {
    for (let cx = -2.3; cx <= 2.3; cx += 0.35) {
      candidates.push({ x: Number(cx.toFixed(3)), y: Number(cy.toFixed(3)) });
    }
  }

  let chosen = null;
  for (const c of candidates) {
    if (isSpotSafe(sim, c.x, c.y)) {
      chosen = c;
      break;
    }
  }
  if (!chosen) {
    let bestClear = -Infinity;
    for (const c of candidates) {
      const clear = minClearance(sim, c.x, c.y);
      if (clear > bestClear) {
        bestClear = clear;
        chosen = c;
      }
    }
  }

  const finalSpot = chosen || { x: CUE_START_X, y: CUE_START_Y };
  sim.cue.x = finalSpot.x;
  sim.cue.y = finalSpot.y;
  sim.cue.vx = 0;
  sim.cue.vy = 0;
  sim.cue.pocketed = false;
  sim.cue.pocketId = null;
  return { x: finalSpot.x, y: finalSpot.y };
}

export function shootCueBall(sim, angleRad, powerRatio = 0.75) {
  if (!sim || sim.finished || sim.phase !== 'aiming' || sim.shotsLeft <= 0) {
    return false;
  }
  if (sim.cue.pocketed) {
    findSafeCueSpot(sim);
  }
  const safeAngle = Number.isFinite(angleRad) ? angleRad : Math.PI / 2;
  const clampedPower = Math.max(0, Math.min(1, Number.isFinite(powerRatio) ? powerRatio : 0.75));
  const speed = MIN_SHOT_SPEED + clampedPower * (MAX_SHOT_SPEED - MIN_SHOT_SPEED);

  sim.cue.vx = Math.cos(safeAngle) * speed;
  sim.cue.vy = Math.sin(safeAngle) * speed;
  sim.shotsLeft -= 1;
  sim.shotsTaken += 1;
  sim.shotElapsed = 0;
  sim.shotPottedCount = 0;
  sim.shotScratched = false;
  sim.phase = 'rolling';

  sim.events.push({
    type: 'shoot',
    angleRad: safeAngle,
    powerRatio: clampedPower,
    speed,
    shotNumber: sim.shotsTaken,
    at: sim.elapsed,
  });
  return true;
}

function inHorizontalWallJawGap(x) {
  const cornerGap = CHEST_POCKETS[0].r * 0.92;
  return (
    x <= CHEST_POCKETS[0].x + cornerGap ||
    x >= CHEST_POCKETS[1].x - cornerGap
  );
}

function inVerticalWallJawGap(y) {
  const cornerGap = CHEST_POCKETS[0].r * 0.92;
  const sideGap = CHEST_POCKETS[2].r * 0.92;
  return (
    y >= CHEST_POCKETS[0].y - cornerGap ||
    y <= CHEST_POCKETS[4].y + cornerGap ||
    Math.abs(y) <= sideGap
  );
}

function stepSubstep(sim, subDt) {
  const active = [];
  if (!sim.cue.pocketed) active.push(sim.cue);
  for (const ball of sim.balls) {
    if (!ball.pocketed) active.push(ball);
  }

  const damp = Math.exp(-TABLE_DRAG_LINEAR * subDt);
  const maxAllowedSpeed = MAX_SHOT_SPEED * 1.25;

  // 1. Damping + integrate
  for (const b of active) {
    b.vx *= damp;
    b.vy *= damp;
    const spd = Math.hypot(b.vx, b.vy);
    if (spd > maxAllowedSpeed) {
      const scale = maxAllowedSpeed / spd;
      b.vx *= scale;
      b.vy *= scale;
    }
    b.x += b.vx * subDt;
    b.y += b.vy * subDt;
  }

  // 2. Pocket capture check
  const remaining = [];
  for (const b of active) {
    let captured = null;
    for (const p of CHEST_POCKETS) {
      if (Math.hypot(b.x - p.x, b.y - p.y) <= p.r) {
        captured = p;
        break;
      }
    }
    if (captured) {
      b.pocketed = true;
      b.pocketId = captured.id;
      b.vx = 0;
      b.vy = 0;
      sim.pocketFlashes[captured.id] = sim.elapsed + 0.45;
      if (b.isCue) {
        sim.shotScratched = true;
        sim.scratches += 1;
        sim.events.push({ type: 'scratch', pocketId: captured.id, at: sim.elapsed });
      } else {
        sim.pottedCount += 1;
        sim.shotPottedCount += 1;
        sim.score += b.points;
        if (b.isBlackStar) sim.blackStarPotted = true;
        sim.events.push({
          type: 'potted',
          ballId: b.id,
          isBlackStar: b.isBlackStar,
          points: b.points,
          pocketId: captured.id,
          at: sim.elapsed,
        });
      }
    } else {
      remaining.push(b);
    }
  }

  // 3. Cushion walls + pocket jaws (±pocket.r * 0.92 gap)
  const minX = -TABLE_HALF_W + BALL_R;
  const maxX = TABLE_HALF_W - BALL_R;
  const minY = -TABLE_HALF_H + BALL_R;
  const maxY = TABLE_HALF_H - BALL_R;

  for (const b of remaining) {
    let bouncedCushion = false;
    if (b.x < minX) {
      b.x = minX;
      if (b.vx < 0) b.vx = -b.vx * CUSHION_RESTITUTION;
      if (!inVerticalWallJawGap(b.y)) bouncedCushion = true;
    } else if (b.x > maxX) {
      b.x = maxX;
      if (b.vx > 0) b.vx = -b.vx * CUSHION_RESTITUTION;
      if (!inVerticalWallJawGap(b.y)) bouncedCushion = true;
    }

    if (b.y < minY) {
      b.y = minY;
      if (b.vy < 0) b.vy = -b.vy * CUSHION_RESTITUTION;
      if (!inHorizontalWallJawGap(b.x)) bouncedCushion = true;
    } else if (b.y > maxY) {
      b.y = maxY;
      if (b.vy > 0) b.vy = -b.vy * CUSHION_RESTITUTION;
      if (!inHorizontalWallJawGap(b.x)) bouncedCushion = true;
    }

    if (bouncedCushion && sim.lastCushionHitAt + 0.05 <= sim.elapsed && Math.hypot(b.vx, b.vy) > 0.8) {
      sim.lastCushionHitAt = sim.elapsed;
      sim.events.push({ type: 'cushion', ballId: b.id, at: sim.elapsed });
    }
  }

  // 4. Barrel bumpers
  for (const b of remaining) {
    for (const bumper of BARREL_BUMPERS) {
      const dx = b.x - bumper.x;
      const dy = b.y - bumper.y;
      const minD = bumper.r + BALL_R;
      const d2 = dx * dx + dy * dy;
      if (d2 < minD * minD) {
        const d = Math.sqrt(d2);
        const nx = d > 1e-6 ? dx / d : 0;
        const ny = d > 1e-6 ? dy / d : -1;
        b.x = bumper.x + nx * minD;
        b.y = bumper.y + ny * minD;
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) {
          b.vx -= (1 + BARREL_RESTITUTION) * vn * nx;
          b.vy -= (1 + BARREL_RESTITUTION) * vn * ny;
        }
        b.vx += nx * BARREL_PUSH;
        b.vy += ny * BARREL_PUSH;
        sim.bumperFlashes[bumper.id] = sim.elapsed + 0.28;
        if ((sim.lastBumperEventAt[bumper.id] ?? -1) + 0.06 <= sim.elapsed) {
          sim.lastBumperEventAt[bumper.id] = sim.elapsed;
          sim.events.push({ type: 'bumper', id: bumper.id, ballId: b.id, at: sim.elapsed });
        }
      }
    }
  }

  // 5. Elastic ball-to-ball collision (restitution = 0.92, position separation)
  const minBallDist = BALL_R * 2;
  const minBallDist2 = minBallDist * minBallDist;
  for (let i = 0; i < remaining.length; i++) {
    const a = remaining[i];
    for (let j = i + 1; j < remaining.length; j++) {
      const b = remaining[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist2 = dx * dx + dy * dy;
      if (dist2 < minBallDist2) {
        const dist = Math.sqrt(dist2);
        const nx = dist > 1e-6 ? dx / dist : 1;
        const ny = dist > 1e-6 ? dy / dist : 0;
        const overlap = minBallDist - dist;
        a.x -= nx * overlap * 0.5;
        a.y -= ny * overlap * 0.5;
        b.x += nx * overlap * 0.5;
        b.y += ny * overlap * 0.5;

        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const velAlongNormal = rvx * nx + rvy * ny;
        if (velAlongNormal < 0) {
          const impulse = -(1 + BALL_RESTITUTION) * velAlongNormal * 0.5;
          a.vx -= impulse * nx;
          a.vy -= impulse * ny;
          b.vx += impulse * nx;
          b.vy += impulse * ny;
          if (Math.abs(velAlongNormal) > 0.45 && sim.lastBallHitAt + 0.04 <= sim.elapsed) {
            sim.lastBallHitAt = sim.elapsed;
            sim.events.push({ type: 'ball_hit', a: a.id, b: b.id, at: sim.elapsed });
          }
        }
      }
    }
  }

  // 6. Safety table bounds invariant
  for (const b of remaining) {
    b.x = Math.max(minX, Math.min(maxX, b.x));
    b.y = Math.max(minY, Math.min(maxY, b.y));
  }
}

function finalizeShot(sim) {
  if (sim.shotPottedCount >= 2) {
    sim.doubleShot = true;
    sim.events.push({
      type: 'double_shot',
      count: sim.shotPottedCount,
      at: sim.elapsed,
    });
  }

  if (sim.shotScratched) {
    findSafeCueSpot(sim);
    if (sim.shieldScratchAvailable) {
      sim.shieldScratchAvailable = false;
      sim.shieldSaved = true;
      sim.consumedShield = true;
      sim.shotsLeft += 1;
      sim.events.push({ type: 'shield_rescue', at: sim.elapsed });
    }
  }

  const allPotted = sim.balls.every(b => b.pocketed);
  if (allPotted || sim.shotsLeft <= 0 || sim.elapsed >= MAX_DURATION) {
    sim.phase = 'finished';
    sim.finished = true;
    sim.events.push({
      type: 'finished',
      allPotted,
      score: sim.score,
      at: sim.elapsed,
    });
  } else {
    sim.phase = 'aiming';
    sim.events.push({
      type: 'ready_aim',
      shotsLeft: sim.shotsLeft,
      at: sim.elapsed,
    });
  }
}

function stepFixed(sim) {
  if (!sim || sim.finished) return;
  sim.elapsed += FIXED_DT;

  if (sim.phase === 'rolling') {
    sim.shotElapsed += FIXED_DT;
    for (let s = 0; s < SUBSTEPS; s++) {
      stepSubstep(sim, SUB_DT);
    }

    const active = [];
    if (!sim.cue.pocketed) active.push(sim.cue);
    for (const ball of sim.balls) {
      if (!ball.pocketed) active.push(ball);
    }

    const timedOutRoll = sim.shotElapsed >= ROLL_TIMEOUT_S;
    let anyMoving = false;
    for (const b of active) {
      const spd = Math.hypot(b.vx, b.vy);
      if (timedOutRoll || spd < STOP_SPEED) {
        b.vx = 0;
        b.vy = 0;
      } else {
        anyMoving = true;
      }
    }
    if (timedOutRoll) {
      sim.events.push({ type: 'roll_timeout', at: sim.elapsed });
    }
    if (!anyMoving) {
      finalizeShot(sim);
    }
  }

  if (!sim.finished && sim.elapsed >= MAX_DURATION) {
    if (sim.phase === 'rolling') {
      if (!sim.cue.pocketed) {
        sim.cue.vx = 0;
        sim.cue.vy = 0;
      }
      for (const ball of sim.balls) {
        ball.vx = 0;
        ball.vy = 0;
      }
      finalizeShot(sim);
    }
    if (!sim.finished) {
      sim.phase = 'finished';
      sim.finished = true;
      sim.events.push({
        type: 'finished',
        allPotted: sim.balls.every(b => b.pocketed),
        score: sim.score,
        at: sim.elapsed,
      });
    }
  }
}

export function stepPoolSimulation(sim, dt) {
  if (!sim || sim.finished) return [];
  const prevLen = sim.events.length;
  sim.accumulator = Math.min(0.25, sim.accumulator + Math.max(0, Number(dt) || 0));
  let steps = 0;
  while (sim.accumulator >= FIXED_DT && !sim.finished && steps < 12) {
    sim.accumulator -= FIXED_DT;
    stepFixed(sim);
    steps++;
  }
  return sim.events.slice(prevLen);
}

function chooseDeterministicAutoShot(sim) {
  const targets = sim.balls.filter(b => !b.pocketed);
  if (!targets.length) return { angle: Math.PI / 2, power: 0.85 };
  if (sim.shotsTaken === 0) {
    const jitter = (sim.rnd() - 0.5) * 0.08;
    return { angle: Math.PI / 2 + jitter, power: 0.94 };
  }
  // Pick black star if still on table, else closest target ball
  let chosen = targets.find(b => b.isBlackStar);
  if (!chosen) {
    let bestD = Infinity;
    for (const b of targets) {
      const d = Math.hypot(b.x - sim.cue.x, b.y - sim.cue.y);
      if (d < bestD) {
        bestD = d;
        chosen = b;
      }
    }
  }
  const dx = chosen.x - sim.cue.x;
  const dy = chosen.y - sim.cue.y;
  const angle = Math.atan2(dy, dx) + (sim.rnd() - 0.5) * 0.06;
  const dist = Math.hypot(dx, dy);
  const power = Math.max(0.45, Math.min(0.92, 0.45 + dist * 0.08));
  return { angle, power };
}

export function fastResolvePool(sim) {
  if (!sim) return computePoolReward(sim);
  const maxSteps = Math.ceil((MAX_DURATION + 15) / FIXED_DT);
  let guard = 0;
  while (!sim.finished && guard < maxSteps) {
    if (sim.phase === 'aiming') {
      if (sim.shotsLeft <= 0 || sim.balls.every(b => b.pocketed)) {
        sim.phase = 'finished';
        sim.finished = true;
        break;
      }
      const { angle, power } = chooseDeterministicAutoShot(sim);
      shootCueBall(sim, angle, power);
    }
    stepFixed(sim);
    guard++;
  }
  if (!sim.finished) {
    sim.phase = 'finished';
    sim.finished = true;
  }
  return computePoolReward(sim);
}

export function computePoolReward(sim) {
  const score = Math.max(0, Number(sim?.score) || 0);
  const shielded = Boolean(sim?.shielded);

  let tier = 'bronze';
  let title = '海盜甲板見習桿';
  if (score >= 7) {
    tier = 'ace';
    title = '傳奇海盜神射手';
  } else if (score >= 5) {
    tier = 'master';
    title = '黑星船長神桿';
  } else if (score >= 3) {
    tier = 'gold';
    title = '寶箱進球快手';
  } else if (score >= 1) {
    tier = 'silver';
    title = '甲板水手入門';
  }

  const baseCoins = MINIGAME_TIERS[tier] ?? MINIGAME_TIERS.bronze;
  const rawBonus = shielded ? MINIGAME_SHIELD_BONUS : 0;
  const coins = Math.min(MINIGAME_COIN_CAP, baseCoins + rawBonus);
  const shieldBonus = Math.max(0, coins - baseCoins);

  const tags = [];
  if (sim?.blackStarPotted) tags.push('★黑星 +2');
  if (sim?.doubleShot) tags.push('一桿雙進');
  if (sim?.shieldSaved) tags.push('🛡️救回洗袋');
  const label = tags.length ? `${title}（${tags.join('・')}）` : title;

  return {
    tier,
    score,
    pottedCount: Number(sim?.pottedCount) || 0,
    blackStarPotted: Boolean(sim?.blackStarPotted),
    doubleShot: Boolean(sim?.doubleShot),
    scratches: Number(sim?.scratches) || 0,
    shielded,
    shieldSaved: Boolean(sim?.shieldSaved),
    consumedShield: Boolean(sim?.consumedShield),
    grantItem: false,
    baseCoins,
    shieldBonus,
    coins,
    label,
  };
}
