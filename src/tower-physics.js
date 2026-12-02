import {
  MINIGAME_COIN_CAP,
  MINIGAME_SHIELD_BONUS,
  MINIGAME_TIERS,
} from './minigames/booth-tiles.js';

export const FIXED_DT = 1 / 60;
export const TARGET_FLOORS = 8;
export const MAX_DURATION = 22.0;
export const STAGE_HALF_W = 4.6;
export const BASE_WIDTH = 3.4;
export const BLOCK_HEIGHT = 0.62;
export const MIN_SLICE_WIDTH = 0.45;
export const PERFECT_TOLERANCE = 0.14;
export const COMBO_EXPAND_STEP = 0.10;
export const SWING_HALF_RANGE = 3.4;
export const DROP_START_OFFSET_Y = 1.65;
export const DROP_GRAVITY = -34;
export const DROP_INITIAL_VY = -4.5;

export const FLOOR_THEMES = Object.freeze([
  'homeroom',
  'art',
  'library',
  'music',
  'lab',
  'woodwork',
  'observatory',
  'clock-crown',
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

export function swingSpeed(floor) {
  return 2.45 + (Number(floor) || 0) * 0.25;
}

function makeActiveBlock(sim) {
  const nextFloor = sim.floor + 1;
  const top = sim.stack[sim.stack.length - 1];
  const dir = sim.rnd() < 0.5 ? -1 : 1;
  const startAngle = dir * (0.65 + sim.rnd() * 0.55);
  const y = nextFloor * BLOCK_HEIGHT + DROP_START_OFFSET_Y;
  const x = Math.sin(startAngle) * SWING_HALF_RANGE;
  const kind = FLOOR_THEMES[Math.min(FLOOR_THEMES.length - 1, Math.max(0, nextFloor - 1))];
  return {
    floor: nextFloor,
    kind,
    x,
    y,
    w: top.w,
    vy: 0,
    swingAngle: startAngle,
  };
}

export function createTowerSimulation({ seed = 2026, shielded = false } = {}) {
  const rnd = seededPrng(seed);
  const sim = {
    seed: Number(seed) || 1,
    shielded: Boolean(shielded),
    shieldAvailable: Boolean(shielded),
    shieldSaved: false,
    phase: 'swinging',
    finished: false,
    collapsed: false,
    toppedOut: false,
    timedOut: false,
    elapsed: 0,
    accumulator: 0,
    floor: 0,
    perfectCount: 0,
    perfectStreak: 0,
    stack: [{ x: 0, y: 0, w: BASE_WIDTH, perfect: true, kind: 'base', floor: 0 }],
    active: null,
    fallingFragments: [],
    events: [],
    rnd,
  };
  sim.active = makeActiveBlock(sim);
  return sim;
}

export function dropTowerBlock(sim) {
  if (!sim || sim.finished || sim.phase !== 'swinging' || !sim.active) return false;
  sim.phase = 'dropping';
  sim.active.vy = DROP_INITIAL_VY;
  sim.events.push({
    type: 'drop',
    floor: sim.active.floor,
    x: sim.active.x,
    at: sim.elapsed,
  });
  return true;
}

function updateFragments(sim) {
  if (!sim.fallingFragments.length) return;
  const next = [];
  for (const frag of sim.fallingFragments) {
    frag.vy += DROP_GRAVITY * 0.65 * FIXED_DT;
    frag.x += frag.vx * FIXED_DT;
    frag.y += frag.vy * FIXED_DT;
    frag.rot += frag.vrot * FIXED_DT;
    frag.life += FIXED_DT;
    if (frag.life <= 2.4 && frag.y > -5) {
      next.push(frag);
    }
  }
  sim.fallingFragments = next;
}

function settleLanding(sim) {
  const active = sim.active;
  const top = sim.stack[sim.stack.length - 1];
  const targetY = (sim.floor + 1) * BLOCK_HEIGHT;
  const dx = active.x - top.x;

  if (Math.abs(dx) <= PERFECT_TOLERANCE) {
    sim.perfectCount += 1;
    sim.perfectStreak += 1;
    const expanded = sim.perfectStreak >= 2 && active.w < BASE_WIDTH;
    const placedW = sim.perfectStreak >= 2
      ? Math.min(BASE_WIDTH, active.w + COMBO_EXPAND_STEP)
      : active.w;
    sim.stack.push({
      x: top.x,
      y: targetY,
      w: placedW,
      perfect: true,
      kind: active.kind,
      floor: sim.floor + 1,
    });
    sim.floor += 1;
    sim.events.push({
      type: 'perfect',
      floor: sim.floor,
      x: top.x,
      y: targetY,
      w: placedW,
      streak: sim.perfectStreak,
      expanded,
      at: sim.elapsed,
    });
  } else {
    const topLeft = top.x - top.w / 2;
    const topRight = top.x + top.w / 2;
    const activeLeft = active.x - active.w / 2;
    const activeRight = active.x + active.w / 2;
    const overlapLeft = Math.max(topLeft, activeLeft);
    const overlapRight = Math.min(topRight, activeRight);
    const overlapW = overlapRight - overlapLeft;

    if (overlapW >= MIN_SLICE_WIDTH) {
      const placedX = (overlapLeft + overlapRight) / 2;
      sim.perfectStreak = 0;
      sim.stack.push({
        x: placedX,
        y: targetY,
        w: overlapW,
        perfect: false,
        kind: active.kind,
        floor: sim.floor + 1,
      });

      const dir = dx >= 0 ? 1 : -1;
      const fragW = Math.max(0.05, active.w - overlapW);
      const fragX = dir > 0
        ? (overlapRight + activeRight) / 2
        : (activeLeft + overlapLeft) / 2;
      sim.fallingFragments.push({
        x: fragX,
        y: targetY,
        w: fragW,
        vx: dir * (1.25 + fragW * 0.35),
        vy: 1.35,
        rot: 0,
        vrot: dir * 3.8,
        kind: active.kind,
        life: 0,
      });

      sim.floor += 1;
      sim.events.push({
        type: 'slice',
        floor: sim.floor,
        x: placedX,
        y: targetY,
        w: overlapW,
        cutW: fragW,
        at: sim.elapsed,
      });
    } else if (sim.shieldAvailable) {
      sim.shieldAvailable = false;
      sim.shieldSaved = true;
      sim.perfectStreak = 0;
      const safeW = Math.min(BASE_WIDTH, Math.max(0.95, top.w * 0.65));
      sim.stack.push({
        x: top.x,
        y: targetY,
        w: safeW,
        perfect: false,
        rescued: true,
        kind: active.kind,
        floor: sim.floor + 1,
      });
      sim.floor += 1;
      sim.events.push({
        type: 'shield_save',
        floor: sim.floor,
        x: top.x,
        y: targetY,
        w: safeW,
        at: sim.elapsed,
      });
    } else {
      const dir = dx >= 0 ? 1 : -1;
      sim.fallingFragments.push({
        x: active.x,
        y: targetY,
        w: active.w,
        vx: dir * 1.9,
        vy: -1.6,
        rot: 0,
        vrot: dir * 4.6,
        kind: active.kind,
        life: 0,
      });
      sim.phase = 'finished';
      sim.finished = true;
      sim.collapsed = true;
      sim.active = null;
      sim.events.push({
        type: 'collapse',
        floor: sim.floor,
        x: active.x,
        y: targetY,
        at: sim.elapsed,
      });
      return;
    }
  }

  if (sim.floor >= TARGET_FLOORS) {
    sim.phase = 'finished';
    sim.finished = true;
    sim.toppedOut = true;
    sim.active = null;
    sim.events.push({
      type: 'topped_out',
      floor: sim.floor,
      at: sim.elapsed,
    });
    return;
  }

  sim.phase = 'swinging';
  sim.active = makeActiveBlock(sim);
}

function stepFixed(sim) {
  if (sim.finished) return;
  sim.elapsed += FIXED_DT;
  updateFragments(sim);

  if (sim.phase === 'swinging' && sim.active) {
    sim.active.swingAngle += swingSpeed(sim.floor) * FIXED_DT;
    sim.active.x = Math.sin(sim.active.swingAngle) * SWING_HALF_RANGE;
    sim.active.y = (sim.floor + 1) * BLOCK_HEIGHT + DROP_START_OFFSET_Y;
  } else if (sim.phase === 'dropping' && sim.active) {
    sim.active.vy += DROP_GRAVITY * FIXED_DT;
    sim.active.y += sim.active.vy * FIXED_DT;
    const targetY = (sim.floor + 1) * BLOCK_HEIGHT;
    if (sim.active.y <= targetY) {
      settleLanding(sim);
    }
  }

  if (!sim.finished && sim.elapsed >= MAX_DURATION) {
    sim.phase = 'finished';
    sim.finished = true;
    sim.timedOut = true;
    sim.active = null;
    sim.events.push({
      type: 'timeout',
      floor: sim.floor,
      at: sim.elapsed,
    });
  }
}

export function stepTowerSimulation(sim, dt) {
  if (!sim || sim.finished) return [];
  const prevLen = sim.events.length;
  sim.accumulator = Math.min(0.25, sim.accumulator + Math.max(0, Number(dt) || 0));
  let steps = 0;
  while (sim.accumulator >= FIXED_DT && !sim.finished && steps < 8) {
    sim.accumulator -= FIXED_DT;
    stepFixed(sim);
    steps += 1;
  }
  return sim.events.slice(prevLen);
}

export function computeTowerReward(sim) {
  const floor = Math.max(0, Number(sim?.floor) || 0);
  const perfectCount = Math.max(0, Number(sim?.perfectCount) || 0);
  const shielded = Boolean(sim?.shielded);
  const consumedShield = Boolean(sim?.shieldSaved);

  let tier = 'bronze';
  let label = '工坊基礎積木獎';
  if (floor >= TARGET_FLOORS) {
    if (perfectCount >= 3) {
      tier = 'ace';
      label = '最高鐘樓王牌建築師（8 層精準封頂）';
    } else {
      tier = 'master';
      label = '最高之塔竣工大師（8 層封頂）';
    }
  } else if (floor >= 6) {
    tier = 'gold';
    label = `山嵐高塔金獎（完成 ${floor} 層）`;
  } else if (floor >= 3) {
    tier = 'silver';
    label = `校舍工坊銀獎（完成 ${floor} 層）`;
  } else {
    tier = 'bronze';
    label = `工坊見習鼓勵獎（完成 ${floor} 層）`;
  }

  const baseCoins = MINIGAME_TIERS[tier] ?? MINIGAME_TIERS.bronze;
  const rawBonus = shielded ? MINIGAME_SHIELD_BONUS : 0;
  const coins = Math.min(MINIGAME_COIN_CAP, baseCoins + rawBonus);
  const shieldBonus = Math.max(0, coins - baseCoins);

  const summary = `完成 ${floor}/${TARGET_FLOORS} 層校舍（✨ Perfect ×${perfectCount}${consumedShield ? '・☂️ 護盾救援成功' : ''}），獲得 ＋${coins} 金幣${shieldBonus ? `（含 🛡️ ＋${shieldBonus}）` : ''}！`;

  return {
    tier,
    floor,
    perfectCount,
    baseCoins,
    coins,
    shieldBonus,
    shielded,
    consumedShield,
    grantItem: false,
    label,
    summary,
  };
}

export function fastResolveTower(sim) {
  if (!sim) return computeTowerReward(sim);
  let targetOffset = 0;
  let lastPlannedFloor = -1;
  let waitOnFloor = 0;

  while (!sim.finished) {
    if (sim.phase === 'swinging' && sim.active) {
      if (lastPlannedFloor !== sim.floor) {
        lastPlannedFloor = sim.floor;
        waitOnFloor = 0;
        const spread = Math.max(0.08, sim.active.w * 0.32);
        targetOffset = (sim.rnd() - 0.5) * 2 * spread;
      }
      const top = sim.stack[sim.stack.length - 1];
      const aimX = Math.max(-SWING_HALF_RANGE * 0.9, Math.min(SWING_HALF_RANGE * 0.9, top.x + targetOffset));
      waitOnFloor += FIXED_DT;
      if (Math.abs(sim.active.x - aimX) <= 0.16 || waitOnFloor >= 1.8) {
        dropTowerBlock(sim);
      }
    }
    stepFixed(sim);
  }
  return computeTowerReward(sim);
}
