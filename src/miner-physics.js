import {
  MINIGAME_COIN_CAP,
  MINIGAME_SHIELD_BONUS,
  MINIGAME_TIERS,
} from './minigames/booth-tiles.js';

export const FIXED_DT = 1 / 60;
export const ROUND_DURATION = 18.0;
export const MAX_HARD_TIME = 21.5;

export const ARENA = Object.freeze({
  xMin: -5.0,
  xMax: 5.0,
  yTop: 4.5,
  yBottom: -5.5,
  pivotX: 0,
  pivotY: 3.85,
});

export const HOOK_RADIUS = 0.28;
export const ROPE_MIN_LEN = 0.75;
export const ROPE_MAX_LEN = 9.4;
export const SWING_MAX_ANGLE = 1.18;
export const SWING_OMEGA = 1.75;
export const EXTEND_SPEED = 8.4;
export const BASE_RETRACT_SPEED = 9.2;
export const POWER_REEL_MULT = 1.35;
export const INPUT_DEBOUNCE_S = 0.15;

export const MINER_ENTITY_TYPES = Object.freeze({
  'campus-crest': Object.freeze({
    type: 'campus-crest',
    label: '校徽金獎章',
    r: 0.62,
    weight: 2.6,
    points: 35,
    isObstacle: false,
    grantsItem: false,
  }),
  'trophy-cup': Object.freeze({
    type: 'trophy-cup',
    label: '金品獎盃',
    r: 0.56,
    weight: 2.2,
    points: 30,
    isObstacle: false,
    grantsItem: false,
  }),
  'brass-bell': Object.freeze({
    type: 'brass-bell',
    label: '風紀黃銅鈴',
    r: 0.44,
    weight: 1.4,
    points: 20,
    isObstacle: false,
    grantsItem: false,
  }),
  'star-coin': Object.freeze({
    type: 'star-coin',
    label: '校慶紀念幣',
    r: 0.34,
    weight: 0.7,
    points: 14,
    isObstacle: false,
    grantsItem: false,
  }),
  'mystery-box': Object.freeze({
    type: 'mystery-box',
    label: '社團道具盒',
    r: 0.42,
    weight: 1.1,
    points: 12,
    isObstacle: false,
    grantsItem: true,
  }),
  'stone-weight': Object.freeze({
    type: 'stone-weight',
    label: '花壇鵝卵石',
    r: 0.58,
    weight: 3.2,
    points: 4,
    isObstacle: true,
    grantsItem: false,
  }),
  'chalk-brick': Object.freeze({
    type: 'chalk-brick',
    label: '健身小啞鈴',
    r: 0.42,
    weight: 2.2,
    points: 4,
    isObstacle: true,
    grantsItem: false,
  }),
});

const STRATA = Object.freeze([
  { index: 0, yMin: 0.55, yMax: 2.05 },
  { index: 1, yMin: -1.95, yMax: 0.25 },
  { index: 2, yMin: -4.65, yMax: -2.25 },
]);

const STRATA_PLAN = Object.freeze([
  // Stratum 0 (shallow topsoil)
  { type: 'star-coin', stratum: 0 },
  { type: 'star-coin', stratum: 0 },
  { type: 'brass-bell', stratum: 0 },
  { type: 'chalk-brick', stratum: 0 },
  // Stratum 1 (mid clay)
  { type: 'brass-bell', stratum: 1 },
  { type: 'star-coin', stratum: 1 },
  { type: 'mystery-box', stratum: 1 },
  { type: 'trophy-cup', stratum: 1 },
  { type: 'stone-weight', stratum: 1 },
  // Stratum 2 (deep bedrock)
  { type: 'campus-crest', stratum: 2 },
  { type: 'trophy-cup', stratum: 2 },
  { type: 'stone-weight', stratum: 2 },
  { type: 'chalk-brick', stratum: 2 },
]);

const MIN_ENTITY_GAP = 0.35;

