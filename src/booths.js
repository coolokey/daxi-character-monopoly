import * as T from 'three';
import { ROUTE } from './data.js';
import { ALL_BOOTH_TILES } from './minigames/booth-tiles.js';

export const BOOTH_UPGRADE_COSTS = Object.freeze({ 1: 40, 2: 55 });

export const CAMPUS_BOOTHS = Object.freeze([
  Object.freeze({
    id: 'milk-tea',
    icon: '🧋',
    name: '珍珠奶茶愛心攤',
    shortName: '珍奶愛心攤',
    price: 80,
    color: '#f28b50',
    accent: '#fff1d6',
    roofAlt: '#fff7eb',
    summary: '人氣必喝！收費 20／30／40 金幣，訪客喝完回補 ＋10 元氣金幣；攤主巡攤領 ＋25～45 紅利。',
    fees: [20, 30, 40],
    ownerBonuses: [25, 35, 45],
  }),
  Object.freeze({
    id: 'book-swap',
    icon: '📚',
    name: '二手書文具交換攤',
    shortName: '二手書攤',
    price: 90,
    color: '#2bb097',
    accent: '#e0fbf4',
    roofAlt: '#f2fffc',
    summary: '好書共享！收費 15／25／35 金幣，雙方再各得 ＋10 書香回饋金幣，人氣互助雙贏。',
    fees: [15, 25, 35],
    ownerBonuses: [25, 35, 45],
  }),
  Object.freeze({
    id: 'ring-toss',
    icon: '🎯',
    name: '趣味套圈圈義賣攤',
    shortName: '套圈圈攤',
    price: 100,
    color: '#e85b6a',
    accent: '#ffe8ec',
    roofAlt: '#fff8f9',
    summary: '高收益笑果滿分！收費 25／35／50 金幣，訪客套圈圈可隨機抽中 0／10／20 驚喜返還。',
    fees: [25, 35, 50],
    ownerBonuses: [30, 40, 55],
  }),
  Object.freeze({
    id: 'tofu-craft',
    icon: '🌿',
    name: '大溪豆干環保手作攤',
    shortName: '大溪豆干攤',
    price: 110,
    color: '#c9853b',
    accent: '#fff2d8',
    roofAlt: '#fcf6ea',
    summary: '大溪在地招牌！收費 20／30／40 金幣，贈送訪客 ☂️ 泡泡晴天傘護盾；攤主巡攤最高領 ＋60。',
    fees: [20, 30, 40],
    ownerBonuses: [35, 45, 60],
  }),
]);

export const CAMPUS_BOOTH_MAP = Object.freeze(Object.fromEntries(CAMPUS_BOOTHS.map(b => [b.id, b])));
export const CAMPUS_BOOTH_IDS = Object.freeze(CAMPUS_BOOTHS.map(b => b.id));
export const MIN_BOOTH_PRICE = Math.min(...CAMPUS_BOOTHS.map(b => b.price));

export function getBoothFee(booth) {
  const spec = CAMPUS_BOOTH_MAP[booth?.type];
  if (!spec) return 0;
  const lvl = Math.max(1, Math.min(3, Number(booth.level) || 1));
  return spec.fees[lvl - 1];
}

export function getBoothOwnerBonus(booth) {
  const spec = CAMPUS_BOOTH_MAP[booth?.type];
  if (!spec) return 0;
  const lvl = Math.max(1, Math.min(3, Number(booth.level) || 1));
  return spec.ownerBonuses[lvl - 1];
}

export function getBoothUpgradeCost(booth) {
  const lvl = Number(booth?.level) || 1;
  return BOOTH_UPGRADE_COSTS[lvl] ?? null;
}

export function isOpenBoothPlot(tile, game = null) {
  if (!tile || !Number.isInteger(tile.index)) return false;
  if (tile.index <= 0 || tile.index >= ROUTE.length - 1) return false;
  if (tile.roomId || tile.junction) return false;
  if (tile.type !== 'coin' && tile.type !== 'quest') return false;
  if (game?.mode === 'battle-realtime' && game?.duelTiles) {
    if (Object.values(game.duelTiles).includes(tile.index)) return false;
  } else if (tile.type === 'coin' && ALL_BOOTH_TILES.includes(tile.index)) {
    return false;
  }
  return true;
}

