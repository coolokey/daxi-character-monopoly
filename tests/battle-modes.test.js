import test from 'node:test';
import assert from 'node:assert/strict';
import { BATTLE_SPAWNS, pickBattleSpawn, ROUTE, ROOMS } from '../src/data.js';
import {
  HERO_IDS,
  createGame,
  createPracticeGame,
  createBattleGame,
  computeBattleScores,
  roll,
  advance,
  endTurn,
  restore,
} from '../src/engine.js';

test('BATTLE_SPAWNS provides 6 distinct campus locations and pickBattleSpawn distributes up to 30 players cleanly', () => {
  assert.equal(BATTLE_SPAWNS.length, 6);
  const zones = new Set(BATTLE_SPAWNS.map(s => s.zoneId));
  assert.equal(zones.size, 6);
  for (const sp of BATTLE_SPAWNS) {
    assert.ok(sp.tileIndex >= 0 && sp.tileIndex < ROUTE.length);
    assert.ok(!ROUTE[sp.tileIndex].junction, `spawn ${sp.id} should not sit on a junction`);
  }

  // Seats 0..5 receive 6 distinct starting spawns
  const firstSixIds = Array.from({ length: 6 }, (_, i) => pickBattleSpawn(i).spawn.id);
  assert.equal(new Set(firstSixIds).size, 6);

  // Seats 0..29 all resolve to valid non-junction tiles
  for (let i = 0; i < 30; i++) {
    const picked = pickBattleSpawn(i, 2);
    assert.ok(picked.tileIndex >= 0 && picked.tileIndex < ROUTE.length);
    assert.ok(!ROUTE[picked.tileIndex].junction);
  }
});

test('createPracticeGame launches unranked 1-player game from main gate without altering createGame(1)', () => {
  assert.throws(() => createGame(1));
  const g = createPracticeGame('science-maker');
  assert.equal(g.players.length, 1);
  assert.equal(g.players[0].heroId, 'science-maker');
  assert.equal(g.players[0].position, 0);
  assert.equal(g.ranked, false);
  assert.equal(g.loopMap, false);
  assert.equal(g.mode, 'practice');

  const restored = restore(JSON.stringify(g));
  assert.deepEqual(restored, g);

  roll(g, [3]);
  while (g.phase === 'moving') advance(g);
  assert.ok(g.players[0].position > 0);
});

test('createBattleGame handles 2-6 player turn battle with loop wrapping and maxTurns end', () => {
  const players = Array.from({ length: 4 }, (_, i) => ({
    userId: `u-${i}`,
    classCode: '803',
    nickname: `玩家${i}`,
    heroId: HERO_IDS[i],
  }));
  const g = createBattleGame({ mode: 'battle-turn', players, maxTurns: 5, roomCode: '8A3K9' });
  assert.equal(g.players.length, 4);
  assert.equal(g.loopMap, true);
  assert.equal(g.ranked, true);
  assert.equal(new Set(g.players.map(p => p.spawnId)).size, 4);

  const guestView = createBattleGame({ mode: 'battle-turn', players, maxTurns: 5, roomCode: '8A3K9', localIndex: 2 });
  assert.equal(guestView.localIndex, 2, 'guest client must sync its own player row');
  assert.equal(guestView.current, 0, 'turn order still starts from the first player');

  // Loop wrap from ROUTE.length - 1 -> 0 increments laps and awards lap bonus
  g.players[0].position = ROUTE.length - 2;
  const startCoins = g.players[0].coins;
  roll(g, [4]);
  while (g.phase === 'moving') advance(g);
  assert.equal(g.players[0].laps, 1);
  assert.equal(g.players[0].position, 2);
  assert.ok(g.players[0].coins >= startCoins + 120);

  // Turn-based cap at maxTurns * players.length
  g.turn = 5 * 4;
  g.phase = 'end';
  endTurn(g);
  assert.equal(g.phase, 'finished');
});

test('createBattleGame handles up to 30 simultaneous players in battle-realtime and ranks scores', () => {
  const players = Array.from({ length: 30 }, (_, i) => ({
    userId: `stu-${i}`,
    classCode: '701',
    nickname: `座號${i + 1}`,
    heroId: HERO_IDS[i % HERO_IDS.length],
  }));
  const g = createBattleGame({
    mode: 'battle-realtime',
    players,
    durationMinutes: 12,
    roomCode: 'D9P2X',
    localIndex: 7,
  });
  assert.equal(g.players.length, 30);
  assert.equal(g.durationMinutes, 12);
  assert.equal(g.current, 7);

  // endTurn keeps current pinned to local player in realtime mode
  roll(g, [2]);
  while (g.phase === 'moving') advance(g);
  g.phase = 'end';
  endTurn(g);
  assert.equal(g.current, 7);
  assert.equal(g.phase, 'roll');

  // computeBattleScores ranks accurately
  g.properties[ROOMS[0].id] = { owner: 7, level: 2, style: 'garden', landmark: 'wishing-well' };
  g.players[7].stars = 4;
  const scores = computeBattleScores(g);
  assert.equal(scores[0].id, 7);
  assert.equal(scores[0].rank, 1);
  assert.equal(scores[0].ownedRooms, 1);
  assert.equal(scores[0].landmarkCount, 1);
});
