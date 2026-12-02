import * as T from 'three';
import {
  BOARD_HALF_W,
  BOARD_TOP_Y,
  BOARD_BOTTOM_Y,
  DIVIDER_TOP_Y,
  MARBLE_R,
  LAUNCH_GATES,
  SLOT_DIVIDERS_X,
  SLOTS,
  BELL_BUMPERS,
  RULER_RAMPS,
  BOOST_RAMP,
  GLUE_POOL,
  stepMarbleSimulation,
} from './marble-physics.js';

const BUNTING_COLORS = ['#ff6f59', '#ffcf48', '#46b9d5', '#5ed49b', '#b885f6'];

function seededRng(initial = 404) {
  let seed = initial >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function createWoodDeckTexture() {
  if (typeof document === 'undefined') return null;
  const w = 512;
  const h = 768;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rng = seededRng(512);

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#f0be7a');
  grad.addColorStop(0.5, '#e8ae64');
  grad.addColorStop(1, '#dfa154');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Warm plank bands + subtle grain lines
  for (let i = 0; i < 6; i++) {
    const x0 = (i / 6) * w;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,244,210,0.12)' : 'rgba(135,76,22,0.08)';
    ctx.fillRect(x0, 0, w / 6, h);
    ctx.fillStyle = 'rgba(120,66,18,0.16)';
    ctx.fillRect(x0, 0, 2, h);
  }
  for (let i = 0; i < 120; i++) {
    ctx.strokeStyle = i % 2 ? 'rgba(138,74,20,0.08)' : 'rgba(255,245,215,0.1)';
    ctx.lineWidth = 1 + rng() * 1.5;
    const x = rng() * w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + (rng() - 0.5) * 14, h * 0.33, x + (rng() - 0.5) * 14, h * 0.66, x, h);
    ctx.stroke();
  }

  // Printed lane guide dots under top gates
  ctx.fillStyle = 'rgba(255, 250, 224, 0.45)';
  for (const gx of LAUNCH_GATES) {
    const cx = ((gx + BOARD_HALF_W) / (BOARD_HALF_W * 2)) * w;
    for (let dy = 68; dy <= 145; dy += 24) {
      ctx.beginPath();
      ctx.arc(cx, dy, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createSwirlMarbleTexture(mainHex = '#f47935', accentHex = '#fff4df') {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = mainHex;
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = accentHex;
  for (let i = -2; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 48, 0);
    ctx.bezierCurveTo(i * 48 + 38, 42, i * 48 - 22, 86, i * 48 + 26, 128);
    ctx.lineTo(i * 48 + 44, 128);
    ctx.bezierCurveTo(i * 48 - 4, 86, i * 48 + 56, 42, i * 48 + 18, 0);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function createBoostChevronTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0, '#c6d4e1');
  g.addColorStop(0.5, '#eef5fc');
  g.addColorStop(1, '#bccbd8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 256);

  const colors = ['#44c6df', '#ffcf48', '#ff6e54'];
  colors.forEach((hex, idx) => {
    const y0 = 36 + idx * 72;
    ctx.fillStyle = hex;
    ctx.beginPath();
    ctx.moveTo(26, y0);
    ctx.lineTo(64, y0 + 38);
    ctx.lineTo(102, y0);
    ctx.lineTo(102, y0 + 22);
    ctx.lineTo(64, y0 + 60);
    ctx.lineTo(26, y0 + 22);
    ctx.closePath();
    ctx.fill();
  });
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function createSlotBadgeTexture(iconText, amountText, highlight = false) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 120;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = highlight ? '#ffe389' : '#fff6dc';
  ctx.fillRect(0, 0, 160, 120);
  ctx.strokeStyle = highlight ? '#d98c1c' : '#c89a4b';
  ctx.lineWidth = 8;
  ctx.strokeRect(5, 5, 150, 110);
  ctx.beginPath();
  ctx.arc(80, 44, 28, 0, Math.PI * 2);
  ctx.fillStyle = highlight ? '#ffd14c' : '#f6dc9c';
  ctx.fill();
  ctx.strokeStyle = '#b4771f';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#5c340b';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(iconText, 80, 46);
  ctx.fillStyle = highlight ? '#8e3d05' : '#173e72';
  ctx.font = '900 26px sans-serif';
  ctx.fillText(amountText, 80, 96);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

export function createMarbleScene(canvas, { heroColor = '#f47935', heroAccent = '#fff4df', reducedMotion = false, onEvent = null, onLanded = null } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.setClearColor(0x000000, 0);

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(34, 16 / 9, 0.5, 120);

  const hemi = new T.HemisphereLight('#fffef5', '#7cb36d', 1.85);
  scene.add(hemi);
  const sun = new T.DirectionalLight('#ffefc5', 2.25);
  sun.position.set(-10, 22, 16);
  scene.add(sun);
  const rim = new T.DirectionalLight('#bcecff', 0.8);
  rim.position.set(12, 10, -14);
  scene.add(rim);

  const disposables = [];
  const track = item => { disposables.push(item); return item; };
  const makeMat = (color, opts = {}) => track(new T.MeshStandardMaterial({ color, roughness: 0.62, ...opts }));
  const addMesh = (geo, mat, x, y, z, parent) => {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  // Whole wooden pinball cabinet tilted cleanly toward viewer
  const boardPivot = new T.Group();
  boardPivot.rotation.x = -0.96;
  boardPivot.position.set(0, 0.25, 0);
  scene.add(boardPivot);

  const deckW = BOARD_HALF_W * 2;
  const deckH = BOARD_TOP_Y - BOARD_BOTTOM_Y;
  const midY = (BOARD_TOP_Y + BOARD_BOTTOM_Y) / 2;

  const deckTex = createWoodDeckTexture();
  if (deckTex) track(deckTex);
  addMesh(
    track(new T.BoxGeometry(deckW, deckH, 0.5)),
    makeMat('#ffffff', { map: deckTex || null, color: deckTex ? '#ffffff' : '#e6ad60', roughness: 0.72 }),
    0, midY, -0.25, boardPivot
  );

  // Outer red & teal painted side rails + warm brass corner brackets
  const railH = 0.72;
  const redTrimMat = makeMat('#df5d4f', { roughness: 0.5 });
  const tealTrimMat = makeMat('#35a7b8', { roughness: 0.5 });
  const brassMat = makeMat('#f3be49', { metalness: 0.68, roughness: 0.28 });
  const woodDarkMat = makeMat('#9c602b', { roughness: 0.68 });
  const creamMat = makeMat('#fff4d8', { roughness: 0.55 });

  // Side split trim (red + teal festival sections)
  for (const sx of [-1, 1]) {
    const xPos = sx * (BOARD_HALF_W + 0.25);
    addMesh(track(new T.BoxGeometry(0.5, 4.4, railH)), redTrimMat, xPos, BOARD_TOP_Y - 2.2, railH / 2 - 0.1, boardPivot);
    addMesh(track(new T.BoxGeometry(0.5, 4.4, railH)), tealTrimMat, xPos, midY, railH / 2 - 0.1, boardPivot);
    addMesh(track(new T.BoxGeometry(0.5, 4.4, railH)), redTrimMat, xPos, BOARD_BOTTOM_Y + 2.2, railH / 2 - 0.1, boardPivot);
  }
  addMesh(track(new T.BoxGeometry(deckW + 1.0, 0.55, railH)), redTrimMat, 0, BOARD_TOP_Y + 0.25, railH / 2 - 0.1, boardPivot);
  addMesh(track(new T.BoxGeometry(deckW + 1.0, 0.65, railH)), creamMat, 0, BOARD_BOTTOM_Y - 0.28, railH / 2 - 0.1, boardPivot);

  for (const [cx, cy] of [
    [-BOARD_HALF_W - 0.22, BOARD_TOP_Y + 0.22],
    [BOARD_HALF_W + 0.22, BOARD_TOP_Y + 0.22],
    [-BOARD_HALF_W - 0.22, BOARD_BOTTOM_Y - 0.22],
    [BOARD_HALF_W + 0.22, BOARD_BOTTOM_Y - 0.22],
  ]) {
    addMesh(track(new T.BoxGeometry(0.85, 0.85, railH + 0.14)), brassMat, cx, cy, railH / 2 - 0.05, boardPivot);
  }

  // Top festival triangular bunting over top rail
  const buntingGeo = track(new T.ConeGeometry(0.28, 0.52, 3));
  const buntingMats = BUNTING_COLORS.map(c => makeMat(c, { roughness: 0.5 }));
  const stringZ = 1.4;
  addMesh(track(new T.CylinderGeometry(0.04, 0.04, deckW + 1.2, 8)), woodDarkMat, 0, BOARD_TOP_Y + 0.6, stringZ, boardPivot).rotation.z = Math.PI / 2;
  for (let i = 0; i < 12; i++) {
    const bx = -4.2 + i * 0.76;
    const flag = addMesh(buntingGeo, buntingMats[i % buntingMats.length], bx, BOARD_TOP_Y + 0.34, stringZ, boardPivot);
    flag.rotation.z = Math.PI;
    flag.scale.set(1, 1, 0.25);
  }

  // Top 5 spring launch chutes + selectable gate highlights
  const gateColors = ['#f57d3b', '#41add8', '#ea6fa5', '#4cb77b', '#efb734'];
  const gateRings = [];
  const springs = [];
  LAUNCH_GATES.forEach((gx, idx) => {
    const chMat = makeMat(gateColors[idx], { roughness: 0.48 });
    addMesh(track(new T.BoxGeometry(0.16, 1.5, 0.42)), chMat, gx - 0.44, 5.65, 0.21, boardPivot);
    addMesh(track(new T.BoxGeometry(0.16, 1.5, 0.42)), chMat, gx + 0.44, 5.65, 0.21, boardPivot);
    const sp = new T.Group();
    sp.position.set(gx, 6.08, 0.24);
    boardPivot.add(sp);
    for (let ring = 0; ring < 3; ring++) {
      addMesh(track(new T.TorusGeometry(0.15, 0.035, 8, 16)), brassMat, 0, ring * 0.12, 0, sp);
    }
    springs.push(sp);

    const hl = addMesh(
      track(new T.RingGeometry(0.36, 0.5, 24)),
      track(new T.MeshBasicMaterial({ color: '#ffe45e', side: T.DoubleSide, transparent: true, opacity: 0.9 })),
      gx, 5.55, 0.04, boardPivot
    );
    hl.visible = idx === 2;
    gateRings.push(hl);
  });

  // 3 Glowing Brass School-Bell Bumpers
  const bellMeshes = new Map();
  BELL_BUMPERS.forEach(b => {
    const grp = new T.Group();
    grp.position.set(b.x, b.y, 0.02);
    boardPivot.add(grp);
    const domeMat = makeMat('#ffd04c', { metalness: 0.65, roughness: 0.25, emissive: '#a86500', emissiveIntensity: 0.22 });
    addMesh(track(new T.CylinderGeometry(b.r, b.r * 1.04, 0.14, 24)), woodDarkMat, 0, 0, 0.07, grp).rotation.x = Math.PI / 2;
    addMesh(track(new T.SphereGeometry(b.r * 0.85, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2)), domeMat, 0, 0, 0.14, grp).rotation.x = Math.PI / 2;
    addMesh(track(new T.SphereGeometry(0.14, 12, 10)), creamMat, 0, 0, b.r * 0.85 + 0.14, grp);
    bellMeshes.set(b.id, { grp, domeMat });
  });

  // 2 Rotating Chalkboard-Eraser Windmills
  const spinnerGroups = [];
  const eraserWoodMat = makeMat('#bd7d3e', { roughness: 0.6 });
  const eraserFeltMat = makeMat('#3a3e48', { roughness: 0.92 });
  for (let sIdx = 0; sIdx < 2; sIdx++) {
    const grp = new T.Group();
    boardPivot.add(grp);
    addMesh(track(new T.CylinderGeometry(0.24, 0.28, 0.42, 14)), woodDarkMat, 0, 0, 0.21, grp).rotation.x = Math.PI / 2;
    for (let k = 0; k < 4; k++) {
      const blade = new T.Group();
      blade.rotation.z = (k * Math.PI) / 2;
      grp.add(blade);
      addMesh(track(new T.BoxGeometry(0.16, 0.95, 0.22)), woodDarkMat, 0, 0.48, 0.26, blade);
      addMesh(track(new T.BoxGeometry(0.32, 0.56, 0.28)), eraserWoodMat, 0, 0.72, 0.29, blade);
      addMesh(track(new T.BoxGeometry(0.34, 0.54, 0.12)), eraserFeltMat, 0, 0.72, 0.18, blade);
    }
    spinnerGroups.push(grp);
  }

  // Wooden Ruler Ramps & Side Decorative Set-Squares
  const rampMat = makeMat('#b87535', { roughness: 0.62 });
  RULER_RAMPS.forEach(r => {
    const dx = r.bx - r.ax;
    const dy = r.by - r.ay;
    const len = Math.hypot(dx, dy);
    const bar = addMesh(
      track(new T.BoxGeometry(len, 0.22, 0.44)),
      rampMat,
      (r.ax + r.bx) / 2,
      (r.ay + r.by) / 2,
      0.22,
      boardPivot
    );
    bar.rotation.z = Math.atan2(dy, dx);
  });

  // Aluminum Chevron Speed Booster Ramp
  const boostTex = createBoostChevronTexture();
  if (boostTex) track(boostTex);
  addMesh(
    track(new T.BoxGeometry(BOOST_RAMP.xMax - BOOST_RAMP.xMin, BOOST_RAMP.yMax - BOOST_RAMP.yMin, 0.08)),
    makeMat('#ffffff', { map: boostTex || null, metalness: 0.45, roughness: 0.3, emissive: '#42b8d8', emissiveIntensity: 0.12 }),
    (BOOST_RAMP.xMin + BOOST_RAMP.xMax) / 2,
    (BOOST_RAMP.yMin + BOOST_RAMP.yMax) / 2,
    0.04,
    boardPivot
  );

  // Sticky Green Glue Puddle
  const glueMesh = addMesh(
    track(new T.CircleGeometry(GLUE_POOL.rx, 24)),
    makeMat('#75db53', { transparent: true, opacity: 0.85, roughness: 0.2, emissive: '#35a624', emissiveIntensity: 0.18 }),
    GLUE_POOL.x, GLUE_POOL.y, 0.03, boardPivot
  );
  glueMesh.scale.y = GLUE_POOL.ry / GLUE_POOL.rx;

  // Bottom 5 Pocket Dividers + Front Carved Medallion Pockets
  const divHeight = DIVIDER_TOP_Y - BOARD_BOTTOM_Y;
  const divMidY = (DIVIDER_TOP_Y + BOARD_BOTTOM_Y) / 2;
  for (const dxPos of SLOT_DIVIDERS_X) {
    addMesh(track(new T.BoxGeometry(0.18, divHeight, 0.48)), tealTrimMat, dxPos, divMidY, 0.24, boardPivot);
  }
  const pocketMats = [];
  const slotStep = deckW / SLOTS.length;
  SLOTS.forEach((slot, idx) => {
    const sx = -BOARD_HALF_W + (idx + 0.5) * slotStep;
    const tex = createSlotBadgeTexture(slot.icon, slot.item ? '道具' : `+${slot.coins}`, idx === 2);
    if (tex) track(tex);
    const frontMat = makeMat('#ffffff', { map: tex || null, roughness: 0.45, emissive: idx === 2 ? '#ffbe3d' : '#000000', emissiveIntensity: idx === 2 ? 0.14 : 0 });
    pocketMats.push(frontMat);
    addMesh(track(new T.BoxGeometry(slotStep - 0.2, 0.72, 0.66)), frontMat, sx, BOARD_BOTTOM_Y - 0.28, 0.34, boardPivot);
  });

  // Hero Swirl Glass Marble + Shield Ring + Trail Pool
  const marbleTex = createSwirlMarbleTexture(heroColor, heroAccent);
  if (marbleTex) track(marbleTex);
  const marbleMat = makeMat('#ffffff', { map: marbleTex || null, roughness: 0.16, metalness: 0.15 });
  const marbleMesh = addMesh(track(new T.SphereGeometry(MARBLE_R, 24, 18)), marbleMat, LAUNCH_GATES[2], 5.55, MARBLE_R + 0.02, boardPivot);

  const shieldRing = addMesh(
    track(new T.TorusGeometry(MARBLE_R * 1.38, 0.055, 8, 24)),
    makeMat('#ffe15c', { emissive: '#ffaa00', emissiveIntensity: 0.75, transparent: true, opacity: 0.92 }),
    0, 0, 0, marbleMesh
  );
  shieldRing.visible = false;

  const trailDots = [];
  const trailGeo = track(new T.SphereGeometry(MARBLE_R * 0.48, 10, 8));
  for (let i = 0; i < 6; i++) {
    const dot = addMesh(
      trailGeo,
      track(new T.MeshBasicMaterial({ color: heroAccent, transparent: true, opacity: (6 - i) * 0.08 })),
      0, 0, -10, boardPivot
    );
    dot.visible = false;
    trailDots.push(dot);
  }
  const trailPos = [];

  // Confetti pool on arrival
  const confetti = [];
  const confGeo = track(new T.PlaneGeometry(0.24, 0.15));
  const confMats = BUNTING_COLORS.map(c => track(new T.MeshBasicMaterial({ color: c, side: T.DoubleSide })));

  const resize = () => {
    const w = canvas.clientWidth || innerWidth;
    const h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    const aspect = Math.max(0.75, w / Math.max(1, h));
    camera.aspect = aspect;
    const dist = aspect > 1.35 ? 24.8 : 23.4;
    camera.position.set(0, dist * 0.48, dist * 0.87);
    camera.lookAt(0, -0.15, 0);
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  let activeSim = null;
  let selectedGate = 2;
  let isShielded = false;
  let running = false;
  let nudgeTiltTarget = 0;
  let frame = 0;
  let disposed = false;
  let prevTickMs = performance.now();

  const triggerFinishSpark = slotIndex => {
    if (pocketMats[slotIndex]) {
      pocketMats[slotIndex].emissive.set('#ffcf4a');
      pocketMats[slotIndex].emissiveIntensity = 0.5;
    }
    if (reducedMotion) return;
    const sx = -BOARD_HALF_W + (slotIndex + 0.5) * slotStep;
    const rng = seededRng(777);
    for (let i = 0; i < 38; i++) {
      const piece = new T.Mesh(confGeo, confMats[i % confMats.length]);
      piece.position.set(sx + (rng() - 0.5) * 1.4, BOARD_BOTTOM_Y + 0.8, 0.8 + rng() * 0.8);
      boardPivot.add(piece);
      confetti.push({
        mesh: piece,
        vx: (rng() - 0.5) * 0.08,
        vy: 0.04 + rng() * 0.09,
        vz: 0.06 + rng() * 0.08,
        spin: (rng() - 0.5) * 0.25,
      });
    }
  };

  const tick = () => {
    if (disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0, (now - prevTickMs) * 0.001));
    prevTickMs = now;
    const t = now * 0.001;

    if (activeSim && running && !activeSim.finished) {
      const newEvents = stepMarbleSimulation(activeSim, dt);
      for (const ev of newEvents) {
        onEvent?.(ev);
        if (ev.type === 'landed') {
          running = false;
          triggerFinishSpark(ev.slotIndex);
          onLanded?.(ev.slotIndex);
        }
      }
      marbleMesh.position.set(activeSim.x, activeSim.y, MARBLE_R + 0.02);
      if (!reducedMotion) {
        marbleMesh.rotation.x += -activeSim.vy * dt * 2.2;
        marbleMesh.rotation.y += activeSim.vx * dt * 2.2;
        trailPos.unshift({ x: activeSim.x, y: activeSim.y });
        if (trailPos.length > trailDots.length) trailPos.pop();
        trailDots.forEach((dot, idx) => {
          const pt = trailPos[idx];
          if (pt) {
            dot.visible = true;
            dot.position.set(pt.x, pt.y, MARBLE_R * 0.7);
          }
        });
      }
      for (const [bid, obj] of bellMeshes.entries()) {
        const flashing = (activeSim.bellFlashUntil[bid] || 0) > activeSim.elapsed;
        obj.domeMat.emissiveIntensity = flashing ? 0.95 : 0.22;
        obj.grp.scale.setScalar(flashing ? 1.18 : 1);
      }
      activeSim.spinners.forEach((s, i) => {
        spinnerGroups[i].position.set(s.x, s.y, 0.02);
        spinnerGroups[i].rotation.z = s.angle;
      });
    } else if (!activeSim) {
      marbleMesh.position.set(LAUNCH_GATES[selectedGate], 5.55, MARBLE_R + 0.02);
      marbleMesh.rotation.y = reducedMotion ? 0 : t * 0.9;
      BELL_BUMPERS.forEach((_, idx) => {
        spinnerGroups[idx % spinnerGroups.length].position.set(
          idx === 0 ? -2.05 : 0.25,
          idx === 0 ? -0.35 : 0.65,
          0.02
        );
        if (!reducedMotion && idx < spinnerGroups.length) {
          spinnerGroups[idx].rotation.z = t * (idx === 0 ? 1.2 : -1.25);
        }
      });
    }

    shieldRing.visible = isShielded;
    if (isShielded && !reducedMotion) {
      shieldRing.rotation.x = t * 2.2;
      shieldRing.rotation.y = t * 1.7;
    }

    if (!reducedMotion) {
      glueMesh.scale.x = 1 + Math.sin(t * 2.4) * 0.03;
      nudgeTiltTarget *= 0.88;
      boardPivot.rotation.z += (nudgeTiltTarget - boardPivot.rotation.z) * 0.25;
      for (const c of confetti) {
        c.mesh.position.x += c.vx;
        c.mesh.position.y += c.vy;
        c.mesh.position.z += c.vz;
        c.vz -= 0.004;
        c.mesh.rotation.x += c.spin;
        c.mesh.rotation.z += c.spin * 0.7;
      }
    }

    renderer.render(scene, camera);
    frame = requestAnimationFrame(tick);
  };
  tick();

  return {
    setGate(idx) {
      selectedGate = Math.max(0, Math.min(LAUNCH_GATES.length - 1, Number(idx) || 0));
      gateRings.forEach((r, i) => { r.visible = i === selectedGate; });
    },
    setShielded(val) {
      isShielded = Boolean(val);
    },
    startRun(sim) {
      activeSim = sim;
      isShielded = sim.shielded;
      running = true;
      trailPos.length = 0;
      trailDots.forEach(d => { d.visible = false; });
      if (!reducedMotion && springs[sim.gateIndex]) {
        springs[sim.gateIndex].scale.y = 0.45;
        setTimeout(() => { if (!disposed && springs[sim.gateIndex]) springs[sim.gateIndex].scale.y = 1; }, 180);
      }
    },
    syncImmediateFinish(sim) {
      activeSim = sim;
      running = false;
      isShielded = sim.shielded;
      marbleMesh.position.set(sim.x, sim.y, MARBLE_R + 0.02);
      triggerFinishSpark(sim.slotIndex ?? 2);
    },
    triggerNudgeVisual(dir) {
      if (!reducedMotion) nudgeTiltTarget = dir * 0.055;
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      for (const d of disposables) d?.dispose?.();
      renderer.dispose();
      scene.clear();
    },
  };
}
