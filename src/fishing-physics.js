import {
  MINIGAME_COIN_CAP,
  MINIGAME_SHIELD_BONUS,
  MINIGAME_TIERS,
} from './minigames/booth-tiles.js';

export const FIXED_DT = 1 / 60;
export const ROUND_DURATION = 18.0;
export const MAX_HARD_TIME = 21.5;
export const CAST_LANES = Object.freeze([-2.4, 0, 2.4]);
export const BITE_WINDOW_S = 1.45;
export const ATTRACT_RADIUS = 2.45;
export const REEL_TARGET = 100;
export const INPUT_DEBOUNCE_S = 0.12;

export const TENSION = Object.freeze({
  min: 0,
  max: 100,
  sweetLow: 30,
  sweetHigh: 75,
  snapAt: 100,
  riseRate: 56,
  decayRate: 46,
  init: 45,
});

export const POND = Object.freeze({
  xMin: -4.8,
  xMax: 4.8,
  ySurface: 2.2,
  yBottom: -3.4,
  dockX: 0,
  dockY: 3.1,
});

export const FISHING_ENTITY_TYPES = Object.freeze({
  'golden-koi': Object.freeze({
    id: 'golden-koi',
    name: '校池金鱗錦鯉',
    r: 0.52,
    swimSpeed: 2.6,
    pullForce: 42,
    resist: 0.65,
    points: 32,
  }),
  'azure-carp': Object.freeze({
    id: 'azure-carp',
    name: '活力青鯉魚',
    r: 0.46,
    swimSpeed: 1.9,
    pullForce: 30,
    resist: 0.85,
    points: 20,
  }),
  'pond-turtle': Object.freeze({
    id: 'pond-turtle',
    name: '曬太陽小烏龜',
    r: 0.44,
    swimSpeed: 1.1,
    pullForce: 24,
    resist: 0.95,
    points: 16,
  }),
  'yellow-duckling': Object.freeze({
    id: 'yellow-duckling',
    name: '小黃鴨玩具',
    r: 0.36,
    swimSpeed: 1.5,
    pullForce: 14,
    resist: 1.15,
    points: 12,
  }),
  'eco-bottle': Object.freeze({
    id: 'eco-bottle',
    name: '環保撿拾漂流罐',
    r: 0.34,
    swimSpeed: 0.65,
    pullForce: 10,
    resist: 1.25,
    points: 8,
    isEcoCleanup: true,
  }),
  'treasure-pouch': Object.freeze({
    id: 'treasure-pouch',
    name: '防水校慶福袋',
    r: 0.40,
    swimSpeed: 0.80,
    pullForce: 18,
    resist: 1.05,
    points: 10,
    grantsItem: true,
  }),
});

const CAST_DURATION_S = 0.32;
const HOOK_REST_Y = -0.55;
const BITE_RADIUS = 0.92;
const IDLE_PULL_THRESHOLD_S = 2.1;
const CATCH_RECOVERY_S = 0.55;
const SNAP_RECOVERY_S = 0.65;

const DEPTH_LANES_Y = Object.freeze([1.25, -0.35, -2.05]);

