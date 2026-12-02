import * as T from 'three';
import { HEROES, createCharacter, animateCharacter } from './characters.js';

const BUNTING_COLORS = ['#ff6f59', '#ffcf48', '#46b9d5', '#5ed49b', '#b885f6'];

function seededRng(initial = 2026) {
  let seed = initial >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function createTrackTexture(laneCount) {
  if (typeof document === 'undefined') return null;
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rng = seededRng(707);

  ctx.fillStyle = '#d96650';
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < laneCount; i++) {
    const y0 = (i / laneCount) * h;
    const laneH = h / laneCount;
    ctx.fillStyle = i % 2 === 0 ? '#de6d56' : '#d25f49';
    ctx.fillRect(0, y0, w, laneH);
  }

  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,244,225,0.08)' : 'rgba(128,38,24,0.09)';
    ctx.fillRect(rng() * w, rng() * h, 2, 2);
  }

  ctx.fillStyle = 'rgba(255, 249, 232, 0.92)';
  ctx.fillRect(0, 0, w, 5);
  ctx.fillRect(0, h - 5, w, 5);
  for (let i = 1; i < laneCount; i++) {
    const y = Math.round((i / laneCount) * h);
    ctx.fillRect(0, y - 2, w, 3.5);
  }

  const startU = (3 / 44) * w;
  const finishU = (41 / 44) * w;
  ctx.fillStyle = 'rgba(255, 250, 236, 0.95)';
  ctx.fillRect(startU - 4, 0, 8, h);

  const stepSpan = (finishU - startU) / 5;
  ctx.fillStyle = 'rgba(255, 245, 214, 0.42)';
  for (let s = 1; s <= 4; s++) {
    const sx = startU + s * stepSpan;
    for (let dy = 12; dy < h - 10; dy += 24) {
      ctx.fillRect(sx - 2, dy, 4, 12);
    }
  }

  const sq = Math.max(12, Math.floor(h / Math.min(24, laneCount * 2)));
  for (let row = 0; row * sq < h; row++) {
    for (let col = 0; col < 2; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#fffdf6' : '#253954';
      ctx.fillRect(finishU - sq + col * sq, row * sq, sq, sq);
    }
  }

  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createTurfApronTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const rng = seededRng(1337);

  ctx.fillStyle = '#60c777';
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = 'rgba(255, 250, 210, 0.1)';
  for (let x = 0; x < 512; x += 64) {
    ctx.fillRect(x, 0, 32, 512);
  }
  for (let i = 0; i < 420; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 1.5 + rng() * 2.8;
    ctx.fillStyle = i % 7 === 0 ? 'rgba(255,248,200,0.55)' : i % 3 === 0 ? 'rgba(56,162,92,0.22)' : 'rgba(136,229,154,0.28)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(6, 3);
  return tex;
}

function createBannerTexture(leftColor, rightColor) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const cols = 16;
  const step = canvas.width / cols;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < 2; r++) {
      ctx.fillStyle = (c + r) % 2 === 0 ? leftColor : rightColor;
      ctx.fillRect(c * step, r * 32, step, 32);
    }
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

