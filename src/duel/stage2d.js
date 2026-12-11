/**
 * Lightweight 2D Canvas FX layer for Tug-of-War & Tank minigames.
 * Handles ambient sunlit particles, parabolic aiming preview, projectile flight,
 * muzzle flash, tug-of-war dust puffs, and impact shockwaves at 60fps.
 */

const MAX_AMBIENT = 16;
const MAX_STAGE_PARTICLES = 45;
const FLIGHT_DURATION_MS = 560;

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
  let screenFlash = null;
  const particles = [];
  const rings = [];
  const starbursts = [];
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

  function pushStageParticle(p) {
    if (particles.length >= MAX_STAGE_PARTICLES) particles.shift();
    particles.push(p);
  }

  function spawnBurst(x, y, count, { colors, speed = 150, upBias = 60, sizeMin = 4, sizeMax = 10, life = 0.65, gravity = 220, streak = false }) {
    const budget = Math.min(count, MAX_STAGE_PARTICLES);
    for (let i = 0; i < budget; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.3 + Math.random() * 0.9) * speed;
      pushStageParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - upBias,
        size: sizeMin + Math.random() * (sizeMax - sizeMin),
        life: 0,
        maxLife: life * (0.75 + Math.random() * 0.5),
        gravity,
        color: colors[i % colors.length],
        streak,
      });
    }
  }

  function computeBallisticPoints(w, h, { side = 'left', angle = 45, power = 45, distance = 240 }) {
    const safeDist = Math.max(100, Number(distance) || 240);
    const rad = clamp(Number(angle) || 45, 15, 75) * (Math.PI / 180);
    const v = clamp(Number(power) || 45, 20, 90);
    const vx = v * Math.cos(rad);
    const vy = v * Math.sin(rad);
    const flight = (2 * vy) / 9.8;
    const landingMeters = vx * flight;

    const dir = side === 'right' ? -1 : 1;
    const startX = side === 'right' ? w * 0.76 : w * 0.24;
    const targetCenterX = side === 'right' ? w * 0.18 : w * 0.82;
    const muzzleY = h * 0.59;
    const groundY = h * 0.81;
    const spanX = Math.abs(targetCenterX - startX);
    const heightScale = (groundY - h * 0.14) / 268;

    const points = [];
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const frac = i / steps;
      const t = flight * frac;
      const rangeSoFar = vx * t;
      const heightMeters = vy * t - 4.9 * t * t;
      const rawX = startX + dir * (rangeSoFar / safeDist) * spanX;
      const px = clamp(rawX, w * 0.05, w * 0.95);
      const py = clamp(
        muzzleY + frac * (groundY - muzzleY) - heightMeters * heightScale,
        h * 0.12,
        groundY + 2
      );
      points.push([px, py]);
    }
    const rawLandingX = startX + dir * (landingMeters / safeDist) * spanX;
    return {
      points,
      landingMeters,
      safeDist,
      startX,
      targetCenterX,
      spanX,
      groundY,
      clampedBeyond: rawLandingX > w * 0.95 || rawLandingX < w * 0.05,
    };
  }

  function drawAimPreview(w, h, timeSec) {
    if (activeMode !== 'tank' || !aimState) return;
    const { points: pts, landingMeters, safeDist, targetCenterX, spanX, groundY, clampedBeyond } = computeBallisticPoints(w, h, aimState);
    if (pts.length < 2) return;
    const target = pts[pts.length - 1];
    const miss = Math.abs(landingMeters - safeDist);
    const hitKind = miss <= 14 ? 'direct' : miss <= 32 ? 'graze' : 'miss';
    const arcColor = hitKind === 'direct' ? '#70ffbc' : hitKind === 'graze' ? '#ffe985' : '#ffd8b5';
    const reticleColor = hitKind === 'direct' ? '#1de986' : hitKind === 'graze' ? '#ffcb2f' : '#ff6b4a';

    ctx.save();

    // Target hit & graze zone brackets beneath enemy tank
    const grazePx = Math.max(10, (32 / safeDist) * spanX);
    const directPx = Math.max(5, (14 / safeDist) * spanX);
    ctx.fillStyle = 'rgba(255, 212, 71, 0.24)';
    ctx.fillRect(targetCenterX - grazePx, groundY - 3, grazePx * 2, 6);
    ctx.fillStyle = 'rgba(34, 230, 138, 0.72)';
    ctx.fillRect(targetCenterX - directPx, groundY - 4, directPx * 2, 8);

    // Ballistic dashed preview arc
    ctx.lineCap = 'round';
    ctx.lineDashOffset = -(timeSec * 38);
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = 'rgba(12, 28, 56, 0.42)';
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();

    ctx.strokeStyle = arcColor;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();

    // Pulsing ground landing reticle aligned 1:1 with calculated landing meters
    ctx.setLineDash([]);
    const pulse = 1 + Math.sin(timeSec * 7) * 0.14;
    const rx = 14 * pulse;
    const ry = 5.5 * pulse;
    ctx.fillStyle = hitKind === 'direct' ? 'rgba(29, 233, 134, 0.28)' : hitKind === 'graze' ? 'rgba(255, 203, 47, 0.26)' : 'rgba(255, 107, 74, 0.24)';
    ctx.beginPath();
    ctx.ellipse(target[0], target[1], rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = reticleColor;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(target[0], target[1], rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#fff9d6';
    ctx.beginPath();
    ctx.arc(target[0], target[1], 4, 0, Math.PI * 2);
    ctx.fill();

    // Exact ground meter + status tag pill right above reticle
    const statusWord = hitKind === 'direct' ? '✓ 正中' : hitKind === 'graze' ? '⚡ 擦邊' : landingMeters > safeDist ? '✗ 偏遠' : '✗ 偏近';
    const tagText = `${Math.round(landingMeters)}m ${statusWord}${clampedBeyond ? ' ▸' : ''}`;
    ctx.font = '900 12px "Noto Sans TC", sans-serif';
    const textW = ctx.measureText(tagText).width;
    const pillW = textW + 16;
    const pillH = 22;
    const pillX = clamp(target[0] - pillW / 2, 8, w - pillW - 8);
    const pillY = clamp(target[1] - 36, 8, h - pillH - 22);
    ctx.fillStyle = 'rgba(10, 29, 58, 0.92)';
    ctx.strokeStyle = reticleColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 999);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagText, pillX + pillW / 2, pillY + pillH / 2 + 0.5);

    ctx.restore();
  }

  function drawShotProjectile(w, h, now) {
    if (!activeShot) return;
    const elapsed = now - activeShot.startTime;
    const progress = reduced ? 1 : clamp(elapsed / FLIGHT_DURATION_MS, 0, 1);
    const { points: pts } = computeBallisticPoints(w, h, activeShot);
    const fIdx = progress * (pts.length - 1);
    const i0 = Math.floor(fIdx);
    const i1 = Math.min(pts.length - 1, i0 + 1);
    const lerp = fIdx - i0;
    const x = pts[i0][0] + (pts[i1][0] - pts[i0][0]) * lerp;
    const y = pts[i0][1] + (pts[i1][1] - pts[i0][1]) * lerp;
    const pPrev = pts[Math.max(0, i0 - 1)];
    const pNext = pts[Math.min(pts.length - 1, i1)];
    const heading = Math.atan2(pNext[1] - pPrev[1], pNext[0] - pPrev[0]);

    // 1. Colorful celebration ribbon trail along traversed arc
    const trailStart = Math.max(0, i0 - 14);
    if (i0 > trailStart) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let tIdx = trailStart; tIdx < i0; tIdx++) {
        const ratio = (tIdx - trailStart + 1) / Math.max(1, i0 - trailStart);
        ctx.strokeStyle = ratio > 0.65
          ? `rgba(255, 224, 85, ${0.85 * ratio})`
          : tIdx % 2 === 0
            ? `rgba(76, 224, 255, ${0.58 * ratio})`
            : `rgba(255, 107, 157, ${0.55 * ratio})`;
        ctx.lineWidth = 3 + ratio * 11;
        ctx.beginPath();
        ctx.moveTo(pts[tIdx][0], pts[tIdx][1]);
        ctx.lineTo(pts[tIdx + 1][0], pts[tIdx + 1][1]);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Emit lightweight festival confetti motes while flying (strictly capped)
    if (progress < 0.98) {
      const confettiColors = ['#ffe055', '#ff6b9d', '#4ce0ff', '#6ee7b7', '#ffffff'];
      if (Math.random() < 0.72) {
        pushStageParticle({
          x: x - Math.cos(heading) * 10,
          y: y - Math.sin(heading) * 10,
          vx: -Math.cos(heading) * 42 + (Math.random() - 0.5) * 42,
          vy: -Math.sin(heading) * 42 - 12 + (Math.random() - 0.5) * 35,
          size: 3 + Math.random() * 3.5,
          life: 0,
          maxLife: 0.42,
          gravity: 85,
          color: confettiColors[Math.floor(Math.random() * confettiColors.length)],
          streak: Math.random() > 0.5,
        });
      }
    }

    // 3. Gleaming Golden-Star Confetti Celebration Capsule oriented along arc
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(heading);

    const aura = ctx.createRadialGradient(0, 0, 3, 0, 0, 28);
    aura.addColorStop(0, 'rgba(255, 255, 245, 0.95)');
    aura.addColorStop(0.4, 'rgba(255, 224, 85, 0.75)');
    aura.addColorStop(0.75, 'rgba(76, 224, 255, 0.35)');
    aura.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.fill();

    // Cheerful ribbon streamer tail
    const flicker = 1 + Math.sin(now * 0.06) * 0.18;
    ctx.fillStyle = '#4ce0ff';
    ctx.beginPath();
    ctx.moveTo(-7, -5);
    ctx.lineTo(-24 * flicker, -2);
    ctx.lineTo(-7, 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff6b9d';
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.lineTo(-21 * flicker, 4);
    ctx.lineTo(-7, 6);
    ctx.closePath();
    ctx.fill();

    // Celebration star capsule body (festival gold & sky cyan trim)
    ctx.fillStyle = '#ff9f1c';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-11, -8, 25, 16, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#4ce0ff';
    ctx.fillRect(-5, -6.8, 5, 13.6);
    ctx.fillStyle = '#fff9c4';
    ctx.beginPath();
    ctx.arc(6.5, 0, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (progress >= 1 && !activeShot.impacted) {
      activeShot.impacted = true;
      const impact = pts[pts.length - 1];
      if (activeShot.damage >= 10) {
        // Direct hit: joyful star flash + festival confetti burst + golden shockwaves
        screenFlash = { life: 0, maxLife: 0.2, color: 'rgba(255, 244, 175, 0.34)' };
        starbursts.push({ x: impact[0], y: impact[1], r: 14, maxR: 72, spikes: 12, life: 0, maxLife: 0.42, outer: '#ff9f1c', inner: '#fff9b8' });
        rings.push({ x: impact[0], y: impact[1], r: 10, maxR: 86, life: 0, maxLife: 0.48, color: '#ffe055' });
        rings.push({ x: impact[0], y: impact[1], r: 6, maxR: 58, life: 0, maxLife: 0.38, color: '#4ce0ff' });
        spawnBurst(impact[0], impact[1], 24, {
          colors: ['#ffe055', '#ff6b9d', '#4ce0ff', '#6ee7b7', '#ffffff'],
          speed: 255,
          upBias: 130,
          sizeMin: 4,
          sizeMax: 11,
          life: 0.72,
          gravity: 230,
        });
        spawnBurst(impact[0], impact[1], 10, {
          colors: ['#fff7b5', '#ff6b9d', '#4ce0ff'],
          speed: 220,
          upBias: 95,
          sizeMin: 3,
          sizeMax: 5,
          life: 0.48,
          gravity: 280,
          streak: true,
        });
      } else if (activeShot.damage >= 5) {
        // Graze hit: crisp celebratory burst & sparkle confetti
        screenFlash = { life: 0, maxLife: 0.14, color: 'rgba(255, 232, 165, 0.2)' };
        starbursts.push({ x: impact[0], y: impact[1], r: 10, maxR: 50, spikes: 10, life: 0, maxLife: 0.36, outer: '#f59e0b', inner: '#fff7c4' });
        rings.push({ x: impact[0], y: impact[1], r: 8, maxR: 58, life: 0, maxLife: 0.4, color: '#ffe588' });
        spawnBurst(impact[0], impact[1], 16, {
          colors: ['#ffe055', '#4ce0ff', '#ff9f1c', '#ffffff'],
          speed: 195,
          upBias: 95,
          sizeMin: 4,
          sizeMax: 9,
          life: 0.58,
          gravity: 220,
        });
      } else {
        // Playful miss: light campus sand & paper confetti puff
        rings.push({ x: impact[0], y: impact[1], r: 5, maxR: 38, life: 0, maxLife: 0.4, color: '#fde68a' });
        spawnBurst(impact[0], impact[1], 14, {
          colors: ['#fff4d2', '#d6bc84', '#ffe066', '#93c5fd'],
          speed: 135,
          upBias: 110,
          sizeMin: 4,
          sizeMax: 9,
          life: 0.52,
          gravity: 230,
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

    // 2. Aim trajectory & active projectile (drawn before rings/particles so progress=1 bursts appear on same frame)
    drawAimPreview(w, h, now / 1000);
    drawShotProjectile(w, h, now);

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

    // 3b. Anime comic explosion starbursts
    for (let i = starbursts.length - 1; i >= 0; i--) {
      const sb = starbursts[i];
      sb.life += dt;
      const t = sb.life / sb.maxLife;
      if (t >= 1) {
        starbursts.splice(i, 1);
        continue;
      }
      const ease = 1 - Math.pow(1 - t, 3);
      const outerR = sb.r + (sb.maxR - sb.r) * ease;
      const innerR = outerR * 0.48;
      ctx.save();
      ctx.translate(sb.x, sb.y);
      ctx.rotate(t * 0.35);
      ctx.globalAlpha = t < 0.7 ? 1 : (1 - t) / 0.3;
      const drawPoly = (rOut, rIn, fill, stroke) => {
        ctx.beginPath();
        for (let k = 0; k < sb.spikes * 2; k++) {
          const rad = k % 2 === 0 ? rOut : rIn;
          const ang = (k / (sb.spikes * 2)) * Math.PI * 2;
          const px = Math.cos(ang) * rad;
          const py = Math.sin(ang) * rad;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        if (stroke) {
          ctx.strokeStyle = stroke;
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
      };
      drawPoly(outerR, innerR, sb.outer, '#7d1e0c');
      drawPoly(outerR * 0.68, innerR * 0.62, sb.inner, null);
      ctx.restore();
    }

    // 4. Particles (dust, sparks, streaks, smoke)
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
      if (p.streak) {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.5, p.size * alpha);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 5. Brief warm impact screen flash
    if (screenFlash) {
      screenFlash.life += dt;
      const t = screenFlash.life / screenFlash.maxLife;
      if (t >= 1) {
        screenFlash = null;
      } else {
        ctx.save();
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = screenFlash.color;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }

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
    clearEffects() {
      activeShot = null;
      screenFlash = null;
      particles.length = 0;
      rings.length = 0;
      starbursts.length = 0;
      if (reduced) renderFrame(performance.now());
    },
    setMode(nextMode) {
      activeMode = nextMode;
      aimState = null;
      this.clearEffects();
      const { w, h } = ensureSize();
      seedAmbient(w, h);
    },
    setAim(angle, power, side = 'left', distance = 240) {
      this.clearEffects();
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
      const muzzleX = side === 'right' ? w * 0.76 : w * 0.24;
      const muzzleY = h * 0.59;
      const dir = side === 'right' ? -1 : 1;
      const rad = (angle * Math.PI) / 180;
      // Cheerful festival confetti muzzle pop (gold/cyan/pink)
      starbursts.push({ x: muzzleX, y: muzzleY, r: 6, maxR: 32, spikes: 8, life: 0, maxLife: 0.2, outer: '#ffe055', inner: '#ffffff' });
      rings.push({ x: muzzleX, y: muzzleY, r: 5, maxR: 42, life: 0, maxLife: 0.26, color: '#4ce0ff' });
      spawnBurst(muzzleX, muzzleY, 12, {
        colors: ['#ffffff', '#ffe055', '#4ce0ff', '#ff6b9d'],
        speed: 145,
        upBias: 35,
        sizeMin: 4,
        sizeMax: 9,
        life: 0.38,
        gravity: 60,
      });
      for (let i = 0; i < 8; i++) {
        const spread = (Math.random() - 0.5) * 0.55;
        const sp = 180 + Math.random() * 150;
        pushStageParticle({
          x: muzzleX,
          y: muzzleY,
          vx: dir * Math.cos(rad + spread) * sp,
          vy: -Math.sin(rad + spread) * sp,
          size: 2.5 + Math.random() * 3,
          life: 0,
          maxLife: 0.28,
          gravity: 160,
          color: i % 2 === 0 ? '#ffe055' : '#4ce0ff',
          streak: true,
        });
      }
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
    setReduced(flag) {
      const next = Boolean(flag);
      if (reduced === next) return;
      reduced = next;
      if (reduced) {
        cancelAnimationFrame(rafId);
        renderFrame(performance.now());
      } else if (!disposed) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(renderFrame);
      }
    },
    update() {
      if (reduced) renderFrame(performance.now());
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      activeShot = null;
      aimState = null;
      particles.length = 0;
      rings.length = 0;
      starbursts.length = 0;
      ambient.length = 0;
      screenFlash = null;
      canvas.remove();
      host.dataset.ready = '';
      host.dataset.frames = '';
    },
  };
}
