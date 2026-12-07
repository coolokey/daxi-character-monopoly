import test from 'node:test';
import assert from 'node:assert/strict';
import { BATTLE_SPAWNS, pickBattleSpawn, ROUTE, ROOMS } from '../src/data.js';
import { ALL_BOOTH_TILES } from '../src/minigames/booth-tiles.js';
import {
  HERO_IDS,
  createGame,
  createPracticeGame,
  createBattleGame,
  computeBattleScores,
  normalizeDuelTiles,
  setDiceCount,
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

test('createPracticeGame launches unranked 1-player game with campus looping from main gate', () => {
  assert.throws(() => createGame(1));
  const g = createPracticeGame('science-maker');
  assert.equal(g.players.length, 1);
  assert.equal(g.players[0].heroId, 'science-maker');
  assert.equal(g.players[0].position, 0);
  assert.equal(g.ranked, false);
  assert.equal(g.loopMap, true);
  assert.equal(g.mode, 'practice');

  const restored = restore(JSON.stringify(g));
  assert.deepEqual(restored, g);

  roll(g, [3]);
  while (g.phase === 'moving') advance(g);
  assert.ok(g.players[0].position > 0);

  // Practice mode also wraps past ROUTE.length - 1 -> 0 and awards +100 coins & +1 star
  const loopGame = createPracticeGame('science-maker');
  loopGame.players[0].position = ROUTE.length - 2;
  const startCoins = loopGame.players[0].coins;
  const startStars = loopGame.players[0].stars;
  roll(loopGame, [3]);
  while (loopGame.phase === 'moving') advance(loopGame);
  assert.equal(loopGame.players[0].laps, 1);
  assert.equal(loopGame.players[0].position, 1);
  assert.equal(loopGame.players[0].stars, startStars + 1);
  assert.equal(loopGame.players[0].coins, startCoins + 120);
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

test('battle-realtime with duelTiles triggers locked gameMode only on those 3 tiles and validates restore', () => {
  const coinTiles = ROUTE.filter(t => t.type === 'coin' && !t.junction && !t.roomId && t.index > 0).map(t => t.index);
  const questTiles = ROUTE.filter(t => t.type === 'quest' && !t.junction && !t.roomId && t.index > 0).map(t => t.index);
  const duelTiles = { duel: coinTiles[0], tug: questTiles[0], tank: coinTiles[1] };
  assert.deepEqual(normalizeDuelTiles(duelTiles), duelTiles);

  const junctionIdx = ROUTE.findIndex(t => t.junction);
  const roomIdx = ROUTE.findIndex(t => t.roomId);
  assert.equal(normalizeDuelTiles(null), null);
  assert.equal(normalizeDuelTiles({ duel: 0, tug: questTiles[0], tank: coinTiles[1] }), null);
  assert.equal(normalizeDuelTiles({ duel: coinTiles[0], tug: coinTiles[0], tank: coinTiles[1] }), null);
  assert.equal(normalizeDuelTiles({ duel: junctionIdx, tug: questTiles[0], tank: coinTiles[1] }), null);
  assert.equal(normalizeDuelTiles({ duel: roomIdx, tug: questTiles[0], tank: coinTiles[1] }), null);

  const players = [{ userId: 'u1', nickname: '甲', heroId: HERO_IDS[0] }];
  const g = createBattleGame({ mode: 'battle-realtime', players, roomCode: 'DUEL3', duelTiles });
  assert.deepEqual(g.duelTiles, duelTiles);

  for (const [gameMode, tileIdx] of Object.entries(duelTiles)) {
    g.phase = 'roll';
    g.queue = [];
    g.players[0].position = tileIdx - 1;
    roll(g, [1]);
    while (g.phase === 'moving') advance(g);
    assert.equal(g.phase, 'event');
    assert.equal(g.queue[0]?.kind, 'duel');
    assert.equal(g.queue[0]?.gameMode, gameMode);
    assert.equal(g.queue[0]?.tileIndex, tileIdx);
  }

  // A legacy booth tile NOT in duelTiles behaves as a normal coin+quest tile instead of a duel
  const otherBooth = ALL_BOOTH_TILES.find(idx => !Object.values(duelTiles).includes(idx));
  assert.ok(otherBooth);
  g.phase = 'roll';
  g.queue = [];
  g.players[0].position = otherBooth - 1;
  const beforeCoins = g.players[0].coins;
  roll(g, [1]);
  while (g.phase === 'moving') advance(g);
  assert.equal(g.phase, 'event');
  assert.equal(g.queue[0]?.kind, 'quest');
  assert.equal(g.players[0].coins, beforeCoins + 45); // 20 roll + 25 coin tile

  // restore() validates duelTiles and duel queue entries
  const save = createGame(2);
  save.duelTiles = duelTiles;
  save.phase = 'event';
  save.queue = [{ kind: 'duel', gameMode: 'tank', zone: ROUTE[duelTiles.tank].zone, id: 'duel-save', tileIndex: duelTiles.tank }];
  assert.deepEqual(restore(JSON.stringify(save)), save);

  const badTileSave = structuredClone(save);
  badTileSave.queue[0].tileIndex = otherBooth;
  assert.equal(restore(JSON.stringify(badTileSave)), null);

  const badModeSave = structuredClone(save);
  badModeSave.queue[0].gameMode = 'invalid';
  assert.equal(restore(JSON.stringify(badModeSave)), null);

  const badDuelTilesSave = createGame(2);
  badDuelTilesSave.duelTiles = { duel: 0, tug: 1, tank: 2 };
  assert.equal(restore(JSON.stringify(badDuelTilesSave)), null);
});

test('battle-realtime players can freely switch between 1 and 2 dice before their next roll in end phase', () => {
  const players = [
    { userId: 'u1', nickname: '甲', heroId: HERO_IDS[0] },
    { userId: 'u2', nickname: '乙', heroId: HERO_IDS[1] },
  ];
  const g = createBattleGame({ mode: 'battle-realtime', players, roomCode: 'DICE2' });

  // Turn 1: pick 2 dice in roll phase and roll
  setDiceCount(g, 2);
  assert.equal(g.diceCount, 2);
  roll(g, [3, 4]);
  while (g.phase === 'moving') advance(g);
  g.queue = [];
  g.phase = 'end';

  // Between turns in battle-realtime ('end' phase), switching 2 -> 1 -> 2 must work without advancing phase prematurely
  setDiceCount(g, 1);
  assert.equal(g.diceCount, 1);
  assert.deepEqual(g.diceValues, [1]);
  assert.equal(g.phase, 'end');
  setDiceCount(g, 2);
  assert.equal(g.diceCount, 2);
  assert.deepEqual(g.diceValues, [1, 1]);
  assert.equal(g.phase, 'end');

  // Calling endTurn() + roll() rolls with the newly chosen 2 dice
  endTurn(g);
  assert.equal(g.phase, 'roll');
  assert.equal(roll(g, [5, 6]), 11);
  assert.deepEqual(g.diceValues, [5, 6]);

  // Switch back to 1 die on the next 'end' phase
  while (g.phase === 'moving') advance(g);
  g.queue = [];
  g.phase = 'end';
  setDiceCount(g, 1);
  endTurn(g);
  assert.equal(roll(g, [4]), 4);
  assert.deepEqual(g.diceValues, [4]);

  // Mid-action phases still reject switching dice count
  for (const blockedPhase of ['moving', 'room', 'event', 'finished']) {
    const blocked = createBattleGame({ mode: 'battle-realtime', players, roomCode: 'DICEB' });
    blocked.phase = blockedPhase;
    assert.throws(() => setDiceCount(blocked, 2));
  }
});
