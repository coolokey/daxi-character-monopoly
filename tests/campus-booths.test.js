import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { ROUTE } from '../src/data.js';
import { ALL_BOOTH_TILES } from '../src/minigames/booth-tiles.js';
import {
  CAMPUS_BOOTHS,
  CAMPUS_BOOTH_IDS,
  createCampusBoothModel,
  getBoothFee,
  getBoothOwnerBonus,
  getBoothUpgradeCost,
  isOpenBoothPlot,
} from '../src/booths.js';
import {
  HERO_IDS,
  createGame,
  createBattleGame,
  computeBattleScores,
  BATTLE_SCORE_FORMULA_TEXT,
  getPlayerAssetCounts,
  REALTIME_MIN_ROLL_MS,
  getRealtimeRollCooldownMs,
  nextRealtimeRollTimestamp,
  roll,
  advance,
  canBuyBooth,
  buyBooth,
  canUpgradeBooth,
  upgradeBooth,
  resolveTerritoryAppeal,
  counterPenaltyWithUmbrella,
  consumePendingPeerCoins,
  restore,
} from '../src/engine.js';
import {
  normalizeBattleRoomRow,
  configureBattleClientDeps,
  createBattleRoom,
  joinBattleRoom,
  startBattleRoom,
  claimBattleBooth,
  getBattleRoomState,
} from '../src/battle-client.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, val) => store.set(key, String(val)),
    removeItem: key => store.delete(key),
    clear: () => store.clear(),
  };
}

function findOpenPlot(game = null) {
  return ROUTE.find(t => isOpenBoothPlot(t, game) && !ROUTE[t.index - 1]?.junction);
}

test('all 4 campus booth definitions and 3D models are valid and open-plot filtering excludes reserved tiles', () => {
  assert.equal(CAMPUS_BOOTHS.length, 4);
  for (const spec of CAMPUS_BOOTHS) {
    assert.ok(spec.price >= 80);
    assert.equal(spec.fees.length, 3);
    assert.equal(spec.ownerBonuses.length, 3);
    const mesh = createCampusBoothModel(spec.id, '#ff9944', 2);
    assert.ok(mesh.children.length >= 8);
    assert.ok(mesh.userData.topper);
  }

  assert.equal(isOpenBoothPlot(ROUTE[0]), false, 'start tile is not a booth plot');
  assert.equal(isOpenBoothPlot(ROUTE[ROUTE.length - 1]), false, 'finish tile is not a booth plot');
  const roomTile = ROUTE.find(t => t.roomId);
  assert.equal(isOpenBoothPlot(roomTile), false, 'classroom tile is not an open booth plot');
  const junctionTile = ROUTE.find(t => t.junction);
  assert.equal(isOpenBoothPlot(junctionTile), false, 'junction tile is not an open booth plot');

  const sampleLegacyBooth = ROUTE[ALL_BOOTH_TILES[0]];
  assert.equal(isOpenBoothPlot(sampleLegacyBooth, createGame(2)), false, 'legacy duel booth excluded when duelTiles unset');

  const outdoor = ROUTE.filter(t => t.type === 'coin' && !t.roomId && !t.junction && t.index > 0).map(t => t.index);
  const duelGame = createBattleGame({
    mode: 'battle-realtime',
    players: [{ userId: 'u1', nickname: '甲', heroId: HERO_IDS[0] }],
    duelTiles: { duel: outdoor[0], tug: outdoor[5], tank: outdoor[10] },
  });
  assert.equal(isOpenBoothPlot(ROUTE[outdoor[0]], duelGame), false, 'active duelTile is excluded');
  assert.ok(findOpenPlot(duelGame), 'plenty of open outdoor plots remain buildable');
});

