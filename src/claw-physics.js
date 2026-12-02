import { MINIGAME_TIERS, MINIGAME_COIN_CAP, MINIGAME_SHIELD_BONUS } from './minigames/booth-tiles.js';

export const FIXED_DT = 1 / 60;
export const MAX_TRIES = 3;
export const ROUND_DURATION = 20.0;
export const MAX_HARD_TIME = 22.0;
export const INPUT_DEBOUNCE_S = 0.16;

export const CABINET = Object.freeze({
  xMin: -4.2,
  xMax: 4.2,
  yFloor: -3.2,
  yCeiling: 3.6,
  chuteWallX: -2.35,
  chuteLipY: -1.45,
});

export const CLAW = Object.freeze({
  startX: 0.4,
  topY: 2.95,
  minGrabY: -2.45,
  moveSpeed: 4.4,
  dropSpeed: 5.8,
  liftSpeed: 4.2,
  returnSpeed: 4.6,
  grabRadius: 0.68,
});

export const AIM_MIN_X = -1.80;
export const AIM_MAX_X = 3.65;

const CHUTE_DROP_X = -3.25;
const PIT_MIN_X = -1.75;
const PIT_MAX_X = 3.55;
const GRAVITY_Y = -14.5;

export const CLAW_PRIZE_TYPES = Object.freeze({
  'golden-mascot': Object.freeze({
    id: 'golden-mascot',
    name: '金品小溪羽布偶',
    r: 0.56,
    mass: 1.35,
    points: 30,
    slipFactor: 0.28,
    grantsItem: false,
  }),
  'campus-bear': Object.freeze({
    id: 'campus-bear',
    name: '劍道小隊長玩偶',
    r: 0.54,
    mass: 1.15,
    points: 22,
    slipFactor: 0.20,
    grantsItem: false,
  }),
  'owl-plush': Object.freeze({
    id: 'owl-plush',
    name: '貓頭鷹學霸布偶',
    r: 0.48,
    mass: 0.95,
    points: 18,
    slipFactor: 0.16,
    grantsItem: false,
  }),
  'story-capsule': Object.freeze({
    id: 'story-capsule',
    name: '金彩扭蛋球',
    r: 0.42,
    mass: 0.85,
    points: 16,
    slipFactor: 0.14,
    grantsItem: false,
  }),
  'tool-pouch': Object.freeze({
    id: 'tool-pouch',
    name: '校慶道具福袋',
    r: 0.44,
    mass: 0.90,
    points: 12,
    slipFactor: 0.18,
    grantsItem: true,
  }),
});

