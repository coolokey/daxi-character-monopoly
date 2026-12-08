import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { ROOMS, DECORATIONS, BATTLE_SPAWNS, pickBattleSpawn } from '../src/data.js';
import { LANDMARKS } from '../src/landmarks.js';
import { HEROES } from '../src/characters.js';

const MIGRATION_PATH = new URL('../supabase/migrations/20261201_harden_battle_rls_and_rpc.sql', import.meta.url);
const RACE_MIGRATION_PATH = new URL('../supabase/migrations/20261202_battle_race.sql', import.meta.url);
const DUEL_TILES_MIGRATION_PATH = new URL('../supabase/migrations/20261207_duel_random_tiles_and_route.sql', import.meta.url);
const SYNC_INTEGRITY_MIGRATION_PATH = new URL('../supabase/migrations/20261208_battle_sync_integrity.sql', import.meta.url);

function stripSqlComments(sql) {
  return sql.replace(/--.*$/gm, '');
}

function extractSqlStringList(sql, fnName) {
  const re = new RegExp(`create or replace function ${fnName}\\(\\)\\s+returns\\s+text\\[\\][\\s\\S]*?as\\s+\\$\\$([\\s\\S]*?)\\$\\$;`, 'i');
  const match = sql.match(re);
  assert.ok(match, `Missing function ${fnName}`);
  const items = [];
  for (const m of match[1].matchAll(/'([^']+)'/g)) {
    items.push(m[1]);
  }
  return items;
}

test('hardening migration removes permissive RLS policies and locks down grants', async () => {
  const sql = stripSqlComments(await fs.readFile(MIGRATION_PATH, 'utf8'));

  assert.equal(/using\s*\(\s*true\s*\)/i.test(sql), false, 'Must not contain any using (true) RLS policy');

  for (const legacyPolicy of [
    'battle_rooms_select_authenticated',
    'battle_rooms_insert_host',
    'battle_rooms_update_member_or_host',
    'battle_rooms_delete_host',
    'battle_players_select_authenticated',
    'battle_players_insert_self',
    'battle_players_update_self',
    'battle_players_delete_self',
  ]) {
    assert.match(sql, new RegExp(`drop policy if exists "${legacyPolicy}"`, 'i'));
  }

  assert.match(sql, /revoke all on public\.battle_rooms from public, anon, authenticated;/i);
  assert.match(sql, /revoke all on public\.battle_players from public, anon, authenticated;/i);
  assert.match(sql, /grant select, delete on public\.battle_rooms to authenticated;/i);
  assert.match(sql, /grant select, delete on public\.battle_players to authenticated;/i);

  const colUpdateMatch = sql.match(/grant update\s*\(([\s\S]*?)\)\s*on public\.battle_players to authenticated;/i);
  assert.ok(colUpdateMatch, 'battle_players must use explicit column-level UPDATE grant');
  const updatableCols = colUpdateMatch[1]
    .split(',')
    .map(c => c.trim())
    .filter(Boolean);

  for (const protectedCol of [
    'room_code',
    'user_id',
    'seat_index',
    'class_code',
    'nickname',
    'spawn_id',
    'spawn_tile',
    'joined_at',
  ]) {
    assert.equal(updatableCols.includes(protectedCol), false, `${protectedCol} must not be client-updatable`);
  }
});

