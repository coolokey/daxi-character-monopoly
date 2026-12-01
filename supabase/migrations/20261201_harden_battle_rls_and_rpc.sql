-- DEV-024B：多人對戰房 RLS、欄位權限與伺服器端 RPC 權限收斂
-- 依據：docs/MULTIPLAYER-SECURITY-REVIEW.md
-- 目標：
--   1. 移除 battle_rooms／battle_players 對所有已登入者的 using (true) 全面讀取。
--   2. 收回匿名與用戶端對 battle_rooms 直接 INSERT／UPDATE，並以欄位級 GRANT 保護 battle_players 關鍵欄位。
--   3. 改採 private schema 非遞迴 helper＋BEFORE UPDATE 觸發器強化資料界線。
--   4. 以明確檢查 auth.uid()、房主身分、成員資格、回合輪替與白名單 ID 之 SECURITY DEFINER RPC 取代不安全直寫。

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create or replace function private.valid_battle_hero_ids()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'basketball-ace',
    'track-sprinter',
    'street-dancer',
    'kendo-captain',
    'science-maker',
    'code-maker',
    'math-strategist',
    'chess-tactician',
    'astronomy-observer',
    'puzzle-detective',
    'language-magician',
    'nature-researcher'
  ]::text[];
$$;

create or replace function private.valid_battle_decor_styles()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['garden', 'library', 'studio']::text[];
$$;

create or replace function private.valid_battle_landmarks()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'wishing-well',
    'balloon',
    'wood-pavilion',
    'vine-arch',
    'star-dome'
  ]::text[];
$$;

create or replace function private.valid_battle_room_ids()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'admin-reception-1f','student-affairs','coach-room','admin-g89-staff','admin-g89-staff-east',
    'general','personnel-accounting','accounting','reception','academic',
    'principal','lang-lab','spec-staff-back','spec-staff-3','teacher-study',
    'kindergarten','807','801','802','803',
    'woodwork-front','806','808','boardgame','mid-315',
    'wood-craft-206','909','woodwork-1','mid-311','mid-325',
    'mid-324','math-research','805','804','native-lang',
    'drama-room','inter-disc','809','906','907',
    '908','g9-clubs','904','905','901',
    '902','903','new7-meeting','709','701',
    'resource-room','sped-leader','math-lab','702','703',
    '704','705','sped-classroom','706','707',
    '708','new7-staff','health','coop','pe-office',
    'pe-storage','audiovisual-1f','life-tech-1','tech-sw-1','life-tech-2',
    'computer-lab-1','tech-nw-2','physics-lab','maker-lab','tech-smart',
    'computer-lab-2','broadwood','music-2f','music-3f','art-4f',
    'history-room','food-classroom','sped-614','sped-office','sped-612',
    'library','collab-conf','large-computer','multi-622','it-server',
    'recycling','gym','weight-room','fire-room','gym-balcony'
  ]::text[];
$$;

create or replace function private.resolve_battle_spawn(
  p_seat smallint,
  p_seed_offset integer default 0
)
returns table (spawn_id text, spawn_tile integer)
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_ids text[] := array['admin', 'art-multi', 'new7', 'basketball', 'health', 'track'];
  v_tiles integer[] := array[0, 190, 258, 292, 313, 349];
  v_seat integer := greatest(0, coalesce(p_seat, 0));
  v_offset integer := greatest(0, coalesce(p_seed_offset, 0));
  v_idx integer;
begin
  v_idx := 1 + ((v_seat + v_offset) % 6);
  spawn_id := v_ids[v_idx];
  spawn_tile := v_tiles[v_idx] + (v_seat / 6);
  return next;
end;
$$;

create or replace function private.is_battle_room_member(p_room_code text)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.battle_players bp
    where bp.room_code = p_room_code
      and bp.user_id = (select auth.uid())
  );
$$;

create or replace function private.is_battle_room_host(p_room_code text)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.battle_rooms br
    where br.room_code = p_room_code
      and br.host_user_id = (select auth.uid())
  );
