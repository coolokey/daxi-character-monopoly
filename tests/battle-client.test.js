import test from 'node:test';
import assert from 'node:assert/strict';
import { BATTLE_SPAWNS, ROUTE } from '../src/data.js';
import * as battleClient from '../src/battle-client.js';
import {
  DUEL_GAME_IDS,
  getBattleDuelCandidateTiles,
  normalizeBattleDuelTiles,
  pickBattleDuelTiles,
} from '../src/minigames/booth-tiles.js';

const {
  normalizeBattleRoomRow,
  normalizeBattlePlayerRow,
  configureBattleClientDeps,
  isMissingRpcError,
  mapBattleRpcError,
  previewBattleRoom,
  createBattleRoom,
  joinBattleRoom,
  startBattleRoom,
  finishBattleRoom,
  configureBattleDuelTiles,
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

test('normalizeBattleDuelTiles and pickBattleDuelTiles validate and space 3 distinct outdoor tiles', () => {
  const candidates = getBattleDuelCandidateTiles();
  assert.ok(candidates.length >= 20);
  for (const idx of candidates) {
    const tile = ROUTE[idx];
    assert.ok(idx > 0 && idx < ROUTE.length);
    assert.ok(tile.type === 'coin' || tile.type === 'quest');
    assert.equal(Boolean(tile.junction), false);
    assert.equal(Boolean(tile.roomId), false);
  }

  const excludedIdx = candidates[0];
  const filteredCandidates = getBattleDuelCandidateTiles([excludedIdx]);
  assert.equal(filteredCandidates.includes(excludedIdx), false);
  assert.equal(filteredCandidates.length, candidates.length - 1);

  const junctionTile = ROUTE.find(t => t.junction && t.index > 0);
  const roomTile = ROUTE.find(t => t.roomId && t.index > 0);
  assert.ok(junctionTile && roomTile);

  const valid = { duel: candidates[0], tug: candidates[10], tank: candidates[20] };
  assert.deepEqual(normalizeBattleDuelTiles(valid), valid);
  assert.equal(normalizeBattleDuelTiles(null), null);
  assert.equal(normalizeBattleDuelTiles([]), null);
  assert.equal(normalizeBattleDuelTiles({ duel: candidates[0], tug: candidates[10] }), null);
  assert.equal(normalizeBattleDuelTiles({ duel: candidates[0], tug: candidates[0], tank: candidates[20] }), null);
  assert.equal(normalizeBattleDuelTiles({ duel: 0, tug: candidates[10], tank: candidates[20] }), null);
  assert.equal(normalizeBattleDuelTiles({ duel: ROUTE.length, tug: candidates[10], tank: candidates[20] }), null);
  assert.equal(normalizeBattleDuelTiles({ duel: 1.5, tug: candidates[10], tank: candidates[20] }), null);
  assert.equal(normalizeBattleDuelTiles({ duel: String(candidates[0]), tug: candidates[10], tank: candidates[20] }), null);
  assert.equal(normalizeBattleDuelTiles({ duel: junctionTile.index, tug: candidates[10], tank: candidates[20] }), null);
  assert.equal(normalizeBattleDuelTiles({ duel: roomTile.index, tug: candidates[10], tank: candidates[20] }), null);

  for (const rng of [() => 0, () => 0.5, () => 0.999]) {
    const picked = pickBattleDuelTiles([], rng);
    assert.deepEqual(Object.keys(picked).sort(), [...DUEL_GAME_IDS].sort());
    assert.deepEqual(normalizeBattleDuelTiles(picked), picked);
    const values = Object.values(picked).sort((a, b) => a - b);
    assert.equal(new Set(values).size, 3);
    const seg1Boundary = candidates[Math.floor(candidates.length / 3)];
    const seg2Boundary = candidates[Math.floor((2 * candidates.length) / 3)];
    assert.ok(values[0] < seg1Boundary);
    assert.ok(values[1] >= seg1Boundary && values[1] < seg2Boundary);
    assert.ok(values[2] >= seg2Boundary);
  }

  // Passing a short exclude array filters out that tile; passing custom candidates picks only from them
  const customPool = candidates.slice(0, 12);
  const pickedCustom = pickBattleDuelTiles(customPool, () => 0.25);
  assert.ok(Object.values(pickedCustom).every(idx => customPool.includes(idx)));
  assert.equal(new Set(Object.values(pickedCustom)).size, 3);

  const singleExclude = [candidates[0]];
  for (let i = 0; i < 10; i++) {
    const pickedExcl = pickBattleDuelTiles(singleExclude, () => 0);
    assert.equal(Object.values(pickedExcl).includes(candidates[0]), false);
  }
});

test('normalizeBattleRoomRow normalizes duel_tiles and configureBattleDuelTiles routes RPC and local modes', async () => {
  const candidates = getBattleDuelCandidateTiles();
  const sampleTiles = { duel: candidates[1], tug: candidates[20], tank: candidates[40] };

  const normalizedValid = normalizeBattleRoomRow({
    room_code: '8A3K9',
    host_user_id: 'u-host',
    mode: 'realtime',
    status: 'lobby',
    duel_tiles: sampleTiles,
  });
  assert.deepEqual(normalizedValid.duelTiles, sampleTiles);

  const normalizedInvalid = normalizeBattleRoomRow({
    room_code: '8A3K9',
    host_user_id: 'u-host',
    mode: 'realtime',
    status: 'lobby',
    duel_tiles: { duel: 0, tug: candidates[20], tank: candidates[40] },
  });
  assert.equal(normalizedInvalid.duelTiles, null);

  // Supabase RPC mode
  const mockSb = createMockSupabase({
    rpcHandler: (fn, params) => {
      if (fn === 'configure_battle_duel_tiles') {
        assert.equal(params.p_room_code, '8A3K9');
        assert.deepEqual(params.p_candidates, candidates);
        return { data: { ok: true, duel_tiles: sampleTiles }, error: null };
      }
      return { data: { ok: false, reason: 'unexpected' }, error: null };
    },
  });
  configureBattleClientDeps({
    getSupabaseClient: () => mockSb,
    getOnlineMode: () => 'supabase',
    getProfile: () => ({ userId: 'u-host', classCode: '803', nickname: '房主', heroId: 'basketball-ace' }),
  });
  try {
    const res = await configureBattleDuelTiles('8a3k9', candidates);
    assert.deepEqual(res, { ok: true, duel_tiles: sampleTiles });
    assert.deepEqual(mockSb.rpcCalls.map(c => c.fn), ['configure_battle_duel_tiles']);
  } finally {
    configureBattleClientDeps(null);
  }

  // Supabase RPC rejection surfaces localized error
  const mockDenied = createMockSupabase({
    rpcHandler: () => ({ data: { ok: false, reason: 'not_host' }, error: null }),
  });
  configureBattleClientDeps({
    getSupabaseClient: () => mockDenied,
    getOnlineMode: () => 'supabase',
    getProfile: () => ({ userId: 'u-guest', classCode: '803', nickname: '學生', heroId: 'basketball-ace' }),
  });
  try {
    await assert.rejects(() => configureBattleDuelTiles('8a3k9', candidates), /只有房主/);
  } finally {
    configureBattleClientDeps(null);
  }

  // Local fallback mode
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
    assert.equal(created.room.duelTiles, null);

    currentUser = { userId: 'local-guest', classCode: '802', nickname: '夥伴同學', heroId: 'science-maker' };
    await assert.rejects(() => configureBattleDuelTiles(created.room.roomCode, candidates), /只有房主/);

    currentUser = { userId: 'local-host', classCode: '801', nickname: '地主同學', heroId: 'basketball-ace' };
    const first = await configureBattleDuelTiles(created.room.roomCode, candidates);
    assert.equal(first.ok, true);
    assert.deepEqual(normalizeBattleDuelTiles(first.duel_tiles), first.duel_tiles);

    // Idempotent on repeat call
    const second = await configureBattleDuelTiles(created.room.roomCode, candidates);
    assert.deepEqual(second, first);

    const fetched = await battleClient.getBattleRoomState(created.room.roomCode);
    assert.deepEqual(fetched.room.duelTiles, first.duel_tiles);
  } finally {
    configureBattleClientDeps(null);
    globalThis.localStorage = prevStorage;
  }
});