test('private helpers and public RPCs follow Supabase security definer and auth checks', async () => {
  const sql = await fs.readFile(MIGRATION_PATH, 'utf8');

  assert.match(sql, /create schema if not exists private;/i);
  assert.match(sql, /create or replace function private\.is_battle_room_member[\s\S]*?security definer[\s\S]*?set search_path = ''/i);
  assert.match(sql, /create or replace function private\.is_battle_room_host[\s\S]*?security definer[\s\S]*?set search_path = ''/i);
  assert.match(sql, /create trigger trg_guard_battle_player_update[\s\S]*?before update on public\.battle_players/i);

  for (const rpc of [
    'public.create_battle_room',
    'public.preview_battle_room',
    'public.join_battle_room',
    'public.start_battle_room',
    'public.finish_battle_room',
    'public.claim_battle_property',
    'public.advance_battle_turn',
  ]) {
    const escaped = rpc.replace('.', '\\.');
    assert.match(
      sql,
      new RegExp(`create or replace function ${escaped}\\b[\\s\\S]*?security definer[\\s\\S]*?set search_path = ''[\\s\\S]*?auth\\.uid\\(\\)`, 'i'),
      `${rpc} must be security definer with empty search_path and explicit auth.uid() check`
    );
    assert.match(sql, new RegExp(`revoke all on function ${escaped}\\([^)]*\\) from public, anon;`, 'i'));
    assert.match(sql, new RegExp(`grant execute on function ${escaped}\\([^)]*\\) to authenticated;`, 'i'));
  }

  assert.match(sql, /advance_battle_turn[\s\S]*?v_caller_seat <> v_active_seat[\s\S]*?turn_deadline/i);
  assert.match(sql, /advance_battle_turn[\s\S]*?v_next_index := \(\(v_room\.current_turn_index \+ 1\) % v_count\)::smallint/i);
  assert.match(sql, /claim_battle_property[\s\S]*?valid_battle_room_ids\(\)[\s\S]*?v_room\.mode = 'turn'[\s\S]*?v_seat <> v_active_seat/i);
});

test('SQL allowlists and distributed spawns match src/data.js and src/characters.js', async () => {
  const sql = await fs.readFile(MIGRATION_PATH, 'utf8');

  assert.deepEqual(extractSqlStringList(sql, 'private\\.valid_battle_hero_ids'), HEROES.map(h => h.id));
  assert.deepEqual(extractSqlStringList(sql, 'private\\.valid_battle_decor_styles'), DECORATIONS.map(d => d.id));
  assert.deepEqual(extractSqlStringList(sql, 'private\\.valid_battle_landmarks'), LANDMARKS.map(l => l.id));
  assert.deepEqual(extractSqlStringList(sql, 'private\\.valid_battle_room_ids'), ROOMS.map(r => r.id));

  assert.match(sql, /v_ids text\[\] := array\['admin', 'art-multi', 'new7', 'basketball', 'health', 'track'\];/);
  assert.match(sql, /v_tiles integer\[\] := array\[0, 190, 258, 292, 313, 349\];/);
  assert.deepEqual(BATTLE_SPAWNS.map(s => [s.id, s.tileIndex]), [
    ['admin', 0],
    ['art-multi', 190],
    ['new7', 258],
    ['basketball', 292],
    ['health', 313],
    ['track', 349],
  ]);

  for (let offset = 0; offset < 6; offset++) {
    for (let seat = 0; seat < 30; seat++) {
      const idx = (seat + offset) % 6;
      const expectedTile = [0, 190, 258, 292, 313, 349][idx] + Math.floor(seat / 6);
      assert.equal(pickBattleSpawn(seat, offset).tileIndex, expectedTile);
    }
  }
});