const INITIAL_ROSTER = Object.freeze([
  { type: 'yellow-duckling', depthLane: 0, startX: -2.8, dir: 1 },
  { type: 'eco-bottle', depthLane: 0, startX: 2.1, dir: -1 },
  { type: 'azure-carp', depthLane: 1, startX: -3.2, dir: 1 },
  { type: 'pond-turtle', depthLane: 1, startX: 0.6, dir: -1 },
  { type: 'azure-carp', depthLane: 1, startX: 3.1, dir: -1 },
  { type: 'golden-koi', depthLane: 2, startX: -1.8, dir: 1 },
  { type: 'treasure-pouch', depthLane: 2, startX: 1.9, dir: -1 },
  { type: 'golden-koi', depthLane: 2, startX: 3.4, dir: -1 },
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

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function clampEntityToPond(entity) {
  const xLow = POND.xMin + entity.r;
  const xHigh = POND.xMax - entity.r;
  const yLow = POND.yBottom + entity.r;
  const yHigh = POND.ySurface - entity.r;
  if (entity.x <= xLow) {
    entity.x = xLow;
    entity.dir = 1;
  } else if (entity.x >= xHigh) {
    entity.x = xHigh;
    entity.dir = -1;
  }
  entity.y = clamp(entity.y, yLow, yHigh);
}

function spawnEntity(spec, idNum, rnd) {
  const meta = FISHING_ENTITY_TYPES[spec.type];
  const baseY = DEPTH_LANES_Y[spec.depthLane] ?? DEPTH_LANES_Y[1];
  const jitterX = (rnd() - 0.5) * 0.7;
  const jitterY = (rnd() - 0.5) * 0.25;
  const entity = {
    id: `fish-${idNum}`,
    type: meta.id,
    name: meta.name,
    r: meta.r,
    swimSpeed: meta.swimSpeed,
    pullForce: meta.pullForce,
    resist: meta.resist,
    points: meta.points,
    isEcoCleanup: Boolean(meta.isEcoCleanup),
    grantsItem: Boolean(meta.grantsItem),
    depthLane: spec.depthLane,
    baseY,
    x: spec.startX + jitterX,
    y: baseY + jitterY,
    dir: spec.dir >= 0 ? 1 : -1,
    phaseOffset: rnd() * Math.PI * 2,
    fleeCooldown: 0,
    caught: false,
  };
  clampEntityToPond(entity);
  return entity;
}

export function createFishingSimulation({ seed = 2026, shielded = false } = {}) {
  const rnd = seededPrng(seed);
  const entities = INITIAL_ROSTER.map((spec, idx) => spawnEntity(spec, idx + 1, rnd));

  return {
    seed: Number(seed) || 2026,
    shielded: Boolean(shielded),
    shieldSaved: false,
    phase: 'ready',
    laneIndex: 1,
    elapsed: 0,
    accumulator: 0,
    finished: false,
    bobberX: POND.dockX,
    bobberY: POND.dockY,
    hookX: POND.dockX,
    hookY: POND.dockY,
    castTimer: 0,
    waitTime: 0,
    biteTimer: 0,
    recoveryTimer: 0,
    inputDebounce: 0,
    hookedEntityId: null,
    tension: TENSION.init,
    reelProgress: 0,
    reelingHeld: false,
    fishState: 'resting',
    fishCycleTimer: 0.85,
    score: 0,
    ecoCleaned: 0,
    caughtPouch: false,
    catches: [],
    lineSnaps: 0,
    missedBites: 0,
    nextEntitySeq: INITIAL_ROSTER.length + 1,
    entities,
    events: [],
    rnd,
  };
}

export function selectCastLane(sim, laneIndex) {
  if (!sim || sim.finished || sim.phase !== 'ready') return false;
  const safeIdx = clamp(Math.round(Number(laneIndex) || 0), 0, CAST_LANES.length - 1);
  if (sim.laneIndex === safeIdx) return true;
  sim.laneIndex = safeIdx;
  sim.events.push({ type: 'select_lane', laneIndex: safeIdx, at: sim.elapsed });
  return true;
}

export function castFishingLine(sim) {
  if (!sim || sim.finished || sim.phase !== 'ready') return false;
  if (sim.inputDebounce > 0) return false;
  sim.phase = 'casting';
  sim.castTimer = CAST_DURATION_S;
  sim.waitTime = 0;
  sim.biteTimer = 0;
  sim.hookedEntityId = null;
  sim.reelingHeld = false;
  sim.inputDebounce = INPUT_DEBOUNCE_S;
  sim.events.push({
    type: 'cast',
    laneIndex: sim.laneIndex,
    targetX: CAST_LANES[sim.laneIndex],
    at: sim.elapsed,
  });
  return true;
}

export function hookBitingFish(sim) {
  if (!sim || sim.finished || sim.phase !== 'biting') return false;
  sim.phase = 'reeling';
  sim.tension = TENSION.init;
  sim.reelProgress = 0;
  sim.reelingHeld = false;
  sim.inputDebounce = INPUT_DEBOUNCE_S;
  sim.fishState = 'resting';
  sim.fishCycleTimer = 0.78 + sim.rnd() * 0.25;
  sim.events.push({
    type: 'hook',
    entityId: sim.hookedEntityId,
    at: sim.elapsed,
  });
  return true;
}

export function setReelingHeld(sim, held) {
  if (!sim) return false;
  const nextHeld = Boolean(held);
  if (!nextHeld) {
    sim.reelingHeld = false;
    return true;
  }
  if (sim.finished || sim.phase !== 'reeling') return false;
  if (sim.inputDebounce > 0) return false;
  sim.reelingHeld = true;
  return true;
}

function getHookedEntity(sim) {
  if (!sim.hookedEntityId) return null;
  return sim.entities.find(e => e.id === sim.hookedEntityId) || null;
}

function respawnReplacementEntity(sim, prevEntity) {
  const respawnType = prevEntity.type;
  const dir = sim.rnd() < 0.5 ? 1 : -1;
  const startX = dir > 0 ? POND.xMin + prevEntity.r + 0.15 : POND.xMax - prevEntity.r - 0.15;
  const fresh = spawnEntity(
    { type: respawnType, depthLane: prevEntity.depthLane, startX, dir },
    sim.nextEntitySeq++,
    sim.rnd,
  );
  sim.entities.push(fresh);
}

function updateFreeSwimmingEntities(sim, hookedId) {
  for (const e of sim.entities) {
    if (e.caught || e.id === hookedId) continue;
    if (e.fleeCooldown > 0) e.fleeCooldown = Math.max(0, e.fleeCooldown - FIXED_DT);

    const speedMul = e.fleeCooldown > 0 ? 1.45 : 1.0;
    e.x += e.dir * e.swimSpeed * speedMul * FIXED_DT;
    const waveY = Math.sin(sim.elapsed * 2.1 + e.phaseOffset) * 0.16;
    e.y = e.baseY + waveY;
    clampEntityToPond(e);
  }
}

function finalizeToReadyOrFinish(sim) {
  sim.hookedEntityId = null;
  sim.reelingHeld = false;
  if (sim.elapsed >= ROUND_DURATION) {
    sim.phase = 'finished';
    sim.finished = true;
    sim.events.push({ type: 'finished', score: sim.score, at: sim.elapsed });
  } else {
    sim.phase = 'ready';
    sim.bobberX = POND.dockX;
    sim.bobberY = POND.dockY;
    sim.hookX = POND.dockX;
    sim.hookY = POND.dockY;
    sim.inputDebounce = 0;
  }
}

function stepFixed(sim) {
  if (sim.finished) return;

  sim.elapsed += FIXED_DT;
  if (sim.inputDebounce > 0) {
    sim.inputDebounce = Math.max(0, sim.inputDebounce - FIXED_DT);
  }

  // Hard ceiling or non-reeling round expiration
  if (sim.elapsed >= MAX_HARD_TIME) {
    sim.phase = 'finished';
    sim.finished = true;
    sim.reelingHeld = false;
    sim.events.push({ type: 'finished', score: sim.score, at: sim.elapsed });
    return;
  }

  if (sim.elapsed >= ROUND_DURATION && sim.phase !== 'reeling') {
    sim.phase = 'finished';
    sim.finished = true;
    sim.reelingHeld = false;
    sim.events.push({ type: 'finished', score: sim.score, at: sim.elapsed });
    return;
  }

  updateFreeSwimmingEntities(sim, sim.hookedEntityId);

  if (sim.phase === 'ready') {
    sim.bobberX = POND.dockX;
    sim.bobberY = POND.dockY;
    sim.hookX = POND.dockX;
    sim.hookY = POND.dockY;
    return;
  }

  if (sim.phase === 'casting') {
    sim.castTimer = Math.max(0, sim.castTimer - FIXED_DT);
    const t = 1 - sim.castTimer / CAST_DURATION_S;
    const targetX = CAST_LANES[sim.laneIndex];
    const arc = Math.sin(t * Math.PI) * 0.85;
    sim.bobberX = POND.dockX + (targetX - POND.dockX) * t;
    sim.bobberY = POND.dockY + (POND.ySurface - POND.dockY) * t + arc;
    sim.hookX = sim.bobberX;
    sim.hookY = sim.bobberY - 0.55 * t;

    if (sim.castTimer <= 0) {
      sim.phase = 'waiting';
      sim.waitTime = 0;
      sim.bobberX = targetX;
      sim.bobberY = POND.ySurface;
      sim.hookX = targetX;
      sim.hookY = HOOK_REST_Y;
      sim.events.push({ type: 'splash', x: targetX, y: POND.ySurface, at: sim.elapsed });
    }
    return;
  }

  if (sim.phase === 'waiting') {
    sim.waitTime += FIXED_DT;
    const targetX = CAST_LANES[sim.laneIndex];
    sim.bobberX = targetX;
    sim.bobberY = POND.ySurface + Math.sin(sim.elapsed * 4.5) * 0.04;
    sim.hookX = targetX;
    sim.hookY = HOOK_REST_Y + Math.sin(sim.elapsed * 3.2) * 0.05;

    // Pick closest eligible entity
    let nearest = null;
    let nearestDist = Infinity;
    for (const e of sim.entities) {
      if (e.caught || e.fleeCooldown > 0) continue;
      const d = Math.hypot(e.x - sim.hookX, e.y - sim.hookY);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = e;
      }
    }

    if (nearest) {
      const pullActive = sim.waitTime >= IDLE_PULL_THRESHOLD_S || nearestDist <= ATTRACT_RADIUS;
      if (pullActive && nearestDist > 1e-4) {
        const dx = sim.hookX - nearest.x;
        const dy = sim.hookY - nearest.y;
        const pullSpeed = sim.waitTime >= IDLE_PULL_THRESHOLD_S
          ? Math.max(2.6, nearest.swimSpeed * 1.45)
          : Math.max(1.2, nearest.swimSpeed * 0.95);
        nearest.x += (dx / nearestDist) * pullSpeed * FIXED_DT;
        nearest.y += (dy / nearestDist) * pullSpeed * FIXED_DT;
        nearest.dir = dx >= 0 ? 1 : -1;
        clampEntityToPond(nearest);
        nearestDist = Math.hypot(nearest.x - sim.hookX, nearest.y - sim.hookY);
      }

      if (sim.waitTime >= 0.35 && nearestDist <= BITE_RADIUS) {
        sim.phase = 'biting';
        sim.biteTimer = BITE_WINDOW_S;
        sim.hookedEntityId = nearest.id;
        sim.events.push({
          type: 'bite',
          entityId: nearest.id,
          entityType: nearest.type,
          at: sim.elapsed,
        });
      }
    }
    return;
  }

  if (sim.phase === 'biting') {
    sim.biteTimer = Math.max(0, sim.biteTimer - FIXED_DT);
    const hooked = getHookedEntity(sim);
    if (hooked) {
      hooked.x += (sim.hookX - hooked.x) * Math.min(1, 8 * FIXED_DT);
      hooked.y += (sim.hookY - hooked.y) * Math.min(1, 8 * FIXED_DT);
      clampEntityToPond(hooked);
    }
    sim.bobberY = POND.ySurface - 0.14 + Math.sin(sim.elapsed * 28) * 0.08;

    if (sim.biteTimer <= 0) {
      if (hooked) {
        hooked.fleeCooldown = 1.6;
        hooked.dir = hooked.x >= sim.hookX ? 1 : -1;
      }
      sim.missedBites += 1;
      sim.events.push({ type: 'miss_bite', entityId: sim.hookedEntityId, at: sim.elapsed });
      sim.hookedEntityId = null;
      sim.phase = 'waiting';
      sim.waitTime = 0;
    }
    return;
  }

  if (sim.phase === 'reeling') {
    const hooked = getHookedEntity(sim);
    if (!hooked) {
      finalizeToReadyOrFinish(sim);
      return;
    }

    sim.fishCycleTimer -= FIXED_DT;
    if (sim.fishCycleTimer <= 0) {
      if (sim.fishState === 'resting') {
        sim.fishState = 'bursting';
        sim.fishCycleTimer = 0.72 + sim.rnd() * 0.32;
        sim.events.push({ type: 'fish_burst', entityId: hooked.id, at: sim.elapsed });
      } else {
        sim.fishState = 'resting';
        sim.fishCycleTimer = 0.92 + sim.rnd() * 0.36;
        sim.events.push({ type: 'fish_rest', entityId: hooked.id, at: sim.elapsed });
      }
    }

    const isBursting = sim.fishState === 'bursting';
    let dTension = 0;
    if (sim.reelingHeld) {
      const pullBonus = isBursting ? hooked.pullForce * 0.65 : hooked.pullForce * 0.16;
      dTension = TENSION.riseRate + pullBonus;
      if (sim.shielded) {
        dTension *= 0.75;
      }
    } else {
      const burstDrag = isBursting ? hooked.pullForce * 0.35 : 0;
      dTension = -(TENSION.decayRate - burstDrag);
    }

    const rawNextTension = sim.tension + dTension * FIXED_DT;
    sim.tension = Math.max(TENSION.min, Number.isFinite(rawNextTension) ? rawNextTension : TENSION.init);

    // Reel progress when actively reeling
    if (sim.reelingHeld) {
      const inSweetZone = sim.tension >= TENSION.sweetLow && sim.tension <= TENSION.sweetHigh;
      const sweetMul = inSweetZone ? 1.35 : 1.0;
      const baseReelRate = 43 * hooked.resist;
      sim.reelProgress = Math.min(REEL_TARGET, sim.reelProgress + baseReelRate * sweetMul * FIXED_DT);
    } else if (isBursting) {
      sim.reelProgress = Math.max(0, sim.reelProgress - 2.5 * FIXED_DT);
    }

    // Visual position of hooked entity pulls toward surface
    const pRatio = clamp(sim.reelProgress / REEL_TARGET, 0, 1);
    const wiggle = Math.sin(sim.elapsed * (isBursting ? 24 : 11)) * (isBursting ? 0.24 : 0.1);
    const targetX = CAST_LANES[sim.laneIndex] + wiggle;
    const targetY = HOOK_REST_Y + (POND.ySurface - hooked.r - HOOK_REST_Y) * pRatio;
    hooked.x += (targetX - hooked.x) * Math.min(1, 9 * FIXED_DT);
    hooked.y += (targetY - hooked.y) * Math.min(1, 9 * FIXED_DT);
    clampEntityToPond(hooked);
    sim.hookX = hooked.x;
    sim.hookY = hooked.y;
    sim.bobberX = CAST_LANES[sim.laneIndex] + wiggle * 0.45;
    sim.bobberY = POND.ySurface - 0.08 + Math.sin(sim.elapsed * 18) * 0.04;

    // Tension snap check (with shielded carbon-fiber line save)
    if (sim.tension >= TENSION.snapAt) {
      if (sim.shielded && !sim.shieldSaved) {
        sim.tension = 66;
        sim.shieldSaved = true;
        sim.fishState = 'resting';
        sim.fishCycleTimer = 0.85;
        sim.events.push({ type: 'shield_save', tension: 66, entityId: hooked.id, at: sim.elapsed });
      } else {
        sim.tension = TENSION.snapAt;
        sim.phase = 'line_snap';
        sim.reelingHeld = false;
        sim.recoveryTimer = SNAP_RECOVERY_S;
        sim.lineSnaps += 1;
        hooked.fleeCooldown = 1.8;
        hooked.dir = hooked.x >= CAST_LANES[sim.laneIndex] ? 1 : -1;
        sim.events.push({ type: 'line_snap', entityId: hooked.id, at: sim.elapsed });
        return;
      }
    }

    // Catch check
    if (sim.reelProgress >= REEL_TARGET) {
      sim.reelProgress = REEL_TARGET;
      sim.phase = 'caught';
      sim.reelingHeld = false;
      sim.recoveryTimer = CATCH_RECOVERY_S;
      sim.score += hooked.points;
      if (hooked.isEcoCleanup) sim.ecoCleaned += 1;
      if (hooked.grantsItem) sim.caughtPouch = true;
      hooked.caught = true;
      sim.catches.push({
        id: hooked.id,
        type: hooked.type,
        name: hooked.name,
        points: hooked.points,
        isEcoCleanup: hooked.isEcoCleanup,
        grantsItem: hooked.grantsItem,
        at: sim.elapsed,
      });
      sim.events.push({
        type: 'caught',
        entityId: hooked.id,
        entityType: hooked.type,
        points: hooked.points,
        score: sim.score,
        at: sim.elapsed,
      });
      respawnReplacementEntity(sim, hooked);
    }
    return;
  }

  if (sim.phase === 'caught' || sim.phase === 'line_snap') {
    sim.recoveryTimer = Math.max(0, sim.recoveryTimer - FIXED_DT);
    if (sim.phase === 'caught') {
      const hooked = getHookedEntity(sim);
      if (hooked) {
        hooked.x += (POND.dockX - hooked.x) * Math.min(1, 10 * FIXED_DT);
        hooked.y = Math.min(POND.ySurface - hooked.r, hooked.y + 2.2 * FIXED_DT);
        sim.hookX = hooked.x;
        sim.hookY = hooked.y;
      }
    }
    if (sim.recoveryTimer <= 0) {
      finalizeToReadyOrFinish(sim);
    }
  }
}

export function stepFishingSimulation(sim, dt) {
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

export function computeFishingReward(sim) {
  const score = Math.max(0, Math.round(Number(sim?.score) || 0));
  const shielded = Boolean(sim?.shielded);
  const caughtPouch = Boolean(sim?.caughtPouch);
  const consumedShield = Boolean(sim?.shieldSaved);

  let tier = 'bronze';
  let baseCoins = MINIGAME_TIERS.bronze;
  let grantItem = false;
  let label = '池畔見習釣手';

  if (score >= 65) {
    tier = 'master';
    baseCoins = MINIGAME_TIERS.master;
    label = '校池金鱗釣神';
  } else if (score >= 44) {
    tier = 'gold';
    baseCoins = MINIGAME_TIERS.gold;
    label = '大溪垂釣達人';
  } else if (caughtPouch) {
    tier = 'gift';
    baseCoins = MINIGAME_TIERS.gift;
    grantItem = true;
    label = '校慶防水福袋驚喜';
  } else if (score >= 25) {
    tier = 'silver';
    baseCoins = MINIGAME_TIERS.silver;
    label = '熟練生態釣客';
  }

  const rawBonus = shielded ? MINIGAME_SHIELD_BONUS : 0;
  const coins = Math.min(MINIGAME_COIN_CAP, baseCoins + rawBonus);
  const shieldBonus = Math.max(0, coins - baseCoins);

  const catchCount = Array.isArray(sim?.catches) ? sim.catches.length : 0;
  const ecoCleaned = Math.max(0, Number(sim?.ecoCleaned) || 0);
  const summaryParts = [`總分 ${score} 分（釣獲 ${catchCount} 件`];
  if (ecoCleaned > 0) summaryParts[0] += `，含環保清池 ×${ecoCleaned}`;
  summaryParts[0] += '）';
  if (grantItem) {
    summaryParts.push(`獲得 ＋${coins} 金幣${shieldBonus ? `（含 🛡️ ＋${shieldBonus}）` : ''} ＋ 🎁 隨機道具 ×1！`);
  } else {
    summaryParts.push(`獲得 ＋${coins} 金幣${shieldBonus ? `（含 🛡️ ＋${shieldBonus}）` : ''}！`);
  }

  return {
    tier,
    coins,
    baseCoins,
    shieldBonus,
    shielded,
    grantItem,
    consumedShield,
    score,
    catches: catchCount,
    ecoCleaned,
    label,
    summary: summaryParts.join('，'),
  };
}

export function fastResolveFishing(sim) {
  if (!sim) return computeFishingReward({ score: 0 });
  let guard = 0;
  const maxSteps = Math.ceil((MAX_HARD_TIME + 1) / FIXED_DT);
  while (!sim.finished && guard < maxSteps) {
    if (sim.phase === 'ready') {
      // Pick lane closest to highest-point available entity
      let bestLane = sim.laneIndex;
      let bestScore = -Infinity;
      for (let i = 0; i < CAST_LANES.length; i++) {
        const lx = CAST_LANES[i];
        let laneVal = 0;
        for (const e of sim.entities) {
          if (e.caught || e.fleeCooldown > 0) continue;
          const dist = Math.abs(e.x - lx);
          laneVal = Math.max(laneVal, e.points - dist * 4);
        }
        if (laneVal > bestScore) {
          bestScore = laneVal;
          bestLane = i;
        }
      }
      selectCastLane(sim, bestLane);
      castFishingLine(sim);
    } else if (sim.phase === 'biting') {
      hookBitingFish(sim);
    } else if (sim.phase === 'reeling') {
      // Auto-angler holds inside sweet zone, releases near high danger
      if (sim.reelingHeld) {
        if (sim.tension >= (sim.fishState === 'bursting' ? 68 : 74)) {
          setReelingHeld(sim, false);
        }
      } else if (sim.tension <= 54) {
        setReelingHeld(sim, true);
      }
    }
    stepFixed(sim);
    guard++;
  }
  return computeFishingReward(sim);
}