const INITIAL_LINEUP = Object.freeze([
  'golden-mascot',
  'campus-bear',
  'owl-plush',
  'owl-plush',
  'story-capsule',
  'story-capsule',
  'tool-pouch',
  'campus-bear',
]);

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function seededPrng(seed) {
  let state = (Number(seed) || 1) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clampPrizeInPit(prize) {
  const minX = Math.max(PIT_MIN_X, CABINET.chuteWallX + prize.r + 0.02);
  const maxX = Math.min(PIT_MAX_X, CABINET.xMax - prize.r - 0.02);
  prize.x = clamp(prize.x, minX, maxX);
  prize.y = clamp(prize.y, CABINET.yFloor + prize.r, -1.52);
}

/**
 * Deterministically generates 8 prizes settled via 25-step circle relaxation inside [-1.75, 3.55].
 */
export function generateClawPrizes(seed = 2026) {
  const rnd = seededPrng(seed);
  const order = [...INITIAL_LINEUP];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }

  const span = PIT_MAX_X - PIT_MIN_X;
  const prizes = order.map((type, idx) => {
    const spec = CLAW_PRIZE_TYPES[type];
    const slotFrac = (idx + 0.5) / order.length;
    const x = PIT_MIN_X + slotFrac * span + (rnd() - 0.5) * 0.45;
    const y = CABINET.yFloor + spec.r + (idx % 2) * 0.42 + rnd() * 0.28;
    const prize = {
      id: `prize-${idx}-${type}`,
      type,
      name: spec.name,
      r: spec.r,
      mass: spec.mass,
      points: spec.points,
      slipFactor: spec.slipFactor,
      grantsItem: Boolean(spec.grantsItem),
      x,
      y,
      vx: 0,
      vy: 0,
      tilt: (rnd() - 0.5) * 0.24,
      grabbed: false,
      falling: false,
      inChute: false,
      caught: false,
    };
    clampPrizeInPit(prize);
    return prize;
  });

  // 25-step deterministic circle-relaxation settling
  for (let iter = 0; iter < 25; iter++) {
    for (const p of prizes) {
      p.y -= 0.09;
      clampPrizeInPit(p);
    }
    for (let i = 0; i < prizes.length; i++) {
      for (let j = i + 1; j < prizes.length; j++) {
        const a = prizes[i];
        const b = prizes[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let dist2 = dx * dx + dy * dy;
        const minDist = a.r + b.r + 0.03;
        if (dist2 < minDist * minDist) {
          if (dist2 < 1e-6) {
            dx = i % 2 === 0 ? 0.02 : -0.02;
            dy = 0.04;
            dist2 = dx * dx + dy * dy;
          }
          const dist = Math.sqrt(dist2);
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) * 0.52;
          const totalMass = a.mass + b.mass;
          const wA = b.mass / totalMass;
          const wB = a.mass / totalMass;
          a.x -= nx * overlap * wA;
          a.y -= ny * overlap * wA;
          b.x += nx * overlap * wB;
          b.y += ny * overlap * wB;
          clampPrizeInPit(a);
          clampPrizeInPit(b);
        }
      }
    }
  }

  return prizes;
}

export function computeGripAssessment(sim, prize, clawX = sim.clawX, phi = sim.phi) {
  const align = clamp(1 - Math.abs(clawX - prize.x) / (prize.r + 0.45), 0, 1);
  const rawGrip = align - prize.slipFactor - 0.08 * Math.abs(phi);
  const gripScore = rawGrip + (sim.shielded ? 0.25 : 0);
  return { align, rawGrip, gripScore };
}

export function previewAimTarget(sim) {
  if (!sim || !Array.isArray(sim.prizes)) return null;
  let best = null;
  let bestAlign = 0;
  for (const p of sim.prizes) {
    if (p.caught || p.falling || p.grabbed) continue;
    const align = clamp(1 - Math.abs(sim.clawX - p.x) / (p.r + 0.45), 0, 1);
    if (align > bestAlign || (align === bestAlign && best && p.y > best.y)) {
      bestAlign = align;
      best = p;
    }
  }
  if (!best || bestAlign <= 0.02) return null;
  const { align, rawGrip, gripScore } = computeGripAssessment(sim, best);
  return { prize: best, align, rawGrip, gripScore };
}

export function createClawSimulation({ seed = 2026, shielded = false } = {}) {
  return {
    seed: Number(seed) || 2026,
    shielded: Boolean(shielded),
    shieldTriggered: false,
    state: 'aiming',
    stateTimer: 0,
    clawX: CLAW.startX,
    clawY: CLAW.topY,
    clawVx: 0,
    phi: 0,
    phiVel: 0,
    clawOpen: 1,
    moveDir: 0,
    triesLeft: MAX_TRIES,
    triesUsed: 0,
    score: 0,
    caughtPrizes: [],
    caughtToolPouch: false,
    elapsed: 0,
    accumulator: 0,
    lastDropAt: -10,
    grabbedPrizeId: null,
    grabResult: null,
    slipY: null,
    lastGripScore: null,
    lastAlign: null,
    finished: false,
    prizes: generateClawPrizes(seed),
    events: [],
  };
}

export function setClawMove(sim, dir) {
  if (!sim) return 0;
  sim.moveDir = dir < 0 ? -1 : dir > 0 ? 1 : 0;
  return sim.moveDir;
}