function getSharedBoothAssets() {
  if (sharedBoothAssets) return sharedBoothAssets;
  const g = {
    base: new T.CylinderGeometry(2.3, 2.45, 0.22, 16),
    ring: new T.TorusGeometry(2.38, 0.14, 8, 24),
    counter: new T.BoxGeometry(3.0, 1.35, 1.55),
    counterTop: new T.BoxGeometry(3.25, 0.2, 1.8),
    apron: new T.BoxGeometry(2.7, 0.85, 0.12),
    post: new T.CylinderGeometry(0.11, 0.12, 2.9, 8),
    strip: new T.BoxGeometry(0.68, 0.22, 2.3),
    cup: new T.CylinderGeometry(0.56, 0.4, 1.15, 14),
    lid: new T.SphereGeometry(0.56, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    straw: new T.CylinderGeometry(0.08, 0.08, 0.9, 8),
    b1: new T.BoxGeometry(1.3, 0.26, 0.92),
    b2: new T.BoxGeometry(1.15, 0.24, 0.82),
    b3: new T.BoxGeometry(1.0, 0.22, 0.74),
    pole: new T.CylinderGeometry(0.14, 0.2, 1.2, 10),
    hoop: new T.TorusGeometry(0.42, 0.09, 8, 18),
    lantern: new T.SphereGeometry(0.55, 14, 12),
    leaf: new T.ConeGeometry(0.42, 0.8, 7),
    tofu: new T.BoxGeometry(0.62, 0.34, 0.62),
    star: new T.OctahedronGeometry(0.24, 0),
    flagPole: new T.CylinderGeometry(0.07, 0.09, 4.4, 8),
    flagBar: new T.BoxGeometry(0.92, 0.08, 0.08),
    flagCloth: new T.BoxGeometry(0.84, 1.85, 0.08),
    flagEmblem: new T.OctahedronGeometry(0.24, 0),
  };
  const m = {
    wood: new T.MeshStandardMaterial({ color: '#b97e4a', roughness: 0.72 }),
    counter: new T.MeshStandardMaterial({ color: '#fff8ea', roughness: 0.55 }),
    base: new T.MeshStandardMaterial({ color: '#f7efd8', roughness: 0.8 }),
    gold: new T.MeshStandardMaterial({ color: '#ffd859', emissive: '#ffba26', emissiveIntensity: 0.35, roughness: 0.32 }),
    cup: new T.MeshStandardMaterial({ color: '#f3c993', roughness: 0.4 }),
    bookTeal: new T.MeshStandardMaterial({ color: '#2bb097', roughness: 0.5 }),
    bookGold: new T.MeshStandardMaterial({ color: '#f2b84b', roughness: 0.5 }),
    bookBlue: new T.MeshStandardMaterial({ color: '#5c8ce8', roughness: 0.5 }),
    hoop0: new T.MeshStandardMaterial({ color: '#ff5e73', roughness: 0.35 }),
    hoop1: new T.MeshStandardMaterial({ color: '#ffd84f', roughness: 0.35 }),
    hoop2: new T.MeshStandardMaterial({ color: '#3ec5e8', roughness: 0.35 }),
    lantern: new T.MeshStandardMaterial({ color: '#e6493a', emissive: '#b5281c', emissiveIntensity: 0.35, roughness: 0.4 }),
    leaf: new T.MeshStandardMaterial({ color: '#56b569', roughness: 0.55 }),
    tofu: new T.MeshStandardMaterial({ color: '#7a4522', roughness: 0.6 }),
    flagTrim: new T.MeshStandardMaterial({ color: '#fff4d6', roughness: 0.5 }),
  };
  Object.values(g).forEach(geo => { geo.userData.sharedAsset = true; });
  Object.values(m).forEach(mat => { mat.userData.sharedAsset = true; });
  sharedBoothAssets = { g, m };
  return sharedBoothAssets;
}
let sharedBoothAssets = null;

export function createCampusBoothModel(type, ownerColor = '#ffb74d', level = 1, ownerLabel = '') {
  const spec = CAMPUS_BOOTH_MAP[type] || CAMPUS_BOOTHS[0];
  const group = new T.Group();
  const lvl = Math.max(1, Math.min(3, Number(level) || 1));
  const { g, m } = getSharedBoothAssets();

  const woodMat = m.wood;
  const counterMat = m.counter;
  const themeMat = new T.MeshStandardMaterial({ color: spec.color, roughness: 0.45 });
  const stripeMat = new T.MeshStandardMaterial({ color: spec.roofAlt, roughness: 0.5 });
  const ownerMat = new T.MeshStandardMaterial({ color: ownerColor, emissive: ownerColor, emissiveIntensity: 0.25, roughness: 0.4 });
  const goldMat = m.gold;

  // Ground base pad & owner color ring
  const base = new T.Mesh(g.base, m.base);
  base.position.y = 0.11;
  group.add(base);

  const ring = new T.Mesh(g.ring, ownerMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.16;
  group.add(ring);

  // Wooden counter + themed front apron
  const counter = new T.Mesh(g.counter, woodMat);
  counter.position.set(0, 0.85, 0);
  counter.castShadow = true;
  group.add(counter);

  const counterTop = new T.Mesh(g.counterTop, counterMat);
  counterTop.position.set(0, 1.58, 0);
  group.add(counterTop);

  const apron = new T.Mesh(g.apron, themeMat);
  apron.position.set(0, 0.88, 0.78);
  group.add(apron);

  // 4 corner posts
  for (const px of [-1.35, 1.35]) {
    for (const pz of [-0.62, 0.62]) {
      const post = new T.Mesh(g.post, woodMat);
      post.position.set(px, 1.65, pz);
      group.add(post);
    }
  }

  // Striped pitched awning roof (5 alternating strips)
  const roofGroup = new T.Group();
  roofGroup.position.set(0, 3.15, 0);
  roofGroup.rotation.x = 0.16;
  for (let i = 0; i < 5; i++) {
    const strip = new T.Mesh(g.strip, i % 2 === 0 ? themeMat : stripeMat);
    strip.position.set(-1.36 + i * 0.68, 0, 0);
    strip.castShadow = true;
    roofGroup.add(strip);
  }
  group.add(roofGroup);

  // Themed 3D roof topper
  const topper = new T.Group();
  topper.position.set(0, 3.75, 0.08);
  if (type === 'milk-tea') {
    const cup = new T.Mesh(g.cup, m.cup);
    const lid = new T.Mesh(g.lid, stripeMat);
    lid.position.y = 0.56;
    const straw = new T.Mesh(g.straw, themeMat);
    straw.position.set(0.14, 0.85, 0);
    straw.rotation.z = -0.2;
    topper.add(cup, lid, straw);
  } else if (type === 'book-swap') {
    const b1 = new T.Mesh(g.b1, m.bookTeal);
    const b2 = new T.Mesh(g.b2, m.bookGold);
    b2.position.set(0.06, 0.26, 0);
    b2.rotation.y = 0.22;
    const b3 = new T.Mesh(g.b3, m.bookBlue);
    b3.position.set(-0.04, 0.5, 0);
    b3.rotation.y = -0.18;
    topper.add(b1, b2, b3);
  } else if (type === 'ring-toss') {
    const pole = new T.Mesh(g.pole, goldMat);
    pole.position.y = 0.35;
    topper.add(pole);
    [m.hoop0, m.hoop1, m.hoop2].forEach((hoopMat, idx) => {
      const hoop = new T.Mesh(g.hoop, hoopMat);
      hoop.rotation.x = Math.PI / 2 + (idx - 1) * 0.25;
      hoop.position.set((idx - 1) * 0.14, 0.22 + idx * 0.28, 0);
      topper.add(hoop);
    });
  } else {
    const lantern = new T.Mesh(g.lantern, m.lantern);
    lantern.scale.set(1, 0.82, 1);
    lantern.position.y = 0.35;
    const leaf = new T.Mesh(g.leaf, m.leaf);
    leaf.position.set(0.7, 0.25, 0);
    const tofu = new T.Mesh(g.tofu, m.tofu);
    tofu.position.set(-0.68, 0.1, 0);
    topper.add(lantern, leaf, tofu);
  }
  group.add(topper);
  group.userData.topper = topper;

  // Level stars (Lv.1 = 1 star, Lv.2 = 2 stars, Lv.3 = 3 stars)
  for (let i = 0; i < lvl; i++) {
    const star = new T.Mesh(g.star, goldMat);
    const offset = (i - (lvl - 1) / 2) * 0.6;
    star.position.set(offset, 5.05, 0.2);
    group.add(star);
  }

  // Owner-colored nobori pennant flag beside the booth
  const flagPole = new T.Mesh(g.flagPole, m.flagTrim);
  flagPole.position.set(-1.85, 2.2, 0.45);
  group.add(flagPole);
  const flagBar = new T.Mesh(g.flagBar, m.flagTrim);
  flagBar.position.set(-2.25, 4.2, 0.45);
  group.add(flagBar);
  const flagCloth = new T.Mesh(g.flagCloth, ownerMat);
  flagCloth.position.set(-2.25, 3.22, 0.45);
  group.add(flagCloth);
  const flagEmblem = new T.Mesh(g.flagEmblem, goldMat);
  flagEmblem.position.set(-2.25, 3.4, 0.54);
  group.add(flagEmblem);

  // Floating owner nameplate sprite (canvas only when in browser DOM)
  if (ownerLabel && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 148;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#fffdf4';
      ctx.beginPath();
      ctx.roundRect(8, 8, 496, 132, 34);
      ctx.fill();
      ctx.strokeStyle = ownerColor;
      ctx.lineWidth = 12;
      ctx.stroke();
      ctx.fillStyle = ownerColor;
      ctx.fillRect(28, 22, 456, 16);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#183c63';
      ctx.font = '900 42px "Microsoft JhengHei", sans-serif';
      ctx.fillText(`👑 ${ownerLabel.slice(0, 8)}`, 256, 84);
      ctx.fillStyle = '#6c4916';
      ctx.font = 'bold 30px "Microsoft JhengHei", sans-serif';
      ctx.fillText(`${spec.shortName} · ${'★'.repeat(lvl)}`, 256, 124);
      const tex = new T.CanvasTexture(c);
      tex.colorSpace = T.SRGBColorSpace;
      const badge = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: true, toneMapped: false }));
      badge.position.set(0, 5.75, 0);
      badge.scale.set(5.0, 1.45, 1);
      badge.renderOrder = 3;
      badge.userData.ownerBadge = true;
      group.add(badge);
    }
  }

  return group;
}
