import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { ROUTE_EDGES } from './data.js';

/** Cohesive 8-color storybook garden petal palette. */
export const FLOWER_PALETTE = [
  '#ff7ea8', // 櫻花粉
  '#ffd247', // 向日葵金
  '#b38cf5', // 薰衣草紫
  '#ff7056', // 暖珊瑚
  '#5cc4f5', // 晴空藍
  '#fff7df', // 奶油白
  '#f05672', // 玫瑰紅
  '#ffa259', // 蜜桃橘
];

export const FLOWER_SPECIES = ['daisy', 'tulip', 'cluster'];

function prep(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (g.hasAttribute('uv')) g.deleteAttribute('uv');
  if (!g.hasAttribute('normal')) g.computeVertexNormals();
  return g;
}

function makePart(geo, { rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, tx = 0, ty = 0, tz = 0 } = {}) {
  const g = prep(geo);
  const m = new T.Matrix4();
  const q = new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'XYZ'));
  m.compose(new T.Vector3(tx, ty, tz), q, new T.Vector3(sx, sy, sz));
  g.applyMatrix4(m);
  return g;
}

/** Build merged { stemGeo, petalGeo, centerGeo } meshes grounded at y = 0 for each species. */
export function buildFlowerGeometries() {
  const unitCyl = new T.CylinderGeometry(1, 1, 1, 6, 1);
  const unitSphere = new T.SphereGeometry(1, 7, 5);
  const leafEllipsoid = new T.SphereGeometry(1, 6, 4);

  // 1. Daisy (雛菊 / 波斯菊): slender stem + 2 basal leaves + 6 cupped radiating petals + pollen disc
  const daisyStem = mergeGeometries([
    makePart(unitCyl, { sx: 0.08, sy: 1.56, sz: 0.08, ty: 0.78 }),
    makePart(leafEllipsoid, { sx: 0.34, sy: 0.06, sz: 0.16, rz: 0.48, ry: 0.3, tx: 0.28, ty: 0.24, tz: 0.06 }),
    makePart(leafEllipsoid, { sx: 0.30, sy: 0.06, sz: 0.15, rz: -0.52, ry: -0.4, tx: -0.24, ty: 0.38, tz: -0.08 }),
  ], false);
  const daisyPetals = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    daisyPetals.push(makePart(leafEllipsoid, {
      sx: 0.32, sy: 0.075, sz: 0.18,
      rz: -0.28, ry: a,
      tx: Math.cos(a) * 0.34, ty: 1.54, tz: -Math.sin(a) * 0.34,
    }));
  }
  const daisyPetal = mergeGeometries(daisyPetals, false);
  const daisyCenter = makePart(unitSphere, { sx: 0.22, sy: 0.13, sz: 0.22, ty: 1.60 });

  // 2. Tulip (鬱金香): upright stem + 2 tall clasping strap leaves + 5 cupped chalice petals + inner core
  const tulipStem = mergeGeometries([
    makePart(unitCyl, { sx: 0.095, sy: 1.66, sz: 0.095, ty: 0.83 }),
    makePart(leafEllipsoid, { sx: 0.13, sy: 0.56, sz: 0.22, rz: -0.32, tx: 0.24, ty: 0.52 }),
    makePart(leafEllipsoid, { sx: 0.13, sy: 0.52, sz: 0.22, rz: 0.35, ry: 0.5, tx: -0.22, ty: 0.48 }),
  ], false);
  const tulipPetals = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    tulipPetals.push(makePart(unitSphere, {
      sx: 0.21, sy: 0.38, sz: 0.16,
      rz: 0.22, ry: a,
      tx: Math.cos(a) * 0.18, ty: 1.72, tz: -Math.sin(a) * 0.18,
    }));
  }
  const tulipPetal = mergeGeometries(tulipPetals, false);
  const tulipCenter = makePart(unitSphere, { sx: 0.14, sy: 0.16, sz: 0.14, ty: 1.68 });

  // 3. Cluster / Hydrangea (繡球 / 萬壽菊叢花): bushy rosette base + 5 puffed florets + 3 highlight buds
  const clusterStem = mergeGeometries([
    makePart(unitCyl, { sx: 0.11, sy: 1.02, sz: 0.11, ty: 0.51 }),
    makePart(leafEllipsoid, { sx: 0.42, sy: 0.07, sz: 0.25, rz: 0.28, ry: 0.2, tx: 0.32, ty: 0.26 }),
    makePart(leafEllipsoid, { sx: 0.42, sy: 0.07, sz: 0.25, rz: -0.28, ry: 1.8, tx: -0.30, ty: 0.26 }),
    makePart(leafEllipsoid, { sx: 0.40, sy: 0.07, sz: 0.24, rx: 0.28, ry: 0.9, tx: 0.05, ty: 0.24, tz: 0.30 }),
  ], false);
  const clusterPetals = [
    makePart(unitSphere, { sx: 0.32, sy: 0.25, sz: 0.32, ty: 1.18 }),
  ];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    clusterPetals.push(makePart(unitSphere, {
      sx: 0.27, sy: 0.22, sz: 0.27,
      tx: Math.cos(a) * 0.26, ty: 1.05, tz: Math.sin(a) * 0.26,
    }));
  }
  const clusterPetal = mergeGeometries(clusterPetals, false);
  const clusterCenter = mergeGeometries([
    makePart(unitSphere, { sx: 0.11, sy: 0.09, sz: 0.11, tx: 0, ty: 1.38, tz: 0 }),
    makePart(unitSphere, { sx: 0.09, sy: 0.08, sz: 0.09, tx: 0.20, ty: 1.24, tz: 0.14 }),
    makePart(unitSphere, { sx: 0.09, sy: 0.08, sz: 0.09, tx: -0.18, ty: 1.24, tz: -0.14 }),
  ], false);

  unitCyl.dispose();
  unitSphere.dispose();
  leafEllipsoid.dispose();

  return {
    daisy: { stemGeo: daisyStem, petalGeo: daisyPetal, centerGeo: daisyCenter },
    tulip: { stemGeo: tulipStem, petalGeo: tulipPetal, centerGeo: tulipCenter },
    cluster: { stemGeo: clusterStem, petalGeo: clusterPetal, centerGeo: clusterCenter },
  };
}