export function dropClaw(sim) {
  if (!sim || sim.finished || sim.state !== 'aiming') return false;
  if (sim.triesLeft <= 0) return false;
  if (sim.elapsed - sim.lastDropAt < INPUT_DEBOUNCE_S) return false;

  sim.lastDropAt = sim.elapsed;
  sim.triesLeft -= 1;
  sim.triesUsed += 1;
  sim.moveDir = 0;
  sim.clawVx = 0;
  sim.state = 'dropping';
  sim.stateTimer = 0;
  sim.grabbedPrizeId = null;
  sim.grabResult = null;
  sim.slipY = null;
  sim.events.push({ type: 'drop', tryNumber: sim.triesUsed, x: sim.clawX, at: sim.elapsed });
  return true;
}

function findGrabCandidate(sim) {
  let best = null;
  let bestScore = -Infinity;
  for (const p of sim.prizes) {
    if (p.caught || p.falling || p.grabbed) continue;
    const dx = Math.abs(sim.clawX - p.x);
    const dy = Math.abs((sim.clawY - 0.24) - p.y);
    const dist = Math.hypot(dx, dy);
    if (dist <= CLAW.grabRadius + p.r * 0.42 && dx <= p.r + 0.45) {
      const align = clamp(1 - dx / (p.r + 0.45), 0, 1);
      const rank = align + p.y * 0.15;
      if (rank > bestScore) {
        bestScore = rank;
        best = p;
      }
    }
  }
  return best;
}

function updatePendulum(sim, ax) {
  const omega2 = 18.0;
  const damping = sim.shielded ? 5.6 : 4.0;
  const drive = sim.shielded ? 0.6 : 1.0;
  const alpha = -omega2 * Math.sin(sim.phi) - damping * sim.phiVel - drive * 0.045 * ax;
  sim.phiVel += alpha * FIXED_DT;
  sim.phi = clamp(sim.phi + sim.phiVel * FIXED_DT, -0.55, 0.55);
}

function stepFallingPrizes(sim) {
  for (const p of sim.prizes) {
    if (!p.falling) continue;
    p.vy += GRAVITY_Y * FIXED_DT;
    p.x += p.vx * FIXED_DT;
    p.y += p.vy * FIXED_DT;

    if (p.inChute) {
      p.x = clamp(p.x, CABINET.xMin + p.r + 0.05, CABINET.chuteWallX - p.r - 0.05);
      if (p.y <= CABINET.chuteLipY - 0.35) {
        p.falling = false;
        p.inChute = false;
        p.caught = true;
        p.vx = 0;
        p.vy = 0;
        sim.score += p.points;
        sim.caughtPrizes.push(p.type);
        if (p.grantsItem) sim.caughtToolPouch = true;
        sim.events.push({
          type: 'score',
          prizeId: p.id,
          prizeType: p.type,
          name: p.name,
          points: p.points,
          totalScore: sim.score,
          grantsItem: Boolean(p.grantsItem),
          at: sim.elapsed,
        });
      }
    } else {
      clampPrizeInPit(p);
      for (const other of sim.prizes) {
        if (other === p || other.caught || other.grabbed || other.falling) continue;
        const dx = p.x - other.x;
        const dy = p.y - other.y;
        const minDist = p.r + other.r + 0.02;
        const d2 = dx * dx + dy * dy;
        if (d2 < minDist * minDist && d2 > 1e-6) {
          const d = Math.sqrt(d2);
          const nx = dx / d;
          const ny = dy / d;
          p.x += nx * (minDist - d);
          p.y += ny * (minDist - d);
          clampPrizeInPit(p);
          const vn = p.vx * nx + p.vy * ny;
          if (vn < 0) {
            p.vx -= 1.25 * vn * nx;
            p.vy -= 1.25 * vn * ny;
          }
        }
      }
      if (p.y <= CABINET.yFloor + p.r + 0.01) {
        p.y = CABINET.yFloor + p.r;
        if (Math.abs(p.vy) < 1.2) {
          p.falling = false;
          p.vx = 0;
          p.vy = 0;
        } else {
          p.vy = -p.vy * 0.25;
          p.vx *= 0.6;
        }
      }
    }
  }
}

