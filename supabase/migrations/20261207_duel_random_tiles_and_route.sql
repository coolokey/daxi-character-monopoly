-- DEV-055：隨機分配每房雙人對決三款小遊戲攤位格，並放寬擴充校園路線的格子上限至 600。
begin;

alter table public.battle_rooms add column if not exists duel_tiles jsonb;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.battle_rooms'::regclass
      and conname = 'battle_rooms_duel_tiles_valid'
  ) then
    alter table public.battle_rooms
      add constraint battle_rooms_duel_tiles_valid check (
        duel_tiles is null or (
          pg_catalog.jsonb_typeof(duel_tiles) = 'object'
          and (duel_tiles - 'duel' - 'tug' - 'tank') = '{}'::jsonb
          and pg_catalog.jsonb_typeof(duel_tiles->'duel') = 'number'
          and pg_catalog.jsonb_typeof(duel_tiles->'tug') = 'number'
          and pg_catalog.jsonb_typeof(duel_tiles->'tank') = 'number'
          and (duel_tiles->>'duel') ~ '^[1-9][0-9]{0,5}$'
          and (duel_tiles->>'tug') ~ '^[1-9][0-9]{0,5}$'
          and (duel_tiles->>'tank') ~ '^[1-9][0-9]{0,5}$'
          and (duel_tiles->>'duel')::integer <> (duel_tiles->>'tug')::integer
          and (duel_tiles->>'duel')::integer <> (duel_tiles->>'tank')::integer
          and (duel_tiles->>'tug')::integer <> (duel_tiles->>'tank')::integer
        )
      );
  end if;
end $$;

do $$
declare
  v_con text;
begin
  for v_con in
    select conname from pg_catalog.pg_constraint
    where conrelid = 'public.battle_race_host_history'::regclass
      and contype = 'c'
  loop
    execute pg_catalog.format('alter table public.battle_race_host_history drop constraint %I', v_con);
  end loop;
  alter table public.battle_race_host_history
    add constraint battle_race_host_history_last_tile_check check (last_tile between 0 and 600);
end $$;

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