test('battle race migration enables RLS, avoids DROP triggers, and hardens race RPCs', async () => {
  const sql = stripSqlComments(await fs.readFile(RACE_MIGRATION_PATH, 'utf8'));

  assert.equal(/\bdrop\s+(?:trigger|policy|table|function)\b/i.test(sql), false, 'Should avoid destructive DROP statements');
  assert.match(sql, /create or replace trigger trg_guard_active_battle_race before update on public\.battle_rooms/i);
  assert.match(sql, /alter table public\.battle_race_host_history enable row level security;/i);
  assert.match(sql, /alter table public\.battle_race_questions enable row level security;/i);
  assert.match(sql, /revoke all on public\.battle_race_host_history from public, anon, authenticated;/i);
  assert.match(sql, /revoke all on public\.battle_race_questions from public, anon, authenticated;/i);
  assert.match(sql, /coalesce\(v_room\.race_state->>'status', ''\) <> 'ready'/i);
  assert.match(sql, /coalesce\(v_state->>'status', ''\) <> 'running'/i);

  for (const rpc of [
    'public.configure_battle_race',
    'public.start_battle_race',
    'public.get_battle_race_question',
    'public.answer_battle_race',
  ]) {
    const escaped = rpc.replace('.', '\\.');
    const fnMatch = sql.match(new RegExp(`create or replace function ${escaped}\\b([\\s\\S]*?)\\$\\$;`, 'i'));
    assert.ok(fnMatch, `Missing function ${rpc}`);
    const body = fnMatch[0];
    assert.match(body, /security definer set search_path = ''/i, `${rpc} must lock search_path`);
    assert.match(body, /regexp_replace/i, `${rpc} must normalize room code`);
    assert.match(body, /auth\.uid\(\)/i, `${rpc} must check auth.uid()`);
    assert.match(sql, new RegExp(`revoke all on function ${escaped}\\([^)]*\\) from public,\\s*anon;`, 'i'));
    assert.match(sql, new RegExp(`grant execute on function ${escaped}\\([^)]*\\) to authenticated;`, 'i'));
  }
});

test('duel random tiles migration validates duel_tiles, hardens RPCs, widens route bounds, and preserves legacy fallback', async () => {
  const sql = stripSqlComments(await fs.readFile(DUEL_TILES_MIGRATION_PATH, 'utf8'));

  assert.match(sql, /alter table public\.battle_rooms add column if not exists duel_tiles jsonb;/i);
  assert.match(sql, /add constraint battle_rooms_duel_tiles_valid check/i);
  assert.match(sql, /\(duel_tiles - 'duel' - 'tug' - 'tank'\) = '\{\}'::jsonb/i);
  assert.match(sql, /battle_race_host_history_last_tile_check check \(last_tile between 0 and 600\)/i);
  assert.match(sql, /guard_battle_player_update[\s\S]*?new\.position < 0 or new\.position > 600/i);
  assert.match(sql, /revoke all on function private\.guard_battle_player_update\(\) from public,\s*anon,\s*authenticated;/i);

  for (const rpc of [
    'public.configure_battle_duel_tiles',
    'public.configure_battle_race',
    'public.duel_create_formal',
    'public.duel_create_formal_mode',
  ]) {
    const escaped = rpc.replace('.', '\\.');
    const fnMatch = sql.match(new RegExp(`create or replace function ${escaped}\\b([\\s\\S]*?)\\$\\$;`, 'i'));
    assert.ok(fnMatch, `Missing function ${rpc}`);
    const body = fnMatch[0];
    assert.match(body, /security definer[\s\S]*?set search_path = ''/i, `${rpc} must lock search_path`);
    assert.match(body, /regexp_replace/i, `${rpc} must normalize room code`);
    assert.match(body, /auth\.uid\(\)/i, `${rpc} must check auth.uid()`);
    assert.match(sql, new RegExp(`revoke all on function ${escaped}\\([^)]*\\) from public,\\s*anon;`, 'i'));
    assert.match(sql, new RegExp(`grant execute on function ${escaped}\\([^)]*\\) to authenticated;`, 'i'));
  }

  const cfgDuelMatch = sql.match(/create or replace function public\.configure_battle_duel_tiles\b([\s\S]*?)\$\$;/i);
  assert.match(cfgDuelMatch[0], /v_room\.host_user_id <> v_uid/i);
  assert.match(cfgDuelMatch[0], /v_room\.mode <> 'realtime' or v_room\.status <> 'lobby'/i);
  assert.match(cfgDuelMatch[0], /if v_room\.duel_tiles is not null then/i);
  assert.match(cfgDuelMatch[0], /< 12/);
  assert.match(cfgDuelMatch[0], /c < 1 or c > 500/);
  assert.match(cfgDuelMatch[0], /v_room\.race_state->>'tile'/i);

  const cfgRaceMatch = sql.match(/create or replace function public\.configure_battle_race\b([\s\S]*?)\$\$;/i);
  assert.match(cfgRaceMatch[0], /candidate < 0 or candidate > 600/i);
  assert.match(cfgRaceMatch[0], /v_room\.duel_tiles/i);

  const formalMatch = sql.match(/create or replace function public\.duel_create_formal\b([\s\S]*?)\$\$;/i);
  for (const reason of ['login_required', 'room_unavailable', 'not_on_duel_tile', 'invalid_target', 'duel_busy', 'tile_already_played']) {
    assert.match(formalMatch[0], new RegExp(`'${reason}'`));
  }
  assert.match(formalMatch[0], /31,47,89,123,151,165,183,225,252,277,323,347,360,390/);

  const formalModeMatch = sql.match(/create or replace function public\.duel_create_formal_mode\b([\s\S]*?)\$\$;/i);
  assert.match(formalModeMatch[0], /\(v_room\.duel_tiles->>p_game_mode\)::integer is distinct from p_tile_index/i);
});