function settlePendingChutePrizes(sim) {
  for (const p of sim.prizes) {
    if (p.inChute && !p.caught) {
      p.falling = false;
      p.inChute = false;
      p.caught = true;
      p.vx = 0;
      p.vy = 0;
      sim.score += p.points;
      sim.caughtPrizes.push(p.type);
      if (p.grantsItem) sim.caughtToolPouch = true;
      sim.events.push({
        type: 'score',
        prizeId: p.id,
        prizeType: p.type,
        name: p.name,
        points: p.points,
        totalScore: sim.score,
        grantsItem: Boolean(p.grantsItem),
        at: sim.elapsed,
      });
    }
  }
}

function finishSim(sim, reason) {
  if (sim.finished) return;
  settlePendingChutePrizes(sim);
  sim.finished = true;
  sim.state = 'finished';
  sim.moveDir = 0;
  sim.clawVx = 0;
  sim.events.push({ type: 'finished', reason, score: sim.score, at: sim.elapsed });
}

function stepFixed(sim) {
  if (sim.finished) return;
  sim.elapsed += FIXED_DT;
  sim.stateTimer += FIXED_DT;

  stepFallingPrizes(sim);

  if (sim.elapsed >= MAX_HARD_TIME) {
    finishSim(sim, 'hard_timeout');
    return;
  }

  if (sim.state === 'aiming') {
    if (sim.elapsed >= ROUND_DURATION) {
      finishSim(sim, 'round_timeout');
      return;
    }
    const prevVx = sim.clawVx;
    const targetVx = sim.moveDir * CLAW.moveSpeed;
    const blend = Math.min(1, 22 * FIXED_DT);
    sim.clawVx += (targetVx - sim.clawVx) * blend;
    const ax = (sim.clawVx - prevVx) / FIXED_DT;
    sim.clawX += sim.clawVx * FIXED_DT;

    if (sim.clawX <= AIM_MIN_X) {
      sim.clawX = AIM_MIN_X;
      if (sim.clawVx < 0) sim.clawVx = 0;
    } else if (sim.clawX >= AIM_MAX_X) {
      sim.clawX = AIM_MAX_X;
      if (sim.clawVx > 0) sim.clawVx = 0;
    }

    updatePendulum(sim, ax);
    sim.clawOpen += (1 - sim.clawOpen) * Math.min(1, 14 * FIXED_DT);
    return;
  }

  if (sim.state === 'dropping') {
    updatePendulum(sim, 0);
    sim.clawY -= CLAW.dropSpeed * FIXED_DT;
    sim.clawOpen += (1 - sim.clawOpen) * Math.min(1, 12 * FIXED_DT);

    let hitPrize = false;
    for (const p of sim.prizes) {
      if (p.caught || p.falling || p.grabbed) continue;
      if (
        Math.abs(sim.clawX - p.x) <= p.r + 0.36 &&
        sim.clawY - 0.18 <= p.y + p.r * 0.62
      ) {
        hitPrize = true;
        break;
      }
    }

    if (hitPrize || sim.clawY <= CLAW.minGrabY) {
      if (sim.clawY < CLAW.minGrabY) sim.clawY = CLAW.minGrabY;
      sim.state = 'closing';
      sim.stateTimer = 0;
    }
    return;
  }

  if (sim.state === 'closing') {
    updatePendulum(sim, 0);
    sim.clawOpen += (0.14 - sim.clawOpen) * Math.min(1, 16 * FIXED_DT);
    if (sim.stateTimer >= 0.28) {
      const target = findGrabCandidate(sim);
      if (target) {
        const { align, rawGrip, gripScore } = computeGripAssessment(sim, target);
        sim.lastAlign = align;
        sim.lastGripScore = gripScore;

        if (gripScore >= 0.48) {
          sim.grabbedPrizeId = target.id;
          sim.grabResult = 'hold';
          target.grabbed = true;
          if (sim.shielded && rawGrip < 0.48) {
            sim.shieldTriggered = true;
            sim.events.push({
              type: 'shield_save',
              prizeId: target.id,
              prizeType: target.type,
              gripScore,
              at: sim.elapsed,
            });
          }
          sim.events.push({
            type: 'grab',
            prizeId: target.id,
            prizeType: target.type,
            gripScore,
            align,
            at: sim.elapsed,
          });
        } else if (gripScore >= 0.25) {
          sim.grabbedPrizeId = target.id;
          sim.grabResult = 'slip';
          target.grabbed = true;
          const t = clamp((gripScore - 0.25) / 0.23, 0, 1);
          sim.slipY = -0.3 + t * 1.45;
          sim.events.push({
            type: 'grab',
            prizeId: target.id,
            prizeType: target.type,
            gripScore,
            align,
            at: sim.elapsed,
          });
        } else {
          sim.grabbedPrizeId = null;
          sim.grabResult = 'miss';
          sim.events.push({
            type: 'miss',
            prizeId: target.id,
            gripScore,
            align,
            at: sim.elapsed,
          });
        }
      } else {
        sim.lastAlign = 0;
        sim.lastGripScore = 0;
        sim.grabbedPrizeId = null;
        sim.grabResult = 'miss';
        sim.events.push({ type: 'miss', gripScore: 0, align: 0, at: sim.elapsed });
      }
      sim.state = 'lifting';
      sim.stateTimer = 0;
    }
    return;
  }

  if (sim.state === 'lifting') {
    updatePendulum(sim, 0);
    sim.clawY += CLAW.liftSpeed * FIXED_DT;

    const held = sim.grabbedPrizeId
      ? sim.prizes.find(p => p.id === sim.grabbedPrizeId)
      : null;

    if (held) {
      held.x = sim.clawX + Math.sin(sim.phi) * 0.35;
      held.y = sim.clawY - 0.42;

      if (sim.grabResult === 'slip' && sim.slipY !== null && sim.clawY >= sim.slipY) {
        held.grabbed = false;
        held.falling = true;
        held.inChute = false;
        held.vy = -0.4;
        held.vx = sim.clawX < 0 ? 0.32 : -0.32;
        sim.grabbedPrizeId = null;
        sim.clawOpen = 0.78;
        sim.events.push({
          type: 'slip',
          prizeId: held.id,
          prizeType: held.type,
          name: held.name,
          x: held.x,
          y: held.y,
          at: sim.elapsed,
        });
      }
    }

    if (sim.clawY >= CLAW.topY) {
      sim.clawY = CLAW.topY;
      if (sim.grabbedPrizeId && sim.grabResult === 'hold') {
        sim.state = 'returning';
      } else {
        sim.state = 'resetting';
      }
      sim.stateTimer = 0;
    }
    return;
  }

  if (sim.state === 'returning') {
    const prevVx = sim.clawVx;
    sim.clawVx = -CLAW.returnSpeed;
    const ax = (sim.clawVx - prevVx) / FIXED_DT;
    sim.clawX += sim.clawVx * FIXED_DT;
    updatePendulum(sim, ax);

    const held = sim.grabbedPrizeId
      ? sim.prizes.find(p => p.id === sim.grabbedPrizeId)
      : null;
    if (held) {
      held.x = sim.clawX + Math.sin(sim.phi) * 0.35;
      held.y = sim.clawY - 0.42;
    }

    if (sim.clawX <= CHUTE_DROP_X) {
      sim.clawX = CHUTE_DROP_X;
      sim.clawVx = 0;
      sim.state = 'releasing';
      sim.stateTimer = 0;
      if (held) {
        held.grabbed = false;
        held.falling = true;
        held.inChute = true;
        held.x = CHUTE_DROP_X;
        held.vx = 0;
        held.vy = -1.4;
        sim.grabbedPrizeId = null;
      }
    }
    return;
  }

  if (sim.state === 'releasing') {
    updatePendulum(sim, 0);
    sim.clawOpen += (1 - sim.clawOpen) * Math.min(1, 16 * FIXED_DT);
    const chutePending = sim.prizes.some(p => p.inChute && !p.caught);
    if (!chutePending && sim.stateTimer >= 0.25) {
      sim.state = 'resetting';
      sim.stateTimer = 0;
    }
    return;
  }

  if (sim.state === 'resetting') {
    sim.clawOpen += (1 - sim.clawOpen) * Math.min(1, 14 * FIXED_DT);
    const dx = CLAW.startX - sim.clawX;
    const stepX = CLAW.returnSpeed * FIXED_DT;
    const prevVx = sim.clawVx;
    if (Math.abs(dx) <= stepX) {
      sim.clawX = CLAW.startX;
      sim.clawVx = 0;
    } else {
      const dir = dx > 0 ? 1 : -1;
      sim.clawVx = dir * CLAW.returnSpeed;
      sim.clawX += dir * stepX;
    }
    updatePendulum(sim, (sim.clawVx - prevVx) / FIXED_DT);

    const anyFalling = sim.prizes.some(p => p.falling);
    const allCaught = sim.prizes.every(p => p.caught);
    if (Math.abs(sim.clawX - CLAW.startX) < 0.02 && !anyFalling) {
      sim.clawX = CLAW.startX;
      sim.clawVx = 0;
      if (sim.triesLeft <= 0 || allCaught) {
        finishSim(sim, allCaught ? 'cleared' : 'tries_exhausted');
      } else {
        sim.state = 'aiming';
        sim.stateTimer = 0;
        sim.lastGripScore = null;
        sim.lastAlign = null;
      }
    }
  }
}