$$;

create or replace function private.guard_battle_player_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_bad_landmark boolean;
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

  if not (new.hero_id = any(private.valid_battle_hero_ids())) then
    raise exception '無效的英雄識別碼';
  end if;

  if new.position < 0 or new.position > 406 then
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

revoke all on function private.valid_battle_hero_ids() from public, anon;
revoke all on function private.valid_battle_decor_styles() from public, anon;
revoke all on function private.valid_battle_landmarks() from public, anon;
revoke all on function private.valid_battle_room_ids() from public, anon;
revoke all on function private.resolve_battle_spawn(smallint, integer) from public, anon;
revoke all on function private.is_battle_room_member(text) from public, anon;
revoke all on function private.is_battle_room_host(text) from public, anon;
revoke all on function private.guard_battle_player_update() from public, anon;

grant execute on function private.valid_battle_hero_ids() to authenticated;
grant execute on function private.valid_battle_decor_styles() to authenticated;
grant execute on function private.valid_battle_landmarks() to authenticated;
grant execute on function private.valid_battle_room_ids() to authenticated;
grant execute on function private.resolve_battle_spawn(smallint, integer) to authenticated;
grant execute on function private.is_battle_room_member(text) to authenticated;
grant execute on function private.is_battle_room_host(text) to authenticated;

drop trigger if exists trg_guard_battle_player_update on public.battle_players;
create trigger trg_guard_battle_player_update
  before update on public.battle_players
  for each row
  execute function private.guard_battle_player_update();

-- 最小權限表／欄位授權：回收匿名與全面權限，阻斷用戶端直接 INSERT／UPDATE battle_rooms
revoke all on public.battle_rooms from public, anon, authenticated;
revoke all on public.battle_players from public, anon, authenticated;

grant select, delete on public.battle_rooms to authenticated;
grant select, delete on public.battle_players to authenticated;
grant update (
  hero_id,
  position,
  coins,
  stars,
  laps,
  helper_count,
  owned_rooms,
  unlocked_landmarks,
  score,
  is_ready,
  last_seen_at
) on public.battle_players to authenticated;

-- 移除舊版過寬之 RLS 政策並重建限縮政策
drop policy if exists "battle_rooms_select_authenticated" on public.battle_rooms;
drop policy if exists "battle_rooms_insert_host" on public.battle_rooms;
drop policy if exists "battle_rooms_update_member_or_host" on public.battle_rooms;
drop policy if exists "battle_rooms_delete_host" on public.battle_rooms;
drop policy if exists "battle_rooms_select_member_or_host" on public.battle_rooms;

create policy "battle_rooms_select_member_or_host"
  on public.battle_rooms for select
  to authenticated
  using (
    (select auth.uid()) = host_user_id
    or (select private.is_battle_room_member(room_code))
  );

create policy "battle_rooms_delete_host"
  on public.battle_rooms for delete
  to authenticated
  using (
    (select auth.uid()) = host_user_id
    and status in ('lobby', 'finished')
  );

drop policy if exists "battle_players_select_authenticated" on public.battle_players;
drop policy if exists "battle_players_insert_self" on public.battle_players;
drop policy if exists "battle_players_update_self" on public.battle_players;
drop policy if exists "battle_players_delete_self" on public.battle_players;
drop policy if exists "battle_players_select_member_or_host" on public.battle_players;

create policy "battle_players_select_member_or_host"
  on public.battle_players for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    or (select private.is_battle_room_member(room_code))
    or (select private.is_battle_room_host(room_code))
  );

create policy "battle_players_update_self"
  on public.battle_players for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "battle_players_delete_self"
  on public.battle_players for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- RPC 1：建立對戰房並原子註冊房主（席次 0）