function pointToSegmentDist(px, pz, a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / len2));
  return Math.hypot(px - (a.x + t * dx), pz - (a.z + t * dz));
}

/** Deterministic clustered multi-color 3D flower layout across open campus lawns. */
export function getCampusFlowerPlacements({ ROUTE, PARCEL_BOUNDS, STADIUM, CAMPUS_LANDMARKS, S, sceneryPlacements = [] }) {
  const roadSegs = ROUTE_EDGES.map(([ia, ib]) => ({ a: ROUTE[ia], b: ROUTE[ib] }));
  const reserved = [
    { x: -65 * S, z: 145 * S, hw: 182 * S, hd: 12 * S },
    { x: 88 * S, z: 20 * S, hw: 12 * S, hd: 138 * S },
    { x: ROUTE[0].x, z: ROUTE[0].z, hw: 24, hd: 24 },
  ];
  if (CAMPUS_LANDMARKS) {
    const { basketball, pavilion, volleyball, platform, guardhouse, scooterPark, bikePark, eastParking, frontParking, statuePlaza } = CAMPUS_LANDMARKS;
    reserved.push(
      { x: basketball.x, z: basketball.z - 3, hw: basketball.width / 2 + 3, hd: basketball.depth / 2 + 8 },
      { x: pavilion.x, z: pavilion.z, hw: pavilion.width / 2 + 3, hd: pavilion.depth / 2 + 3 },
      { x: volleyball.x, z: volleyball.z, hw: volleyball.width / 2 + 3, hd: volleyball.depth / 2 + 3 },
      { x: platform.x + 4, z: platform.z, hw: platform.width / 2 + 8, hd: platform.depth / 2 + 3 },
    );
    for (const lm of [guardhouse, scooterPark, eastParking, frontParking, statuePlaza]) {
      if (lm) reserved.push({ x: lm.x, z: lm.z, hw: lm.width / 2 + 3, hd: lm.depth / 2 + 3 });
    }
    if (bikePark) reserved.push({ x: bikePark.x, z: bikePark.z + 4, hw: bikePark.width / 2 + 3, hd: bikePark.depth / 2 + 8 });
  }

  function isClear(x, z, margin = 2.6) {
    if (x < -286 * S || x > 234 * S || z < -170 * S || z > 184 * S) return false;
    const ex = (x - STADIUM.x) / (STADIUM.straight + STADIUM.radius + margin + 3);
    const ez = (z - STADIUM.z) / (STADIUM.radius + margin + 3);
    if (ex * ex + ez * ez <= 1) return false;
    for (const lot of PARCEL_BOUNDS) {
      if (x >= lot.x0 - margin && x <= lot.x1 + margin && z >= lot.z0 - margin && z <= lot.z1 + margin) return false;
    }
    for (const box of reserved) {
      if (Math.abs(x - box.x) <= box.hw + margin && Math.abs(z - box.z) <= box.hd + margin) return false;
    }
    for (const p of sceneryPlacements) {
      if (Math.hypot(x - p.x, z - p.z) < 4.5) return false;
    }
    for (const { a, b } of roadSegs) {
      if (pointToSegmentDist(x, z, a, b) < 5.0) return false;
    }
    return true;
  }

  let seed = 951128;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const placements = [];
  const tryAdd = (x, z, species, colorIdx, scaleMin = 1.0, scaleSpan = 0.5) => {
    if (!isClear(x, z, 2.5)) return false;
    if (placements.some(p => Math.hypot(p.x - x, p.z - z) < 2.1)) return false;
    placements.push({
      species,
      x,
      z,
      yaw: rnd() * Math.PI * 2,
      tiltX: (rnd() - 0.5) * 0.16,
      tiltZ: (rnd() - 0.5) * 0.16,
      scale: scaleMin + rnd() * scaleSpan,
      colorHex: FLOWER_PALETTE[colorIdx % FLOWER_PALETTE.length],
      phase: rnd() * Math.PI * 2,
    });
    return true;
  };

  // Curated scenic meadow drifts across open campus lawns (grouped by natural color & species harmony).
  const drifts = [
    { x: -116, z: 186, r: 15, tufts: 5, colors: [0, 1, 5] },   // Gate plaza West
    { x: -20, z: 186, r: 15, tufts: 5, colors: [2, 3, 7] },    // Gate plaza East
    { x: -104, z: 96, r: 18, tufts: 6, colors: [0, 4, 5] },    // Courtyard garden NW
    { x: -86, z: 132, r: 14, tufts: 5, colors: [1, 6, 7] },    // Courtyard garden SW
    { x: -58, z: -188, r: 16, tufts: 5, colors: [0, 2, 5] },   // Lanting West
    { x: 42, z: -188, r: 16, tufts: 5, colors: [4, 5, 1] },    // Pond East
    { x: -118, z: -182, r: 22, tufts: 6, colors: [1, 3, 7] },  // North Stadium lawn
    { x: -240, z: -178, r: 22, tufts: 6, colors: [2, 4, 0] },  // NW Stadium lawn
    { x: -372, z: -96, r: 22, tufts: 6, colors: [6, 1, 5] },   // West Track meadow
    { x: -372, z: 14, r: 20, tufts: 5, colors: [0, 2, 4] },    // SW Track meadow
    { x: -242, z: 88, r: 18, tufts: 5, colors: [7, 1, 0] },    // South of podium / north of gym
    { x: -162, z: 72, r: 14, tufts: 4, colors: [3, 5, 2] },    // Podium front corner
    { x: -322, z: 180, r: 18, tufts: 5, colors: [4, 1, 0] },   // SW Recycle meadow
    { x: -132, z: 174, r: 16, tufts: 5, colors: [6, 5, 7] },   // SE Gym park
    { x: 46, z: -58, r: 12, tufts: 4, colors: [0, 1, 4] },     // South of basketball courts
    { x: 96, z: -32, r: 16, tufts: 5, colors: [2, 7, 5] },     // Central-East lawn
    { x: 112, z: 152, r: 15, tufts: 4, colors: [0, 3, 1] },    // Front of Art/Grade8
    { x: 256, z: -116, r: 18, tufts: 5, colors: [1, 4, 2] },   // East of Multi
    { x: 256, z: -22, r: 18, tufts: 5, colors: [6, 7, 5] },    // East of Tech
    { x: 236, z: 78, r: 18, tufts: 5, colors: [0, 2, 5] },     // East of Art
  ];

  for (let dIdx = 0; dIdx < drifts.length; dIdx++) {
    const d = drifts[dIdx];
    for (let t = 0; t < d.tufts; t++) {
      const ang = (t / d.tufts) * Math.PI * 2 + rnd() * 0.9;
      const rad = (0.25 + rnd() * 0.75) * d.r;
      const cx = d.x + Math.cos(ang) * rad;
      const cz = d.z + Math.sin(ang) * rad;
      const species = FLOWER_SPECIES[(dIdx + t) % FLOWER_SPECIES.length];
      const baseColor = d.colors[t % d.colors.length];
      const count = 4 + Math.floor(rnd() * 3);
      for (let k = 0; k < count; k++) {
        const ka = rnd() * Math.PI * 2;
        const kr = k === 0 ? 0 : 2.3 + rnd() * 3.0;
        const cIdx = k % 3 === 0 ? d.colors[(t + 1) % d.colors.length] : baseColor;
        tryAdd(cx + Math.cos(ka) * kr, cz + Math.sin(ka) * kr, species, cIdx, 1.05, 0.55);
      }
    }
  }

  // Open meadow wildflower patches across wider grass expanses (natural irregular clusters).
  for (let gx = -265 * S; gx <= 220 * S; gx += 34) {
    for (let gz = -160 * S; gz <= 170 * S; gz += 34) {
      const jx = gx + (rnd() - 0.5) * 20;
      const jz = gz + (rnd() - 0.5) * 20;
      const species = FLOWER_SPECIES[Math.floor(rnd() * FLOWER_SPECIES.length)];
      const colorA = Math.floor(rnd() * FLOWER_PALETTE.length);
      const colorB = (colorA + 1 + Math.floor(rnd() * 3)) % FLOWER_PALETTE.length;
      if (tryAdd(jx, jz, species, colorA, 0.95, 0.45)) {
        const extras = 2 + Math.floor(rnd() * 3);
        for (let k = 0; k < extras; k++) {
          const ang = rnd() * Math.PI * 2;
          const dist = 2.4 + rnd() * 3.2;
          tryAdd(jx + Math.cos(ang) * dist, jz + Math.sin(ang) * dist, FLOWER_SPECIES[(FLOWER_SPECIES.indexOf(species) + k) % 3], k % 2 ? colorB : colorA, 0.9, 0.45);
        }
      }
    }
  }

  return placements;
}

