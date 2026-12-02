/**
 * Algorithmic watercolor rag-paper grain, sunlit atmosphere rays, ambient motes,
 * and hand-painted backdrop image compositing shared across booth minigames.
 */

const backdropCache = new Map();
let paperPatternCanvas = null;

function buildPaperCanvas() {
  if (typeof document === 'undefined') return null;
  if (paperPatternCanvas) return paperPatternCanvas;
  const size = 128;
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const c = cv.getContext('2d');
  if (!c) return null;

  let state = 0x2026cafe >>> 0;
  const rnd = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  c.clearRect(0, 0, size, size);
  for (let i = 0; i < 480; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 0.5 + rnd() * 1.4;
    c.fillStyle = rnd() > 0.5 ? 'rgba(255, 249, 232, 0.24)' : 'rgba(42, 68, 94, 0.14)';
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = 'rgba(218, 178, 120, 0.12)';
  c.lineWidth = 0.7;
  for (let i = 0; i < 36; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const len = 6 + rnd() * 14;
    const ang = rnd() * Math.PI;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    c.stroke();
  }
  paperPatternCanvas = cv;
  return cv;
}

export function resolveBackdropUrl(relPath) {
  const base = (
    (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL)
    || './'
  ).replace(/\/?$/, '/');
  return `${base}${String(relPath || '').replace(/^\/+/, '')}`;
}

export function getStageBackdropImage(relPath) {
  if (typeof Image === 'undefined' || !relPath) return null;
  const key = String(relPath);
  if (backdropCache.has(key)) return backdropCache.get(key);
  const img = new Image();
  img.decoding = 'async';
  img.src = resolveBackdropUrl(key);
  backdropCache.set(key, img);
  return img;
}

export function drawCoverBackdropImage(ctx, img, w, h, { alpha = 1, tint = null, offsetY = 0.5 } = {}) {
  if (!img || !img.complete || img.naturalWidth <= 0 || w <= 0 || h <= 0) return false;
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = (w - dw) * 0.5;
  const dy = (h - dh) * offsetY;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, dx, dy, dw, dh);
  if (tint) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
  return true;
}

export function drawWatercolorPaperOverlay(ctx, w, h, alpha = 0.08) {
  const tile = buildPaperCanvas();
  if (!tile) return;
  const pat = ctx.createPattern(tile, 'repeat');
  if (!pat) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = pat;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

export function drawSunbeamRays(ctx, w, h, { color = 'rgba(255, 246, 206, 0.14)', rays = 3 } = {}) {
  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < rays; i++) {
    const startX = w * (0.14 + i * 0.26);
    ctx.beginPath();
    ctx.moveTo(startX, 0);
    ctx.lineTo(startX + w * 0.11, 0);
    ctx.lineTo(startX + w * 0.34, h);
    ctx.lineTo(startX + w * 0.15, h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function createAmbientMotes(seed = 2026, count = 16) {
  let state = (Number(seed) || 2026) >>> 0;
  const rnd = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Array.from({ length: count }, () => ({
    nx: rnd(),
    ny: rnd(),
    r: 1.5 + rnd() * 2.8,
    phase: rnd() * Math.PI * 2,
    speed: 0.4 + rnd() * 0.6,
  }));
}

export function drawAmbientMotes(ctx, motes, w, h, timeSec, reducedMotion = false, color = '255, 248, 214') {
  if (!Array.isArray(motes) || !motes.length) return;
  ctx.save();
  for (const m of motes) {
    const driftX = reducedMotion ? 0 : Math.sin(timeSec * m.speed + m.phase) * 9;
    const driftY = reducedMotion ? 0 : Math.cos(timeSec * (m.speed * 0.8) + m.phase) * 6;
    const pulse = reducedMotion ? 0.42 : 0.22 + 0.28 * Math.sin(timeSec * 1.9 + m.phase);
    const x = m.nx * w + driftX;
    const y = m.ny * h + driftY;
    ctx.fillStyle = `rgba(${color}, ${Math.max(0.08, pulse).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, m.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawSoftStageVignette(ctx, w, h, edgeColor = 'rgba(20, 44, 72, 0.18)') {
  const rad = Math.max(w, h) * 0.72;
  const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, rad * 0.42, w * 0.5, h * 0.5, rad);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(1, edgeColor);
  ctx.save();
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