create or replace function public.configure_battle_duel_tiles(p_room_code text, p_candidates integer[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(pg_catalog.regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_room public.battle_rooms%rowtype;
  v_race_tile integer;
  v_picked integer[];
  v_duel_tiles jsonb;
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;
  if v_code = '' then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select * into v_room
  from public.battle_rooms
  where room_code = v_code
  for update;

  if not found then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if v_room.host_user_id <> v_uid then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_host');
  end if;
  if v_room.mode <> 'realtime' or v_room.status <> 'lobby' then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'duel_unavailable');
  end if;
  if v_room.duel_tiles is not null then
    return pg_catalog.jsonb_build_object('ok', true, 'duel_tiles', v_room.duel_tiles);
  end if;

  if p_candidates is null
     or (select count(distinct c) from pg_catalog.unnest(p_candidates) as c) < 12
     or exists (select 1 from pg_catalog.unnest(p_candidates) as c where c is null or c < 1 or c > 500) then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_candidates');
  end if;

  v_race_tile := case
    when (v_room.race_state->>'tile') ~ '^[0-9]+$' then (v_room.race_state->>'tile')::integer
    else null
  end;

  select pg_catalog.array_agg(picked.c) into v_picked
  from (
    select d.c
    from (
      select distinct c
      from pg_catalog.unnest(p_candidates) as c
      where c is distinct from v_race_tile
    ) d
    order by pg_catalog.random()
    limit 3
  ) picked;

  if coalesce(pg_catalog.cardinality(v_picked), 0) < 3 then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_candidates');
  end if;

  v_duel_tiles := pg_catalog.jsonb_build_object(
    'duel', v_picked[1],
    'tug', v_picked[2],
    'tank', v_picked[3]
  );

  update public.battle_rooms
  set duel_tiles = v_duel_tiles,
      updated_at = now()
  where room_code = v_code;

  return pg_catalog.jsonb_build_object('ok', true, 'duel_tiles', v_duel_tiles);
end;
$$;

create or replace function public.configure_battle_race(p_room_code text, p_candidates integer[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(pg_catalog.regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_room public.battle_rooms%rowtype;
  v_previous integer;
  v_excluded integer[];
  v_tile integer;
begin
  if v_uid is null then raise exception '尚未登入帳號'; end if;
  if v_code = '' then return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if p_candidates is null
     or (select count(distinct candidate) from pg_catalog.unnest(p_candidates) as candidate) < 20
     or exists (select 1 from pg_catalog.unnest(p_candidates) as candidate where candidate is null or candidate < 0 or candidate > 600) then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_candidates');
  end if;

  select * into v_room from public.battle_rooms
    where room_code = v_code for update;
  if not found then return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if v_room.host_user_id <> v_uid then return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_host'); end if;
  if v_room.mode <> 'realtime' or v_room.status <> 'lobby' then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'race_unavailable');
  end if;
  if v_room.race_state is not null then
    return pg_catalog.jsonb_build_object('ok', true, 'race_state', v_room.race_state);
  end if;

  v_excluded := array[]::integer[];
  if v_room.duel_tiles is not null then
    v_excluded := array[
      (v_room.duel_tiles->>'duel')::integer,
      (v_room.duel_tiles->>'tug')::integer,
      (v_room.duel_tiles->>'tank')::integer
    ];
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_uid::text));
  select last_tile into v_previous from public.battle_race_host_history where host_user_id = v_uid;

  select candidate into v_tile from pg_catalog.unnest(p_candidates) as candidate
    where candidate is distinct from v_previous
      and not (candidate = any(v_excluded))
    order by pg_catalog.random() limit 1;

  if v_tile is null then
    select candidate into v_tile from pg_catalog.unnest(p_candidates) as candidate
      where not (candidate = any(v_excluded))
      order by pg_catalog.random() limit 1;
  end if;

  if v_tile is null then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_candidates');
  end if;

  insert into public.battle_race_host_history(host_user_id, last_tile) values(v_uid, v_tile)
    on conflict(host_user_id) do update set last_tile = excluded.last_tile;
  update public.battle_rooms
    set race_state = pg_catalog.jsonb_build_object('status', 'ready', 'tile', v_tile),
        updated_at = now()
    where room_code = v_code;
  return pg_catalog.jsonb_build_object('ok', true, 'tile', v_tile);
end;
$$;

create or replace function public.duel_create_formal(p_room_code text, p_target_user_id uuid, p_tile_index integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(pg_catalog.regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_room public.battle_rooms%rowtype;
  v_me public.battle_players%rowtype;
  v_them public.battle_players%rowtype;
  v_existing public.duel_matches%rowtype;
  v_locked_mode text;
  v_id uuid;
begin
  if v_uid is null then return pg_catalog.jsonb_build_object('ok', false, 'reason', 'login_required'); end if;
  select * into v_room from public.battle_rooms where room_code = v_code for update;
  if not found or v_room.status <> 'playing' or v_room.mode <> 'realtime'
      or coalesce(v_room.race_state->>'status', '') = 'running' then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'room_unavailable');
  end if;

  if v_room.duel_tiles is not null then
    v_locked_mode := case p_tile_index
      when (v_room.duel_tiles->>'duel')::integer then 'duel'
      when (v_room.duel_tiles->>'tug')::integer then 'tug'
      when (v_room.duel_tiles->>'tank')::integer then 'tank'
      else null
    end;
    if v_locked_mode is null then
      return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_on_duel_tile');
    end if;
  elsif p_tile_index is null or p_tile_index not in (31,47,89,123,151,165,183,225,252,277,323,347,360,390) then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_on_duel_tile');
  end if;

  select * into v_me from public.battle_players where room_code = v_code and user_id = v_uid;
  select * into v_them from public.battle_players where room_code = v_code and user_id = p_target_user_id;
  if v_me.user_id is null or v_me.position is distinct from p_tile_index then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_on_duel_tile');
  end if;
  if v_them.user_id is null or p_target_user_id = v_uid then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_target');
  end if;

  if v_room.duel_id is not null then
    select * into v_existing from public.duel_matches where id = v_room.duel_id;
    if v_existing.status = 'playing' and v_existing.expires_at <= now() then
      perform public._duel_finish(v_existing.id);
      v_existing.status := 'ended';
    elsif v_existing.status = 'waiting' and v_existing.expires_at <= now() then
      update public.duel_matches set status = 'cancelled' where id = v_existing.id;
      update public.battle_rooms set duel_status = 'cancelled' where room_code = v_code and duel_id = v_existing.id;
      v_existing.status := 'cancelled';
    end if;
    if v_existing.status in ('waiting', 'playing') then
      return pg_catalog.jsonb_build_object('ok', false, 'reason', 'duel_busy');
    end if;
  end if;

  select * into v_room from public.battle_rooms where room_code = v_code;
  if v_room.ends_at <= now() then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'room_unavailable');
  end if;
  if exists(select 1 from public.duel_matches where room_code = v_code and challenger_user_id = v_uid
            and tile_index = p_tile_index and status in ('playing', 'ended')) then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'tile_already_played');
  end if;

  insert into public.duel_matches(kind, room_code, tile_index, challenger_user_id, opponent_user_id,
    challenger_name, opponent_name, challenger_hero, opponent_hero, game_mode)
  values('formal', v_code, p_tile_index, v_uid, p_target_user_id,
    v_me.nickname, v_them.nickname, v_me.hero_id, v_them.hero_id, v_locked_mode) returning id into v_id;
  update public.battle_rooms set duel_id = v_id, duel_status = 'waiting', updated_at = now() where room_code = v_code;
  return pg_catalog.jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create or replace function public.duel_create_formal_mode(p_room_code text, p_target_user_id uuid, p_tile_index integer, p_game_mode text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(pg_catalog.regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_room public.battle_rooms%rowtype;
  v_result jsonb;
begin
  if v_uid is null then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'login_required');
  end if;
  if p_game_mode is null or p_game_mode not in ('duel', 'tug', 'tank') then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_game_mode');
  end if;

  select * into v_room from public.battle_rooms where room_code = v_code for update;
  if not found or v_room.status <> 'playing' or v_room.mode <> 'realtime'
      or coalesce(v_room.race_state->>'status', '') = 'running' then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'room_unavailable');
  end if;

  if v_room.duel_tiles is not null then
    if p_tile_index is null or (v_room.duel_tiles->>p_game_mode)::integer is distinct from p_tile_index then
      return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_on_duel_tile');
    end if;
  end if;

  v_result := public.duel_create_formal(p_room_code, p_target_user_id, p_tile_index);
  if (v_result->>'ok')::boolean then
    update public.duel_matches set game_mode = p_game_mode where id = (v_result->>'id')::uuid;
  end if;
  return v_result;
end;
$$;

revoke all on function public.configure_battle_duel_tiles(text, integer[]) from public, anon;
revoke all on function public.configure_battle_race(text, integer[]) from public, anon;
revoke all on function public.duel_create_formal(text, uuid, integer) from public, anon;
revoke all on function public.duel_create_formal_mode(text, uuid, integer, text) from public, anon;
grant execute on function public.configure_battle_duel_tiles(text, integer[]) to authenticated;
grant execute on function public.configure_battle_race(text, integer[]) to authenticated;
grant execute on function public.duel_create_formal(text, uuid, integer) to authenticated;
grant execute on function public.duel_create_formal_mode(text, uuid, integer, text) to authenticated;

notify pgrst, 'reload schema';
commit;
