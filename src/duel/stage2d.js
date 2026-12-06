/**
 * Lightweight 2D Canvas FX layer for Tug-of-War & Tank minigames.
 * Handles ambient sunlit particles, parabolic aiming preview, projectile flight,
 * muzzle flash, tug-of-war dust puffs, and impact shockwaves at 60fps.
 */

const MAX_AMBIENT = 18;
const FLIGHT_DURATION_MS = 270;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function createAmbientParticle(mode, w, h, randomY = false) {
  const isTug = mode === 'tug';
  return {
    x: Math.random() * w,
    y: randomY ? Math.random() * h : h + 10,
    vx: (Math.random() - 0.5) * (isTug ? 18 : 14),
    vy: -(10 + Math.random() * (isTug ? 16 : 22)),
    size: 2 + Math.random() * 3.5,
    alpha: 0.25 + Math.random() * 0.45,
    phase: Math.random() * Math.PI * 2,
    color: isTug
      ? (Math.random() > 0.4 ? '#fff6b8' : '#ffd17a')
      : (Math.random() > 0.35 ? '#ffe79e' : '#ffad54'),
  };
}

export function createMiniStage2D(host, mode, { reduced = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  host.innerHTML = '';
  host.append(canvas);

  const ctx = canvas.getContext('2d');
  let activeMode = mode;
  let disposed = false;
  let rafId = 0;
  let frameCount = 0;
  let lastTime = performance.now();

  let aimState = null;
  let activeShot = null;
  const particles = [];
  const rings = [];
  const ambient = [];

  function ensureSize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(300, host.clientWidth || 720);
    const h = Math.max(200, host.clientHeight || 320);
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
  }

  function seedAmbient(w, h) {
    ambient.length = 0;
    for (let i = 0; i < MAX_AMBIENT; i++) {
      ambient.push(createAmbientParticle(activeMode, w, h, true));
    }
  }

  function spawnBurst(x, y, count, { colors, speed = 150, upBias = 60, sizeMin = 4, sizeMax = 10, life = 0.65, gravity = 220 }) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.3 + Math.random() * 0.9) * speed;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - upBias,
        size: sizeMin + Math.random() * (sizeMax - sizeMin),
        life: 0,
        maxLife: life * (0.75 + Math.random() * 0.5),
        gravity,
        color: colors[i % colors.length],
      });
    }
  }

  function computeBallisticPoints(w, h, { side = 'left', angle = 45, power = 45, distance = 240 }) {
    const safeDist = Math.max(100, Number(distance) || 240);
    const rad = clamp(Number(angle) || 45, 10, 80) * (Math.PI / 180);
    const v = Math.max(15, Number(power) || 45);
    const vx = v * Math.cos(rad);
    const vy = v * Math.sin(rad);
    const flight = (2 * vy) / 9.8;

    const dir = side === 'right' ? -1 : 1;
    const startX = side === 'right' ? w * 0.71 : w * 0.29;
    const muzzleY = h * 0.59;
    const groundY = h * 0.80;
    const spanX = w * 0.42;
    const heightScale = (h * 0.34) / safeDist;

    const points = [];
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const frac = i / steps;
      const t = flight * frac;
      const rangeSoFar = vx * t;
      const heightMeters = vy * t - 4.9 * t * t;
      const px = clamp(startX + dir * (rangeSoFar / safeDist) * spanX, w * 0.04, w * 0.96);
      const py = clamp(
        muzzleY + frac * (groundY - muzzleY) - heightMeters * heightScale,
        h * 0.19,
        groundY + 4
      );
      points.push([px, py]);
    }
    return points;
  }

  function drawAimPreview(w, h, timeSec) {
    if (activeMode !== 'tank' || !aimState) return;
    const pts = computeBallisticPoints(w, h, aimState);
    if (pts.length < 2) return;
    const target = pts[pts.length - 1];

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineDashOffset = -(timeSec * 38);
    ctx.setLineDash([8, 8]);

    // Outer warm glow
    ctx.strokeStyle = 'rgba(255, 145, 36, 0.36)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();

    // Inner bright dashed arc
    ctx.strokeStyle = '#fff5b8';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();

    // Pulsing target reticle on ground
    ctx.setLineDash([]);
    const pulse = 1 + Math.sin(timeSec * 7) * 0.14;
    const rx = 16 * pulse;
    const ry = 7 * pulse;
    ctx.fillStyle = 'rgba(255, 118, 48, 0.25)';
    ctx.beginPath();
    ctx.ellipse(target[0], target[1], rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ff6532';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(target[0], target[1], rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#fff4ba';
    ctx.beginPath();
    ctx.arc(target[0], target[1], 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawShotProjectile(w, h, now) {
    if (!activeShot) return;
    const elapsed = now - activeShot.startTime;
    const progress = clamp(elapsed / FLIGHT_DURATION_MS, 0, 1);
    const pts = computeBallisticPoints(w, h, activeShot);
    const fIdx = progress * (pts.length - 1);
    const i0 = Math.floor(fIdx);
    const i1 = Math.min(pts.length - 1, i0 + 1);
    const lerp = fIdx - i0;
    const x = pts[i0][0] + (pts[i1][0] - pts[i0][0]) * lerp;
    const y = pts[i0][1] + (pts[i1][1] - pts[i0][1]) * lerp;

    // Emit smoke trail while flying
    if (progress < 0.98 && Math.random() < 0.85) {
      particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 18,
        vy: -15 - Math.random() * 15,
        size: 5 + Math.random() * 5,
        life: 0,
        maxLife: 0.35,
        gravity: -20,
        color: progress > 0.6 ? 'rgba(255, 224, 150, 0.7)' : 'rgba(255, 248, 232, 0.65)',
      });
    }

    // Glowing cannonball
    ctx.save();
    const grad = ctx.createRadialGradient(x, y, 2, x, y, 16);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.4, '#ffe16b');
    grad.addColorStop(1, 'rgba(255, 110, 24, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2c364b';
    ctx.strokeStyle = '#fff5c8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    if (progress >= 1 && !activeShot.impacted) {
      activeShot.impacted = true;
      const impact = pts[pts.length - 1];
      if (activeShot.damage >= 10) {
        rings.push({ x: impact[0], y: impact[1], r: 8, maxR: 62, life: 0, maxLife: 0.45, color: '#ffcf5c' });
        spawnBurst(impact[0], impact[1], 24, {
          colors: ['#fff6bf', '#ffb13b', '#ff642e', '#6f7785'],
          speed: 210,
          upBias: 90,
          sizeMin: 5,
          sizeMax: 13,
          life: 0.68,
        });
      } else if (activeShot.damage >= 5) {
        rings.push({ x: impact[0], y: impact[1], r: 6, maxR: 42, life: 0, maxLife: 0.38, color: '#ffe588' });
        spawnBurst(impact[0], impact[1], 14, {
          colors: ['#fff4ba', '#ffa73b', '#8d96a3'],
          speed: 155,
          upBias: 65,
          sizeMin: 4,
          sizeMax: 9,
          life: 0.5,
        });
      } else {
        rings.push({ x: impact[0], y: impact[1], r: 4, maxR: 26, life: 0, maxLife: 0.35, color: '#e5d3a3' });
        spawnBurst(impact[0], impact[1], 12, {
          colors: ['#ebd9ac', '#c9b17b', '#fff5dc'],
          speed: 95,
          upBias: 55,
          sizeMin: 5,
          sizeMax: 10,
          life: 0.45,
          gravity: 160,
        });
      }
      activeShot = null;
    }
  }

  function renderFrame(now) {
    if (disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    const { w, h } = ensureSize();
    if (ambient.length === 0) seedAmbient(w, h);
    ctx.clearRect(0, 0, w, h);

    // 1. Ambient sunlit motes
    for (let i = 0; i < ambient.length; i++) {
      const p = ambient[i];
      p.x += p.vx * dt + Math.sin(now * 0.0015 + p.phase) * 8 * dt;
      p.y += p.vy * dt;
      if (p.y < -12 || p.x < -12 || p.x > w + 12) {
        ambient[i] = createAmbientParticle(activeMode, w, h, false);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Aim trajectory
    drawAimPreview(w, h, now / 1000);

    // 3. Expanding shockwave rings
    for (let i = rings.length - 1; i >= 0; i--) {
      const ring = rings[i];
      ring.life += dt;
      const t = ring.life / ring.maxLife;
      if (t >= 1) {
        rings.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = Math.max(1.5, 5 * (1 - t));
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r + (ring.maxR - ring.r) * t, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Particles (dust, sparks, smoke)
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const alpha = 1 - p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 5. Flying cannonball
    drawShotProjectile(w, h, now);

    frameCount += 1;
    host.dataset.frames = String(frameCount);
    if (!reduced) {
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  host.dataset.ready = 'true';
  host.dataset.frames = '0';
  host.dispatchEvent(new CustomEvent('scene-ready', { bubbles: true }));
  if (reduced) {
    renderFrame(performance.now());
  } else {
    rafId = requestAnimationFrame(renderFrame);
  }

  return {
    setMode(nextMode) {
      activeMode = nextMode;
      aimState = null;
      activeShot = null;
      particles.length = 0;
      rings.length = 0;
      const { w, h } = ensureSize();
      seedAmbient(w, h);
    },
    setAim(angle, power, side = 'left', distance = 240) {
      aimState = { side, angle, power, distance };
      if (reduced) renderFrame(performance.now());
    },
    clearAim() {
      aimState = null;
      if (reduced) renderFrame(performance.now());
    },
    triggerTugPull(winnerSide = 'left') {
      const { w, h } = ensureSize();
      const footX = winnerSide === 'right' ? w * 0.72 : w * 0.28;
      const footY = h * 0.84;
      // Foot dust puff + rope tension gold sparks at center flag
      spawnBurst(footX, footY, 12, {
        colors: ['#fff6d8', '#e6d39c', '#ffffff'],
        speed: 95,
        upBias: 42,
        sizeMin: 5,
        sizeMax: 11,
        life: 0.5,
        gravity: 90,
      });
      spawnBurst(w * 0.5, h * 0.64, 10, {
        colors: ['#ffe878', '#ff8247', '#ffffff'],
        speed: 135,
        upBias: 55,
        sizeMin: 3,
        sizeMax: 6,
        life: 0.45,
        gravity: 160,
      });
      if (reduced) renderFrame(performance.now());
    },
    triggerTankShot({ side = 'left', angle = 45, power = 45, distance = 240, damage = 0 } = {}) {
      aimState = null;
      const { w, h } = ensureSize();
      const muzzleX = side === 'right' ? w * 0.71 : w * 0.29;
      const muzzleY = h * 0.59;
      rings.push({ x: muzzleX, y: muzzleY, r: 4, maxR: 28, life: 0, maxLife: 0.22, color: '#fff3a8' });
      spawnBurst(muzzleX, muzzleY, 10, {
        colors: ['#ffffff', '#ffe47a', '#ff9933'],
        speed: 110,
        upBias: 30,
        sizeMin: 4,
        sizeMax: 9,
        life: 0.35,
        gravity: 60,
      });
      activeShot = {
        side,
        angle,
        power,
        distance,
        damage,
        startTime: performance.now(),
        impacted: false,
      };
      if (reduced) renderFrame(performance.now());
    },
    update() {
      if (reduced) renderFrame(performance.now());
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      particles.length = 0;
      rings.length = 0;
      ambient.length = 0;
      canvas.remove();
      host.dataset.ready = '';
      host.dataset.frames = '';
    },
  };
}
