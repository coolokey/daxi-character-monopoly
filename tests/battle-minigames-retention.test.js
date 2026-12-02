import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBattleGame, roll, advance, resolveMinigame } from '../src/engine.js';
import { CARNIVAL_BOOTH_TILES, MARBLE_BOOTH_TILES, ALL_MINIGAME_IDS, normalizeBattleMinigameIds, pickBattleMinigameIds } from '../src/minigames/booth-tiles.js';
import { normalizeBattleRoomRow, configureBattleClientDeps, createBattleRoom, getBattleRoomState } from '../src/battle-client.js';

const player = { userId: 'test-player', nickname: '測試玩家', heroId: 'basketball-ace' };

test('room draw always chooses three distinct games and rejects invalid server selections', () => {
  for (const random of [() => 0, () => 0.999999, () => 0.5]) {
    const ids = pickBattleMinigameIds(random);
    assert.equal(ids.length, 3);
    assert.equal(new Set(ids).size, 3);
    assert.ok(ids.every(id => ALL_MINIGAME_IDS.includes(id)));
    assert.deepEqual(normalizeBattleMinigameIds(ids), ids);
  }
  assert.deepEqual(normalizeBattleMinigameIds(['b05', 'b05', 'k13']), []);
  assert.deepEqual(normalizeBattleMinigameIds(['b05', 'k13', 'unknown']), []);
  assert.deepEqual(normalizeBattleRoomRow({ room_code: 'ABCDE', mode: 'realtime', minigame_ids: ['k13', 'b05', 'b23'] }).minigameIds, ['k13', 'b05', 'b23']);
});

test('realtime booth events use only the three room games; unselected marble booth keeps quest', () => {
  const chosen = ['b05', 'b23', 'b21'];
  const game = createBattleGame({ players: [player], minigameIds: chosen });
  game.players[0].position = CARNIVAL_BOOTH_TILES[0] - 1;
  roll(game, 1);
  advance(game);
  assert.equal(game.queue[0]?.kind, 'minigame');
  assert.ok(chosen.includes(game.queue[0].gameId));
  resolveMinigame(game, { tier: 'gold' });
  assert.equal(game.phase, 'end');

  const marble = createBattleGame({ players: [player], minigameIds: chosen });
  marble.players[0].position = MARBLE_BOOTH_TILES[0] - 1;
  roll(marble, 1);
  advance(marble);
  assert.equal(marble.queue[0]?.kind, 'quest');

  const withMarble = createBattleGame({ players: [player], minigameIds: ['k13', 'b08', 'b20'] });
  withMarble.players[0].position = MARBLE_BOOTH_TILES[0] - 1;
  roll(withMarble, 1);
  advance(withMarble);
  assert.equal(withMarble.queue[0]?.kind, 'marble');
});

test('local room keeps its draw and removes an expired room after seven days', async () => {
  const previous = globalThis.localStorage;
  const store = new Map();
  globalThis.localStorage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  configureBattleClientDeps({ getSupabaseClient: () => null, getOnlineMode: () => 'local', getProfile: () => ({ ...player, classCode: '801' }) });
  try {
    const created = await createBattleRoom();
    const code = created.room.roomCode;
    assert.equal(created.room.minigameIds.length, 3);
    assert.deepEqual((await getBattleRoomState(code)).room.minigameIds, created.room.minigameIds);
    const key = 'daxi-battle-rooms-v1';
    const rooms = JSON.parse(store.get(key));
    rooms[code].room.created_at = new Date(Date.now() - 8 * 86400000).toISOString();
    store.set(key, JSON.stringify(rooms));
    assert.equal(await getBattleRoomState(code), null);
    assert.equal(JSON.parse(store.get(key))[code], undefined);
  } finally {
    configureBattleClientDeps(null);
    globalThis.localStorage = previous;
  }
});

test('retention migration schedules a private daily cleanup and preserves one full week', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261202_battle_minigames_and_retention.sql', import.meta.url), 'utf8');
  assert.match(sql, /order by random\(\) limit 3/i);
  assert.match(sql, /old\.minigame_ids is not null then new\.minigame_ids := old\.minigame_ids/i);
  assert.match(sql, /create extension if not exists pg_cron/i);
  assert.match(sql, /cron\.schedule\(/i);
  assert.match(sql, /now\(\) - interval '7 days'/i);
  assert.match(sql, /revoke all on function private\.cleanup_expired_battle_rooms\(\) from public, anon, authenticated/i);
});
