import { ROUTE } from './data.js';

export const BOARD_HALF_W = 4.6;
export const BOARD_TOP_Y = 6.4;
export const BOARD_BOTTOM_Y = -6.6;
export const SLOT_LINE_Y = -5.45;
export const DIVIDER_TOP_Y = -4.75;
export const MARBLE_R = 0.33;
export const FIXED_DT = 1 / 60;
export const GRAVITY_Y = -13.6;
export const MAX_SPEED = 13.8;
export const MAX_NUDGES = 2;
export const NUDGE_COOLDOWN_MS = 1600;
export const NUDGE_IMPULSE = 3.5;

export const LAUNCH_GATES = [-3.2, -1.6, 0, 1.6, 3.2];
export const SLOT_DIVIDERS_X = [-2.76, -0.92, 0.92, 2.76];

export const SLOTS = [
  { id: 'star', label: '校園補給', coins: 15, shieldBonus: 10, item: false, icon: '★' },
  { id: 'silver', label: '閃亮零用金', coins: 25, shieldBonus: 10, item: false, icon: '🪙' },
  { id: 'trophy', label: '金品冠軍杯', coins: 50, shieldBonus: 10, item: false, icon: '🏆' },
  { id: 'medal', label: '活力獎勵金', coins: 35, shieldBonus: 10, item: false, icon: '⭐' },
  { id: 'gift', label: '校慶道具禮盒', coins: 20, shieldBonus: 10, item: true, icon: '🎁' },
];

export const BELL_BUMPERS = [
  { id: 'bell-left', x: -2.45, y: 2.55, r: 0.56 },
  { id: 'bell-top', x: -0.95, y: 3.45, r: 0.56 },
  { id: 'bell-right', x: 0.55, y: 2.25, r: 0.58 },
];

export const SPINNERS = [
  { id: 'spin-left', x: -2.05, y: -0.35, bladeLen: 1.05, speed: 1.85, initAngle: 0.25 },
  { id: 'spin-mid', x: 0.25, y: 0.65, bladeLen: 1.08, speed: -1.95, initAngle: 0.9 },
];

export const RULER_RAMPS = [
  { id: 'ramp-top-mid', ax: -0.35, ay: 4.15, bx: 1.6, by: 3.45 },
  { id: 'ramp-top-right', ax: 4.55, ay: 3.1, bx: 2.65, by: 2.05 },
  { id: 'ramp-mid-left', ax: -4.55, ay: -1.35, bx: -2.85, by: -2.55 },
  { id: 'ramp-mid-center', ax: -1.1, ay: -2.05, bx: 0.85, by: -2.55 },
  { id: 'ramp-low-right', ax: 4.55, ay: -1.95, bx: 2.9, by: -2.85 },
];

export const BOOST_RAMP = { xMin: 1.35, xMax: 2.55, yMin: -2.15, yMax: 0.4 };
export const GLUE_POOL = { x: 3.2, y: -0.75, rx: 1.02, ry: 0.72 };