test('host and joining players always receive distinct campus spawns aligned with the room seed offset', async () => {
  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  let currentUser = { userId: 'host-u', classCode: '801', nickname: '房主', heroId: 'basketball-ace' };
  configureBattleClientDeps({
    getSupabaseClient: () => null,
    getOnlineMode: () => 'local',
    getProfile: () => currentUser,
  });
  try {
    const created = await createBattleRoom({ mode: 'realtime', maxPlayers: 12, durationMinutes: 10 });
    const code = created.room.roomCode;
    const expectedOffset = code.charCodeAt(0) % BATTLE_SPAWNS.length;
    assert.equal(created.players[0].spawnId, BATTLE_SPAWNS[expectedOffset].id);

    for (let seat = 1; seat < 6; seat++) {
      currentUser = { userId: `guest-${seat}`, classCode: '802', nickname: `玩家${seat}`, heroId: 'track-sprinter' };
      const joined = await battleClient.joinBattleRoom(code, { heroId: 'track-sprinter' });
      assert.equal(joined.players.length, seat + 1);
      const uniqueSpawns = new Set(joined.players.map(p => p.spawnId));
      assert.equal(uniqueSpawns.size, seat + 1, `expected ${seat + 1} unique spawns in room ${code}`);
    }
  } finally {
    configureBattleClientDeps(null);
    globalThis.localStorage = prevStorage;
  }
});

