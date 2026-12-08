import test from 'node:test';
import assert from 'node:assert/strict';
import { BATTLE_SPAWNS, pickBattleSpawn, ROUTE, ROOMS, ZONE_MAP } from '../src/data.js';
import { ALL_BOOTH_TILES } from '../src/minigames/booth-tiles.js';
import {
  HERO_IDS,
  createGame,
  createPracticeGame,
  createBattleGame,
  computeBattleScores,
  normalizeDuelTiles,
  consumePendingPeerCoins,
  useItem,
  setDiceCount,
  roll,
  advance,
  endTurn,
  restore,
} from '../src/engine.js';
import { drawRoomQuestion, mergeSharedRecentQuestions, isValidQuestionState } from '../src/question-deck.js';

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

test('dispersed battle spawn only awards lap bonus when returning to its own spawnTile, not first gate crossing', () => {
  const trackSpawn = BATTLE_SPAWNS.find(s => s.id === 'track');
  assert.ok(trackSpawn && trackSpawn.tileIndex > 0);
  const g = createBattleGame({
    mode: 'battle-realtime',
    players: [
      { userId: 'u1', nickname: '操場起跑', heroId: HERO_IDS[0], spawnId: trackSpawn.id, spawnTile: trackSpawn.tileIndex, position: trackSpawn.tileIndex },
      { userId: 'u2', nickname: '校門起跑', heroId: HERO_IDS[1], spawnId: 'admin', spawnTile: 0, position: 0 },
    ],
    roomCode: 'LAP77',
  });
  const p = g.players[0];

  // Step across 444 -> 0 (first gate crossing after starting at track)
  p.position = ROUTE.length - 1;
  const beforeGateCoins = p.coins;
  const beforeGateStars = p.stars;
  roll(g, [1]);
  advance(g);
  assert.equal(p.position, 0);
  assert.equal(p.laps, 0, 'first crossing of gate from dispersed spawn must not award full lap');
  assert.equal(p.stars, beforeGateStars);
  assert.equal(p.coins, beforeGateCoins + 20, 'only roll allowance (+20), no premature +100 lap bonus');

  // Completing the circle back onto its own spawnTile DOES award the full lap bonus
  g.phase = 'roll';
  g.queue = [];
  p.position = trackSpawn.tileIndex - 1;
  const beforeLapCoins = p.coins;
  const beforeLapStars = p.stars;
  roll(g, [1]);
  advance(g);
  assert.equal(p.position, trackSpawn.tileIndex);
  assert.equal(p.laps, 1);
  assert.equal(p.stars, beforeLapStars + 1);
  assert.ok(p.coins >= beforeLapCoins + 120, 'returning to own spawnTile awards +100 lap bonus plus roll allowance');
});

test('battle rent, landmark sharing, and megaphone queue peer coin transfers for server sync', () => {
  const roomTile = ROUTE.find(t => t.roomId && t.index > 1 && !ROUTE[t.index - 1].junction);
  assert.ok(roomTile);
  const g = createBattleGame({
    mode: 'battle-realtime',
    players: [
      { userId: 'u-visitor', nickname: '訪客', heroId: HERO_IDS[0], spawnId: 'admin', spawnTile: 0, position: 0 },
      { userId: 'u-owner', nickname: '地主', heroId: HERO_IDS[1], spawnId: 'track', spawnTile: 349, position: 349 },
    ],
    roomCode: 'PEER1',
  });

  // Rent + wishing-well landmark transfer
  g.properties[roomTile.roomId] = { owner: 1, level: 2, decor: 'lantern', landmark: 'wishing-well' };
  g.players[0].position = roomTile.index - 1;
  roll(g, [1]);
  while (g.phase === 'moving') advance(g);
  const transfers = consumePendingPeerCoins(g);
  assert.equal(consumePendingPeerCoins(g).length, 0);
  const reasons = transfers.map(t => t.reason);
  assert.ok(reasons.includes('rent'));
  assert.ok(reasons.includes('wishing-well'));
  assert.ok(transfers.every(t => t.targetIndex === 1 && t.amount > 0));

  // Megaphone item queues peer coin transfer for other players
  g.phase = 'roll';
  g.queue = [];
  g.players[0].items = ['megaphone'];
  useItem(g, 0, { targetId: 1 });
  const megaTransfers = consumePendingPeerCoins(g);
  assert.equal(megaTransfers.length, 1);
  assert.deepEqual(megaTransfers[0], { targetIndex: 1, amount: 35, reason: 'megaphone' });
});

test('legacy v4 finished save at route index 406 restores cleanly and normalizes to current finish tile', () => {
  const save = createGame(2);
  save.phase = 'finished';
  save.players.forEach(p => {
    p.position = 406;
    p.trackComplete = true;
    p.visited = Object.keys(ZONE_MAP);
  });
  const restored = restore(JSON.stringify(save));
  assert.ok(restored, 'legacy v4 finished save at index 406 must restore');
  assert.equal(restored.phase, 'finished');
  assert.equal(restored.players[0].position, ROUTE.length - 1);
  assert.equal(restored.players[1].position, ROUTE.length - 1);
});

test('mergeSharedRecentQuestions prevents cross-device repeat draws while preserving valid question state', () => {
  const gA = createBattleGame({
    mode: 'battle-realtime',
    players: [{ userId: 'u1', nickname: '甲', heroId: HERO_IDS[0] }],
    roomCode: 'QS1',
  });
  const gB = createBattleGame({
    mode: 'battle-realtime',
    players: [{ userId: 'u2', nickname: '乙', heroId: HERO_IDS[1] }],
    roomCode: 'QS1',
  });

  gA.phase = 'room';
  gB.phase = 'room';
  const qA = drawRoomQuestion(gA, ROOMS[0]);
  mergeSharedRecentQuestions(gB, [qA.id]);
  const qB = drawRoomQuestion(gB, ROOMS[0]);
  assert.notEqual(qB.id, qA.id, 'second device should avoid recently drawn room question');
  assert.equal(isValidQuestionState(gB.questionState), true);
});