create or replace function public.create_battle_room(
  p_mode text default 'realtime',
  p_max_players smallint default 12,
  p_max_turns smallint default 15,
  p_duration_minutes smallint default 10,
  p_turn_timeout_sec smallint default 30,
  p_hero_id text default 'basketball-ace',
  p_class_code text default null,
  p_nickname text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_mode text := case when p_mode = 'turn' then 'turn' else 'realtime' end;
  v_max_players smallint;
  v_max_turns smallint := greatest(5, least(40, coalesce(p_max_turns, 15)));
  v_duration smallint := greatest(3, least(60, coalesce(p_duration_minutes, 10)));
  v_timeout smallint := greatest(15, least(90, coalesce(p_turn_timeout_sec, 30)));
  v_hero text := case
    when p_hero_id = any(private.valid_battle_hero_ids()) then p_hero_id
    else 'basketball-ace'
  end;
  v_class text;
  v_nick text;
  v_alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_spawn record;
  v_attempt integer;
  i integer;
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;

  if v_mode = 'turn' then
    v_max_players := greatest(2, least(6, coalesce(p_max_players, 4)));
  else
    v_max_players := greatest(2, least(30, coalesce(p_max_players, 12)));
  end if;

  select pp.class_code, pp.nickname
  into v_class, v_nick
  from public.public_profiles pp
  where pp.user_id = v_uid;

  if v_class is null or v_class !~ '^[789][0-9]{2}$' then
    v_class := case when coalesce(p_class_code, '') ~ '^[789][0-9]{2}$' then p_class_code else '803' end;
  end if;
  if v_nick is null or char_length(trim(v_nick)) = 0 then
    v_nick := coalesce(nullif(left(trim(coalesce(p_nickname, '')), 16), ''), '探險家');
  end if;

  select s.spawn_id, s.spawn_tile into v_spawn
  from private.resolve_battle_spawn(0::smallint, 0) s;

  for v_attempt in 1..10 loop
    v_code := '';
    for i in 1..5 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::integer, 1);
    end loop;

    begin
      insert into public.battle_rooms (
        room_code, host_user_id, mode, status,
        max_players, max_turns, duration_minutes, turn_timeout_sec
      ) values (
        v_code, v_uid, v_mode, 'lobby',
        v_max_players, v_max_turns, v_duration, v_timeout
      );

      insert into public.battle_players (
        room_code, user_id, seat_index, class_code, nickname,
        hero_id, spawn_id, spawn_tile, position, coins, stars, laps
      ) values (
        v_code, v_uid, 0, v_class, v_nick,
        v_hero, v_spawn.spawn_id, v_spawn.spawn_tile, v_spawn.spawn_tile, 600, 0, 0
      );

      return jsonb_build_object(
        'ok', true,
        'room_code', v_code,
        'mode', v_mode,
        'max_players', v_max_players
      );
    exception when unique_violation then
      v_code := null;
    end;
  end loop;

  return jsonb_build_object('ok', false, 'reason', 'code_generation_failed');
end;
$$;

