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

test('有效房號依房主玩法加入，不因入口卡片不同被拒絕', async () => {
  const calls=[];
  const client=createDuelClient({getSupabase:()=>({rpc:async(name,args)=>{
    calls.push({name,args});return {data:{ok:true,id:'tank-room'},error:null};
  }})});
  await client.joinPractice('ABC123','夥伴','track-sprinter','duel');
  assert.deepEqual(calls,[{name:'duel_join_practice',args:{p_code:'ABC123',p_name:'夥伴',p_hero:'track-sprinter'}}]);
});

test('同帳號無法自我對戰時，明確提示改用另一位玩家帳號',async()=>{
  const client=createDuelClient({getSupabase:()=>({rpc:async()=>({data:{ok:false,reason:'same_player'},error:null})})});
  await assert.rejects(client.joinPractice('ABC123','夥伴','track-sprinter'),/相同帳號.*自己的班級與座號/);
});