test('players can buy and upgrade booths on empty plots, boosting battle scores and saving cleanly', () => {
  const g = createBattleGame({
    mode: 'battle-realtime',
    players: [
      { userId: 'u1', nickname: '攤主', heroId: HERO_IDS[0], spawnId: 'admin', spawnTile: 0, position: 0 },
      { userId: 'u2', nickname: '訪客', heroId: HERO_IDS[1], spawnId: 'track', spawnTile: 349, position: 349 },
    ],
    roomCode: 'BTH01',
  });
  const plot = findOpenPlot(g);
  assert.ok(plot);

  g.players[0].position = plot.index;
  g.phase = 'end';
  assert.equal(canBuyBooth(g, plot.index), true);
  assert.equal(canBuyBooth(g, plot.index, 'milk-tea'), true);

  const coinsBefore = g.players[0].coins;
  const bought = buyBooth(g, plot.index, 'milk-tea');
  assert.equal(bought.level, 1);
  assert.equal(g.players[0].coins, coinsBefore - 80);
  assert.deepEqual(g.booths[String(plot.index)], { owner: 0, type: 'milk-tea', level: 1 });
  assert.equal(canBuyBooth(g, plot.index), false, 'cannot buy already owned plot');

  assert.equal(canUpgradeBooth(g, plot.index), true);
  assert.equal(getBoothUpgradeCost(g.booths[String(plot.index)]), 40);
  upgradeBooth(g, plot.index);
  assert.equal(g.booths[String(plot.index)].level, 2);
  assert.equal(getBoothUpgradeCost(g.booths[String(plot.index)]), 55);
  upgradeBooth(g, plot.index);
  assert.equal(g.booths[String(plot.index)].level, 3);
  assert.equal(canUpgradeBooth(g, plot.index), false, 'cannot upgrade beyond Lv.3');

  g.players[0].helperCount = 1;
  const assets = getPlayerAssetCounts(g, 0);
  assert.deepEqual(assets, { rooms: 0, booths: 1 });

  const scores = computeBattleScores(g);
  const ownerScore = scores.find(r => r.id === 0);
  assert.equal(ownerScore.ownedBooths, 1);
  assert.equal(ownerScore.boothLevels, 3);
  assert.equal(ownerScore.helperCount, 1);
  assert.ok(BATTLE_SCORE_FORMULA_TEXT.includes('攤位') && BATTLE_SCORE_FORMULA_TEXT.includes('互助'));
  assert.ok(ownerScore.score > scores.find(r => r.id === 1).score);

  const nextTs = nextRealtimeRollTimestamp(10_000);
  assert.equal(nextTs, 10_000 + REALTIME_MIN_ROLL_MS);
  assert.equal(getRealtimeRollCooldownMs(nextTs, 11_200), REALTIME_MIN_ROLL_MS - 1200);
  assert.equal(getRealtimeRollCooldownMs(nextTs, 15_000), 0);

  // Save/restore roundtrip + legacy save without booths field
  const localSave = createGame(2);
  localSave.booths[String(plot.index)] = { owner: 0, type: 'tofu-craft', level: 2 };
  const restored = restore(JSON.stringify(localSave));
  assert.deepEqual(restored.booths, localSave.booths);

  const legacyNoBooths = createGame(2);
  delete legacyNoBooths.booths;
  const restoredLegacy = restore(JSON.stringify(legacyNoBooths));
  assert.deepEqual(restoredLegacy.booths, {});
});