export function createRaceScene(canvas, players, reducedMotion = false, myUserId = null) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.setClearColor(0x000000, 0);

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(30, 16 / 9, 0.5, 220);

  const hemi = new T.HemisphereLight('#fffef4', '#6bb872', 1.95);
  scene.add(hemi);
  const sun = new T.DirectionalLight('#ffefc8', 2.2);
  sun.position.set(-14, 34, 24);
  scene.add(sun);
  const skyFill = new T.DirectionalLight('#b4eaff', 0.72);
  skyFill.position.set(18, 16, -24);
  scene.add(skyFill);

  const disposables = [];
  const track = item => { disposables.push(item); return item; };
  const makeMat = (color, opts = {}) => track(new T.MeshStandardMaterial({ color, roughness: 0.66, ...opts }));
  const addMesh = (geo, mat, x, y, z, parent = scene) => {
    const mesh = new T.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  const laneCount = Math.max(2, players.length);
  const laneGap = laneCount <= 6 ? 2.15 : laneCount <= 12 ? 1.5 : Math.max(0.75, 19.2 / laneCount);
  const trackWidth = laneCount * laneGap;
  const halfW = trackWidth / 2;

  const turfTex = createTurfApronTexture();
  if (turfTex) track(turfTex);
  addMesh(
    track(new T.BoxGeometry(50, 0.28, trackWidth + 5.8)),
    makeMat('#ffffff', { map: turfTex || null, color: turfTex ? '#ffffff' : '#60c777', roughness: 0.9 }),
    0, -0.18, 0
  );

  addMesh(
    track(new T.BoxGeometry(45.2, 0.2, trackWidth + 0.9)),
    makeMat('#fff6dc', { roughness: 0.72 }),
    0, -0.09, 0
  );

  const trackTex = createTrackTexture(laneCount);
  if (trackTex) track(trackTex);
  addMesh(
    track(new T.BoxGeometry(44, 0.14, trackWidth)),
    makeMat('#ffffff', { map: trackTex || null, color: trackTex ? '#ffffff' : '#d96650', roughness: 0.78 }),
    0, 0, 0
  );

  // Back campus railing + cheerful festival bunting pennants (leaves front view open)
  const railZ = -(halfW + 1.15);
  const railMat = makeMat('#fffbf0', { roughness: 0.55 });
  const railGeo = track(new T.BoxGeometry(45.4, 0.16, 0.16));
  addMesh(railGeo, railMat, 0, 1.05, railZ);
  addMesh(railGeo, railMat, 0, 0.52, railZ);
  const postGeo = track(new T.CylinderGeometry(0.11, 0.13, 1.35, 10));
  for (let px = -22; px <= 22; px += 4.4) {
    addMesh(postGeo, railMat, px, 0.62, railZ);
  }
  const flagGeo = track(new T.ConeGeometry(0.32, 0.56, 3));
  const buntingMats = BUNTING_COLORS.map(c => makeMat(c, { roughness: 0.5 }));
  for (let i = 0; i < 24; i++) {
    const fx = -20.8 + i * 1.8;
    const flag = addMesh(flagGeo, buntingMats[i % buntingMats.length], fx, 0.88, railZ + 0.08);
    flag.rotation.x = Math.PI;
    flag.scale.set(1, 1, 0.28);
  }

  // Festive Start & Finish Archways (never opaque walls blocking runners)
  const buildGate = (xPos, leftCol, rightCol, isFinish) => {
    const gate = new T.Group();
    gate.position.set(xPos, 0, 0);
    scene.add(gate);
    const pillarGeo = track(new T.CylinderGeometry(0.22, 0.28, 4.4, 14));
    const pillarMat = makeMat(isFinish ? '#f5b832' : '#40adc9', { roughness: 0.45 });
    const collarGeo = track(new T.CylinderGeometry(0.27, 0.27, 0.45, 14));
    const collarMat = makeMat('#fffdf6', { roughness: 0.4 });
    const capGeo = track(new T.SphereGeometry(0.36, 14, 10));
    const capMat = makeMat('#ffe15d', { roughness: 0.35, emissive: '#a66d00', emissiveIntensity: 0.25 });

    for (const side of [-1, 1]) {
      const z = side * (halfW + 0.72);
      addMesh(pillarGeo, pillarMat, 0, 2.2, z, gate);
      addMesh(collarGeo, collarMat, 0, 1.15, z, gate);
      addMesh(collarGeo, collarMat, 0, 3.1, z, gate);
      addMesh(capGeo, capMat, 0, 4.55, z, gate);
    }

    const span = trackWidth + 1.44;
    const tex = createBannerTexture(leftCol, rightCol);
    if (tex) track(tex);
    addMesh(
      track(new T.BoxGeometry(0.32, 0.85, span)),
      makeMat('#ffffff', { map: tex || null, roughness: 0.5 }),
      0, 4.05, 0, gate
    );

    const archFlags = Math.max(6, Math.min(18, Math.round(span / 1.25)));
    for (let f = 0; f < archFlags; f++) {
      const fz = -span / 2 + (f + 0.5) * (span / archFlags);
      const pennant = addMesh(flagGeo, buntingMats[f % buntingMats.length], 0.14, 3.45, fz, gate);
      pennant.rotation.x = Math.PI;
      pennant.rotation.y = Math.PI / 2;
      pennant.scale.set(0.95, 0.85, 0.28);
    }
    return gate;
  };

  buildGate(-20.2, '#40b5d4', '#fff9e6', false);
  buildGate(20.2, '#243a59', '#ffcf48', true);

  // Breakable finish tape ribbon at x = +19.2
  const tapeSpan = trackWidth + 0.9;
  const finishTapeLeft = addMesh(
    track(new T.BoxGeometry(0.08, 0.18, tapeSpan / 2)),
    makeMat('#ff5d6c', { emissive: '#a82230', emissiveIntensity: 0.25 }),
    19.2, 1.05, -tapeSpan / 4
  );
  const finishTapeRight = addMesh(
    track(new T.BoxGeometry(0.08, 0.18, tapeSpan / 2)),
    makeMat('#ff5d6c', { emissive: '#a82230', emissiveIntensity: 0.25 }),
    19.2, 1.05, tapeSpan / 4
  );

  // Comic Campus Obstacles: Splayed Banana Peels + Giant Rainbow Pencil Hurdles
  const animatedProps = [];
  const bananaSkinMat = makeMat('#ffe047', { roughness: 0.42 });
  const bananaTipMat = makeMat('#6e4429', { roughness: 0.72 });
  const shadowDiscGeo = track(new T.CircleGeometry(0.65, 16));
  const shadowDiscMat = track(new T.MeshBasicMaterial({ color: '#2b1810', transparent: true, opacity: 0.22, depthWrite: false }));

  for (const [bx, bzFactor] of [[-11, -0.26], [1, 0.24], [11.5, -0.18]]) {
    const peel = new T.Group();
    peel.position.set(bx, 0.09, bzFactor * halfW);
    scene.add(peel);

    const drop = addMesh(shadowDiscGeo, shadowDiscMat, 0, 0.01, 0, peel);
    drop.rotation.x = -Math.PI / 2;
    drop.scale.set(1.25, 1.25, 1);

    for (let p = 0; p < 3; p++) {
      const ang = (p / 3) * Math.PI * 2 + 0.35;
      const curve = new T.CatmullRomCurve3([
        new T.Vector3(0, 0.56, 0),
        new T.Vector3(Math.cos(ang) * 0.42, 0.38, Math.sin(ang) * 0.42),
        new T.Vector3(Math.cos(ang) * 0.82, 0.08, Math.sin(ang) * 0.82),
      ]);
      const petal = addMesh(track(new T.TubeGeometry(curve, 10, 0.15, 7, false)), bananaSkinMat, 0, 0, 0, peel);
      petal.scale.y = 0.68;
    }
    addMesh(track(new T.CylinderGeometry(0.11, 0.16, 0.34, 8)), bananaTipMat, 0, 0.72, 0, peel);
    animatedProps.push({ group: peel, baseY: 0.09, phase: bx * 0.5, rotAmp: 0.08, bobAmp: 0.04 });
  }

  // Rainbow Giant Pencil Hurdles on crisp A-frame stands
  const hurdleWoodMat = makeMat('#f8d7a6', { roughness: 0.72 });
  const hurdleLeadMat = makeMat('#2b3040', { roughness: 0.5 });
  const hurdleFerruleMat = makeMat('#d4dee8', { metalness: 0.55, roughness: 0.3 });
  const hurdleEraserMat = makeMat('#ff8fb1', { roughness: 0.6 });
  const pencilColors = ['#ffcf48', '#52c8e8'];

  [[ -5, pencilColors[0]], [7, pencilColors[1]]].forEach(([px, bodyHex], idx) => {
    const hurdle = new T.Group();
    hurdle.position.set(px, 0, 0);
    scene.add(hurdle);

    const hurdleDrop = addMesh(
      track(new T.PlaneGeometry(0.42, trackWidth + 0.4)),
      track(new T.MeshBasicMaterial({ color: '#451a10', transparent: true, opacity: 0.18, depthWrite: false })),
      0, 0.085, 0, hurdle
    );
    hurdleDrop.rotation.x = -Math.PI / 2;

    const standGeo = track(new T.BoxGeometry(0.18, 1.35, 0.18));
    for (const side of [-1, 1]) {
      const z = side * (halfW + 0.45);
      addMesh(standGeo, railMat, -0.22, 0.65, z, hurdle).rotation.z = -0.22;
      addMesh(standGeo, railMat, 0.22, 0.65, z, hurdle).rotation.z = 0.22;
    }

    const pencilLen = trackWidth + 0.6;
    const body = addMesh(
      track(new T.CylinderGeometry(0.24, 0.24, pencilLen, 6)),
      makeMat(bodyHex, { roughness: 0.48 }),
      0, 1.18, 0, hurdle
    );
    body.rotation.x = Math.PI / 2;

    const tipWood = addMesh(track(new T.ConeGeometry(0.24, 0.75, 6)), hurdleWoodMat, 0, 1.18, pencilLen / 2 + 0.37, hurdle);
    tipWood.rotation.x = Math.PI / 2;
    const tipLead = addMesh(track(new T.ConeGeometry(0.085, 0.28, 6)), hurdleLeadMat, 0, 1.18, pencilLen / 2 + 0.68, hurdle);
    tipLead.rotation.x = Math.PI / 2;

    const ferrule = addMesh(track(new T.CylinderGeometry(0.25, 0.25, 0.32, 12)), hurdleFerruleMat, 0, 1.18, -pencilLen / 2 - 0.16, hurdle);
    ferrule.rotation.x = Math.PI / 2;
    const eraser = addMesh(track(new T.CylinderGeometry(0.23, 0.23, 0.44, 12)), hurdleEraserMat, 0, 1.18, -pencilLen / 2 - 0.52, hurdle);
    eraser.rotation.x = Math.PI / 2;

    animatedProps.push({ group: hurdle, baseY: 0, phase: idx * 1.7, rotAmp: 0, bobAmp: 0 });
  });

  // Campus shoulder props along the back rail (stacked books & sports cones)
  const coneGeo = track(new T.ConeGeometry(0.32, 0.85, 12));
  const coneStripeGeo = track(new T.CylinderGeometry(0.18, 0.24, 0.22, 12));
  const coneMat = makeMat('#ff7a3d', { roughness: 0.52 });
  for (const cx of [-15, -3, 9, 17]) {
    addMesh(coneGeo, coneMat, cx, 0.5, -(halfW + 1.75));
    addMesh(coneStripeGeo, railMat, cx, 0.48, -(halfW + 1.75));
  }
  const bookColors = ['#4ea8de', '#f26a63', '#ffcf56'];
  for (const bx of [-10, 4, 14]) {
    bookColors.forEach((hex, layer) => {
      const book = addMesh(
        track(new T.BoxGeometry(0.95, 0.22, 0.7)),
        makeMat(hex, { roughness: 0.6 }),
        bx, 0.18 + layer * 0.22, -(halfW + 1.8)
      );
      book.rotation.y = (layer - 1) * 0.24;
    });
  }

  // Real 3D Q-Version Campus HEROES Runners
  const runners = new Map();
  const runnerScale = Math.min(0.68, Math.max(0.28, laneGap * 0.42));
  const shadowGeo = track(new T.CircleGeometry(0.75, 18));
  const shadowMat = track(new T.MeshBasicMaterial({ color: '#1b2c3a', transparent: true, opacity: 0.28, depthWrite: false }));
  const meRingGeo = track(new T.RingGeometry(0.78, 1.06, 24));
  const meRingMat = track(new T.MeshBasicMaterial({ color: '#ffd94a', side: T.DoubleSide, transparent: true, opacity: 0.92 }));
  const meArrowGeo = track(new T.ConeGeometry(0.28, 0.58, 6));
  const meArrowMat = makeMat('#ffd94a', { emissive: '#ffaa00', emissiveIntensity: 0.55, roughness: 0.35 });

  players.forEach((p, i) => {
    const z = (i - (laneCount - 1) / 2) * laneGap;
    const runner = new T.Group();
    runner.position.set(-19, 0.08, z);
    scene.add(runner);

    const drop = addMesh(shadowGeo, shadowMat, 0, 0.02, 0, runner);
    drop.rotation.x = -Math.PI / 2;
    drop.scale.setScalar(runnerScale * 1.35);

    const heroId = p.heroId || HEROES[i % HEROES.length].id;
    const charGroup = createCharacter(heroId);
    charGroup.rotation.y = Math.PI / 2;
    charGroup.scale.setScalar(runnerScale);
    runner.add(charGroup);

    let mePointer = null;
    if (p.userId === myUserId) {
      const ring = addMesh(meRingGeo, meRingMat, 0, 0.03, 0, runner);
      ring.rotation.x = -Math.PI / 2;
      ring.scale.setScalar(runnerScale * 1.45);
      mePointer = addMesh(meArrowGeo, meArrowMat, 0, 5.75 * runnerScale, 0, runner);
      mePointer.rotation.z = Math.PI;
    }

    runners.set(p.userId, {
      group: runner,
      charGroup,
      mePointer,
      z,
      step: 0,
      lastStep: 0,
      stumbleUntil: 0,
      hopUntil: 0,
      runnerScale,
    });
  });

  // Lightweight Celebration Confetti Pool
  const confetti = [];
  const confettiGeo = track(new T.PlaneGeometry(0.32, 0.2));
  const confettiMats = BUNTING_COLORS.map(c => track(new T.MeshBasicMaterial({ color: c, side: T.DoubleSide })));
  let celebrated = false;

  const triggerCelebration = () => {
    if (celebrated || reducedMotion) return;
    celebrated = true;
    finishTapeLeft.rotation.y = -0.75;
    finishTapeLeft.position.y = 0.25;
    finishTapeRight.rotation.y = 0.75;
    finishTapeRight.position.y = 0.25;

    const rng = seededRng(991);
    for (let i = 0; i < 64; i++) {
      const mesh = new T.Mesh(confettiGeo, confettiMats[i % confettiMats.length]);
      mesh.position.set(17 + (rng() - 0.5) * 6, 3.6 + rng() * 2.2, (rng() - 0.5) * trackWidth);
      scene.add(mesh);
      confetti.push({
        mesh,
        vx: (rng() - 0.5) * 0.14,
        vy: 0.08 + rng() * 0.12,
        vz: (rng() - 0.5) * 0.14,
        spin: (rng() - 0.5) * 0.25,
      });
    }
  };

  const resize = () => {
    const w = canvas.clientWidth || innerWidth;
    const h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    const aspect = Math.max(0.8, w / Math.max(1, h));
    camera.aspect = aspect;
    const vFov = T.MathUtils.degToRad(30);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    const distX = (51 / 2) / Math.tan(hFov / 2);
    const distZ = ((trackWidth + 11.5) / 2) / Math.tan(vFov / 2);
    const dist = Math.max(distX * 1.05, distZ * 0.94, 38);
    camera.position.set(0, dist * 0.56, dist * 0.82);
    camera.lookAt(0, 1.25, -Math.min(4.0, trackWidth * 0.24));
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  let frame = 0;
  let disposed = false;

  const tick = () => {
    if (disposed) return;
    const nowMs = performance.now();
    const t = nowMs * 0.001;

    runners.forEach(r => {
      const targetX = -19 + r.step * 3.8;
      const diff = targetX - r.group.position.x;
      const isMoving = Math.abs(diff) > 0.06;
      r.group.position.x += diff * (reducedMotion ? 1 : 0.1);

      const stumbleActive = !reducedMotion && r.stumbleUntil > nowMs;
      const hopBonus = !reducedMotion && r.hopUntil > nowMs ? Math.sin(((r.hopUntil - nowMs) / 550) * Math.PI) * 0.85 : 0;
      const runArc = isMoving && !reducedMotion ? Math.abs(Math.sin(t * 14 + r.z)) * 0.22 : 0;
      r.group.position.y = 0.08 + hopBonus + runArc;
      r.group.rotation.z = stumbleActive ? Math.sin(t * 24) * 0.34 : 0;

      animateCharacter(r.charGroup, nowMs, isMoving || stumbleActive, reducedMotion);

      if (r.mePointer) {
        r.mePointer.position.y = 5.75 * r.runnerScale + (reducedMotion ? 0 : Math.sin(t * 4.5) * 0.22);
        r.mePointer.rotation.y = reducedMotion ? 0 : t * 2.2;
      }
    });

    if (!reducedMotion) {
      animatedProps.forEach(prop => {
        if (prop.rotAmp) prop.group.rotation.y = Math.sin(t * 1.9 + prop.phase) * prop.rotAmp;
        if (prop.bobAmp) prop.group.position.y = prop.baseY + Math.sin(t * 3 + prop.phase) * prop.bobAmp;
      });

      for (const piece of confetti) {
        piece.mesh.position.x += piece.vx;
        piece.mesh.position.y += piece.vy;
        piece.mesh.position.z += piece.vz;
        piece.vy = Math.max(-0.11, piece.vy - 0.0045);
        piece.mesh.rotation.x += piece.spin;
        piece.mesh.rotation.z += piece.spin * 0.8;
        if (piece.mesh.position.y < 0.08) {
          piece.mesh.position.y = 0.08;
          piece.vy *= -0.25;
          piece.vx *= 0.8;
          piece.vz *= 0.8;
        }
      }
    }

    renderer.render(scene, camera);
    frame = requestAnimationFrame(tick);
  };
  tick();

  return {
    update(progress, status = null) {
      const nowMs = performance.now();
      runners.forEach((r, id) => {
        const nextStep = Math.max(0, Math.min(10, Number(progress?.[id]?.step) || 0));
        if (nextStep > r.lastStep) {
          r.hopUntil = nowMs + 550;
        }
        r.lastStep = nextStep;
        r.step = nextStep;
      });
      if (status === 'finished') {
        triggerCelebration();
      }
    },
    stumble(userId) {
      const runner = runners.get(userId);
      if (runner) runner.stumbleUntil = performance.now() + 900;
    },
    celebrate: triggerCelebration,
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
