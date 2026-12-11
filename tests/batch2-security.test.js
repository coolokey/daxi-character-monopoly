import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOMS, ROUTE } from '../src/data.js';
import { CAMPUS_BOOTHS, BOOTH_UPGRADE_COSTS, isOpenBoothPlot } from '../src/booths.js';
import {
  configureOnlineClientDeps,
  signInWithClassPin,
  teacherResetStudentPin,
  checkIsTeacher,
  submitDailyBlitz,
  recordBoardActivity,
  saveCloudGame,
} from '../src/online-client.js';
import {
  configureBattleClientDeps,
  grantBattlePeerCoins,
  syncMyBattlePlayer,
  grantBattleRoomPermit,
  useBattleToolkitProperty,
  applyBattleTurnEvent,
  claimBattleLandmarkShare,
  mapBattleRpcError,
} from '../src/battle-client.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const MIGRATION_PATH = path.join(ROOT, 'supabase', 'migrations', '20261211_batch2_security_hardening.sql');
const EDGE_FN_PATH = path.join(ROOT, 'supabase', 'functions', 'class-pin-auth', 'index.ts');
const CLEANUP_SQL_PATH = path.join(ROOT, 'docs', 'cleanup_test_data.sql');

const MIGRATION_SQL = fs.readFileSync(MIGRATION_PATH, 'utf8');
const EDGE_FN_TS = fs.readFileSync(EDGE_FN_PATH, 'utf8');
const CLEANUP_SQL = fs.readFileSync(CLEANUP_SQL_PATH, 'utf8');

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, val) => store.set(key, String(val)),
    removeItem: key => store.delete(key),
    clear: () => store.clear(),
  };
}

function withFreshStorage(fn) {
  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      configureOnlineClientDeps(null);
      configureBattleClientDeps(null);
      globalThis.localStorage = prevStorage;
    });
}

