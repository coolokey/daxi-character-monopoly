-- DEV-066：強化網路對戰金幣互轉（使用費／雙方地標獎／大聲公）與跨裝置最近 20 題共享排除紀錄
begin;

alter table public.battle_players
  add column if not exists received_coins integer not null default 0
  check (received_coins >= 0 and received_coins <= 1000000);

alter table public.battle_rooms
  add column if not exists recent_questions text[] not null default '{}'::text[];

create or replace function private.guard_battle_player_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_bad_landmark boolean;
  v_allow_peer text := pg_catalog.current_setting('app.allow_peer_coins', true);
begin
  if new.room_code is distinct from old.room_code
     or new.user_id is distinct from old.user_id
     or new.seat_index is distinct from old.seat_index
     or new.class_code is distinct from old.class_code
     or new.nickname is distinct from old.nickname
     or new.spawn_id is distinct from old.spawn_id
     or new.spawn_tile is distinct from old.spawn_tile
     or new.joined_at is distinct from old.joined_at then
    raise exception '禁止修改席次、身分或起始點等受保護欄位';
  end if;

  if new.received_coins is distinct from old.received_coins
     and coalesce(v_allow_peer, '') <> '1' then
    raise exception '禁止直接修改受贈金幣累計欄位';
  end if;

  if not (new.hero_id = any(private.valid_battle_hero_ids())) then
    raise exception '無效的英雄識別碼';
  end if;

  if new.position < 0 or new.position > 600 then
    raise exception '棋盤格位置超出合法範圍';
  end if;

  if new.owned_rooms < 0 or new.owned_rooms > 95 then
    raise exception '擁有教室數超出合法範圍';
  end if;

  if coalesce(cardinality(new.unlocked_landmarks), 0) > 5 then
    raise exception '已解鎖地標數量超出上限';
  end if;

  select exists (
    select 1
    from unnest(coalesce(new.unlocked_landmarks, '{}'::text[])) as lm
    where not (lm = any(private.valid_battle_landmarks()))
  ) into v_bad_landmark;

  if v_bad_landmark then
    raise exception '包含無效的地標識別碼';
  end if;

  select br.status into v_status
  from public.battle_rooms br
  where br.room_code = old.room_code;

  if v_status is distinct from 'lobby' and new.hero_id is distinct from old.hero_id then
    raise exception '對戰開始後不可更換代表英雄';
  end if;

  if v_status = 'finished' and (
     new.position is distinct from old.position
     or new.coins is distinct from old.coins
     or new.received_coins is distinct from old.received_coins
     or new.stars is distinct from old.stars
     or new.laps is distinct from old.laps
     or new.helper_count is distinct from old.helper_count
     or new.owned_rooms is distinct from old.owned_rooms
     or new.unlocked_landmarks is distinct from old.unlocked_landmarks
     or new.score is distinct from old.score
  ) then
    raise exception '對戰已結束，不可竄改戰績數值';
  end if;

  return new;
end;
$$;
revoke all on function private.guard_battle_player_update() from public, anon, authenticated;

-- RPC：發送使用費、地標雙方獎勵或友善大聲公金幣給同房另一位玩家
create or replace function public.grant_battle_peer_coins(
  p_room_code text,
  p_target_user_id uuid,
  p_amount integer,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(pg_catalog.regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_room public.battle_rooms%rowtype;
  v_new_coins integer;
  v_new_received integer;
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;
  if v_code = '' or p_target_user_id is null or p_target_user_id = v_uid then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_target');
  end if;
  if p_amount is null or p_amount < 1 or p_amount > 60 then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_amount');
  end if;

  select * into v_room
  from public.battle_rooms
  where room_code = v_code
  for update;

  if not found then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if v_room.status <> 'playing' then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'room_not_playing');
  end if;

  if not exists (
    select 1 from public.battle_players bp
    where bp.room_code = v_code and bp.user_id = v_uid
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_member');
  end if;

  if not exists (
    select 1 from public.battle_players bp
    where bp.room_code = v_code and bp.user_id = p_target_user_id
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'target_not_member');
  end if;

  perform pg_catalog.set_config('app.allow_peer_coins', '1', true);

  update public.battle_players
  set coins = coins + p_amount,
      received_coins = received_coins + p_amount,
      last_seen_at = now()
  where room_code = v_code and user_id = p_target_user_id
  returning coins, received_coins into v_new_coins, v_new_received;

  update public.battle_rooms
  set updated_at = now()
  where room_code = v_code;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'target_user_id', p_target_user_id,
    'amount', p_amount,
    'coins', v_new_coins,
    'received_coins', v_new_received
  );
end;
$$;

-- RPC：記錄本房間最近抽過的題目 ID（全房共用最近 20 題冷卻排除）
create or replace function public.record_battle_question(
  p_room_code text,
  p_question_id text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(pg_catalog.regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_qid text := left(trim(coalesce(p_question_id, '')), 80);
  v_room public.battle_rooms%rowtype;
  v_next text[];
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;
  if v_code = '' or v_qid = '' then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_question');
  end if;

  select * into v_room
  from public.battle_rooms
  where room_code = v_code
  for update;

  if not found then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if v_room.status <> 'playing' then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'room_not_playing');
  end if;
  if not exists (
    select 1 from public.battle_players bp
    where bp.room_code = v_code and bp.user_id = v_uid
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_member');
  end if;

  select coalesce(array_agg(q), '{}'::text[]) into v_next
  from unnest(coalesce(v_room.recent_questions, '{}'::text[])) with ordinality as t(q, ord)
  where q <> v_qid;

  v_next := array_append(v_next, v_qid);
  if cardinality(v_next) > 20 then
    v_next := v_next[(cardinality(v_next) - 19):cardinality(v_next)];
  end if;

  update public.battle_rooms
  set recent_questions = v_next,
      updated_at = now()
  where room_code = v_code;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'recent_questions', v_next
  );
end;
$$;

revoke all on function public.grant_battle_peer_coins(text, uuid, integer, text) from public, anon;
grant execute on function public.grant_battle_peer_coins(text, uuid, integer, text) to authenticated;

revoke all on function public.record_battle_question(text, text) from public, anon;
grant execute on function public.record_battle_question(text, text) to authenticated;

commit;
