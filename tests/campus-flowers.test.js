import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ROUTE, ROUTE_EDGES, PARCEL_BOUNDS, STADIUM, CAMPUS_LANDMARKS, MAP_SCALE } from '../src/data.js';
import { SCENERY_TYPES } from '../src/scenery-props.js';
import { getSceneryPlacements } from '../src/scenery-layout.js';
import {
  FLOWER_PALETTE,
  FLOWER_SPECIES,
  buildFlowerGeometries,
  getCampusFlowerPlacements,
  addCampusFlowers,
} from '../src/campus-flowers.js';

function distToSeg(px, pz, a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / len2));
  return Math.hypot(px - (a.x + t * dx), pz - (a.z + t * dz));
}

test('flower species geometries have grounded stems and distinct silhouettes', () => {
  const geos = buildFlowerGeometries();
  const signatures = new Set();
  for (const species of FLOWER_SPECIES) {
    const part = geos[species];
    assert.ok(part.stemGeo && part.petalGeo && part.centerGeo, species);
    part.stemGeo.computeBoundingBox();
    part.petalGeo.computeBoundingBox();
    assert.ok(part.stemGeo.boundingBox.min.y >= -0.05 && part.stemGeo.boundingBox.min.y <= 0.05, `${species} stem base grounded`);
    assert.ok(part.petalGeo.boundingBox.max.y >= 1.15, `${species} bloom stands above ground`);
    const pSize = new THREE.Vector3();
    part.petalGeo.boundingBox.getSize(pSize);
    signatures.add(`${part.petalGeo.attributes.position.count}:${Math.round(pSize.y * 10)}:${Math.round(pSize.x * 10)}`);
    part.stemGeo.dispose();
    part.petalGeo.dispose();
    part.centerGeo.dispose();
  }
  assert.equal(signatures.size, FLOWER_SPECIES.length);
});

test('deterministic floral meadow covers all 8 colors and 3 species while clearing roads, buildings & landmarks', () => {
  const sceneryPlacements = getSceneryPlacements(SCENERY_TYPES);
  const args = { ROUTE, PARCEL_BOUNDS, STADIUM, CAMPUS_LANDMARKS, S: MAP_SCALE / 1.8, sceneryPlacements };
  const placements = getCampusFlowerPlacements(args);
  assert.deepEqual(placements, getCampusFlowerPlacements(args));
  assert.ok(placements.length >= 300, `Expected >= 300 flowers, got ${placements.length}`);

  const seenSpecies = new Set(placements.map(p => p.species));
  const seenColors = new Set(placements.map(p => p.colorHex));
  for (const sp of FLOWER_SPECIES) assert.ok(seenSpecies.has(sp), `Missing species ${sp}`);
  for (const col of FLOWER_PALETTE) assert.ok(seenColors.has(col), `Missing color ${col}`);

  for (const f of placements) {
    const ex = (f.x - STADIUM.x) / (STADIUM.straight + STADIUM.radius + 4);
    const ez = (f.z - STADIUM.z) / (STADIUM.radius + 4);
    assert.ok(ex * ex + ez * ez > 1, 'Flower inside stadium ellipse');
    for (const lot of PARCEL_BOUNDS) {
      assert.ok(f.x < lot.x0 - 2 || f.x > lot.x1 + 2 || f.z < lot.z0 - 2 || f.z > lot.z1 + 2, `Flower too close to lot ${lot.id}`);
    }
    for (const s of sceneryPlacements) {
      assert.ok(Math.hypot(f.x - s.x, f.z - s.z) >= 4.2, `Flower too close to scenery ${s.id}`);
    }
    for (const [ia, ib] of ROUTE_EDGES) {
      assert.ok(distToSeg(f.x, f.z, ROUTE[ia], ROUTE[ib]) >= 4.8, `Flower too close to route edge ${ia}->${ib}`);
    }
  }
});

test('addCampusFlowers mounts via InstancedMesh with low draw calls and disposes cleanly', () => {
  const world = new THREE.Group();
  const sceneryPlacements = getSceneryPlacements(SCENERY_TYPES);
  const meadow = addCampusFlowers(world, { ROUTE, PARCEL_BOUNDS, STADIUM, CAMPUS_LANDMARKS, S: MAP_SCALE / 1.8, sceneryPlacements });
  assert.ok(meadow.count >= 300);
  assert.ok(meadow.group.children.length <= 9, `Too many instanced draw calls: ${meadow.group.children.length}`);
  assert.ok(meadow.group.children.every(m => m.isInstancedMesh));
  meadow.dispose();
  assert.equal(world.children.length, 0);
});
