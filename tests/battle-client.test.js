import test from 'node:test';
import assert from 'node:assert/strict';
import { BATTLE_SPAWNS } from '../src/data.js';
import * as battleClient from '../src/battle-client.js';

const {
  normalizeBattlePlayerRow,
  configureBattleClientDeps,
  isMissingRpcError,
  mapBattleRpcError,
  previewBattleRoom,
  createBattleRoom,
  joinBattleRoom,
  startBattleRoom,
  finishBattleRoom,
} = battleClient;

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, val) => store.set(key, String(val)),
    removeItem: key => store.delete(key),
    clear: () => store.clear(),
  };
}

function createMockSupabase({
  roomRow = {
    room_code: '8A3K9',
    host_user_id: 'u-host',
    mode: 'turn',
    status: 'lobby',
    max_players: 4,
    max_turns: 15,
    duration_minutes: 10,
    turn_timeout_sec: 30,
    current_turn_index: 0,
    turn_number: 1,
    properties: {},
    battle_log: [],
  },
  playerRows = [{
    room_code: '8A3K9',
    user_id: 'u-host',
    seat_index: 0,
    class_code: '803',
    nickname: '房主',
    hero_id: 'basketball-ace',
    spawn_id: 'admin',
    spawn_tile: 0,
    position: 0,
    coins: 600,
    stars: 0,
    laps: 0,
  }],
  rpcHandler,
} = {}) {
  const rpcCalls = [];
  const tableOps = [];
  return {
    rpcCalls,
    tableOps,
    rpc: async (fn, params) => {
      rpcCalls.push({ fn, params });
      return rpcHandler ? rpcHandler(fn, params) : { data: { ok: true, room_code: '8A3K9' }, error: null };
    },
    from: table => {
      const state = { table, op: null, payload: null, eqs: [] };
      const chain = {
        select: () => { if (!state.op) state.op = 'select'; return chain; },
        insert: payload => { state.op = 'insert'; state.payload = payload; return chain; },
        update: payload => { state.op = 'update'; state.payload = payload; return chain; },
        eq: (col, val) => { state.eqs.push([col, val]); return chain; },
        order: () => chain,
        maybeSingle: async () => {
          tableOps.push({ ...state });
          return { data: table === 'battle_rooms' ? roomRow : null, error: null };
        },
        single: async () => {
          tableOps.push({ ...state });
          return { data: roomRow, error: null };
        },
        then: (resolve, reject) => {
          tableOps.push({ ...state });
          const res = state.op === 'select'
            ? { data: table === 'battle_players' ? playerRows : roomRow, error: null }
            : { data: roomRow, error: null };
          return Promise.resolve(res).then(resolve, reject);
        },
      };
      return chain;
    },
  };
}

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

test('isMissingRpcError distinguishes missing functions from permission denials', () => {
  assert.equal(isMissingRpcError({ code: 'PGRST202', message: 'Could not find the function public.join_battle_room' }), true);
  assert.equal(isMissingRpcError({ code: '42883', message: 'function public.preview_battle_room(text) does not exist' }), true);
  assert.equal(isMissingRpcError({ code: '42501', message: 'new row violates row-level security policy' }), false);
  assert.equal(isMissingRpcError({ code: '42501', message: 'permission denied for table battle_rooms' }), false);
});

test('new turn based online rooms are rejected before contacting the server', async () => {
  const mockSb = createMockSupabase();
  configureBattleClientDeps({
    getSupabaseClient: () => mockSb,
    getOnlineMode: () => 'supabase',
    getProfile: () => ({ userId: 'u-host', classCode: '803', nickname: '房主', heroId: 'basketball-ace' }),
  });
  try {
    await assert.rejects(createBattleRoom({ mode: 'turn' }), /輪流對戰.*取消/);
    assert.equal(mockSb.rpcCalls.length, 0);
  } finally {
    configureBattleClientDeps(null);
  }
});

test('race RPC calls use the signed-in room and normalize shared race state', async () => {
  const mockSb=createMockSupabase({roomRow:{
    room_code:'8A3K9',host_user_id:'u-host',mode:'realtime',status:'playing',
    max_players:12,duration_minutes:10,race_state:{status:'ready',tile:88},
  }});
  configureBattleClientDeps({
    getSupabaseClient:()=>mockSb,
    getOnlineMode:()=> 'supabase',
    getProfile:()=>({userId:'u-host',classCode:'803',nickname:'房主',heroId:'basketball-ace'}),
  });
  try{
    const state=await battleClient.getBattleRoomState('8a3k9');
    assert.deepEqual(state.room.raceState,{status:'ready',tile:88});
    await battleClient.configureBattleRace('8a3k9',[1,2,3]);
    await battleClient.startBattleRace('8a3k9');
    await battleClient.getBattleRaceQuestion('8a3k9');
    await battleClient.answerBattleRace('8a3k9',1,0);
    assert.deepEqual(mockSb.rpcCalls.map(call=>call.fn),[
      'configure_battle_race','start_battle_race','get_battle_race_question','answer_battle_race',
    ]);
  }finally{configureBattleClientDeps(null);}
});