test('grantBattlePeerCoins and recordBattleQuestion normalize and route through Supabase RPC and local fallback', async () => {
  const normRoom = normalizeBattleRoomRow({
    room_code: 'SYNC1',
    host_user_id: 'u-1',
    recent_questions: ['q-1', 'q-2', '', null, 'q-3'],
  });
  assert.deepEqual(normRoom.recentQuestions, ['q-1', 'q-2', 'q-3']);

  const normPlayer = normalizeBattlePlayerRow({
    user_id: 'u-2',
    nickname: '地主',
    coins: 180,
    received_coins: 35,
  });
  assert.equal(normPlayer.receivedCoins, 35);

  const mockSb = createMockSupabase({
    rpcHandler: (fn, args) => {
      if (fn === 'grant_battle_peer_coins') {
        return { data: { ok: true, amount: args.p_amount, received_coins: 35 }, error: null };
      }
      if (fn === 'record_battle_question') {
        return { data: { ok: true, recent_questions: [args.p_question_id] }, error: null };
      }
      return { data: { ok: true }, error: null };
    },
  });
  configureBattleClientDeps({
    getSupabaseClient: () => mockSb,
    getOnlineMode: () => 'supabase',
    getProfile: () => ({ userId: 'u-1', classCode: '801', nickname: '訪客', heroId: 'basketball-ace' }),
  });
  try {
    const granted = await battleClient.grantBattlePeerCoins('sync1', 'u-2', 20, 'rent');
    assert.equal(granted.ok, true);
    assert.equal(granted.received_coins, 35);
    const recorded = await battleClient.recordBattleQuestion('sync1', 'zone-admin-1');
    assert.equal(recorded.ok, true);
    assert.deepEqual(mockSb.rpcCalls.map(c => c.fn), ['grant_battle_peer_coins', 'record_battle_question']);
    assert.deepEqual(mockSb.rpcCalls[0].params, {
      p_room_code: 'SYNC1',
      p_target_user_id: 'u-2',
      p_amount: 20,
      p_reason: 'rent',
    });
    assert.deepEqual(mockSb.rpcCalls[1].params, {
      p_room_code: 'SYNC1',
      p_question_id: 'zone-admin-1',
    });
  } finally {
    configureBattleClientDeps(null);
  }

  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  let currentUser = { userId: 'u-host', classCode: '801', nickname: '地主', heroId: 'basketball-ace' };
  configureBattleClientDeps({
    getSupabaseClient: () => null,
    getOnlineMode: () => 'local',
    getProfile: () => currentUser,
  });
  try {
    const created = await createBattleRoom({ mode: 'realtime', maxPlayers: 6, durationMinutes: 5 });
    const code = created.room.roomCode;
    currentUser = { userId: 'u-guest', classCode: '802', nickname: '訪客', heroId: 'code-maker' };
    await battleClient.joinBattleRoom(code, { heroId: 'code-maker' });
    currentUser = { userId: 'u-host', classCode: '801', nickname: '地主', heroId: 'basketball-ace' };
    await startBattleRoom(code);

    currentUser = { userId: 'u-guest', classCode: '802', nickname: '訪客', heroId: 'code-maker' };
    const peerRes = await battleClient.grantBattlePeerCoins(code, 'u-host', 25, 'rent');
    assert.equal(peerRes.ok, true);
    assert.equal(peerRes.received_coins, 25);

    for (let i = 1; i <= 25; i++) {
      await battleClient.recordBattleQuestion(code, `q-${i}`);
    }
    const state = await battleClient.getBattleRoomState(code);
    const host = state.players.find(p => p.userId === 'u-host');
    assert.equal(host.receivedCoins, 25);
    assert.equal(host.coins, 625);
    assert.equal(state.room.recentQuestions.length, 20);
    assert.equal(state.room.recentQuestions[0], 'q-6');
    assert.equal(state.room.recentQuestions.at(-1), 'q-25');
  } finally {
    configureBattleClientDeps(null);
    globalThis.localStorage = prevStorage;
  }
});

