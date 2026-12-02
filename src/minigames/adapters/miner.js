import {
  ARENA,
  HOOK_RADIUS,
  MINER_ENTITY_TYPES,
  ROPE_MIN_LEN,
  ROUND_DURATION,
  computeMinerReward,
  createMinerSimulation,
  fastResolveMiner,
  launchHook,
  seededPrng,
  setPowerReel,
  stepMinerSimulation,
} from '../../miner-physics.js';
import {
  createAmbientMotes,
  drawAmbientMotes,
  drawSoftStageVignette,
  drawSunbeamRays,
  drawWatercolorPaperOverlay,
  getStageBackdropImage,
} from '../art-fx.js';

const VIRTUAL_W = 800;
const VIRTUAL_H = 600;
const WORLD_SCALE = 47;
const PIVOT_VX = 400;
const PIVOT_VY = 136;
const LAWN_Y = 152;
const INK = '#3b2718';

function toVx(px) {
  return PIVOT_VX + px * WORLD_SCALE;
}

function toVy(py) {
  return PIVOT_VY + (ARENA.pivotY - py) * WORLD_SCALE;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawStar(ctx, cx, cy, outerR, innerR, points = 5) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / points - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function buildBackdropCanvas(seed) {
  const off = document.createElement('canvas');
  off.width = VIRTUAL_W;
  off.height = VIRTUAL_H;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  const rnd = seededPrng((Number(seed) || 1) + 7919);

  // 1. Sunlit watercolor sky
  const skyGrad = ctx.createLinearGradient(0, 0, 0, LAWN_Y);
  skyGrad.addColorStop(0, '#bde6f5');
  skyGrad.addColorStop(0.62, '#e6f5e6');
  skyGrad.addColorStop(1, '#fff4d4');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, VIRTUAL_W, LAWN_Y);

  // Warm sun glow on upper right
  const sunGlow = ctx.createRadialGradient(670, 46, 8, 670, 46, 95);
  sunGlow.addColorStop(0, 'rgba(255, 244, 184, 0.92)');
  sunGlow.addColorStop(0.45, 'rgba(255, 232, 158, 0.45)');
  sunGlow.addColorStop(1, 'rgba(255, 232, 158, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(560, 0, 240, 145);

  // Fluffy watercolor clouds
  ctx.fillStyle = 'rgba(255, 253, 246, 0.85)';
  for (const [cx, cy, r] of [[155, 42, 22], [178, 38, 26], [205, 45, 19], [520, 34, 18], [542, 30, 22], [564, 37, 17]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distant Daxi hills
  ctx.fillStyle = '#9fc5ac';
  ctx.beginPath();
  ctx.moveTo(0, LAWN_Y);
  ctx.quadraticCurveTo(140, 92, 310, 128);
  ctx.quadraticCurveTo(490, 94, 650, 124);
  ctx.quadraticCurveTo(735, 102, VIRTUAL_W, 132);
  ctx.lineTo(VIRTUAL_W, LAWN_Y);
  ctx.closePath();
  ctx.fill();

  // Campus camphor trees (storybook ink + wash)
  const trees = [
    [235, 118, 28, '#5f9a66'],
    [268, 124, 22, '#73ad72'],
    [548, 120, 26, '#5f9a66'],
    [582, 114, 30, '#4e8959'],
    [618, 125, 21, '#73ad72'],
    [728, 116, 29, '#5e9965'],
  ];
  for (const [tx, ty, tr, col] of trees) {
    ctx.fillStyle = '#7e593a';
    ctx.fillRect(tx - 4, ty, 8, LAWN_Y - ty);
    ctx.fillStyle = col;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(tx, ty, tr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Red & cream striped carnival tent (left side)
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.fillStyle = '#fff5dc';
  ctx.fillRect(36, 98, 102, LAWN_Y - 98);
  ctx.strokeRect(36, 98, 102, LAWN_Y - 98);
  // Tent stripes on wall
  ctx.fillStyle = '#e56254';
  for (let sx = 36; sx < 138; sx += 25.5) {
    ctx.fillRect(sx, 98, 12.5, LAWN_Y - 98);
  }
  ctx.strokeRect(36, 98, 102, LAWN_Y - 98);
  // Tent doorway
  ctx.fillStyle = '#4c2c1c';
  roundRectPath(ctx, 73, 116, 28, LAWN_Y - 116, 12);
  ctx.fill();
  ctx.stroke();
  // Tent roof
  ctx.beginPath();
  ctx.moveTo(26, 98);
  ctx.lineTo(87, 56);
  ctx.lineTo(148, 98);
  ctx.closePath();
  ctx.fillStyle = '#df5348';
  ctx.fill();
  ctx.stroke();
  // Cream roof wedge
  ctx.beginPath();
  ctx.moveTo(68, 98);
  ctx.lineTo(87, 56);
  ctx.lineTo(106, 98);
  ctx.closePath();
  ctx.fillStyle = '#fff7e2';
  ctx.fill();
  ctx.stroke();
  // Pennant flag on tent apex
  ctx.beginPath();
  ctx.moveTo(87, 56);
  ctx.lineTo(87, 40);
  ctx.lineTo(107, 46);
  ctx.lineTo(87, 52);
  ctx.fillStyle = '#ffcb3b';
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Wooden booth sign & crate on right side
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.fillStyle = '#b47844';
  ctx.fillRect(674, 124, 34, 28);
  ctx.strokeRect(674, 124, 34, 28);
  ctx.beginPath();
  ctx.moveTo(674, 124);
  ctx.lineTo(708, 152);
  ctx.stroke();
  // Lantern pole
  ctx.fillStyle = '#6f482b';
  ctx.fillRect(732, 92, 5, 60);
  ctx.fillStyle = '#ffcf4d';
  ctx.beginPath();
  ctx.arc(734.5, 92, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Overhead carnival bunting flags
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(87, 52);
  ctx.quadraticCurveTo(410, 88, 734, 52);
  ctx.stroke();
  const flagCols = ['#e85b50', '#f4bd41', '#3aa8ba', '#64b876', '#fff5dc'];
  const flagCount = 16;
  for (let i = 1; i < flagCount; i++) {
    const t = i / flagCount;
    const fx = 87 + (734 - 87) * t;
    const fy = 52 + 4 * t * (1 - t) * 18;
    ctx.fillStyle = flagCols[i % flagCols.length];
    ctx.beginPath();
    ctx.moveTo(fx - 8, fy);
    ctx.lineTo(fx + 8, fy);
    ctx.lineTo(fx, fy + 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // 2. Three warm ochre/clay soil strata + lawn topsoil
  const stratum1Y = 174;
  const stratum2Y = 296;
  const stratum3Y = 416;

  // Stratum 1 (shallow sandy ochre)
  const g1 = ctx.createLinearGradient(0, stratum1Y, 0, stratum2Y);
  g1.addColorStop(0, '#e6be83');
  g1.addColorStop(1, '#d7a466');
  ctx.fillStyle = g1;
  ctx.fillRect(0, stratum1Y, VIRTUAL_W, stratum2Y - stratum1Y);

  // Stratum 2 (mid warm clay)
  const g2 = ctx.createLinearGradient(0, stratum2Y, 0, stratum3Y);
  g2.addColorStop(0, '#c88751');
  g2.addColorStop(1, '#b16e3c');
  ctx.fillStyle = g2;
  ctx.fillRect(0, stratum2Y, VIRTUAL_W, stratum3Y - stratum2Y);

  // Stratum 3 (deep Daxi bedrock loam)
  const g3 = ctx.createLinearGradient(0, stratum3Y, 0, VIRTUAL_H);
  g3.addColorStop(0, '#965836');
  g3.addColorStop(1, '#6f3e26');
  ctx.fillStyle = g3;
  ctx.fillRect(0, stratum3Y, VIRTUAL_W, VIRTUAL_H - stratum3Y);

  // Organic wavy strata dividers
  for (const [baseY, lineCol, hiCol] of [
    [stratum2Y, '#8b512a', 'rgba(255, 224, 175, 0.35)'],
    [stratum3Y, '#66381d', 'rgba(232, 170, 118, 0.25)'],
  ]) {
    ctx.beginPath();
    ctx.moveTo(0, baseY);
    for (let x = 0; x <= VIRTUAL_W; x += 40) {
      ctx.lineTo(x, baseY + Math.sin(x * 0.024 + baseY) * 5);
    }
    ctx.strokeStyle = hiCol;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  // Watercolor soil speckles & pebbles (purely decorative)
  for (let i = 0; i < 85; i++) {
    const px = 14 + rnd() * (VIRTUAL_W - 28);
    const py = 186 + rnd() * (VIRTUAL_H - 205);
    const pr = 2 + rnd() * 5.5;
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(65, 36, 18, 0.14)' : 'rgba(255, 229, 186, 0.16)';
    ctx.beginPath();
    ctx.ellipse(px, py, pr * 1.2, pr * 0.85, rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sunlit campus lawn topsoil lip
  const lawnGrad = ctx.createLinearGradient(0, LAWN_Y, 0, stratum1Y + 4);
  lawnGrad.addColorStop(0, '#85c45d');
  lawnGrad.addColorStop(1, '#589643');
  ctx.fillStyle = lawnGrad;
  ctx.fillRect(0, LAWN_Y, VIRTUAL_W, 24);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, LAWN_Y);
  ctx.lineTo(VIRTUAL_W, LAWN_Y);
  ctx.stroke();

  // Grass tufts & tiny campus daisies (NO tropical motifs)
  for (let gx = 20; gx < VIRTUAL_W - 15; gx += 34) {
    const gy = LAWN_Y + 4 + (rnd() * 6);
    ctx.strokeStyle = '#3b6d2e';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx - 4, gy - 8);
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + 3, gy - 9);
    ctx.stroke();
    if (rnd() < 0.35) {
      ctx.fillStyle = '#fffef2';
      ctx.beginPath();
      ctx.arc(gx + 10, gy - 4, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f5c23e';
      ctx.beginPath();
      ctx.arc(gx + 10, gy - 4, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Wooden dig-pit boundary timbers at arena xMin & xMax
  const leftWallX = toVx(ARENA.xMin);
  const rightWallX = toVx(ARENA.xMax);
  const bottomPitY = toVy(ARENA.yBottom);
  ctx.save();
  ctx.fillStyle = '#8b5a34';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  // Left & right vertical beams
  ctx.fillRect(leftWallX - 11, LAWN_Y + 12, 11, bottomPitY - LAWN_Y);
  ctx.strokeRect(leftWallX - 11, LAWN_Y + 12, 11, bottomPitY - LAWN_Y);
  ctx.fillRect(rightWallX, LAWN_Y + 12, 11, bottomPitY - LAWN_Y);
  ctx.strokeRect(rightWallX, LAWN_Y + 12, 11, bottomPitY - LAWN_Y);
  // Bottom timber sill
  ctx.fillRect(leftWallX - 11, bottomPitY, rightWallX - leftWallX + 22, 11);
  ctx.strokeRect(leftWallX - 11, bottomPitY, rightWallX - leftWallX + 22, 11);
  // Dark interior vignette inside pit bottom
  const pitShade = ctx.createLinearGradient(0, bottomPitY - 60, 0, bottomPitY);
  pitShade.addColorStop(0, 'rgba(35, 18, 9, 0)');
  pitShade.addColorStop(1, 'rgba(35, 18, 9, 0.28)');
  ctx.fillStyle = pitShade;
  ctx.fillRect(leftWallX, bottomPitY - 60, rightWallX - leftWallX, 60);
  ctx.restore();

  // Stratum labels along left inner pit edge
  ctx.save();
  ctx.font = '700 11px sans-serif';
  ctx.fillStyle = 'rgba(255, 248, 232, 0.72)';
  ctx.fillText('淺層砂土', 24, 240);
  ctx.fillText('中層紅土', 24, 360);
  ctx.fillText('深層岩土', 24, 488);
  ctx.restore();

  // Wooden A-frame hand-cranked winch stand at top center
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.fillStyle = '#a4693b';
  // Left leg
  ctx.beginPath();
  ctx.moveTo(PIVOT_VX - 44, LAWN_Y + 4);
  ctx.lineTo(PIVOT_VX - 14, PIVOT_VY - 18);
  ctx.lineTo(PIVOT_VX - 4, PIVOT_VY - 18);
  ctx.lineTo(PIVOT_VX - 30, LAWN_Y + 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Right leg
  ctx.beginPath();
  ctx.moveTo(PIVOT_VX + 44, LAWN_Y + 4);
  ctx.lineTo(PIVOT_VX + 14, PIVOT_VY - 18);
  ctx.lineTo(PIVOT_VX + 4, PIVOT_VY - 18);
  ctx.lineTo(PIVOT_VX + 30, LAWN_Y + 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Top roof beam
  ctx.fillStyle = '#c4834b';
  roundRectPath(ctx, PIVOT_VX - 36, PIVOT_VY - 29, 72, 13, 5);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  return off;
}

function drawEntity(ctx, ent, time) {
  const vx = toVx(ent.x);
  const vy = toVy(ent.y);
  const pr = ent.r * WORLD_SCALE;

  ctx.save();
  ctx.translate(vx, vy);

  // Subtle embedded pocket shadow when still buried
  if (!ent.collected) {
    ctx.fillStyle = 'rgba(42, 22, 10, 0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 4, pr * 1.06, pr * 0.96, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.rotate(ent.tilt || 0);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;

  if (ent.type === 'campus-crest') {
    // Radiant octagonal gold campus medal
    const grad = ctx.createRadialGradient(-pr * 0.28, -pr * 0.28, pr * 0.1, 0, 0, pr);
    grad.addColorStop(0, '#fff7b2');
    grad.addColorStop(0.55, '#f6c33e');
    grad.addColorStop(1, '#c88019');
    ctx.fillStyle = grad;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const rx = Math.cos(a) * pr * 0.96;
      const ry = Math.sin(a) * pr * 0.96;
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner ribbon ring
    ctx.fillStyle = '#1b4c89';
    ctx.beginPath();
    ctx.arc(0, 0, pr * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Gold emblem star
    ctx.fillStyle = '#ffe575';
    drawStar(ctx, 0, 0, pr * 0.42, pr * 0.19, 5);
    ctx.fill();
    ctx.stroke();
  } else if (ent.type === 'trophy-cup') {
    const grad = ctx.createLinearGradient(-pr, -pr, pr, pr);
    grad.addColorStop(0, '#fff5a6');
    grad.addColorStop(0.5, '#f3bb35');
    grad.addColorStop(1, '#bd7516');
    ctx.fillStyle = grad;

    // Handles
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(-pr * 0.52, -pr * 0.18, pr * 0.26, Math.PI * 0.45, Math.PI * 1.55);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(pr * 0.52, -pr * 0.18, pr * 0.26, -Math.PI * 0.55, Math.PI * 0.55);
    ctx.stroke();

    ctx.lineWidth = 2.1;
    // Cup bowl
    ctx.beginPath();
    ctx.moveTo(-pr * 0.56, -pr * 0.62);
    ctx.lineTo(pr * 0.56, -pr * 0.62);
    ctx.quadraticCurveTo(pr * 0.5, pr * 0.16, 0, pr * 0.24);
    ctx.quadraticCurveTo(-pr * 0.5, pr * 0.16, -pr * 0.56, -pr * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Stem & pedestal
    ctx.fillRect(-pr * 0.13, pr * 0.22, pr * 0.26, pr * 0.34);
    ctx.strokeRect(-pr * 0.13, pr * 0.22, pr * 0.26, pr * 0.34);
    ctx.fillStyle = '#8b4e1e';
    roundRectPath(ctx, -pr * 0.44, pr * 0.54, pr * 0.88, pr * 0.24, 4);
    ctx.fill();
    ctx.stroke();
    // Star crest on cup
    ctx.fillStyle = '#fff9d6';
    drawStar(ctx, 0, -pr * 0.22, pr * 0.22, pr * 0.1, 5);
    ctx.fill();
  } else if (ent.type === 'brass-bell') {
    // Handle
    ctx.fillStyle = '#7c4824';
    roundRectPath(ctx, -pr * 0.16, -pr * 0.88, pr * 0.32, pr * 0.42, 4);
    ctx.fill();
    ctx.stroke();
    // Bell dome
    const grad = ctx.createLinearGradient(-pr * 0.7, -pr * 0.4, pr * 0.7, pr * 0.6);
    grad.addColorStop(0, '#fff09d');
    grad.addColorStop(0.5, '#e8ae32');
    grad.addColorStop(1, '#a96b17');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-pr * 0.44, -pr * 0.46);
    ctx.quadraticCurveTo(0, -pr * 0.58, pr * 0.44, -pr * 0.46);
    ctx.lineTo(pr * 0.72, pr * 0.45);
    ctx.lineTo(-pr * 0.72, pr * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Clapper
    ctx.fillStyle = '#6f401d';
    ctx.beginPath();
    ctx.arc(0, pr * 0.54, pr * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (ent.type === 'star-coin') {
    const grad = ctx.createRadialGradient(-pr * 0.25, -pr * 0.25, pr * 0.08, 0, 0, pr);
    grad.addColorStop(0, '#fffbe0');
    grad.addColorStop(0.55, '#ffd045');
    grad.addColorStop(1, '#d28a1c');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, pr * 0.94, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(138, 79, 12, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, pr * 0.7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fff5b8';
    drawStar(ctx, 0, 0, pr * 0.44, pr * 0.2, 5);
    ctx.fill();
  } else if (ent.type === 'mystery-box') {
    const s = pr * 1.42;
    roundRectPath(ctx, -s / 2, -s / 2, s, s, 6);
    ctx.fillStyle = '#e6584f';
    ctx.fill();
    ctx.stroke();
    // Cream ribbon cross
    ctx.fillStyle = '#fff4cf';
    ctx.fillRect(-s * 0.15, -s / 2 + 1, s * 0.3, s - 2);
    ctx.fillRect(-s / 2 + 1, -s * 0.15, s - 2, s * 0.3);
    // Ribbon bow
    ctx.fillStyle = '#ffcf4d';
    ctx.beginPath();
    ctx.ellipse(-s * 0.18, -s * 0.54, s * 0.18, s * 0.11, -0.35, 0, Math.PI * 2);
    ctx.ellipse(s * 0.18, -s * 0.54, s * 0.18, s * 0.11, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Question badge
    ctx.fillStyle = '#173e72';
    ctx.beginPath();
    ctx.arc(0, 0, pr * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe575';
    ctx.font = `900 ${Math.round(pr * 0.55)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 1);
  } else if (ent.type === 'stone-weight') {
    const grad = ctx.createRadialGradient(-pr * 0.25, -pr * 0.3, pr * 0.1, 0, 0, pr);
    grad.addColorStop(0, '#c0c7ce');
    grad.addColorStop(0.65, '#89929c');
    grad.addColorStop(1, '#5a636d');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-pr * 0.9, pr * 0.12);
    ctx.quadraticCurveTo(-pr * 0.85, -pr * 0.72, -pr * 0.12, -pr * 0.84);
    ctx.quadraticCurveTo(pr * 0.75, -pr * 0.78, pr * 0.92, -pr * 0.08);
    ctx.quadraticCurveTo(pr * 0.86, pr * 0.76, -pr * 0.05, pr * 0.82);
    ctx.quadraticCurveTo(-pr * 0.84, pr * 0.74, -pr * 0.9, pr * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Subtle ink cracks + moss tuft
    ctx.strokeStyle = 'rgba(42, 46, 52, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-pr * 0.2, -pr * 0.22);
    ctx.lineTo(pr * 0.12, 0.04);
    ctx.lineTo(pr * 0.32, -pr * 0.12);
    ctx.stroke();
    ctx.fillStyle = '#73ab59';
    ctx.beginPath();
    ctx.ellipse(-pr * 0.35, -pr * 0.55, pr * 0.24, pr * 0.11, -0.3, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // chalk-brick: cute PE mini dumbbell
    ctx.fillStyle = '#c8d6df';
    ctx.fillRect(-pr * 0.5, -pr * 0.14, pr, pr * 0.28);
    ctx.strokeRect(-pr * 0.5, -pr * 0.14, pr, pr * 0.28);
    ctx.fillStyle = '#3c6e85';
    roundRectPath(ctx, -pr * 0.82, -pr * 0.52, pr * 0.38, pr * 1.04, 5);
    ctx.fill();
    ctx.stroke();
    roundRectPath(ctx, pr * 0.44, -pr * 0.52, pr * 0.38, pr * 1.04, 5);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();

  // Crisp readable point pill under uncollected entity
  if (!ent.collected) {
    ctx.save();
    const tag = ent.grantsItem ? '🎁+12' : `+${ent.points}`;
    ctx.font = '800 10.5px sans-serif';
    const tw = ctx.measureText(tag).width + 10;
    const tx = vx - tw / 2;
    const ty = vy + pr + 2;
    roundRectPath(ctx, tx, ty, tw, 15, 7);
    ctx.fillStyle = ent.isObstacle ? 'rgba(56, 46, 42, 0.84)' : 'rgba(255, 250, 232, 0.92)';
    ctx.fill();
    ctx.strokeStyle = ent.isObstacle ? 'rgba(255,255,255,0.3)' : 'rgba(163, 107, 25, 0.65)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = ent.isObstacle ? '#e6ded7' : '#7b460a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, vx, ty + 8);
    ctx.restore();
  } else if (ent.grantsItem) {
    // Subtle shimmer while reeling mystery box
    ctx.save();
    ctx.strokeStyle = `rgba(255, 232, 128, ${0.45 + 0.35 * Math.sin(time * 8)})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(vx, vy, pr * 1.15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawGrapple(ctx, sim, hero, time) {
  const hx = toVx(sim.hookX);
  const hy = toVy(sim.hookY);
  const heroCol = hero?.color || '#f47935';
  const heroAccent = hero?.accent || '#fff4df';

  // Dotted aim guide while swinging
  if (sim.state === 'swinging') {
    ctx.save();
    const dirX = Math.sin(sim.angle);
    const dirY = Math.cos(sim.angle);
    const guideLen = 220;
    const grad = ctx.createLinearGradient(hx, hy, hx + dirX * guideLen, hy + dirY * guideLen);
    grad.addColorStop(0, 'rgba(255, 245, 185, 0.85)');
    grad.addColorStop(1, 'rgba(255, 245, 185, 0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx + dirX * guideLen, hy + dirY * guideLen);
    ctx.stroke();
    ctx.restore();
  }

  // Braided winch cable
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(PIVOT_VX, PIVOT_VY);
  ctx.lineTo(hx, hy);
  ctx.stroke();

  ctx.strokeStyle = sim.shielded ? '#ffd764' : '#e0c694';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(PIVOT_VX, PIVOT_VY);
  ctx.lineTo(hx, hy);
  ctx.stroke();
  ctx.restore();

  // Three-prong brass grapple at hook tip
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(-sim.angle);

  // Shield aura around grapple
  if (sim.shielded) {
    const pulse = 1 + 0.1 * Math.sin(time * 6);
    ctx.strokeStyle = 'rgba(255, 214, 88, 0.72)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 4, HOOK_RADIUS * WORLD_SCALE * 1.45 * pulse, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Prong spread: wider when swinging/extending, clamped inward when hauling
  const clampOpen = sim.grabbed ? 0.36 : 0.74;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, -2);
    ctx.lineTo(side * 15 * clampOpen, 8);
    ctx.lineTo(side * 9 * clampOpen, 19);
    ctx.stroke();

    ctx.strokeStyle = '#e7b546';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
  }

  // Center prong
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 18);
  ctx.stroke();
  ctx.strokeStyle = '#e7b546';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Hero-colored collar ring
  ctx.fillStyle = heroCol;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, -3, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = heroAccent;
  ctx.beginPath();
  ctx.arc(-2, -5, 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawWinchMechanism(ctx, sim, hero, time) {
  ctx.save();
  ctx.translate(PIVOT_VX, PIVOT_VY);

  // Shield halo behind pulley
  if (sim.shielded) {
    const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 34);
    glow.addColorStop(0, 'rgba(255, 224, 110, 0.78)');
    glow.addColorStop(1, 'rgba(255, 224, 110, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fill();
  }

  // Spinning spool
  const crankAngle = (sim.ropeLen - ROPE_MIN_LEN) * 2.8;
  ctx.rotate(crankAngle);
  ctx.fillStyle = '#e6b143';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Spokes + crank handle
  ctx.beginPath();
  ctx.moveTo(-11, 0);
  ctx.lineTo(11, 0);
  ctx.moveTo(0, -11);
  ctx.lineTo(0, 11);
  ctx.stroke();

  ctx.fillStyle = hero?.color || '#f47935';
  ctx.beginPath();
  ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Crank arm
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(20, 4);
  ctx.stroke();
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath();
  ctx.arc(21, 4, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Tension bar near winch during haul
  if (sim.state === 'retracting' && sim.grabbed) {
    const progress = 1 - Math.max(0, (sim.ropeLen - ROPE_MIN_LEN) / 8.5);
    const barW = 136;
    const barH = 12;
    const bx = PIVOT_VX - barW / 2;
    const by = 64;
    ctx.save();
    roundRectPath(ctx, bx - 4, by - 18, barW + 8, 36, 9);
    ctx.fillStyle = 'rgba(23, 62, 114, 0.88)';
    ctx.fill();
    ctx.strokeStyle = '#ffcf4d';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = '#fff9df';
    ctx.font = '800 10.5px sans-serif';
    ctx.textAlign = 'center';
    const tag = sim.shielded && sim.grabbed.isObstacle
      ? `🛡️ 減重拉起「${sim.grabbed.label}」`
      : sim.powerReel
        ? `⚡ 加速捲線「${sim.grabbed.label}」`
        : `拉起「${sim.grabbed.label}」`;
    ctx.fillText(tag, PIVOT_VX, by - 5);

    roundRectPath(ctx, bx, by + 2, barW, barH, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fill();
    roundRectPath(ctx, bx, by + 2, Math.max(10, barW * Math.min(1, progress)), barH, 6);
    ctx.fillStyle = sim.powerReel ? '#ffcf4d' : '#70db98';
    ctx.fill();
    ctx.restore();
  }

  // Last 4s countdown subtle urgency badge
  const remaining = Math.max(0, ROUND_DURATION - sim.elapsed);
  if (remaining > 0 && remaining <= 4.0 && !sim.finished) {
    const pulse = 0.72 + 0.28 * Math.sin(time * 10);
    ctx.save();
    roundRectPath(ctx, PIVOT_VX - 56, 20, 112, 24, 12);
    ctx.fillStyle = `rgba(223, 83, 72, ${pulse})`;
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '900 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`⏳ 最後 ${remaining.toFixed(1)} 秒！`, PIVOT_VX, 32);
    ctx.restore();
  }
}

function getLiveForecastText(sim) {
  const score = sim.score;
  const shieldPlus = sim.shielded ? ' ＋ 🛡️10' : '';
  if (score >= 85) return `👑 預估獎勵：50 金幣${shieldPlus}（大師階）`;
  if (score >= 60) return `🥇 預估獎勵：35 金幣${shieldPlus}（黃金階）`;
  if (sim.caughtMysteryBox) return `🎁 預估獎勵：20 金幣${shieldPlus} ＋ 隨機道具 ×1`;
  if (score >= 35) return `🥈 預估獎勵：25 金幣${shieldPlus}（白銀階）`;
  return `🥉 預估獎勵：15 金幣${shieldPlus}（滿 35 分升級！）`;
}

const LEGEND_HTML = [
  ['🏅', '校徽 35分'],
  ['🏆', '獎盃 30分'],
  ['🔔', '銅鈴 20分'],
  ['🪙', '紀念幣 14分'],
  ['🎁', '道具盒 12分＋道具'],
  ['🪨', '障礙 4分'],
].map(([icon, text]) => `<span class="mg-legend-pill"><i>${icon}</i><b>${text}</b></span>`).join('');

export const minerAdapter = {
  id: 'b05',
  code: 'B05',
  title: 'B05｜黃金尋寶',
  eyebrow: '✦ 大溪操場地質探勘・三爪絞盤尋寶',
  stageBgPath: 'art/minigames/b05-stage.jpg',
  markerColor: '#f2b749',
  controlsHint: '抓準擺動角度「點擊出鉤」，抓到重物時可「按住加速捲線」！',
  shieldHint: '金品滑輪減重神力＋結算 ＋10 金幣',
  legendHtml: LEGEND_HTML,

  mount(stageEl, infoEl, actionEl, ctx) {
    if (!stageEl) {
      ctx?.reportFallback?.('missing_stage');
      return { dispose() {} };
    }

    stageEl.innerHTML = '';
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-label', 'B05 黃金尋寶地質探勘舞台');
    stageEl.append(canvas);

    const g2d = canvas.getContext('2d');
    if (!g2d) {
      ctx?.reportFallback?.('canvas_2d_unavailable');
      return { dispose() {} };
    }

    const reducedMotion = Boolean(ctx?.reducedMotion);
    const sim = createMinerSimulation({
      seed: ctx?.seed ?? 2026,
      shielded: Boolean(ctx?.getShielded?.()),
    });
    const backdrop = buildBackdropCanvas(sim.seed);

    // Insert compact telemetry HUD into infoEl without disturbing #mg-ticker
    let hudEl = null;
    if (infoEl) {
      hudEl = document.createElement('div');
      hudEl.className = 'mg-legend-row mg-miner-hud';
      hudEl.innerHTML = `
        <span class="mg-legend-pill">⏱️ <b data-miner-time>${ROUND_DURATION.toFixed(1)}s</b></span>
        <span class="mg-legend-pill">⭐ 積分 <b data-miner-score>0</b></span>
        <span class="mg-legend-pill">🎁 <b data-miner-box>道具盒待尋</b></span>
      `;
      const tickerEl = infoEl.querySelector('#mg-ticker');
      if (tickerEl) infoEl.insertBefore(hudEl, tickerEl);
      else infoEl.append(hudEl);
    }
    const timeValEl = hudEl?.querySelector('[data-miner-time]') || null;
    const scoreValEl = hudEl?.querySelector('[data-miner-score]') || null;
    const boxValEl = hudEl?.querySelector('[data-miner-box]') || null;

    // Render action controls inside .mg-card (host.js appends reducedMotion skip button to .mg-card)
    let forecastEl = null;
    let ctaBtn = null;
    if (actionEl) {
      actionEl.innerHTML = `
        <div class="mg-card">
          <div class="mg-cap">三爪絞盤操作面板</div>
          <p class="mg-note" data-miner-forecast>${getLiveForecastText(sim)}</p>
          <button type="button" id="mg-miner-cta" class="mg-primary-btn">🎯 發射三爪鉤！</button>
        </div>
      `;
      forecastEl = actionEl.querySelector('[data-miner-forecast]');
      ctaBtn = actionEl.querySelector('#mg-miner-cta');
    }

    const stageBgImg = getStageBackdropImage('art/minigames/b05-stage.jpg');
    const motes = createAmbientMotes(ctx?.seed ?? 2026, 14);
    const particles = [];
    const popups = [];
    let destroyed = false;
    let finishedEmitted = false;
    let finishTimer = null;
    let rafId = null;
    let lastTs = 0;
    let viewMetrics = { cssW: VIRTUAL_W, cssH: VIRTUAL_H, dpr: 1, scale: 1, offsetX: 0, offsetY: 0 };

    const spawnParticles = (vx, vy, color, count = 10) => {
      if (reducedMotion) return;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (i % 2) * 0.25;
        const spd = 45 + (i % 5) * 22;
        particles.push({
          x: vx,
          y: vy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 35,
          life: 0.48,
          maxLife: 0.48,
          color,
          r: 2.5 + (i % 3),
        });
      }
    };

    const spawnPopup = (vx, vy, text, color = '#fff7d0') => {
      popups.push({
        x: vx,
        y: vy,
        text,
        color,
        life: reducedMotion ? 0.55 : 1.05,
        maxLife: reducedMotion ? 0.55 : 1.05,
      });
    };

    const updateHud = () => {
      const rem = Math.max(0, ROUND_DURATION - sim.elapsed);
      if (timeValEl) timeValEl.textContent = `${rem.toFixed(1)}s`;
      if (scoreValEl) scoreValEl.textContent = String(sim.score);
      if (boxValEl) {
        if (sim.score >= 60 && sim.caughtMysteryBox) {
          boxValEl.textContent = '已升級金幣大獎';
        } else if (sim.caughtMysteryBox) {
          boxValEl.textContent = '🎁 已取得（結算贈道具）';
        } else {
          boxValEl.textContent = '道具盒待尋';
        }
      }
      if (forecastEl) forecastEl.textContent = getLiveForecastText(sim);
      if (ctaBtn && !sim.finished) {
        if (sim.state === 'swinging') {
          ctaBtn.textContent = '🎯 發射三爪鉤！';
          ctaBtn.disabled = false;
        } else {
          ctaBtn.textContent = sim.powerReel ? '⚡ 加速捲線中…（放開恢復）' : '⚡ 按住加速收線';
          ctaBtn.disabled = false;
        }
      } else if (ctaBtn && sim.finished) {
        ctaBtn.textContent = '✨ 探勘完成・結算中…';
        ctaBtn.disabled = true;
      }
    };

    const syncCanvasSize = () => {
      const cssW = Math.max(240, stageEl.clientWidth || VIRTUAL_W);
      const cssH = Math.max(200, stageEl.clientHeight || VIRTUAL_H);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const nextW = Math.round(cssW * dpr);
      const nextH = Math.round(cssH * dpr);
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      const scale = Math.min(cssW / VIRTUAL_W, cssH / VIRTUAL_H);
      const offsetX = (cssW - VIRTUAL_W * scale) / 2;
      const offsetY = (cssH - VIRTUAL_H * scale) / 2;
      viewMetrics = { cssW, cssH, dpr, scale, offsetX, offsetY };
    };

    const drawFullCanvasMargins = () => {
      const { cssW, cssH, dpr, scale, offsetY } = viewMetrics;
      const w = cssW * dpr;
      const h = cssH * dpr;
      const lawnPx = (offsetY + LAWN_Y * scale) * dpr;
      const s2Px = (offsetY + 296 * scale) * dpr;
      const s3Px = (offsetY + 416 * scale) * dpr;

      g2d.fillStyle = '#d8f0ec';
      g2d.fillRect(0, 0, w, Math.max(0, lawnPx));
      g2d.fillStyle = '#70af50';
      g2d.fillRect(0, lawnPx, w, Math.max(0, 24 * scale * dpr));
      g2d.fillStyle = '#d7a466';
      g2d.fillRect(0, lawnPx + 24 * scale * dpr, w, Math.max(0, s2Px - lawnPx));
      g2d.fillStyle = '#b97744';
      g2d.fillRect(0, s2Px, w, Math.max(0, s3Px - s2Px));
      g2d.fillStyle = '#7b462b';
      g2d.fillRect(0, s3Px, w, Math.max(0, h - s3Px));
    };

    const render = (nowSec) => {
      syncCanvasSize();
      const { cssW, cssH, dpr, scale, offsetX, offsetY } = viewMetrics;
      g2d.setTransform(1, 0, 0, 1, 0, 0);
      drawFullCanvasMargins();

      g2d.save();
      g2d.translate(offsetX * dpr, offsetY * dpr);
      g2d.scale(scale * dpr, scale * dpr);

      if (stageBgImg?.complete && stageBgImg.naturalWidth > 0) {
        const iw = stageBgImg.naturalWidth;
        const ih = stageBgImg.naturalHeight;
        const splitY = ih * 0.49;
        const topDestY = -offsetY / scale;
        const topDestH = (LAWN_Y + 14) - topDestY;
        const botDestH = (cssH - offsetY) / scale - (LAWN_Y + 14);
        // Stretch upper sky+tent+lawn cleanly to LAWN_Y + 14, and lower strata across soil pit
        g2d.drawImage(stageBgImg, 0, 0, iw, splitY, -offsetX / scale, topDestY, cssW / scale, topDestH);
        g2d.drawImage(stageBgImg, 0, splitY, iw, ih - splitY, -offsetX / scale, LAWN_Y + 14, cssW / scale, Math.max(VIRTUAL_H - LAWN_Y, botDestH));
        drawSunbeamRays(g2d, VIRTUAL_W, LAWN_Y + 80, { color: 'rgba(255, 245, 200, 0.16)', rays: 2 });
        // Crisp dig-pit timber frame overlay so arena walls stay unmistakable
        const lx = toVx(ARENA.xMin);
        const rx = toVx(ARENA.xMax);
        const by = toVy(ARENA.yBottom);
        g2d.fillStyle = '#8b5a34';
        g2d.strokeStyle = INK;
        g2d.lineWidth = 2.2;
        g2d.fillRect(lx - 11, LAWN_Y + 10, 11, by - LAWN_Y);
        g2d.strokeRect(lx - 11, LAWN_Y + 10, 11, by - LAWN_Y);
        g2d.fillRect(rx, LAWN_Y + 10, 11, by - LAWN_Y);
        g2d.strokeRect(rx, LAWN_Y + 10, 11, by - LAWN_Y);
        g2d.fillRect(lx - 11, by - 4, rx - lx + 22, 12);
        g2d.strokeRect(lx - 11, by - 4, rx - lx + 22, 12);
        g2d.save();
        g2d.translate(-offsetX / scale, -offsetY / scale);
        drawSoftStageVignette(g2d, cssW / scale, cssH / scale, 'rgba(38, 22, 10, 0.16)');
        g2d.restore();
      } else {
        g2d.drawImage(backdrop, 0, 0, VIRTUAL_W, VIRTUAL_H);
      }
      g2d.save();
      g2d.translate(-offsetX / scale, -offsetY / scale);
      drawWatercolorPaperOverlay(g2d, cssW / scale, cssH / scale, 0.065);
      g2d.restore();
      drawAmbientMotes(g2d, motes, VIRTUAL_W, LAWN_Y + 20, nowSec, reducedMotion);

      // Draw buried entities first, then carried entity on hook
      for (const ent of sim.entities) {
        if (ent.delivered) continue;
        if (sim.grabbed && ent.id === sim.grabbed.id) continue;
        drawEntity(g2d, ent, nowSec);
      }

      drawGrapple(g2d, sim, ctx?.hero, nowSec);
      if (sim.grabbed) {
        drawEntity(g2d, sim.grabbed, nowSec);
      }
      drawWinchMechanism(g2d, sim, ctx?.hero, nowSec);

      // Sparks & floating popups
      for (const p of particles) {
        const alpha = Math.max(0, p.life / p.maxLife);
        g2d.fillStyle = p.color;
        g2d.globalAlpha = alpha;
        g2d.beginPath();
        g2d.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        g2d.fill();
      }
      g2d.globalAlpha = 1;

      for (const pop of popups) {
        const alpha = Math.max(0, Math.min(1, (pop.life / pop.maxLife) * 1.4));
        g2d.save();
        g2d.globalAlpha = alpha;
        g2d.font = '900 15px sans-serif';
        g2d.textAlign = 'center';
        g2d.lineWidth = 4;
        g2d.strokeStyle = INK;
        g2d.strokeText(pop.text, pop.x, pop.y);
        g2d.fillStyle = pop.color;
        g2d.fillText(pop.text, pop.x, pop.y);
        g2d.restore();
      }

      g2d.restore();
    };

    const handleSimEvents = events => {
      for (const ev of events) {
        if (ev.type === 'grab') {
          ctx?.sfx?.(ev.isObstacle ? 'click' : 'coin');
          const ent = sim.grabbed;
          if (ent) {
            spawnParticles(toVx(ent.x), toVy(ent.y), ev.isObstacle ? '#e6ded7' : '#ffdf5e', ev.isObstacle ? 6 : 12);
          }
          if (ev.isObstacle && sim.shielded) {
            ctx?.setTicker?.(`🛡️ 金品滑輪減重神力發動！輕鬆拉起「${ev.label}」！`, 'good');
            spawnPopup(PIVOT_VX, 108, '🛡️ 減重神力！', '#ffe675');
          } else if (ev.isObstacle) {
            ctx?.setTicker?.(`🪨 勾到「${ev.label}」好沉啊！按住加速捲線！`, 'oops');
          } else {
            ctx?.setTicker?.(`✨ 勾中「${ev.label}」！按住按鈕加速拉回！`, 'good');
          }
        } else if (ev.type === 'miss') {
          ctx?.sfx?.('splash');
          ctx?.setTicker?.('差一點點！三爪鉤空手回捲中…', 'info');
        } else if (ev.type === 'score') {
          ctx?.sfx?.(ev.grantsItem || ev.points >= 30 ? 'upgrade' : 'correct');
          const msg = ev.grantsItem
            ? `🎁 入手「${ev.label}」（＋${ev.points} 分，結算有機會帶走隨機道具！）`
            : `🎉 回收「${ev.label}」＋${ev.points} 分！`;
          ctx?.setTicker?.(msg, ev.isObstacle ? 'info' : 'good');
          spawnParticles(PIVOT_VX, PIVOT_VY + 12, ev.isObstacle ? '#d4c9be' : '#ffd54f', 12);
          spawnPopup(
            PIVOT_VX,
            PIVOT_VY - 10,
            ev.grantsItem ? `🎁 +${ev.points}分！` : `+${ev.points}分！`,
            ev.isObstacle ? '#e5ddd5' : '#ffe46b',
          );
        }
      }
    };

    const triggerFinish = () => {
      if (finishedEmitted || destroyed) return;
      finishedEmitted = true;
      setPowerReel(sim, false);
      const reward = computeMinerReward(sim);
      ctx?.sfx?.(reward.coins >= 35 || reward.grantItem ? 'upgrade' : 'correct');
      ctx?.setTicker?.(`🏆 探勘結束！總積分 ${reward.score} 分（${reward.label}）`, 'good');
      updateHud();
      const delay = reducedMotion ? 0 : 400;
      finishTimer = window.setTimeout(() => {
        finishTimer = null;
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
        if (!destroyed) ctx?.finish?.(reward);
      }, delay);
    };

    const stepVisualEffects = dt => {
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 190 * dt;
        p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
      }
      for (let i = popups.length - 1; i >= 0; i--) {
        const pop = popups[i];
        pop.y -= (reducedMotion ? 8 : 26) * dt;
        pop.life -= dt;
        if (pop.life <= 0) popups.splice(i, 1);
      }
    };

    const frame = ts => {
      if (destroyed) return;
      const dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 1 / 60;
      lastTs = ts;

      if (!sim.finished) {
        const events = stepMinerSimulation(sim, dt);
        if (events.length) handleSimEvents(events);
        if (sim.finished) triggerFinish();
      }
      stepVisualEffects(dt);
      updateHud();
      render(ts / 1000);

      if (!destroyed && (!finishedEmitted || finishTimer !== null)) {
        rafId = window.requestAnimationFrame(frame);
      } else {
        rafId = null;
      }
    };

    const onActionDown = ev => {
      if (destroyed || sim.finished) return;
      if (ev?.button !== undefined && ev.button !== 0) return;
      ev?.preventDefault?.();
      if (sim.state === 'swinging') {
        if (launchHook(sim)) {
          ctx?.sfx?.('click');
          spawnParticles(toVx(sim.hookX), toVy(sim.hookY), '#fff3b8', 6);
        }
      } else {
        setPowerReel(sim, true);
      }
      updateHud();
    };

    const onActionUp = () => {
      if (destroyed) return;
      setPowerReel(sim, false);
      updateHud();
    };

    const onKeyDown = ev => {
      if (destroyed || sim.finished) return;
      if (ev.code !== 'Space' && ev.code !== 'ArrowDown') return;
      ev.preventDefault();
      if (sim.state === 'swinging' && !ev.repeat) {
        if (launchHook(sim)) ctx?.sfx?.('click');
      } else {
        setPowerReel(sim, true);
      }
      updateHud();
    };

    const onKeyUp = ev => {
      if (destroyed) return;
      if (ev.code !== 'Space' && ev.code !== 'ArrowDown') return;
      setPowerReel(sim, false);
      updateHud();
    };

    const resizeObserver = typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => render(performance.now() / 1000))
      : null;
    resizeObserver?.observe(stageEl);

    canvas.addEventListener('pointerdown', onActionDown);
    ctaBtn?.addEventListener('pointerdown', onActionDown);
    window.addEventListener('pointerup', onActionUp);
    window.addEventListener('pointercancel', onActionUp);
    window.addEventListener('blur', onActionUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', syncCanvasSize);

    ctx?.setTicker?.('抓準三爪鉤擺動角度，點擊舞台或按鈕出鉤尋寶！', 'info');
    updateHud();
    render(0);
    rafId = window.requestAnimationFrame(frame);

    return {
      onShieldChange(active) {
        sim.shielded = Boolean(active);
        updateHud();
      },
      fastSolve() {
        if (finishTimer) {
          clearTimeout(finishTimer);
          finishTimer = null;
        }
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
        finishedEmitted = true;
        setPowerReel(sim, false);
        const res = fastResolveMiner(sim);
        updateHud();
        render(performance.now() / 1000);
        return res;
      },
      dispose() {
        if (destroyed) return;
        destroyed = true;
        if (finishTimer) {
          clearTimeout(finishTimer);
          finishTimer = null;
        }
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
        resizeObserver?.disconnect();
        canvas.removeEventListener('pointerdown', onActionDown);
        ctaBtn?.removeEventListener('pointerdown', onActionDown);
        window.removeEventListener('pointerup', onActionUp);
        window.removeEventListener('pointercancel', onActionUp);
        window.removeEventListener('blur', onActionUp);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('resize', syncCanvasSize);
        hudEl?.remove();
      },
    };
  },
};

export { MINER_ENTITY_TYPES };