test('Batch 2 SQL server lookup functions stay in exact 1:1 parity with data.js ROOMS/ROUTE and booths.js', () => {
  assert.equal(ROOMS.length, 95);
  for (const room of ROOMS) {
    const escapedId = room.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const priceRe = new RegExp(`when\\s+'${escapedId}'\\s+then\\s+${room.price}\\b`);
    assert.match(MIGRATION_SQL, priceRe, `Missing or mismatched server price for room ${room.id}`);

    const expectedTile = ROUTE.findIndex(t => t.roomId === room.id);
    assert.ok(expectedTile >= 0, `Room ${room.id} should exist on ROUTE`);
    const tileRe = new RegExp(`when\\s+'${escapedId}'\\s+then\\s+${expectedTile}\\b`);
    assert.match(MIGRATION_SQL, tileRe, `Missing or mismatched server tile index for room ${room.id}`);
  }

  for (const spec of CAMPUS_BOOTHS) {
    const escId = spec.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.match(
      MIGRATION_SQL,
      new RegExp(`when\\s+'${escId}'\\s+then\\s+${spec.price}\\b`),
      `Missing Lv.1 price for booth ${spec.id}`
    );
  }
  assert.match(MIGRATION_SQL, new RegExp(`when\\s+p_target_level\\s*=\\s*2\\s+then\\s+${BOOTH_UPGRADE_COSTS[1]}`));
  assert.match(MIGRATION_SQL, new RegExp(`when\\s+p_target_level\\s*=\\s*3\\s+then\\s+${BOOTH_UPGRADE_COSTS[2]}`));

  const openPlotIndices = ROUTE.filter(t => isOpenBoothPlot(t)).map(t => t.index);
  const openTileBlockMatch = MIGRATION_SQL.match(/function\s+private\.is_open_booth_tile[\s\S]*?p_tile_index\s*=\s*any\(array\[([\d,\s]+)\]/);
  assert.ok(openTileBlockMatch, 'Expected private.is_open_booth_tile allowlist array in migration');
  const sqlIndices = openTileBlockMatch[1]
    .split(',')
    .map(s => Number(s.trim()))
    .filter(n => Number.isInteger(n));
  assert.deepEqual(sqlIndices, openPlotIndices, 'Server open booth plot array must exactly match ROUTE isOpenBoothPlot indices');
});

test('Batch 2 SQL migration follows additive-only safety, search_path isolation, strict revokes, and overload preservation', () => {
  assert.doesNotMatch(MIGRATION_SQL, /\b(drop\s+table|drop\s+function|drop\s+policy|truncate\s+table)\b/i);
  assert.match(MIGRATION_SQL, /revoke\s+insert,\s*update\s+on\s+public\.weekly_stats\s+from\s+public,\s*anon,\s*authenticated/i);
  assert.match(MIGRATION_SQL, /revoke\s+insert,\s*update\s+on\s+public\.daily_blitz_runs\s+from\s+public,\s*anon,\s*authenticated/i);
  assert.match(MIGRATION_SQL, /revoke\s+insert,\s*update\s+on\s+public\.solved_questions\s+from\s+public,\s*anon,\s*authenticated/i);
  assert.match(MIGRATION_SQL, /revoke\s+insert,\s*update\s+on\s+public\.cloud_saves\s+from\s+public,\s*anon,\s*authenticated/i);
  assert.match(
    MIGRATION_SQL,
    /grant\s+update\s*\(\s*hero_id\s*,\s*position\s*,\s*is_ready\s*,\s*last_seen_at\s*\)\s*on\s+public\.battle_players\s+to\s+authenticated/i
  );

  // Security Definer functions must lock search_path
  const secDefBlocks = MIGRATION_SQL.split(/security\s+definer/i).slice(1);
  assert.ok(secDefBlocks.length >= 12);
  for (const snippet of secDefBlocks) {
    assert.match(snippet.slice(0, 120), /set\s+search_path\s*=\s*''/i);
  }

  // PIN auth helpers restricted strictly to service_role
  for (const fnName of ['_pin_auth_precheck', '_pin_auth_record_failure', '_pin_auth_clear', '_pin_find_student_uid', '_pin_record_teacher_reset']) {
    assert.match(MIGRATION_SQL, new RegExp(`revoke\\s+all\\s+on\\s+function\\s+public\\.${fnName}\\b[\\s\\S]*?from\\s+public,\\s*anon,\\s*authenticated`, 'i'));
    assert.match(MIGRATION_SQL, new RegExp(`grant\\s+execute\\s+on\\s+function\\s+public\\.${fnName}\\b[\\s\\S]*?to\\s+service_role`, 'i'));
  }

  // Legacy 4-arg grant_battle_peer_coins & 5-arg claim_battle_property signatures preserved (no overload ambiguity)
  const grantCoinMatches = [...MIGRATION_SQL.matchAll(/create\s+or\s+replace\s+function\s+public\.grant_battle_peer_coins\s*\(/gi)];
  assert.equal(grantCoinMatches.length, 1);
  const claimPropMatches = [...MIGRATION_SQL.matchAll(/create\s+or\s+replace\s+function\s+public\.claim_battle_property\s*\(/gi)];
  assert.equal(claimPropMatches.length, 1);
  assert.match(MIGRATION_SQL, /create\s+or\s+replace\s+function\s+public\.grant_battle_peer_coins_v2\s*\(/i);
  assert.match(MIGRATION_SQL, /create\s+or\s+replace\s+function\s+public\.use_battle_toolkit_property\s*\(/i);

  // claim_battle_booth only enforces position check for new booth purchases, not remote owner upgrades
  const boothFn = MIGRATION_SQL.slice(MIGRATION_SQL.indexOf('create or replace function public.claim_battle_booth'));
  const ifExistingIdx = boothFn.indexOf('if v_existing is not null then');
  const elseIdx = boothFn.indexOf('else', ifExistingIdx);
  const posCheckIdx = boothFn.indexOf('if v_player.position <> p_tile_index');
  assert.ok(posCheckIdx > elseIdx, 'claim_battle_booth must allow owners to upgrade existing booths without standing on plot');
});

test('Edge Function class-pin-auth & standalone cleanup SQL follow security contracts', () => {
  assert.match(EDGE_FN_TS, /c\$\{cls\}s\$\{seatStr\}@daxi-pin\.app/);
  assert.match(EDGE_FN_TS, /daxi-pin-v1:\$\{cls\}:\$\{seatStr\}:\$\{pin\}/);
  assert.match(EDGE_FN_TS, /_pin_auth_precheck/);
  assert.match(EDGE_FN_TS, /_pin_auth_record_failure/);
  assert.match(EDGE_FN_TS, /_pin_auth_clear/);
  assert.match(EDGE_FN_TS, /teacher_reset/);
  assert.match(EDGE_FN_TS, /_pin_record_teacher_reset/);
  assert.match(MIGRATION_SQL, /function\s+private\.is_teacher_user/);

  assert.match(CLEANUP_SQL, /988/);
  assert.match(CLEANUP_SQL, /溪羽驗證/);
  assert.match(CLEANUP_SQL, /溪羽神算/);
  // Step 2 deletion block must remain commented out by default so accidental full-file execution only previews
  assert.match(CLEANUP_SQL, /\/\*[\s\S]*delete\s+from\s+public\.weekly_stats[\s\S]*\*\//i);
});

test('Local class+seat+PIN locks after 5 wrong attempts, hashes PIN without plaintext, and allows teacher reset', async () => {
  await withFreshStorage(async () => {
    const profile = await signInWithClassPin({
      classCode: '803',
      seatNo: 7,
      pin: '2468',
      nickname: '小溪探索者',
    });
    assert.equal(profile.classCode, '803');
    assert.equal(profile.seatNo, 7);

    // Ensure no plaintext pin saved in localStorage
    const rawStore = JSON.parse(globalThis.localStorage.getItem('daxi-online-v1'));
    const storedAcct = rawStore.accounts[profile.userId];
    assert.ok(storedAcct.pinHash);
    assert.equal(storedAcct.pin, undefined);

    // Fail 4 times -> decrements remaining count
    for (let i = 1; i <= 4; i++) {
      await assert.rejects(
        () => signInWithClassPin({ classCode: '803', seatNo: 7, pin: '9999', nickname: '小溪探索者' }),
        err => err.reason === 'wrong_pin' && err.message.includes(`還可嘗試 ${5 - i} 次`)
      );
    }

    // 5th wrong attempt triggers 15-min lockout
    await assert.rejects(
      () => signInWithClassPin({ classCode: '803', seatNo: 7, pin: '9999', nickname: '小溪探索者' }),
      err => err.reason === 'pin_locked'
    );

    // Even correct PIN is rejected while locked
    await assert.rejects(
      () => signInWithClassPin({ classCode: '803', seatNo: 7, pin: '2468', nickname: '小溪探索者' }),
      err => err.reason === 'pin_locked'
    );

    // Non-teacher student cannot reset PIN
    configureOnlineClientDeps({ profile: { userId: 'student-1', isTeacher: false } });
    assert.equal(await checkIsTeacher(), false);
    await assert.rejects(
      () => teacherResetStudentPin({ classCode: '803', seatNo: 7, newPin: '1357' }),
      /教師/
    );

    // Authorized teacher resets PIN and clears lock
    configureOnlineClientDeps({ profile: { userId: 'teacher-1', isTeacher: true } });
    assert.equal(await checkIsTeacher(), true);
    const resetRes = await teacherResetStudentPin({ classCode: '803', seatNo: 7, newPin: '1357' });
    assert.equal(resetRes.ok, true);

    configureOnlineClientDeps(null);
    const reLogged = await signInWithClassPin({
      classCode: '803',
      seatNo: 7,
      pin: '1357',
      nickname: '小溪探索者',
    });
    assert.equal(reLogged.classCode, '803');
  });
});

test('Supabase Edge Function PIN signin parses HTTP 401/429 lock responses and Atomic Blitz / Cloud Save Conflict RPCs', async () => {
  await withFreshStorage(async () => {
    const rpcCalls = [];
    let sessionSet = null;

    const mockSupabase = {
      auth: {
        setSession: async s => { sessionSet = s; },
      },
      functions: {
        invoke: async (name, { body }) => {
          if (name === 'class-pin-auth' && body.pin === '0000') {
            return {
              data: null,
              error: {
                message: 'Edge Function returned non-2xx',
                context: new Response(JSON.stringify({ ok: false, reason: 'pin_locked', message: 'PIN 已鎖定 15 分鐘' }), { status: 429 }),
              },
            };
          }
          if (name === 'class-pin-auth' && body.pin === '2468') {
            return {
              data: {
                ok: true,
                user: { id: 'uid-803-07', email: 'c803s07@daxi-pin.app' },
                session: { access_token: 'tok-a', refresh_token: 'tok-r', user: { id: 'uid-803-07' } },
              },
              error: null,
            };
          }
          return { data: null, error: new Error('unexpected') };
        },
      },
      rpc: async (fnName, params) => {
        rpcCalls.push({ fnName, params });
        if (fnName === 'ensure_student_profile_atomic') {
          return {
            data: {
              ok: true,
              auth_mode: 'class-pin',
              profile: {
                user_id: 'uid-803-07',
                class_code: '803',
                nickname: '溪羽同伴',
                hero_id: 'basketball-ace',
                streak_days: 2,
                last_blitz_date: null,
                freeze_used_week: null,
                gacha_coins: 60,
                unlocked_landmarks: [],
              },
            },
            error: null,
          };
        }
        if (fnName === 'submit_daily_blitz_atomic') {
          return {
            data: {
              ok: true,
              date_key: '2026-12-11',
              week_key: '2026-W50',
              coins_awarded: 75,
              points_awarded: 120,
              first_try_count: 3,
              streak_days: 3,
              used_freeze: false,
            },
            error: null,
          };
        }
        if (fnName === 'record_board_activity_atomic') {
          return { data: { ok: true, granted: 30, dailyBoardPoints: 30, dailyBoardDate: '2026-12-11', capped: false }, error: null };
        }
        if (fnName === 'save_cloud_game_if_latest') {
          if (params.p_expected_updated_at === '2026-12-11T01:00:00Z') {
            return {
              data: {
                ok: false,
                conflict: true,
                server_updated_at: '2026-12-11T02:00:00Z',
                server_payload: { version: 4, turn: 9 },
              },
              error: null,
            };
          }
          return { data: { ok: true, conflict: false, updated_at: '2026-12-11T02:05:00Z' }, error: null };
        }
        return { data: null, error: null };
      },
    };

    configureOnlineClientDeps({ supabase: mockSupabase, profile: null });

    await assert.rejects(
      () => signInWithClassPin({ classCode: '803', seatNo: 7, pin: '0000', nickname: '溪羽同伴' }),
      err => err.reason === 'pin_locked' && err.message.includes('15 分鐘')
    );

    const prof = await signInWithClassPin({ classCode: '803', seatNo: 7, pin: '2468', nickname: '溪羽同伴' });
    assert.equal(sessionSet.access_token, 'tok-a');
    assert.equal(prof.nickname, '溪羽同伴');

    const blitzRes = await submitDailyBlitz({ questionIds: ['q1', 'q2', 'q3'], firstTryCount: 3, elapsedMs: 12000 });
    assert.equal(blitzRes.pointsAwarded, 120);
    assert.equal(blitzRes.coinsAwarded, 75);
    assert.equal(blitzRes.streakDays, 3);

    const actRes = await recordBoardActivity({ pointsDelta: 30, solvedQuestionId: 'q1' });
    assert.equal(actRes.granted, 30);

    const conflictRes = await saveCloudGame({ version: 4, turn: 5 }, { expectedUpdatedAt: '2026-12-11T01:00:00Z' });
    assert.equal(conflictRes.ok, false);
    assert.equal(conflictRes.conflict, true);
    assert.equal(conflictRes.serverPayload.turn, 9);

    const forcedRes = await saveCloudGame({ version: 4, turn: 5 }, { expectedUpdatedAt: '2026-12-11T01:00:00Z', force: true });
    assert.equal(forcedRes.ok, true);
    assert.equal(forcedRes.conflict, false);
    assert.equal(rpcCalls.at(-1).params.p_expected_updated_at, null);
  });
});

test('Battle peer coins deduct sender, enforce cooldown/cap/idempotency locally and route RPCs cleanly in Supabase mode', async () => {
  await withFreshStorage(async () => {
    const roomsMap = {
      AB123: {
        room: { room_code: 'AB123', status: 'playing', properties: {} },
        players: [
          { user_id: 'u-alice', seat_index: 0, coins: 650, sent_coins: 0, received_coins: 0 },
          { user_id: 'u-bob', seat_index: 1, coins: 600, sent_coins: 0, received_coins: 0 },
        ],
      },
    };
    globalThis.localStorage.setItem('daxi-battle-rooms-v1', JSON.stringify(roomsMap));
    configureBattleClientDeps({
      getSupabaseClient: () => null,
      getOnlineMode: () => 'local',
      getProfile: () => ({ userId: 'u-alice' }),
    });

    const tx1 = await grantBattlePeerCoins('AB123', 'u-bob', 50, 'rent', { idempotencyKey: 'tx-key-1' });
    assert.equal(tx1.ok, true);
    assert.equal(tx1.sender_coins, 600);
    assert.equal(tx1.coins, 650);

    // Duplicate idempotencyKey returns cached success without double deducting
    const dup = await grantBattlePeerCoins('AB123', 'u-bob', 50, 'rent', { idempotencyKey: 'tx-key-1' });
    assert.equal(dup.ok, true);
    assert.equal(dup.deduplicated, true);
    assert.equal(dup.sender_coins, 600);

    // Immediate different key hits 2s cooldown
    const cd = await grantBattlePeerCoins('AB123', 'u-bob', 20, 'rent', { idempotencyKey: 'tx-key-2' });
    assert.equal(cd.ok, false);
    assert.equal(cd.reason, 'transfer_cooldown');

    // Simulate approaching per-match 600 cap & cooldown elapsed
    const stored = JSON.parse(globalThis.localStorage.getItem('daxi-battle-rooms-v1'));
    stored.AB123.players[0].sent_coins = 580;
    stored.AB123.players[0].last_peer_transfer_ms = Date.now() - 5000;
    globalThis.localStorage.setItem('daxi-battle-rooms-v1', JSON.stringify(stored));

    const capHit = await grantBattlePeerCoins('AB123', 'u-bob', 30, 'rent', { idempotencyKey: 'tx-key-3' });
    assert.equal(capHit.ok, false);
    assert.equal(capHit.reason, 'transfer_limit_reached');

    // Verify Supabase RPC routing & syncMyBattlePlayer 42501 fallback
    const calls = [];
    const sbUpdates = [];
    const sbMock = {
      rpc: async (name, params) => {
        calls.push({ name, params });
        return { data: { ok: true, coins: 700 }, error: null };
      },
      from: table => ({
        update: patch => {
          sbUpdates.push({ table, patch });
          return {
            eq: () => ({
              eq: async () => ('coins' in patch
                ? { error: { code: '42501', message: 'permission denied for column coins' } }
                : { error: null }),
            }),
          };
        },
      }),
    };
    configureBattleClientDeps({
      getSupabaseClient: () => sbMock,
      getOnlineMode: () => 'supabase',
      getProfile: () => ({ userId: 'u-alice' }),
    });

    await grantBattlePeerCoins('AB123', 'u-bob', 40, 'rent');
    assert.equal(calls[0].name, 'grant_battle_peer_coins');
    assert.deepEqual(Object.keys(calls[0].params), ['p_room_code', 'p_target_user_id', 'p_amount', 'p_reason']);

    await grantBattlePeerCoins('AB123', 'u-bob', 40, 'rent', { idempotencyKey: 'uuid-9' });
    assert.equal(calls[1].name, 'grant_battle_peer_coins_v2');
    assert.equal(calls[1].params.p_idempotency_key, 'uuid-9');

    await grantBattleRoomPermit('AB123', 'c101', 'q-room-1');
    assert.equal(calls[2].name, 'grant_battle_room_permit');
    await useBattleToolkitProperty('AB123', 'c101', 'warm');
    assert.equal(calls[3].name, 'use_battle_toolkit_property');
    await applyBattleTurnEvent('AB123', 'roll_supply', { position: 3 });
    assert.equal(calls[4].name, 'apply_battle_turn_event');
    await claimBattleLandmarkShare('AB123', 12, 'wishing-well', 'u-bob');
    assert.equal(calls[5].name, 'claim_battle_landmark_share');

    await syncMyBattlePlayer('AB123', { position: 9, coins: 99999, score: 99999 });
    assert.equal(sbUpdates.length, 2);
    assert.deepEqual(Object.keys(sbUpdates[1].patch), ['position', 'last_seen_at']);

    // Friendly error mapping assertions
    assert.match(mapBattleRpcError('permit_required'), /答對/);
    assert.match(mapBattleRpcError('not_on_room_tile'), /停在這間教室/);
    assert.match(mapBattleRpcError('transfer_limit_reached'), /600/);
  });
});
