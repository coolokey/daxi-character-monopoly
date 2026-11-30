import test from 'node:test';
import assert from 'node:assert/strict';
import { BATTLE_SPAWNS } from '../src/data.js';
import * as battleClient from '../src/battle-client.js';

const { normalizeBattlePlayerRow } = battleClient;

test('battle player normalization preserves legitimate zero coins and spawn tile', () => {
  const player = normalizeBattlePlayerRow({
    room_code: '8A3K9',
    user_id: 'guest-2',
    seat_index: 2,
    class_code: '803',
    nickname: '測試玩家',
    hero_id: 'basketball-ace',
    spawn_id: BATTLE_SPAWNS[1].id,
    spawn_tile: 0,
    position: 0,
    coins: 0,
    stars: 0,
  });
  assert.equal(player.spawnTile, 0);
  assert.equal(player.coins, 0);
});

test('returning to a battle keeps a player on tile zero after map wrap', () => {
  assert.equal(typeof battleClient.toBattleGamePlayers, 'function');
  const players = battleClient.toBattleGamePlayers([{ userId: 'guest-2', spawnTile: 190, position: 0, coins: 0 }]);
  assert.equal(players[0].position, 0);
  assert.equal(players[0].coins, 0);
});