function seededPrng(seed) {
  let state = (Number(seed) || 1) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function marbleBoothCandidates() {
  const candidates = ROUTE.filter(t => t.type === 'coin' && !t.junction && !t.roomId && t.index > 10);
  if (candidates.length < 4) return candidates.map(t => t.index);
  return [
    candidates[Math.floor(candidates.length * 0.08)].index,
    candidates[Math.floor(candidates.length * 0.34)].index,
    candidates[Math.floor(candidates.length * 0.62)].index,
    candidates[Math.floor(candidates.length * 0.86)].index,
  ];
}

export const MARBLE_BOOTH_TILES = marbleBoothCandidates();

export function isMarbleBoothTile(tileIndex) {
  return MARBLE_BOOTH_TILES.includes(tileIndex);
}

export function computeSlotReward(slotIndex, shielded = false) {
  const safeIndex = Math.max(0, Math.min(SLOTS.length - 1, Number(slotIndex) || 0));
  const slot = SLOTS[safeIndex];
  const bonus = shielded ? slot.shieldBonus : 0;
  return {
    slotIndex: safeIndex,
    slot,
    coins: slot.coins + bonus,
    shieldBonus: bonus,
    grantItem: Boolean(slot.item),
  };
}

function resolveSegmentCollision(ball, ax, ay, bx, by, radius, restitution = 0.68) {
  const abx = bx - ax;
  const aby = by - ay;
  const abLen2 = abx * abx + aby * aby || 1e-6;
  const t = Math.max(0, Math.min(1, ((ball.x - ax) * abx + (ball.y - ay) * aby) / abLen2));
  const cx = ax + t * abx;
  const cy = ay + t * aby;
  let dx = ball.x - cx;
  let dy = ball.y - cy;
  const dist2 = dx * dx + dy * dy;
  if (dist2 >= radius * radius) return false;
  const dist = Math.sqrt(dist2) || 1e-4;
  dx /= dist;
  dy /= dist;
  const overlap = radius - dist;
  ball.x += dx * overlap;
  ball.y += dy * overlap;
  const vn = ball.vx * dx + ball.vy * dy;
  if (vn < 0) {
    ball.vx -= (1 + restitution) * vn * dx;
    ball.vy -= (1 + restitution) * vn * dy;
  }
  return true;
}

export function createMarbleSimulation({ gateIndex = 2, seed = 2026, shielded = false } = {}) {
  const safeGate = Math.max(0, Math.min(LAUNCH_GATES.length - 1, Number(gateIndex) || 0));
  const rnd = seededPrng(seed + safeGate * 131);
  return {
    gateIndex: safeGate,
    shielded: Boolean(shielded),
    x: LAUNCH_GATES[safeGate],
    y: 5.55,
    vx: (rnd() - 0.5) * 0.65,
    vy: -1.1 - rnd() * 0.45,
    elapsed: 0,
    accumulator: 0,
    finished: false,
    slotIndex: null,
    nudgesLeft: MAX_NUDGES,
    lastNudgeTime: -10,
    stuckTime: 0,
    bellFlashUntil: {},
    boostCooldown: 0,
    glueCooldown: 0,
    spinners: SPINNERS.map(s => ({ ...s, angle: s.initAngle })),
    events: [],
    rnd,
  };
}

export function nudgeMarble(sim, dir) {
  if (!sim || sim.finished || sim.nudgesLeft <= 0) return false;
  if (sim.elapsed - sim.lastNudgeTime < NUDGE_COOLDOWN_MS / 1000) return false;
  const sign = dir < 0 ? -1 : 1;
  sim.vx = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, sim.vx + sign * NUDGE_IMPULSE));
  sim.vy = Math.min(3.5, sim.vy + 0.65);
  sim.nudgesLeft -= 1;
  sim.lastNudgeTime = sim.elapsed;
  sim.events.push({ type: 'nudge', dir: sign, at: sim.elapsed });
  return true;
}