test('joinBattleRoom reports alreadyJoined cleanly and rejects when member list omits joining user', async () => {
  let includeJoiner = true;
  let memberPreview = false;
  const mockSb = {
    rpc: async (fn, params) => {
      if (fn === 'preview_battle_room') {
        return {
          data: {
            room_code: params.p_room_code,
            mode: 'realtime',
            status: 'lobby',
            max_players: 12,
            player_count: 1,
            duration_minutes: 10,
            max_turns: 15,
            is_member: memberPreview,
          },
          error: null,
        };
      }
      if (fn === 'join_battle_room') {
        return { data: { ok: true, already_joined: memberPreview, seat_index: memberPreview ? 0 : 1 }, error: null };
      }
      return { data: null, error: null };
    },
    from: table => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        order: () => {
          if (table === 'battle_players') {
            const rows = [
              { room_code: 'SYNC2', user_id: 'u-host', class_code: '801', nickname: '房主', hero_id: 'basketball-ace', seat_index: 0, spawn_id: 'admin', position: 0, coins: 600, stars: 0, laps: 0, helper_count: 0, unlocked_landmarks: [], is_host: true },
            ];
            if (includeJoiner && !memberPreview) {
              rows.push({ room_code: 'SYNC2', user_id: 'u-joiner', class_code: '802', nickname: '加入者', hero_id: 'code-maker', seat_index: 1, spawn_id: 'art', position: 50, coins: 600, stars: 0, laps: 0, helper_count: 0, unlocked_landmarks: [], is_host: false });
            }
            return Promise.resolve({ data: rows, error: null });
          }
          return Promise.resolve({ data: [], error: null });
        },
        maybeSingle: () => Promise.resolve({
          data: {
            room_code: 'SYNC2',
            host_user_id: 'u-host',
            mode: 'realtime',
            status: 'lobby',
            max_players: 12,
            max_turns: 15,
            duration_minutes: 10,
            current_turn_index: 0,
            turn_number: 1,
            properties: {},
            booths: {},
            recent_questions: [],
            minigame_ids: ['duel', 'tug', 'tank'],
          },
          error: null,
        }),
      };
      return chain;
    },
  };

  let activeUser = { userId: 'u-joiner', classCode: '802', nickname: '加入者', heroId: 'code-maker' };
  configureBattleClientDeps({
    getSupabaseClient: () => mockSb,
    getOnlineMode: () => 'supabase',
    getProfile: () => activeUser,
  });

  try {
    const okState = await joinBattleRoom('sync2', { heroId: 'code-maker' });
    assert.equal(okState.alreadyJoined, false);
    assert.equal(okState.joinedSeat, 1);
    assert.equal(okState.players.length, 2);

    memberPreview = true;
    activeUser = { userId: 'u-host', classCode: '801', nickname: '房主', heroId: 'basketball-ace' };
    const reJoined = await joinBattleRoom('sync2', { heroId: 'basketball-ace' });
    assert.equal(reJoined.alreadyJoined, true);
    assert.equal(reJoined.joinedSeat, 0);

    memberPreview = false;
    includeJoiner = false;
    activeUser = { userId: 'u-joiner', classCode: '802', nickname: '加入者', heroId: 'code-maker' };
    await assert.rejects(() => joinBattleRoom('sync2'), /成員名單未包含你的帳號/);
  } finally {
    configureBattleClientDeps(null);
  }
});
