import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { curvedRoof, curvedTube, planBody, vessel } from './model-shapes.js';

export const LANDMARK_GACHA_PRICE = 80;
export const STAR_MILESTONE_STEP = 5;
export const MAX_LANDMARK_CARDS = 10;
export const STAR_DOME_CAP = 60;

export const LANDMARKS = [
  {
    id: 'wishing-well',
    cardName: '許願水桶卡',
    name: '校園許願井',
    icon: '🪣',
    color: '#5ec7c2',
    footprint: { width: 2.0, depth: 2.0, height: 2.9 },
    summary: '他人停留此教室時使用費減半，且雙方各獲 ＋15 許願金幣。',
    flavor: '靈感來自金Pa獎「許願井」：投下的不是硬幣，而是每天一句祝福。',
  },
  {
    id: 'balloon',
    cardName: '夢想搭乘券',
    name: '校慶熱氣球',
    icon: '🎈',
    color: '#ff8a75',
    footprint: { width: 2.0, depth: 2.0, height: 3.6 },
    summary: '擁有者經過任意校舍入口或操場加油站時，每回合首次額外獲 ＋25 慶典補給。',
    flavor: '搭上校慶限定熱氣球，從高空看見大家一起合作完成的校園！',
  },
  {
    id: 'wood-pavilion',
    cardName: '木藝藍圖卡',
    name: '大溪木藝涼亭',
    icon: '🪵',
    color: '#c98f55',
    footprint: { width: 2.2, depth: 2.2, height: 2.8 },
    summary: '該教室基礎布置費減 10 金幣（40 → 30）；達滿級（3 級）時，他人停留額外送雙方各 ＋10 歇腳金幣。',
    flavor: '結合大溪木藝精神的小涼亭，經過這裡的人都想進來乘涼聊天。',
  },
  {
    id: 'vine-arch',
    cardName: '金品藤蔓戒',
    name: '藤中寶花拱門',
    icon: '🌿',
    color: '#76bf73',
    footprint: { width: 2.2, depth: 1.8, height: 2.9 },
    summary: '任何玩家（包含自己）停在此教室時，雙方／自己皆獲 ＋10 友善金幣。',
    flavor: '靈感來自金Pa獎「藤中寶」：穿過開滿小花的拱門，今天也會發生好事！',
  },
  {
    id: 'star-dome',
    cardName: '星空觀測券',
    name: '星光觀測儀',
    icon: '🔭',
    color: '#8894e6',
    footprint: { width: 2.0, depth: 2.0, height: 3.0 },
    summary: '擁有者每次首次答對生活情境或友善行動題時，額外獲 ＋10 探索金幣（單局上限 ＋60）。',
    flavor: '把星空勇氣塔搬到教室前院，每次好好思考都值得多一顆亮晶晶的小星星。',
  },
];

export const LANDMARK_MAP = Object.fromEntries(LANDMARKS.map(l => [l.id, l]));
export const LANDMARK_IDS = LANDMARKS.map(l => l.id);

const geoCache = new Map();
const matCache = new Map();

function cachedGeo(key, factory) {
  if (!geoCache.has(key)) geoCache.set(key, factory());
  return geoCache.get(key);
}

function cachedMat(color, opts = {}) {
  const key = `${color}|${opts.roughness ?? 0.72}|${opts.metalness ?? 0.05}|${opts.emissive ?? ''}`;
  if (!matCache.has(key)) {
    matCache.set(
      key,
      new T.MeshStandardMaterial({
        color,
        roughness: opts.roughness ?? 0.72,
        metalness: opts.metalness ?? 0.05,
        ...(opts.emissive ? { emissive: opts.emissive, emissiveIntensity: 0.25 } : {}),
      }),
    );
  }
  return matCache.get(key);
}