function stepFixed(sim) {
  if (sim.finished) return;
  sim.elapsed += FIXED_DT;
  sim.boostCooldown = Math.max(0, sim.boostCooldown - FIXED_DT);
  sim.glueCooldown = Math.max(0, sim.glueCooldown - FIXED_DT);

  // Advance spinning chalkboard erasers
  for (const s of sim.spinners) {
    s.angle += s.speed * FIXED_DT;
  }

  // Gravity + air drag
  sim.vy += GRAVITY_Y * FIXED_DT;
  sim.vx *= 0.996;
  sim.vy *= 0.996;

  // Boost ramp
  if (
    sim.x >= BOOST_RAMP.xMin && sim.x <= BOOST_RAMP.xMax &&
    sim.y >= BOOST_RAMP.yMin && sim.y <= BOOST_RAMP.yMax
  ) {
    sim.vy -= 18 * FIXED_DT;
    if (sim.boostCooldown <= 0) {
      sim.boostCooldown = 0.65;
      sim.events.push({ type: 'boost', at: sim.elapsed });
    }
  }

  // Sticky green glue puddle (bypassed cleanly if shielded)
  const gx = (sim.x - GLUE_POOL.x) / GLUE_POOL.rx;
  const gy = (sim.y - GLUE_POOL.y) / GLUE_POOL.ry;
  if (gx * gx + gy * gy <= 1) {
    if (!sim.shielded) {
      sim.vx *= 0.88;
      sim.vy *= 0.88;
      if (sim.glueCooldown <= 0) {
        sim.glueCooldown = 0.8;
        sim.events.push({ type: 'glue', at: sim.elapsed });
      }
    } else if (sim.glueCooldown <= 0) {
      sim.glueCooldown = 0.9;
      sim.events.push({ type: 'shield_skim', at: sim.elapsed });
    }
  }

  // Clamp velocity before integrate
  const spd = Math.hypot(sim.vx, sim.vy);
  if (spd > MAX_SPEED) {
    const scale = MAX_SPEED / spd;
    sim.vx *= scale;
    sim.vy *= scale;
  }

  sim.x += sim.vx * FIXED_DT;
  sim.y += sim.vy * FIXED_DT;

  // Outer walls
  if (sim.x < -BOARD_HALF_W + MARBLE_R) {
    sim.x = -BOARD_HALF_W + MARBLE_R;
    sim.vx = Math.abs(sim.vx) * 0.72 + 0.15;
  } else if (sim.x > BOARD_HALF_W - MARBLE_R) {
    sim.x = BOARD_HALF_W - MARBLE_R;
    sim.vx = -Math.abs(sim.vx) * 0.72 - 0.15;
  }
  if (sim.y > BOARD_TOP_Y - MARBLE_R) {
    sim.y = BOARD_TOP_Y - MARBLE_R;
    sim.vy = -Math.abs(sim.vy) * 0.5;
  }

  // Brass school-bell bumpers
  for (const bell of BELL_BUMPERS) {
    const dx = sim.x - bell.x;
    const dy = sim.y - bell.y;
    const minD = bell.r + MARBLE_R;
    const d2 = dx * dx + dy * dy;
    if (d2 < minD * minD) {
      const d = Math.sqrt(d2) || 1e-4;
      const nx = dx / d;
      const ny = dy / d;
      sim.x = bell.x + nx * minD;
      sim.y = bell.y + ny * minD;
      const vn = sim.vx * nx + sim.vy * ny;
      if (vn < 0) {
        sim.vx -= 1.85 * vn * nx;
        sim.vy -= 1.85 * vn * ny;
      }
      sim.vx += nx * 1.45 + (sim.rnd() - 0.5) * 0.35;
      sim.vy += ny * 1.45;
      sim.bellFlashUntil[bell.id] = sim.elapsed + 0.25;
      sim.events.push({ type: 'bell', id: bell.id, at: sim.elapsed });
    }
  }

  // Rotating chalkboard eraser blades (2 crossed segments per spinner)
  for (const spin of sim.spinners) {
    for (let k = 0; k < 2; k++) {
      const a = spin.angle + (k * Math.PI) / 2;
      const dx = Math.cos(a) * spin.bladeLen;
      const dy = Math.sin(a) * spin.bladeLen;
      if (resolveSegmentCollision(sim, spin.x - dx, spin.y - dy, spin.x + dx, spin.y + dy, MARBLE_R + 0.1, 0.82)) {
        sim.vx += -Math.sin(a) * spin.speed * 0.45;
        sim.vy += Math.cos(a) * spin.speed * 0.45;
        sim.events.push({ type: 'spinner', id: spin.id, at: sim.elapsed });
      }
    }
  }

  // Triangular set-square & wooden ramps
  for (const r of RULER_RAMPS) {
    resolveSegmentCollision(sim, r.ax, r.ay, r.bx, r.by, MARBLE_R + 0.08, 0.72);
  }

  // Bottom pocket divider walls
  for (const dxPos of SLOT_DIVIDERS_X) {
    resolveSegmentCollision(sim, dxPos, BOARD_BOTTOM_Y, dxPos, DIVIDER_TOP_Y, MARBLE_R + 0.08, 0.55);
  }

  // Anti-stuck safeguard above slots
  const postSpeed = Math.hypot(sim.vx, sim.vy);
  if (postSpeed < 0.65 && sim.y > DIVIDER_TOP_Y) {
    sim.stuckTime += FIXED_DT;
    if (sim.stuckTime > 0.75) {
      sim.stuckTime = 0;
      sim.vx += (sim.rnd() < 0.5 ? -1 : 1) * 2.4;
      sim.vy += 2.6;
      sim.events.push({ type: 'unstuck', at: sim.elapsed });
    }
  } else {
    sim.stuckTime = 0;
  }

  // Check pocket arrival
  if (sim.y <= SLOT_LINE_Y || sim.elapsed >= 16) {
    sim.y = Math.max(BOARD_BOTTOM_Y + MARBLE_R, sim.y);
    let slotIndex = 0;
    for (let i = 0; i < SLOT_DIVIDERS_X.length; i++) {
      if (sim.x > SLOT_DIVIDERS_X[i]) slotIndex = i + 1;
    }
    sim.finished = true;
    sim.slotIndex = slotIndex;
    sim.events.push({ type: 'landed', slotIndex, at: sim.elapsed });
  }
}

export function stepMarbleSimulation(sim, dt) {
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

export function fastResolveMarble(sim) {
  while (!sim.finished) {
    stepFixed(sim);
  }
  return computeSlotReward(sim.slotIndex, sim.shielded);
}