test('battle sync integrity migration avoids DROP statements, protects received_coins, and hardens peer coin & shared question RPCs', async () => {
  const sql = stripSqlComments(await fs.readFile(SYNC_INTEGRITY_MIGRATION_PATH, 'utf8'));

  assert.equal(/\bdrop\s+(?:trigger|policy|table|function|column)\b/i.test(sql), false, 'Must not contain destructive DROP statements');
  assert.match(sql, /alter table public\.battle_players\s+add column if not exists received_coins integer not null default 0/i);
  assert.match(sql, /alter table public\.battle_rooms\s+add column if not exists recent_questions text\[\] not null default '\{\}'/i);
  assert.match(sql, /guard_battle_player_update[\s\S]*?new\.received_coins is distinct from old\.received_coins[\s\S]*?app\.allow_peer_coins/i);

  for (const rpc of [
    'public.grant_battle_peer_coins',
    'public.record_battle_question',
  ]) {
    const escaped = rpc.replace('.', '\\.');
    const fnMatch = sql.match(new RegExp(`create or replace function ${escaped}\\b([\\s\\S]*?)\\$\\$;`, 'i'));
    assert.ok(fnMatch, `Missing function ${rpc}`);
    const body = fnMatch[0];
    assert.match(body, /security definer[\s\S]*?set search_path = ''/i, `${rpc} must lock search_path`);
    assert.match(body, /regexp_replace/i, `${rpc} must normalize room code`);
    assert.match(body, /auth\.uid\(\)/i, `${rpc} must check auth.uid()`);
    assert.match(sql, new RegExp(`revoke all on function ${escaped}\\([^)]*\\) from public,\\s*anon;`, 'i'));
    assert.match(sql, new RegExp(`grant execute on function ${escaped}\\([^)]*\\) to authenticated;`, 'i'));
  }

  const auditSql = (await fs.readFile(new URL('../supabase/migrations/20261208_audit_fixes.sql', import.meta.url), 'utf8')).replace(/--.*$/gm, '');
  assert.equal(/\bdrop\s+(?:trigger|policy|table|function|column)\b/i.test(auditSql), false);
  for (const rpc of ['public.finish_battle_room', 'public.claim_battle_property']) {
    const escaped = rpc.replace('.', '\\.');
    const fnMatch = auditSql.match(new RegExp(`create or replace function ${escaped}\\b([\\s\\S]*?)\\$\\$;`, 'i'));
    assert.ok(fnMatch, `Missing audit fix function ${rpc}`);
    assert.match(fnMatch[0], /security definer[\s\S]*?set search_path = ''/i, `${rpc} must lock search_path`);
    assert.match(fnMatch[0], /auth\.uid\(\)/i, `${rpc} must check auth.uid()`);
  }
});