function part(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new T.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

const unitBox = () => cachedGeo('box', () => new RoundedBoxGeometry(1, 1, 1, 2, 0.08));
const cylGeo = (rt, rb, h, seg = 16) =>
  cachedGeo(`cyl:${rt}:${rb}:${h}:${seg}`, () => new T.CylinderGeometry(rt, rb, h, seg));
const sphereGeo = (r, w = 14, h = 10) =>
  cachedGeo(`sph:${r}:${w}:${h}`, () => new T.SphereGeometry(r, w, h));
const torusGeo = (r, t, arc = Math.PI * 2) =>
  cachedGeo(`tor:${r}:${t}:${arc.toFixed(3)}`, () => new T.TorusGeometry(r, t, 8, 28, arc));

function buildWishingWell(g) {
  // Base step & circular stone well wall (minY = 0)
  part(g, cylGeo(0.86, 0.92, 0.14, 20), cachedMat('#d8cfb8'), 0, 0.07, 0);
  part(g, cylGeo(0.68, 0.72, 0.56, 20), cachedMat('#b7c4cf'), 0, 0.42, 0);
  part(g, cylGeo(0.55, 0.55, 0.06, 20), cachedMat('#63d1db', { roughness: 0.25 }), 0, 0.68, 0);
  // Two wooden posts and crossbar
  part(g, cylGeo(0.06, 0.07, 1.55, 10), cachedMat('#9b6d46'), -0.54, 1.46, 0);
  part(g, cylGeo(0.06, 0.07, 1.55, 10), cachedMat('#9b6d46'), 0.54, 1.46, 0);
  part(g, cylGeo(0.045, 0.045, 1.24, 10), cachedMat('#7d5535'), 0, 1.88, 0, 0, 0, Math.PI / 2);
  // Curved storybook roof
  const roof = cachedGeo('well-roof', () => curvedRoof(1.56, 1.28, 0.55, 0.12));
  part(g, roof, cachedMat('#5ec7c2'), 0, 2.22, 0);
  // Hanging wishing bucket (animated gentle bob)
  const bucket = new T.Group();
  bucket.position.set(0, 1.25, 0);
  part(bucket, cylGeo(0.018, 0.018, 0.55, 8), cachedMat('#e7d8b5'), 0, 0.34, 0);
  part(bucket, cachedGeo('well-bucket', () => vessel(0.16, 0.28, 'barrel')), cachedMat('#df9b55'), 0, -0.02, 0);
  part(bucket, torusGeo(0.15, 0.018, Math.PI), cachedMat('#f2c752', { metalness: 0.3 }), 0, 0.24, 0);
  g.add(bucket);
  g.userData.floatPart = { mesh: bucket, baseY: 1.25, amp: 0.06, speed: 0.0024 };
}

function buildBalloon(g) {
  // Ground launch pad (minY = 0)
  part(g, cylGeo(0.76, 0.84, 0.14, 20), cachedMat('#f3e3bd'), 0, 0.07, 0);
  part(g, cylGeo(0.56, 0.56, 0.06, 20), cachedMat('#7bc793'), 0, 0.17, 0);

  // Floating basket + ropes + envelope
  const rig = new T.Group();
  rig.position.set(0, 0.28, 0);
  const basket = part(rig, unitBox(), cachedMat('#c78d53'), 0, 0.2, 0);
  basket.scale.set(0.56, 0.4, 0.56);
  for (const [sx, sz] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) {
    part(rig, cylGeo(0.018, 0.018, 0.72, 6), cachedMat('#e8d4a6'), sx * 1.15, 0.72, sz * 1.15);
  }
  part(rig, cachedGeo('balloon-neck', () => vessel(0.28, 0.36, 'bell')), cachedMat('#ffd25d'), 0, 1.0, 0);
  part(rig, sphereGeo(0.76, 18, 12), cachedMat('#ff8a75'), 0, 1.98, 0);
  part(rig, torusGeo(0.74, 0.08), cachedMat('#ffe373'), 0, 1.98, 0, Math.PI / 2, 0, 0);
  part(rig, torusGeo(0.62, 0.06), cachedMat('#63c9d9'), 0, 2.28, 0, Math.PI / 2, 0, 0);
  part(rig, sphereGeo(0.14, 10, 8), cachedMat('#fff5c0', { emissive: '#ffd562' }), 0, 2.75, 0);
  g.add(rig);
  g.userData.floatPart = { mesh: rig, baseY: 0.28, amp: 0.11, speed: 0.0021 };
}

function buildWoodPavilion(g) {
  // Octagonal timber deck (minY = 0)
  part(g, cylGeo(0.95, 1.02, 0.16, 8), cachedMat('#d9c49e'), 0, 0.08, 0);
  part(g, cylGeo(0.84, 0.88, 0.12, 8), cachedMat('#b77e4c'), 0, 0.22, 0);
  // Four corner posts
  for (const [px, pz] of [[-0.58, -0.58], [0.58, -0.58], [-0.58, 0.58], [0.58, 0.58]]) {
    part(g, cylGeo(0.065, 0.075, 1.38, 10), cachedMat('#8f5e38'), px, 0.96, pz);
  }
  // Small tea table inside
  part(g, cylGeo(0.24, 0.24, 0.07, 12), cachedMat('#deb078'), 0, 0.54, 0);
  part(g, cylGeo(0.07, 0.1, 0.28, 10), cachedMat('#9c6940'), 0, 0.39, 0);
  // Double-tier curved wooden roof
  const lowerRoof = cachedGeo('pav-roof-1', () => curvedRoof(1.94, 1.94, 0.45, 0.12));
  const upperRoof = cachedGeo('pav-roof-2', () => curvedRoof(1.26, 1.26, 0.38, 0.1));
  part(g, lowerRoof, cachedMat('#c98f55'), 0, 1.72, 0);
  part(g, upperRoof, cachedMat('#e4b06b'), 0, 2.16, 0);
  part(g, sphereGeo(0.12, 10, 8), cachedMat('#ffdf78', { emissive: '#ffbd3f' }), 0, 2.58, 0);
}

function buildVineArch(g) {
  // Twin stone flower beds (minY = 0)
  const bedL = part(g, unitBox(), cachedMat('#e5d6b8'), -0.68, 0.14, 0);
  bedL.scale.set(0.58, 0.28, 1.0);
  const bedR = part(g, unitBox(), cachedMat('#e5d6b8'), 0.68, 0.14, 0);
  bedR.scale.set(0.58, 0.28, 1.0);
  // Intertwined vine arches
  const archMain = cachedGeo('vine-main', () =>
    curvedTube([[-0.68, 0.26, 0], [-0.66, 1.48, 0.08], [0, 2.38, 0], [0.66, 1.48, -0.08], [0.68, 0.26, 0]], 0.11),
  );
  const archInner = cachedGeo('vine-inner', () =>
    curvedTube([[-0.56, 0.26, 0.1], [-0.52, 1.35, -0.1], [0, 2.18, 0], [0.52, 1.35, 0.1], [0.56, 0.26, -0.1]], 0.075),
  );
  part(g, archMain, cachedMat('#56a95b'), 0, 0, 0);
  part(g, archInner, cachedMat('#83cf74'), 0, 0, 0);
  // Decorative flowers along the arch
  for (const [fx, fy, fz, col] of [
    [-0.65, 1.05, 0.12, '#ff8e9e'],
    [-0.42, 1.85, 0.1, '#ffd45e'],
    [0.42, 1.85, -0.1, '#ff9fb8'],
    [0.65, 1.05, -0.12, '#91d9f0'],
  ]) {
    part(g, sphereGeo(0.14, 10, 8), cachedMat(col), fx, fy, fz);
  }
  // Golden crest at apex (animated slow spin)
  const crest = new T.Group();
  crest.position.set(0, 2.55, 0);
  part(crest, torusGeo(0.22, 0.05), cachedMat('#ffcf4a', { metalness: 0.25, emissive: '#e6a825' }), 0, 0, 0);
  part(crest, sphereGeo(0.1, 10, 8), cachedMat('#fff7c2'), 0, 0, 0);
  g.add(crest);
  g.userData.spinPart = { mesh: crest, baseRotY: 0, speed: 0.0014 };
}

function buildStarDome(g) {
  // Stone pedestal & cylindrical tower (minY = 0)
  part(g, cylGeo(0.84, 0.9, 0.18, 20), cachedMat('#cdd8e8'), 0, 0.09, 0);
  part(g, cylGeo(0.64, 0.68, 0.92, 20), cachedMat('#eef3fc'), 0, 0.64, 0);
  part(g, cylGeo(0.7, 0.7, 0.1, 20), cachedMat('#8894e6'), 0, 1.14, 0);
  // Dome cap
  const dome = cachedGeo('star-dome-cap', () => new T.SphereGeometry(0.62, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2));
  part(g, dome, cachedMat('#6b7ad4'), 0, 1.18, 0);
  // Brass telescope angled upward
  part(g, cylGeo(0.09, 0.12, 0.9, 12), cachedMat('#e4b856', { metalness: 0.35 }), 0.28, 1.78, 0.18, 0.45, 0, -0.58);
  part(g, cylGeo(0.11, 0.11, 0.14, 12), cachedMat('#fff5ca', { emissive: '#ffd86b' }), 0.5, 2.1, 0.32, 0.45, 0, -0.58);
  // Orbiting star ring (animated slow spin)
  const ring = new T.Group();
  ring.position.set(0, 2.38, 0);
  part(ring, torusGeo(0.46, 0.035), cachedMat('#ffd966', { metalness: 0.25 }), 0, 0, 0, Math.PI / 2.6, 0, 0);
  part(ring, sphereGeo(0.11, 10, 8), cachedMat('#fff4a3', { emissive: '#ffca45' }), 0.46, 0, 0);
  part(ring, sphereGeo(0.08, 10, 8), cachedMat('#8be4ff', { emissive: '#5ac4eb' }), -0.46, 0, 0);
  g.add(ring);
  g.userData.spinPart = { mesh: ring, baseRotY: 0, speed: 0.0018 };
}

const BUILDERS = {
  'wishing-well': buildWishingWell,
  balloon: buildBalloon,
  'wood-pavilion': buildWoodPavilion,
  'vine-arch': buildVineArch,
  'star-dome': buildStarDome,
};

/** Builds a pure Three.js miniature landmark using shared cached geometry and materials. */
export function createLandmarkModel(landmarkId) {
  const build = BUILDERS[landmarkId];
  if (!build) throw Error(`找不到地標模型：${landmarkId}`);
  const group = new T.Group();
  group.name = `landmark-${landmarkId}`;
  build(group);
  return group;
}

/** Gently animates floating or spinning landmark accents, resetting cleanly when reduced-motion is enabled. */
export function animateLandmark(group, t, reduced = false) {
  if (!group) return;
  const { floatPart, spinPart } = group.userData;
  if (floatPart) {
    floatPart.mesh.position.y = reduced
      ? floatPart.baseY
      : floatPart.baseY + Math.sin(t * floatPart.speed) * floatPart.amp;
  }
  if (spinPart) {
    spinPart.mesh.rotation.y = reduced
      ? spinPart.baseRotY
      : spinPart.baseRotY + t * spinPart.speed;
  }
}