export function stepClawSimulation(sim, dt) {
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

export function computeClawReward(sim) {
  const score = Math.max(0, Number(sim?.score) || 0);
  const shielded = Boolean(sim?.shielded);
  const caughtToolPouch = Boolean(sim?.caughtToolPouch);

  let tier = 'bronze';
  let baseCoins = MINIGAME_TIERS.bronze;
  let grantItem = false;
  let label = '園遊會參加紀念賞';

  if (score >= 60) {
    tier = 'master';
    baseCoins = MINIGAME_TIERS.master;
    label = '神手夾王！金品滿載';
  } else if (score >= 40) {
    tier = 'gold';
    baseCoins = MINIGAME_TIERS.gold;
    label = '校慶夾娃娃高手';
  } else if (caughtToolPouch) {
    tier = 'gift';
    baseCoins = MINIGAME_TIERS.gift;
    grantItem = true;
    label = '校慶驚喜道具福袋';
  } else if (score >= 22) {
    tier = 'silver';
    baseCoins = MINIGAME_TIERS.silver;
    label = '閃亮玩偶戰利品';
  }

  const rawBonus = shielded ? MINIGAME_SHIELD_BONUS : 0;
  const coins = Math.min(MINIGAME_COIN_CAP, baseCoins + rawBonus);
  const shieldBonus = Math.max(0, coins - baseCoins);
  const consumedShield = Boolean(shielded && sim?.shieldTriggered);

  return {
    tier,
    score,
    coins,
    baseCoins,
    shieldBonus,
    shielded,
    consumedShield,
    grantItem,
    caughtPrizes: Array.isArray(sim?.caughtPrizes) ? [...sim.caughtPrizes] : [],
    label,
  };
}

export function fastResolveClaw(sim) {
  if (!sim) return computeClawReward(null);
  let guard = 0;
  while (!sim.finished && guard < 4000) {
    guard++;
    if (sim.state === 'aiming' && sim.triesLeft > 0) {
      const candidates = sim.prizes
        .filter(p => !p.caught && !p.falling && !p.grabbed)
        .sort((a, b) => (b.points / (1 + b.slipFactor)) - (a.points / (1 + a.slipFactor)));
      const target = candidates[0];
      if (target) {
        const clampedTargetX = clamp(target.x, AIM_MIN_X, AIM_MAX_X);
        const dx = clampedTargetX - sim.clawX;
        if (Math.abs(dx) > 0.08) {
          setClawMove(sim, dx > 0 ? 1 : -1);
        } else {
          setClawMove(sim, 0);
          if (Math.abs(sim.phi) <= 0.08 || sim.elapsed >= ROUND_DURATION - 1.5) {
            dropClaw(sim);
          }
        }
      }
    }
    stepFixed(sim);
  }
  if (!sim.finished) {
    finishSim(sim, 'guard_timeout');
  }
  return computeClawReward(sim);
}