test('Supabase mode routes create, preview, join, start and finish through hardened RPCs', async () => {
  const mockSb = createMockSupabase({
    rpcHandler: fn => {
      if (fn === 'preview_battle_room') {
        return {
          data: {
            ok: true,
            room_code: '8A3K9',
            mode: 'turn',
            status: 'lobby',
            max_players: 4,
            player_count: 1,
            duration_minutes: 10,
            max_turns: 15,
            is_member: false,
          },
          error: null,
        };
      }
      return { data: { ok: true, room_code: '8A3K9' }, error: null };
    },
  });

  configureBattleClientDeps({
    getSupabaseClient: () => mockSb,
    getOnlineMode: () => 'supabase',
    getProfile: () => ({ userId: 'u-host', classCode: '803', nickname: '房主', heroId: 'basketball-ace' }),
  });

  try {
    const created = await createBattleRoom({ mode: 'realtime', maxPlayers: 4, durationMinutes: 10 });
    assert.equal(created.room.roomCode, '8A3K9');

    const preview = await previewBattleRoom('8a3k9');
    assert.deepEqual(preview, {
      roomCode: '8A3K9',
      mode: 'turn',
      status: 'lobby',
      maxPlayers: 4,
      playerCount: 1,
      durationMinutes: 10,
      maxTurns: 15,
      isMember: false,
    });

    const joined = await joinBattleRoom('8a3k9', { heroId: 'code-maker' });
    assert.equal(joined.room.roomCode, '8A3K9');

    const started = await startBattleRoom('8a3k9');
    assert.equal(started.room.roomCode, '8A3K9');

    const finished = await finishBattleRoom('8a3k9');
    assert.equal(finished.room.roomCode, '8A3K9');

    assert.deepEqual(
      mockSb.rpcCalls.map(c => c.fn),
      ['create_battle_room', 'preview_battle_room', 'join_battle_room', 'start_battle_room', 'finish_battle_room']
    );
    assert.equal(mockSb.tableOps.some(op => op.op === 'insert' || op.op === 'update'), false);
  } finally {
    configureBattleClientDeps(null);
  }
});

test('hardened RPC rejections surface localized errors and never fall back on RLS 42501', async () => {
  const rejectedReasons = ['room_full', 'room_already_playing', 'not_host', 'not_authorized_to_finish', 'not_your_turn'];
  for (const reason of rejectedReasons) {
    assert.ok(mapBattleRpcError(reason, { roomCode: '8A3K9', maxPlayers: 6 }).length > 0);
  }

  const mockDenied = createMockSupabase({
    rpcHandler: () => ({ data: null, error: { code: '42501', message: 'permission denied for function join_battle_room' } }),
  });
  configureBattleClientDeps({
    getSupabaseClient: () => mockDenied,
    getOnlineMode: () => 'supabase',
    getProfile: () => ({ userId: 'u-2', classCode: '805', nickname: '學生2', heroId: 'basketball-ace' }),
  });
  try {
    await assert.rejects(
      () => joinBattleRoom('8A3K9'),
      err => err?.code === '42501' && /permission denied/.test(err?.message || '')
    );
    assert.equal(mockDenied.tableOps.length, 0);
  } finally {
    configureBattleClientDeps(null);
  }

  const mockRejected = createMockSupabase({
    rpcHandler: fn => {
      if (fn === 'finish_battle_room') return { data: { ok: false, reason: 'not_authorized_to_finish' }, error: null };
      return { data: { ok: false, reason: 'room_full', max_players: 6 }, error: null };
    },
  });
  configureBattleClientDeps({
    getSupabaseClient: () => mockRejected,
    getOnlineMode: () => 'supabase',
    getProfile: () => ({ userId: 'u-2', classCode: '805', nickname: '學生2', heroId: 'basketball-ace' }),
  });
  try {
    await assert.rejects(() => joinBattleRoom('8A3K9'), /已達上限（6／6 人）/);
    await assert.rejects(() => finishBattleRoom('8A3K9'), /尚未達到結束條件或權限不足/);
  } finally {
    configureBattleClientDeps(null);
  }
});

test('local fallback room flow continues working offline with previewBattleRoom', async () => {
  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  let currentUser = { userId: 'local-host', classCode: '801', nickname: '地主同學', heroId: 'basketball-ace' };

  configureBattleClientDeps({
    getSupabaseClient: () => null,
    getOnlineMode: () => 'local',
    getProfile: () => currentUser,
  });

  try {
    const created = await createBattleRoom({ mode: 'realtime', maxPlayers: 12, durationMinutes: 5 });
    const code = created.room.roomCode;
    const preview = await previewBattleRoom(code);
    assert.equal(preview.playerCount, 1);
    assert.equal(preview.isMember, true);

    currentUser = { userId: 'local-guest', classCode: '802', nickname: '夥伴同學', heroId: 'science-maker' };
    const guestPreview = await previewBattleRoom(code);
    assert.equal(guestPreview.isMember, false);

    const joined = await joinBattleRoom(code);
    assert.equal(joined.players.length, 2);

    currentUser = { userId: 'local-host', classCode: '801', nickname: '地主同學', heroId: 'basketball-ace' };
    const started = await startBattleRoom(code);
    assert.equal(started.room.status, 'playing');
    const finished = await finishBattleRoom(code);
    assert.equal(finished.room.status, 'finished');
  } finally {
    configureBattleClientDeps(null);
    globalThis.localStorage = prevStorage;
  }
});
