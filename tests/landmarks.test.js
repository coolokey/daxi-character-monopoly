import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  LANDMARKS,
  LANDMARK_MAP,
  LANDMARK_IDS,
  LANDMARK_GACHA_PRICE,
  STAR_MILESTONE_STEP,
  MAX_LANDMARK_CARDS,
  STAR_DOME_CAP,
  createLandmarkModel,
  animateLandmark,
} from '../src/landmarks.js';
import { ROUTE, ROOMS, ROOM_MAP } from '../src/data.js';
import { CHANCE } from '../src/content.js';
import {
  createGame,
  roll,
  advance,
  answerRoom,
  buyRoom,
  decorateRoom,
  getDecorateCost,
  endTurn,
  drawCard,
  grantLandmarkCard,
  buyLandmarkGacha,
  applyLandmarkCard,
  restore,
} from '../src/engine.js';

function landOnRoom(g, roomId) {
  const index = ROUTE.findIndex(t => t.roomId === roomId);
  g.players[g.current].position = index - 1;
  roll(g, 1);
  while (g.phase === 'moving') advance(g);
  return index;
}

test('all 5 landmark 3D models stand on ground, fit footprints, share geometry and reset on reduced motion', () => {
  assert.equal(LANDMARKS.length, 5);
  for (const lm of LANDMARKS) {
    const a = createLandmarkModel(lm.id);
    const b = createLandmarkModel(lm.id);
    assert.notEqual(a, b);
    assert.equal(a.children[0].geometry, b.children[0].geometry, `${lm.id} shares cached geometry`);
    assert.ok(a.children.length <= 16, `${lm.id} draw calls ${a.children.length}`);

    const bounds = new THREE.Box3().setFromObject(a);
    const size = bounds.getSize(new THREE.Vector3());
    assert.ok(Math.abs(bounds.min.y) < 0.005, `${lm.id} minY ${bounds.min.y}`);
    assert.ok(size.x <= lm.footprint.width + 0.05, `${lm.id} width ${size.x}`);
    assert.ok(size.z <= lm.footprint.depth + 0.05, `${lm.id} depth ${size.z}`);
    assert.ok(size.y <= lm.footprint.height + 0.05, `${lm.id} height ${size.y}`);

    animateLandmark(a, 1200, false);
    animateLandmark(a, 1200, true);
    if (a.userData.floatPart) assert.equal(a.userData.floatPart.mesh.position.y, a.userData.floatPart.baseY);
    if (a.userData.spinPart) assert.equal(a.userData.spinPart.mesh.rotation.y, a.userData.spinPart.baseRotY);
  }
  assert.throws(() => createLandmarkModel('unknown-landmark'));
});

test('gacha unlocks all 5 unique landmarks before repeating and respects coin and album caps', () => {
  const g = createGame(2);
  g.players[0].coins = 1000;
  for (let i = 0; i < LANDMARKS.length; i++) {
    const res = buyLandmarkGacha(g);
    assert.equal(res.price, LANDMARK_GACHA_PRICE);
    assert.ok(LANDMARK_MAP[res.landmarkId]);
  }
  assert.equal(new Set(g.players[0].unlockedLandmarks).size, LANDMARKS.length);
  assert.equal(g.players[0].landmarkCards.length, LANDMARKS.length);

  while (g.players[0].landmarkCards.length < MAX_LANDMARK_CARDS) grantLandmarkCard(g, 0);
  assert.throws(() => buyLandmarkGacha(g));

  const coinsBefore = g.players[0].coins;
  const overflow = grantLandmarkCard(g, 0);
  assert.equal(overflow.granted, null);
  assert.ok(overflow.overflowCoins > 0);
  assert.equal(g.players[0].coins, coinsBefore + overflow.overflowCoins);
});

test('wishing-well halves opponent fee and awards both players 15 wishing coins', () => {
  const g = createGame(2);
  const roomId = ROOMS[1].id;
  landOnRoom(g, roomId);
  answerRoom(g, true);
  buyRoom(g, roomId);
  decorateRoom(g, roomId, 'garden'); // level 1 => base fee 15 => floor(15/2) = 7
  grantLandmarkCard(g, 0, 'wishing-well');
  applyLandmarkCard(g, roomId, 0);
  assert.equal(g.properties[roomId].landmark, 'wishing-well');
  endTurn(g);

  const p0Before = g.players[0].coins;
  const p1Before = g.players[1].coins;
  landOnRoom(g, roomId); // +20 roll supply, -7 fee, +15 wishing coins
  assert.equal(g.players[1].coins, p1Before + 20 - 7 + 15);
  assert.equal(g.players[0].coins, p0Before + 7 + 15);
});