export function seededPrng(seed) {
  let state = (Number(seed) || 1) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isPlacementValid(x, y, r, placed) {
  if (x < ARENA.xMin + r + 0.32 || x > ARENA.xMax - r - 0.32) return false;
  if (y < ARENA.yBottom + r + 0.35 || y > 2.15) return false;
  const dx = x - ARENA.pivotX;
  const dy = ARENA.pivotY - y;
  if (dy <= 0.4) return false;
  const distFromPivot = Math.hypot(dx, dy);
  if (distFromPivot < 1.85 || distFromPivot > ROPE_MAX_LEN - r - 0.15) return false;
  const angle = Math.abs(Math.atan2(dx, dy));
  if (angle > SWING_MAX_ANGLE - 0.1) return false;

  for (const other of placed) {
    const minDist = r + other.r + MIN_ENTITY_GAP;
    if (Math.hypot(x - other.x, y - other.y) < minDist) return false;
  }
  return true;
}

function buildFallbackCandidates(stratumIndex) {
  const orderedStrata = [
    STRATA[stratumIndex],
    ...STRATA.filter(s => s.index !== stratumIndex),
  ];
  const slots = [];
  for (const st of orderedStrata) {
    const rows = 4;
    const cols = 11;
    for (let row = 0; row < rows; row++) {
      const y = st.yMin + ((row + 0.5) / rows) * (st.yMax - st.yMin);
      for (let col = 0; col < cols; col++) {
        const x = -4.2 + (col / (cols - 1)) * 8.4;
        slots.push({ x, y, stratum: st.index });
      }
    }
  }
  return slots;
}

/**
 * Generates a deterministic, overlap-free layout of treasures and obstacles
 * across three soil strata.
 */
export function generateMinerLayout(seed = 2026) {
  const rnd = seededPrng((Number(seed) || 1) * 2654435761);
  const placed = [];

  for (let i = 0; i < STRATA_PLAN.length; i++) {
    const plan = STRATA_PLAN[i];
    const spec = MINER_ENTITY_TYPES[plan.type];
    const band = STRATA[plan.stratum];
    let chosen = null;

    for (let attempt = 0; attempt < 80; attempt++) {
      const xMin = ARENA.xMin + spec.r + 0.4;
      const xMax = ARENA.xMax - spec.r - 0.4;
      const x = xMin + rnd() * (xMax - xMin);
      const y = band.yMin + rnd() * (band.yMax - band.yMin);
      if (isPlacementValid(x, y, spec.r, placed)) {
        chosen = { x, y, stratum: plan.stratum };
        break;
      }
    }

    if (!chosen) {
      const candidates = buildFallbackCandidates(plan.stratum);
      for (const slot of candidates) {
        if (isPlacementValid(slot.x, slot.y, spec.r, placed)) {
          chosen = slot;
          break;
        }
      }
    }

    if (chosen) {
      placed.push({
        id: `miner-ent-${i}`,
        type: spec.type,
        label: spec.label,
        r: spec.r,
        weight: spec.weight,
        points: spec.points,
        isObstacle: spec.isObstacle,
        grantsItem: spec.grantsItem,
        stratum: chosen.stratum,
        x: chosen.x,
        y: chosen.y,
        tilt: (rnd() - 0.5) * 0.28,
        collected: false,
        delivered: false,
      });
    }
  }

  return placed;
}

function syncHookTip(sim) {
  sim.hookX = ARENA.pivotX + Math.sin(sim.angle) * sim.ropeLen;
  sim.hookY = ARENA.pivotY - Math.cos(sim.angle) * sim.ropeLen;
}

export function createMinerSimulation({ seed = 2026, shielded = false } = {}) {
  const cleanSeed = (Number(seed) || 1) >>> 0;
  const entities = generateMinerLayout(cleanSeed);
  const sim = {
    seed: cleanSeed,
    shielded: Boolean(shielded),
    shieldTriggered: false,
    state: 'swinging', // 'swinging' | 'extending' | 'retracting'
    angle: 0,
    swingPhase: 0,
    ropeLen: ROPE_MIN_LEN,
    hookX: ARENA.pivotX,
    hookY: ARENA.pivotY - ROPE_MIN_LEN,
    powerReel: false,
    elapsed: 0,
    accumulator: 0,
    lastLaunchTime: -1,
    finished: false,
    finishReason: null,
    score: 0,
    collectedCount: 0,
    obstacleCount: 0,
    caughtMysteryBox: false,
    grabbed: null,
    entities,
    caughtHistory: [],
    events: [],
  };
  syncHookTip(sim);
  return sim;
}

export function launchHook(sim) {
  if (!sim || sim.finished || sim.state !== 'swinging') return false;
  if (sim.elapsed >= ROUND_DURATION) return false;
  if (sim.elapsed - sim.lastLaunchTime < INPUT_DEBOUNCE_S) return false;
  sim.state = 'extending';
  sim.lastLaunchTime = sim.elapsed;
  sim.events.push({ type: 'launch', angle: sim.angle, at: sim.elapsed });
  return true;
}

export function setPowerReel(sim, held) {
  if (!sim) return false;
  sim.powerReel = Boolean(held);
  return sim.powerReel;
}

export function getLoadedRetractSpeed(sim) {
  if (!sim.grabbed) {
    let emptySpeed = BASE_RETRACT_SPEED * (sim.shielded ? 1.1 : 1.0);
    if (sim.powerReel) emptySpeed *= POWER_REEL_MULT;
    return emptySpeed;
  }
  let effWeight = sim.grabbed.weight;
  if (sim.shielded && sim.grabbed.isObstacle) {
    effWeight *= 0.55; // 45% weight reduction
  }
  let speed = BASE_RETRACT_SPEED / (1 + effWeight * 0.85);
  if (sim.shielded) {
    speed *= 1.15; // 15% pulley speed boost
  }
  if (sim.powerReel) {
    speed *= POWER_REEL_MULT;
  }
  return speed;
}

function completeRound(sim, reason) {
  sim.finished = true;
  sim.finishReason = reason;
  sim.events.push({ type: 'finished', reason, score: sim.score, at: sim.elapsed });
}

function stepFixed(sim) {
  if (sim.finished) return;
  sim.elapsed += FIXED_DT;

  if (sim.elapsed >= MAX_HARD_TIME) {
    completeRound(sim, 'max_hard_time');
    return;
  }

  if (sim.elapsed >= ROUND_DURATION) {
    if (sim.state === 'swinging') {
      completeRound(sim, 'time_up');
      return;
    }
    if (sim.state === 'extending') {
      sim.state = 'retracting';
      sim.events.push({ type: 'miss', reason: 'time_up', at: sim.elapsed });
    }
  }

  if (sim.state === 'swinging') {
    sim.swingPhase += SWING_OMEGA * FIXED_DT;
    sim.angle = Math.sin(sim.swingPhase) * SWING_MAX_ANGLE;
    sim.ropeLen = ROPE_MIN_LEN;
    syncHookTip(sim);
    return;
  }

  if (sim.state === 'extending') {
    sim.ropeLen += EXTEND_SPEED * FIXED_DT;
    syncHookTip(sim);

    let hit = null;
    let bestDist = Infinity;
    for (const ent of sim.entities) {
      if (ent.collected) continue;
      const d = Math.hypot(sim.hookX - ent.x, sim.hookY - ent.y);
      if (d <= HOOK_RADIUS + ent.r && d < bestDist) {
        bestDist = d;
        hit = ent;
      }
    }

    if (hit) {
      hit.collected = true;
      sim.grabbed = hit;
      sim.state = 'retracting';
      if (sim.shielded && hit.isObstacle) {
        sim.shieldTriggered = true;
        sim.events.push({ type: 'shield_boost', id: hit.id, entityType: hit.type, at: sim.elapsed });
      }
      sim.events.push({
        type: 'grab',
        id: hit.id,
        entityType: hit.type,
        label: hit.label,
        isObstacle: hit.isObstacle,
        grantsItem: hit.grantsItem,
        at: sim.elapsed,
      });
      return;
    }

    const hitWall =
      sim.hookX <= ARENA.xMin + HOOK_RADIUS ||
      sim.hookX >= ARENA.xMax - HOOK_RADIUS ||
      sim.hookY <= ARENA.yBottom + HOOK_RADIUS ||
      sim.ropeLen >= ROPE_MAX_LEN;

    if (hitWall) {
      sim.ropeLen = Math.min(ROPE_MAX_LEN, sim.ropeLen);
      syncHookTip(sim);
      sim.state = 'retracting';
      sim.events.push({ type: 'miss', x: sim.hookX, y: sim.hookY, at: sim.elapsed });
    }
    return;
  }

  if (sim.state === 'retracting') {
    const speed = getLoadedRetractSpeed(sim);
    sim.ropeLen = Math.max(ROPE_MIN_LEN, sim.ropeLen - speed * FIXED_DT);
    syncHookTip(sim);

    if (sim.grabbed) {
      const carryOffset = sim.grabbed.r * 0.65;
      sim.grabbed.x = ARENA.pivotX + Math.sin(sim.angle) * (sim.ropeLen + carryOffset);
      sim.grabbed.y = ARENA.pivotY - Math.cos(sim.angle) * (sim.ropeLen + carryOffset);
    }

    if (sim.ropeLen <= ROPE_MIN_LEN) {
      sim.ropeLen = ROPE_MIN_LEN;
      syncHookTip(sim);

      if (sim.grabbed) {
        const item = sim.grabbed;
        item.delivered = true;
        sim.score += item.points;
        sim.collectedCount += 1;
        if (item.grantsItem) sim.caughtMysteryBox = true;
        if (item.isObstacle) sim.obstacleCount += 1;
        sim.caughtHistory.push({
          id: item.id,
          type: item.type,
          label: item.label,
          points: item.points,
          grantsItem: item.grantsItem,
          isObstacle: item.isObstacle,
          at: sim.elapsed,
        });
        sim.events.push({
          type: 'score',
          id: item.id,
          entityType: item.type,
          label: item.label,
          points: item.points,
          grantsItem: item.grantsItem,
          isObstacle: item.isObstacle,
          at: sim.elapsed,
        });
        sim.grabbed = null;
      }

      const hasValuables = sim.entities.some(e => !e.isObstacle);
      const hasMoreValuables = sim.entities.some(e => !e.isObstacle && !e.delivered);
      if (hasValuables && !hasMoreValuables) {
        completeRound(sim, 'cleared');
      } else if (sim.elapsed >= ROUND_DURATION) {
        completeRound(sim, 'time_up');
      } else {
        sim.state = 'swinging';
      }
    }
  }
}

export function stepMinerSimulation(sim, dt) {
  if (!sim || sim.finished) return [];
  const prevLen = sim.events.length;
  sim.accumulator = Math.min(0.25, sim.accumulator + Math.max(0, dt));
  let steps = 0;
  while (sim.accumulator >= FIXED_DT && !sim.finished && steps < 8) {
    sim.accumulator -= FIXED_DT;
    stepFixed(sim);
    steps++;
  }
  return sim.events.slice(prevLen);
}

/**
 * Computes final reward strictly aligned with MINIGAME_TIERS, MINIGAME_COIN_CAP,
 * and engine.js resolveMinigame().
 */
export function computeMinerReward(sim) {
  const score = Math.max(0, Number(sim?.score) || 0);
  const shielded = Boolean(sim?.shielded);
  const caughtMysteryBox = Boolean(sim?.caughtMysteryBox);
  const consumedShield = Boolean(shielded && sim?.shieldTriggered);

  let tier = 'bronze';
  let grantItem = false;
  let label = '校園尋寶鼓勵獎';

  if (score >= 85) {
    tier = 'master';
    label = '黃金校徽探勘大師';
  } else if (score >= 60) {
    tier = 'gold';
    label = '金品閃耀尋寶王';
  } else if (caughtMysteryBox) {
    tier = 'gift';
    grantItem = true;
    label = '社團道具驚喜盒';
  } else if (score >= 35) {
    tier = 'silver';
    label = '大溪活力尋寶手';
  }

  const baseCoins = grantItem ? MINIGAME_TIERS.gift : MINIGAME_TIERS[tier];
  const rawBonus = shielded ? MINIGAME_SHIELD_BONUS : 0;
  const coins = Math.min(MINIGAME_COIN_CAP, baseCoins + rawBonus);
  const shieldBonus = Math.max(0, coins - baseCoins);

  return {
    tier,
    score,
    baseCoins,
    shieldBonus,
    coins,
    grantItem,
    consumedShield,
    shielded,
    label,
  };
}

function pickBestTargetAngle(sim) {
  let bestTarget = null;
  let bestScore = -Infinity;
  for (const ent of sim.entities) {
    if (ent.collected || ent.isObstacle) continue;
    const dx = ent.x - ARENA.pivotX;
    const dy = ARENA.pivotY - ent.y;
    const dist = Math.hypot(dx, dy);
    const angle = Math.atan2(dx, dy);
    if (Math.abs(angle) > SWING_MAX_ANGLE) continue;
    const valueRate = ent.points / Math.max(1.5, dist * 0.25 + ent.weight);
    if (valueRate > bestScore) {
      bestScore = valueRate;
      bestTarget = angle;
    }
  }
  return bestTarget;
}

/**
 * Runs the remaining simulation deterministically to completion using
 * automated hook aiming and power-reeling, returning the final reward.
 */
export function fastResolveMiner(sim) {
  if (!sim) return computeMinerReward(sim);
  let guard = 0;
  while (!sim.finished && guard < 3000) {
    if (sim.state === 'swinging' && sim.elapsed < ROUND_DURATION - 0.15) {
      const targetAngle = pickBestTargetAngle(sim);
      if (targetAngle !== null && Math.abs(sim.angle - targetAngle) <= 0.05) {
        launchHook(sim);
      }
    }
    setPowerReel(sim, sim.state === 'retracting');
    stepFixed(sim);
    guard++;
  }
  return computeMinerReward(sim);
}