/** Instanced 3D floral meadow mounted on the campus lawn. */
export function addCampusFlowers(world, layoutArgs) {
  const placements = getCampusFlowerPlacements(layoutArgs);
  const group = new T.Group();
  group.name = 'campus-flowers';
  world.add(group);

  const geos = buildFlowerGeometries();
  const stemMat = new T.MeshStandardMaterial({ color: '#45a162', roughness: 0.84 });
  const petalMat = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.58, emissive: '#1e1612', emissiveIntensity: 0.08 });
  const centerMat = new T.MeshStandardMaterial({ color: '#f8be3a', roughness: 0.52, emissive: '#d89818', emissiveIntensity: 0.14 });

  const disposables = [stemMat, petalMat, centerMat];
  const dummy = new T.Object3D();
  const tmpColor = new T.Color();

  for (const species of FLOWER_SPECIES) {
    const items = placements.filter(p => p.species === species);
    const { stemGeo, petalGeo, centerGeo } = geos[species];
    disposables.push(stemGeo, petalGeo, centerGeo);
    if (!items.length) continue;

    const stems = new T.InstancedMesh(stemGeo, stemMat, items.length);
    const petals = new T.InstancedMesh(petalGeo, petalMat, items.length);
    const centers = new T.InstancedMesh(centerGeo, centerMat, items.length);
    stems.receiveShadow = true;
    petals.receiveShadow = true;

    items.forEach((p, idx) => {
      dummy.position.set(p.x, 0.68, p.z);
      dummy.rotation.set(p.tiltX, p.yaw, p.tiltZ);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      stems.setMatrixAt(idx, dummy.matrix);
      petals.setMatrixAt(idx, dummy.matrix);
      centers.setMatrixAt(idx, dummy.matrix);
      tmpColor.set(p.colorHex);
      petals.setColorAt(idx, tmpColor);
    });
    if (petals.instanceColor) petals.instanceColor.needsUpdate = true;
    group.add(stems, petals, centers);
  }

  return {
    count: placements.length,
    placements,
    group,
    dispose() {
      for (const d of disposables) d.dispose();
      world.remove(group);
    },
  };
}