test('landing on owned booths triggers owner bonus, visitor fees, peer coin sync, and signature booth effects', () => {
  const g = createBattleGame({
    mode: 'battle-realtime',
    players: [
      { userId: 'u-visitor', nickname: '訪客', heroId: HERO_IDS[0], spawnId: 'admin', spawnTile: 0, position: 0 },
      { userId: 'u-owner', nickname: '攤主', heroId: HERO_IDS[1], spawnId: 'track', spawnTile: 349, position: 349 },
    ],
    roomCode: 'BTH02',
  });
  const plot = findOpenPlot(g);
  assert.ok(plot);

  // Book-swap booth: visitor pays fee + both sides earn +10 book bonus, queued for peer sync
  g.booths[String(plot.index)] = { owner: 1, type: 'book-swap', level: 2 };
  g.players[0].position = plot.index - 1;
  roll(g, [1]);
  while (g.phase === 'moving') advance(g);
  assert.equal(g.phase, 'end');
  assert.equal(g.lastBoothVisit.type, 'book-swap');
  assert.equal(g.lastBoothVisit.isOwner, false);
  assert.equal(g.lastBoothVisit.feePaid, getBoothFee({ type: 'book-swap', level: 2 }));
  const peerTransfers = consumePendingPeerCoins(g);
  assert.ok(peerTransfers.some(t => t.targetIndex === 1 && t.reason === 'booth-fee' && t.amount === 25));
  assert.ok(peerTransfers.some(t => t.targetIndex === 1 && t.reason === 'booth-book' && t.amount === 10));

  // Tofu-craft booth grants shield to visitor
  g.booths[String(plot.index)] = { owner: 1, type: 'tofu-craft', level: 1 };
  g.players[0].effects.shield = false;
  g.phase = 'roll';
  g.players[0].position = plot.index - 1;
  roll(g, [1]);
  while (g.phase === 'moving') advance(g);
  assert.equal(g.players[0].effects.shield, true, 'tofu-craft booth grants shield to visitor');
  consumePendingPeerCoins(g);

  // Owner landing on their own booth earns owner bonus
  g.current = 1;
  g.phase = 'roll';
  g.players[1].position = plot.index - 1;
  const ownerCoinsBefore = g.players[1].coins;
  roll(g, [1]);
  while (g.phase === 'moving') advance(g);
  assert.equal(g.phase, 'end');
  assert.equal(g.lastBoothVisit.isOwner, true);
  assert.equal(g.lastBoothVisit.bonus, getBoothOwnerBonus({ type: 'tofu-craft', level: 1 }));
  assert.equal(g.players[1].coins, ownerCoinsBefore + 20 + 35);
});

test('claimBattleBooth syncs through Supabase RPC and local fallback and migration follows security rules', async () => {
  const norm = normalizeBattleRoomRow({
    room_code: 'BTH99',
    host_user_id: 'u1',
    booths: { '12': { owner: 0, ownerUserId: 'u1', type: 'milk-tea', level: 1 } },
  });
  assert.deepEqual(norm.booths['12'], { owner: 0, ownerUserId: 'u1', type: 'milk-tea', level: 1 });

  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  let currentUser = { userId: 'u-host', classCode: '801', nickname: '房主', heroId: 'basketball-ace' };
  configureBattleClientDeps({
    getSupabaseClient: () => null,
    getOnlineMode: () => 'local',
    getProfile: () => currentUser,
  });
  try {
    const created = await createBattleRoom({ mode: 'realtime', maxPlayers: 6, durationMinutes: 5 });
    const code = created.room.roomCode;
    currentUser = { userId: 'u-guest', classCode: '802', nickname: '訪客', heroId: 'code-maker' };
    await joinBattleRoom(code, { heroId: 'code-maker' });
    currentUser = { userId: 'u-host', classCode: '801', nickname: '房主', heroId: 'basketball-ace' };
    await startBattleRoom(code);

    const claimed = await claimBattleBooth(code, 12, { type: 'ring-toss', level: 1 });
    assert.equal(claimed.ok, true);
    assert.equal(claimed.booths['12'].type, 'ring-toss');

    currentUser = { userId: 'u-guest', classCode: '802', nickname: '訪客', heroId: 'code-maker' };
    const stolen = await claimBattleBooth(code, 12, { type: 'milk-tea', level: 1 });
    assert.equal(stolen.ok, false);
    assert.equal(stolen.reason, 'already_owned');

    const state = await getBattleRoomState(code);
    assert.equal(state.room.booths['12'].type, 'ring-toss');
  } finally {
    configureBattleClientDeps(null);
    globalThis.localStorage = prevStorage;
  }

  const sql = (await fs.readFile(new URL('../supabase/migrations/20261208_campus_booths.sql', import.meta.url), 'utf8'))
    .replace(/--.*$/gm, '');
  assert.equal(/\bdrop\s+(?:trigger|policy|table|function|column)\b/i.test(sql), false);
  assert.match(sql, /create or replace function public\.claim_battle_booth[\s\S]*?security definer[\s\S]*?set search_path = ''[\s\S]*?auth\.uid\(\)/i);
  assert.match(sql, /revoke all on function public\.claim_battle_booth\([^)]*\) from public,\s*anon;/i);
  assert.match(sql, /grant execute on function public\.claim_battle_booth\([^)]*\) to authenticated;/i);
  for (const id of CAMPUS_BOOTH_IDS) {
    assert.match(sql, new RegExp(`'${id}'`));
  }
});