test('shield waives the fee without cancelling either players wishing-well reward', () => {
  const g = createGame(2), roomId = ROOMS[1].id;
  g.properties[roomId] = { owner: 0, level: 1, style: 'garden', landmark: 'wishing-well' };
  g.current = 1;
  g.players[1].effects.shield = true;
  const ownerBefore = g.players[0].coins, visitorBefore = g.players[1].coins;

  landOnRoom(g, roomId);

  assert.equal(g.players[0].coins, ownerBefore + 15, 'owner still receives the wishing reward, with no fee');
  assert.equal(g.players[1].coins, visitorBefore + 20 + 15, 'visitor receives roll supply and wishing reward');
  assert.equal(g.players[1].effects.shield, false, 'the fee shield is consumed once');
  assert.equal(g.phase, 'end');
});

test('balloon, wood-pavilion, vine-arch and star-dome passives trigger accurately', () => {
  const g = createGame(2);
  const roomA = ROOMS[1].id;
  const roomB = ROOMS[2].id;
  const roomC = ROOMS[3].id;
  const roomD = ROOMS[4].id;

  // Give player 0 ownership of 4 rooms with distinct landmarks.
  for (const [rid, lm] of [
    [roomA, 'wood-pavilion'],
    [roomB, 'vine-arch'],
    [roomC, 'star-dome'],
    [roomD, 'balloon'],
  ]) {
    g.properties[rid] = { owner: 0, level: 0, style: null, landmark: lm };
  }

  // wood-pavilion reduces decoration cost from 40 to 30.
  assert.equal(getDecorateCost(g, roomA), 30);
  assert.equal(getDecorateCost(g, roomB), 40);
  g.phase = 'end';
  const beforeDec = g.players[0].coins;
  decorateRoom(g, roomA, 'library');
  assert.equal(g.players[0].coins, beforeDec - 30);

  // vine-arch grants +10 to owner when landing on own room; balloon grants +20 once per turn in same zone.
  g.phase = 'roll';
  g.turn++;
  const beforeMove = g.players[0].coins;
  landOnRoom(g, roomB); // +20 roll, +20 balloon (same zone), +10 vine-arch
  assert.equal(g.players[0].coins, beforeMove + 20 + 20 + 10);

  // star-dome grants +10 extra coins on first-time room completion, capped at STAR_DOME_CAP.
  const roomE = ROOMS[5].id;
  g.phase = 'roll';
  landOnRoom(g, roomE);
  const beforeAns = g.players[0].coins;
  answerRoom(g, true);
  assert.equal(g.players[0].coins, beforeAns + 30 + 10);
  assert.equal(g.players[0].starDomeBonusEarned, 10);

  g.players[0].starDomeBonusEarned = STAR_DOME_CAP;
  const roomF = ROOMS[6].id;
  g.phase = 'roll';
  landOnRoom(g, roomF);
  const beforeCapped = g.players[0].coins;
  answerRoom(g, true);
  assert.equal(g.players[0].coins, beforeCapped + 30);
});

test('star milestone and bonusLandmark chance card award landmark cards and saves stay compatible', () => {
  const g = createGame(2);
  g.players[0].stars = STAR_MILESTONE_STEP - 1;
  landOnRoom(g, ROOMS[1].id);
  answerRoom(g, true);
  assert.equal(g.players[0].stars, STAR_MILESTONE_STEP);
  assert.equal(g.players[0].landmarkCards.length, 1);

  const growCard = CHANCE.find(c => c.bonusLandmark);
  assert.ok(growCard);
  const cardRes = drawCard(g, growCard);
  assert.ok(LANDMARK_IDS.includes(cardRes.grantedLandmark));
  assert.equal(g.players[0].landmarkCards.length, 2);
});

test('applyLandmarkCard and restore validation enforce ownership, phases and legacy compatibility', () => {
  const g = createGame(2);
  landOnRoom(g, ROOMS[1].id);
  answerRoom(g, true);
  buyRoom(g, ROOMS[1].id);
  grantLandmarkCard(g, 0, 'star-dome');
  const applied = applyLandmarkCard(g, ROOMS[1].id, 0);
  assert.equal(applied.landmarkId, 'star-dome');
  assert.deepEqual(restore(JSON.stringify(g)), g);

  // Legacy v4 save without Phase 2 fields restores seamlessly.
  const legacyV4 = createGame(2);
  for (const p of legacyV4.players) {
    delete p.landmarkCards;
    delete p.unlockedLandmarks;
    delete p.starDomeBonusEarned;
    delete p.balloonBonusTurn;
  }
  const upgraded = restore(JSON.stringify(legacyV4));
  assert.ok(upgraded);
  assert.deepEqual(upgraded.players[0].landmarkCards, []);
  assert.deepEqual(upgraded.players[0].unlockedLandmarks, []);
  assert.equal(upgraded.players[0].starDomeBonusEarned, 0);
  assert.equal(upgraded.players[0].balloonBonusTurn, 0);

  // Reject malformed landmark fields.
  const badCard = createGame(2);
  badCard.players[0].landmarkCards = ['invalid-card'];
  assert.equal(restore(JSON.stringify(badCard)), null);

  const badProp = createGame(2);
  badProp.properties[ROOMS[0].id] = { owner: 0, level: 0, style: null, landmark: 'nope' };
  assert.equal(restore(JSON.stringify(badProp)), null);
});