-- RPC 2：僅以 5 碼房號預覽極簡可入房資訊（不回傳他人名單、個資或土地）
create or replace function public.preview_battle_room(p_room_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_room public.battle_rooms%rowtype;
  v_count integer;
  v_member boolean;
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;

  if char_length(v_code) <> 5 then
    return jsonb_build_object('ok', false, 'reason', 'invalid_room_code');
  end if;

  select * into v_room
  from public.battle_rooms br
  where br.room_code = v_code;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select count(*)::integer into v_count
  from public.battle_players bp
  where bp.room_code = v_code;

  select exists (
    select 1 from public.battle_players bp
    where bp.room_code = v_code and bp.user_id = v_uid
  ) into v_member;

  return jsonb_build_object(
    'ok', true,
    'room_code', v_room.room_code,
    'mode', v_room.mode,
    'status', v_room.status,
    'max_players', v_room.max_players,
    'player_count', v_count,
    'duration_minutes', v_room.duration_minutes,
    'max_turns', v_room.max_turns,
    'is_member', coalesce(v_member, false)
  );
end;
$$;

-- RPC 3：原子加入對戰房（伺服器分配最低空席、唯一英雄與分散起點）
create or replace function public.join_battle_room(
  p_room_code text,
  p_hero_id text default null,
  p_class_code text default null,
  p_nickname text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_room public.battle_rooms%rowtype;
  v_existing public.battle_players%rowtype;
  v_count integer;
  v_seat smallint;
  v_hero text;
  v_class text;
  v_nick text;
  v_seed_offset integer;
  v_spawn record;
  v_all_heroes text[] := private.valid_battle_hero_ids();
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;

  if char_length(v_code) <> 5 then
    return jsonb_build_object('ok', false, 'reason', 'invalid_room_code');
  end if;

  select * into v_room
  from public.battle_rooms br
  where br.room_code = v_code
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  v_hero := case
    when p_hero_id = any(v_all_heroes) then p_hero_id
    else null
  end;

  select * into v_existing
  from public.battle_players bp
  where bp.room_code = v_code and bp.user_id = v_uid;

  if found then
    if v_room.status = 'lobby' and v_hero is not null and v_hero is distinct from v_existing.hero_id then
      update public.battle_players
      set hero_id = v_hero,
          last_seen_at = now()
      where room_code = v_code and user_id = v_uid;
    end if;
    return jsonb_build_object(
      'ok', true,
      'already_joined', true,
      'room_code', v_code,
      'seat_index', v_existing.seat_index
    );
  end if;

  if v_room.status = 'finished' then
    return jsonb_build_object('ok', false, 'reason', 'room_finished');
  end if;

  if v_room.status = 'playing' and v_room.mode <> 'realtime' then
    return jsonb_build_object('ok', false, 'reason', 'room_already_playing');
  end if;

  select count(*)::integer into v_count
  from public.battle_players bp
  where bp.room_code = v_code;

  if v_count >= v_room.max_players then
    return jsonb_build_object(
      'ok', false,
      'reason', 'room_full',
      'max_players', v_room.max_players
    );
  end if;

  select gs::smallint into v_seat
  from generate_series(0, v_room.max_players - 1) as gs
  where not exists (
    select 1 from public.battle_players bp
    where bp.room_code = v_code and bp.seat_index = gs
  )
  order by gs asc
  limit 1;

  if v_seat is null then
    return jsonb_build_object('ok', false, 'reason', 'room_full', 'max_players', v_room.max_players);
  end if;

  select pp.class_code, pp.nickname, pp.hero_id
  into v_class, v_nick, v_hero
  from public.public_profiles pp
  where pp.user_id = v_uid;

  if p_hero_id = any(v_all_heroes) then
    v_hero := p_hero_id;
  elsif v_hero is null or not (v_hero = any(v_all_heroes)) then
    v_hero := 'basketball-ace';
  end if;

  if v_room.mode = 'turn' then
    if exists (select 1 from public.battle_players bp where bp.room_code = v_code and bp.hero_id = v_hero) then
      select h into v_hero
      from unnest(v_all_heroes) with ordinality as t(h, ord)
      where not exists (
        select 1 from public.battle_players bp where bp.room_code = v_code and bp.hero_id = h
      )
      order by ord asc
      limit 1;
      v_hero := coalesce(v_hero, 'basketball-ace');
    end if;
  end if;

  if v_class is null or v_class !~ '^[789][0-9]{2}$' then
    v_class := case when coalesce(p_class_code, '') ~ '^[789][0-9]{2}$' then p_class_code else '803' end;
  end if;
  if v_nick is null or char_length(trim(v_nick)) = 0 then
    v_nick := coalesce(nullif(left(trim(coalesce(p_nickname, '')), 16), ''), '探險家');
  end if;

  v_seed_offset := ascii(substr(v_code, 1, 1)) % 6;
  select s.spawn_id, s.spawn_tile into v_spawn
  from private.resolve_battle_spawn(v_seat, v_seed_offset) s;

  insert into public.battle_players (
    room_code, user_id, seat_index, class_code, nickname,
    hero_id, spawn_id, spawn_tile, position, coins, stars, laps
  ) values (
    v_code, v_uid, v_seat, v_class, v_nick,
    v_hero, v_spawn.spawn_id, v_spawn.spawn_tile, v_spawn.spawn_tile, 600, 0, 0
  );

  return jsonb_build_object(
    'ok', true,
    'room_code', v_code,
    'seat_index', v_seat,
    'spawn_id', v_spawn.spawn_id,
    'spawn_tile', v_spawn.spawn_tile
  );
end;
$$;

-- RPC 4：僅限房主由等候室開局
create or replace function public.start_battle_room(p_room_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_room public.battle_rooms%rowtype;
  v_now timestamptz := now();
  v_ends timestamptz;
  v_deadline timestamptz;
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;

  select * into v_room
  from public.battle_rooms br
  where br.room_code = v_code
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if v_room.host_user_id <> v_uid then
    return jsonb_build_object('ok', false, 'reason', 'not_host');
  end if;

  if v_room.status <> 'lobby' then
    return jsonb_build_object('ok', false, 'reason', 'not_in_lobby', 'status', v_room.status);
  end if;

  v_ends := case
    when v_room.mode = 'realtime' then v_now + make_interval(mins => v_room.duration_minutes)
    else null
  end;
  v_deadline := case
    when v_room.mode = 'turn' then v_now + make_interval(secs => v_room.turn_timeout_sec)
    else null
  end;

  update public.battle_rooms
  set status = 'playing',
      started_at = v_now,
      ends_at = v_ends,
      turn_deadline = v_deadline,
      current_turn_index = 0,
      turn_number = 1,
      updated_at = v_now
  where room_code = v_code;

  return jsonb_build_object(
    'ok', true,
    'room_code', v_code,
    'status', 'playing',
    'started_at', v_now,
    'ends_at', v_ends,
    'turn_deadline', v_deadline
  );
end;
$$;

-- RPC 5：結算對戰房（房主、限時搶地屆期、或輪流模式滿輪結算始可呼叫）
create or replace function public.finish_battle_room(p_room_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_room public.battle_rooms%rowtype;
  v_seat smallint;
  v_seats smallint[];
  v_count integer;
  v_active_seat smallint;
  v_can_finish boolean := false;
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;

  select * into v_room
  from public.battle_rooms br
  where br.room_code = v_code
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select bp.seat_index into v_seat
  from public.battle_players bp
  where bp.room_code = v_code and bp.user_id = v_uid;

  if v_uid <> v_room.host_user_id and v_seat is null then
    return jsonb_build_object('ok', false, 'reason', 'not_member');
  end if;

  if v_room.status = 'finished' then
    return jsonb_build_object('ok', true, 'already_finished', true, 'room_code', v_code);
  end if;

  if v_room.status <> 'playing' then
    return jsonb_build_object('ok', false, 'reason', 'room_not_playing');
  end if;

  if v_uid = v_room.host_user_id then
    v_can_finish := true;
  elsif v_room.mode = 'realtime' and v_room.ends_at is not null and now() >= v_room.ends_at then
    v_can_finish := true;
  elsif v_room.mode = 'turn' then
    select array_agg(bp.seat_index order by bp.seat_index asc) into v_seats
    from public.battle_players bp
    where bp.room_code = v_code;
    v_count := coalesce(array_length(v_seats, 1), 0);
    if v_count > 0 then
      v_active_seat := v_seats[1 + (v_room.current_turn_index % v_count)];
      if v_room.turn_number >= v_room.max_turns * v_count
         and (v_seat = v_active_seat or (v_room.turn_deadline is not null and now() >= v_room.turn_deadline)) then
        v_can_finish := true;
      end if;
    end if;
  end if;

  if not v_can_finish then
    return jsonb_build_object('ok', false, 'reason', 'not_authorized_to_finish');
  end if;

  update public.battle_rooms
  set status = 'finished',
      updated_at = now()
  where room_code = v_code;

  return jsonb_build_object('ok', true, 'room_code', v_code, 'status', 'finished');
end;
$$;

-- RPC 6：原子搶地／布置更新（檢核房間成員、合法教室／布置／地標 ID、輪流模式當回合席次與升級上限）
create or replace function public.claim_battle_property(
  p_room_code text,
  p_room_id text,
  p_level smallint default 0,
  p_style text default null,
  p_landmark text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_room public.battle_rooms%rowtype;
  v_seat smallint;
  v_seats smallint[];
  v_count integer;
  v_active_seat smallint;
  v_existing jsonb;
  v_props jsonb;
  v_prev_level smallint;
  v_target_level smallint;
  v_next jsonb;
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;

  select bp.seat_index into v_seat
  from public.battle_players bp
  where bp.room_code = v_code and bp.user_id = v_uid;

  if v_seat is null then
    raise exception '你不在此對戰房間內';
  end if;

  select * into v_room
  from public.battle_rooms br
  where br.room_code = v_code
  for update;

  if not found or v_room.status <> 'playing' then
    return jsonb_build_object('ok', false, 'reason', 'room_not_playing');
  end if;

  if not (p_room_id = any(private.valid_battle_room_ids())) then
    return jsonb_build_object('ok', false, 'reason', 'invalid_room_id');
  end if;

  if p_style is not null and not (p_style = any(private.valid_battle_decor_styles())) then
    return jsonb_build_object('ok', false, 'reason', 'invalid_style');
  end if;

  if p_landmark is not null and not (p_landmark = any(private.valid_battle_landmarks())) then
    return jsonb_build_object('ok', false, 'reason', 'invalid_landmark');
  end if;

  if v_room.mode = 'turn' then
    select array_agg(bp.seat_index order by bp.seat_index asc) into v_seats
    from public.battle_players bp
    where bp.room_code = v_code;
    v_count := coalesce(array_length(v_seats, 1), 0);
    if v_count = 0 then
      return jsonb_build_object('ok', false, 'reason', 'room_not_playing');
    end if;
    v_active_seat := v_seats[1 + (v_room.current_turn_index % v_count)];
    if v_seat <> v_active_seat then
      return jsonb_build_object('ok', false, 'reason', 'not_your_turn');
    end if;
  end if;

  v_props := coalesce(v_room.properties, '{}'::jsonb);
  v_existing := v_props -> p_room_id;

  if v_existing is not null and (v_existing ->> 'owner')::int <> v_seat then
    return jsonb_build_object(
      'ok', false,
      'reason', 'already_owned',
      'owner', (v_existing ->> 'owner')::int,
      'properties', v_props
    );
  end if;

  if v_existing is null then
    v_target_level := 0;
  else
    v_prev_level := greatest(0, least(3, coalesce((v_existing ->> 'level')::smallint, 0)));
    v_target_level := greatest(v_prev_level, least(3, least(v_prev_level + 1, coalesce(p_level, v_prev_level))));
  end if;

  v_next := jsonb_strip_nulls(jsonb_build_object(
    'owner', v_seat,
    'ownerUserId', v_uid::text,
    'level', v_target_level,
    'style', coalesce(p_style, v_existing ->> 'style'),
    'landmark', coalesce(p_landmark, v_existing ->> 'landmark')
  ));

  v_props := jsonb_set(v_props, array[p_room_id], v_next, true);

  update public.battle_rooms
  set properties = v_props,
      updated_at = now()
  where room_code = v_code;

  return jsonb_build_object('ok', true, 'properties', v_props);
end;
$$;

-- RPC 7：經典輪流模式原子交棒（檢核當回合者或逾時接管權限，並由伺服器計算下一位索引）
create or replace function public.advance_battle_turn(
  p_room_code text,
  p_expected_turn integer,
  p_next_index smallint default null,
  p_log_entry jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_room public.battle_rooms%rowtype;
  v_caller_seat smallint;
  v_seats smallint[];
  v_count integer;
  v_active_seat smallint;
  v_next_index smallint;
  v_logs jsonb;
  v_clean_log jsonb := null;
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;

  select bp.seat_index into v_caller_seat
  from public.battle_players bp
  where bp.room_code = v_code and bp.user_id = v_uid;

  if v_caller_seat is null then
    raise exception '你不在此對戰房間內';
  end if;

  select * into v_room
  from public.battle_rooms br
  where br.room_code = v_code
  for update;

  if not found or v_room.status <> 'playing' or v_room.mode <> 'turn' then
    return jsonb_build_object('ok', false, 'reason', 'room_not_playing');
  end if;

  if v_room.turn_number <> p_expected_turn then
    return jsonb_build_object(
      'ok', false,
      'reason', 'stale_turn',
      'turn_number', v_room.turn_number,
      'current_turn_index', v_room.current_turn_index
    );
  end if;

  select array_agg(bp.seat_index order by bp.seat_index asc) into v_seats
  from public.battle_players bp
  where bp.room_code = v_code;

  v_count := coalesce(array_length(v_seats, 1), 0);
  if v_count = 0 then
    return jsonb_build_object('ok', false, 'reason', 'room_not_playing');
  end if;

  v_active_seat := v_seats[1 + (v_room.current_turn_index % v_count)];

  if v_caller_seat <> v_active_seat
     and not (v_room.turn_deadline is not null and now() >= v_room.turn_deadline) then
    return jsonb_build_object(
      'ok', false,
      'reason', 'not_your_turn',
      'turn_number', v_room.turn_number,
      'current_turn_index', v_room.current_turn_index
    );
  end if;

  v_next_index := ((v_room.current_turn_index + 1) % v_count)::smallint;

  if p_log_entry is not null and jsonb_typeof(p_log_entry) = 'object' and (p_log_entry ? 'text') then
    v_clean_log := jsonb_build_object('text', left(p_log_entry ->> 'text', 160));
  end if;

  v_logs := coalesce(v_room.battle_log, '[]'::jsonb);
  if v_clean_log is not null then
    v_logs := (
      select coalesce(jsonb_agg(elem), '[]'::jsonb)
      from (
        select elem
        from jsonb_array_elements(v_logs || jsonb_build_array(v_clean_log)) with ordinality as t(elem, ord)
        order by ord desc
        limit 30
      ) sub
    );
  end if;

  update public.battle_rooms
  set turn_number = v_room.turn_number + 1,
      current_turn_index = v_next_index,
      turn_deadline = now() + make_interval(secs => v_room.turn_timeout_sec),
      battle_log = v_logs,
      updated_at = now()
  where room_code = v_code;

  return jsonb_build_object(
    'ok', true,
    'turn_number', v_room.turn_number + 1,
    'current_turn_index', v_next_index
  );
end;
$$;

revoke all on function public.create_battle_room(text, smallint, smallint, smallint, smallint, text, text, text) from public, anon;
revoke all on function public.preview_battle_room(text) from public, anon;
revoke all on function public.join_battle_room(text, text, text, text) from public, anon;
revoke all on function public.start_battle_room(text) from public, anon;
revoke all on function public.finish_battle_room(text) from public, anon;
revoke all on function public.claim_battle_property(text, text, smallint, text, text) from public, anon;
revoke all on function public.advance_battle_turn(text, integer, smallint, jsonb) from public, anon;

grant execute on function public.create_battle_room(text, smallint, smallint, smallint, smallint, text, text, text) to authenticated;
grant execute on function public.preview_battle_room(text) to authenticated;
grant execute on function public.join_battle_room(text, text, text, text) to authenticated;
grant execute on function public.start_battle_room(text) to authenticated;
grant execute on function public.finish_battle_room(text) to authenticated;
grant execute on function public.claim_battle_property(text, text, smallint, text, text) to authenticated;
grant execute on function public.advance_battle_turn(text, integer, smallint, jsonb) to authenticated;