test('territory penalty modal helpers handle RPS appeal win/draw/lose with peer coins and emergency umbrella counter', () => {
  const g = createBattleGame({
    mode: 'battle-realtime',
    players: [
      { userId: 'u-visitor', nickname: '訪客', heroId: HERO_IDS[0], spawnId: 'admin', spawnTile: 0, position: 0 },
      { userId: 'u-owner', nickname: '地主', heroId: HERO_IDS[1], spawnId: 'track', spawnTile: 349, position: 349 },
    ],
    roomCode: 'PEN01',
  });
  const plot = findOpenPlot(g);
  g.booths[String(plot.index)] = { owner: 1, type: 'ring-toss', level: 2 };

  // 1. RPS Win: refunds half fee (plus 5 only if feePaid <= 15)
  g.players[0].position = plot.index - 1;
  roll(g, [1]);
  while (g.phase === 'moving') advance(g);
  assert.ok(g.lastPenaltyVisit?.canAppeal);
  consumePendingPeerCoins(g);
  const beforeWin = g.players[0].coins;
  const winRes = resolveTerritoryAppeal(g, g.lastPenaltyVisit, 'rock', 'scissors');
  assert.equal(winRes.outcome, 'win');
  assert.equal(winRes.bonus, g.lastPenaltyVisit.feePaid <= 15 ? 5 : 0);
  assert.equal(g.players[0].coins, beforeWin + winRes.refund + winRes.bonus);
  assert.throws(() => resolveTerritoryAppeal(g, g.lastPenaltyVisit, 'rock', 'scissors'), 'cannot appeal twice');

  // 2. RPS Lose: charges scaled extra coins (min 15, ceil 50%) to visitor and queues peer coin transfer
  g.phase = 'roll';
  g.players[0].position = plot.index - 1;
  roll(g, [1]);
  while (g.phase === 'moving') advance(g);
  consumePendingPeerCoins(g);
  const expectedLose = Math.max(15, Math.ceil(g.lastPenaltyVisit.feePaid * 0.5));
  const beforeLoseVisitor = g.players[0].coins;
  const beforeLoseOwner = g.players[1].coins;
  const loseRes = resolveTerritoryAppeal(g, g.lastPenaltyVisit, 'rock', 'paper');
  assert.equal(loseRes.outcome, 'lose');
  assert.equal(loseRes.extraPaid, expectedLose);
  assert.equal(g.players[0].coins, beforeLoseVisitor - expectedLose);
  assert.equal(g.players[1].coins, beforeLoseOwner + expectedLose);
  const transfers = consumePendingPeerCoins(g);
  assert.ok(transfers.some(t => t.targetIndex === 1 && t.reason === 'appeal-penalty' && t.amount === expectedLose));

  // 3. Emergency umbrella counter refunds full fee + 15 bonus
  g.phase = 'roll';
  g.players[0].items = ['umbrella'];
  g.players[0].position = plot.index - 1;
  roll(g, [1]);
  while (g.phase === 'moving') advance(g);
  const beforeUmb = g.players[0].coins;
  const feePaid = g.lastPenaltyVisit.feePaid;
  const umbRes = counterPenaltyWithUmbrella(g, g.lastPenaltyVisit);
  assert.equal(umbRes.refunded, feePaid);
  assert.equal(g.players[0].coins, beforeUmb + feePaid + 15);
  assert.equal(g.players[0].items.length, 0);
});
