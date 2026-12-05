import test from 'node:test';
import assert from 'node:assert/strict';
import { createDuelClient } from '../src/duel/client.js';
import { normalizeBattleRoomRow } from '../src/battle-client.js';

test('網路作答只傳題號與選項，不傳正確答案', async () => {
  const calls = [];
  const client = createDuelClient({ getSupabase: () => ({ rpc: async (name, args) => {
    calls.push({ name, args });
    return { data: { ok: true, status: 'playing' }, error: null };
  } }) });
  await client.answer('match-id', 2, 3);
  assert.deepEqual(calls, [{ name: 'duel_answer', args: {
    p_id: 'match-id', p_question_index: 2, p_choice: 3,
  } }]);
});

test('伺服器拒絕與連線失敗會回報可辨識的錯誤', async () => {
  const rejected = createDuelClient({ getSupabase: () => ({ rpc: async () => ({ data: { ok: false, reason: 'duel_busy' }, error: null }) }) });
  await assert.rejects(rejected.createFormal('ABCDE', 'target', 31), /進行中/);
  const offline = createDuelClient({ getSupabase: () => null });
  await assert.rejects(offline.getState('match-id'), /連線/);
});

test('房間同步保留雙人對決識別與狀態', () => {
  const row = normalizeBattleRoomRow({ room_code: 'ABCDE', mode: 'realtime',
    duel_id: 'match-id', duel_status: 'playing' });
  assert.equal(row.duelId, 'match-id');
  assert.equal(row.duelStatus, 'playing');
});
