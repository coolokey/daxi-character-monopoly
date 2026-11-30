-- 大溪品德奇旅：網路多人對戰房（經典輪流 2～6 人 ＋ 全班同步限時搶地賽 2～30 人）

create table if not exists public.battle_rooms (
  room_code text primary key check (room_code ~ '^[A-Z0-9]{5}$'),
  host_user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null check (mode in ('turn', 'realtime')),
  status text not null default 'lobby' check (status in ('lobby', 'playing', 'finished')),
  max_players smallint not null default 12 check (max_players between 2 and 30),
  max_turns smallint not null default 15 check (max_turns between 5 and 40),
  duration_minutes smallint not null default 10 check (duration_minutes between 3 and 60),
  turn_timeout_sec smallint not null default 30 check (turn_timeout_sec between 15 and 90),
  started_at timestamptz,
  ends_at timestamptz,
  current_turn_index smallint not null default 0 check (current_turn_index >= 0),
  turn_number integer not null default 1 check (turn_number >= 1),
  turn_deadline timestamptz,
  properties jsonb not null default '{}'::jsonb,
  battle_log jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.battle_players (
  room_code text not null references public.battle_rooms(room_code) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  seat_index smallint not null check (seat_index between 0 and 29),
  class_code text not null check (class_code ~ '^[789][0-9]{2}$'),
  nickname text not null check (char_length(trim(nickname)) between 1 and 16),
  hero_id text not null default 'basketball-ace',
  spawn_id text not null default 'admin',
  spawn_tile integer not null default 0 check (spawn_tile >= 0),
  position integer not null default 0 check (position >= 0),
  coins integer not null default 600 check (coins >= 0),
  stars integer not null default 0 check (stars >= 0),
  laps integer not null default 0 check (laps >= 0),
  helper_count integer not null default 0 check (helper_count >= 0),
  owned_rooms integer not null default 0 check (owned_rooms >= 0),
  unlocked_landmarks text[] not null default '{}',
  score integer not null default 0 check (score >= 0),
  is_ready boolean not null default true,
  last_seen_at timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (room_code, user_id),
  unique (room_code, seat_index)
);

create index if not exists idx_battle_rooms_host
  on public.battle_rooms (host_user_id);

create index if not exists idx_battle_rooms_status_updated
  on public.battle_rooms (status, updated_at desc);

create index if not exists idx_battle_players_user
  on public.battle_players (user_id);

create index if not exists idx_battle_players_room_seat
  on public.battle_players (room_code, seat_index);

alter table public.battle_rooms enable row level security;
alter table public.battle_players enable row level security;

drop policy if exists "battle_rooms_select_authenticated" on public.battle_rooms;
create policy "battle_rooms_select_authenticated"
  on public.battle_rooms for select
  to authenticated
  using (true);

drop policy if exists "battle_rooms_insert_host" on public.battle_rooms;
create policy "battle_rooms_insert_host"
  on public.battle_rooms for insert
  to authenticated
  with check ((select auth.uid()) = host_user_id);

drop policy if exists "battle_rooms_update_member_or_host" on public.battle_rooms;
create policy "battle_rooms_update_member_or_host"
  on public.battle_rooms for update
  to authenticated
  using (
    (select auth.uid()) = host_user_id
    or exists (
      select 1 from public.battle_players bp
      where bp.room_code = battle_rooms.room_code
        and bp.user_id = (select auth.uid())
    )
  )
  with check (
    (select auth.uid()) = host_user_id
    or exists (
      select 1 from public.battle_players bp
      where bp.room_code = battle_rooms.room_code
        and bp.user_id = (select auth.uid())
    )
  );

drop policy if exists "battle_rooms_delete_host" on public.battle_rooms;
create policy "battle_rooms_delete_host"
  on public.battle_rooms for delete
  to authenticated
  using ((select auth.uid()) = host_user_id);

drop policy if exists "battle_players_select_authenticated" on public.battle_players;
create policy "battle_players_select_authenticated"
  on public.battle_players for select
  to authenticated
  using (true);

drop policy if exists "battle_players_insert_self" on public.battle_players;
create policy "battle_players_insert_self"
  on public.battle_players for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "battle_players_update_self" on public.battle_players;
create policy "battle_players_update_self"
  on public.battle_players for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "battle_players_delete_self" on public.battle_players;
create policy "battle_players_delete_self"
  on public.battle_players for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 原子性搶地／布置更新：避免全班同時搶同一間教室產生覆寫競態
create or replace function public.claim_battle_property(
  p_room_code text,
  p_room_id text,
  p_level smallint default 0,
  p_style text default null,
  p_landmark text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.battle_rooms%rowtype;
  v_seat smallint;
  v_existing jsonb;
  v_props jsonb;
  v_next jsonb;
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;

  select bp.seat_index into v_seat
  from public.battle_players bp
  where bp.room_code = p_room_code and bp.user_id = v_uid;

  if v_seat is null then
    raise exception '你不在此對戰房間內';
  end if;

  select * into v_room
  from public.battle_rooms
  where room_code = p_room_code
  for update;

  if not found or v_room.status <> 'playing' then
    return jsonb_build_object('ok', false, 'reason', 'room_not_playing');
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

  v_next := jsonb_strip_nulls(jsonb_build_object(
    'owner', v_seat,
    'ownerUserId', v_uid::text,
    'level', greatest(0, least(3, coalesce(p_level, 0))),
    'style', p_style,
    'landmark', p_landmark
  ));

  v_props := jsonb_set(v_props, array[p_room_id], v_next, true);

  update public.battle_rooms
  set properties = v_props,
      updated_at = now()
  where room_code = p_room_code;

  return jsonb_build_object('ok', true, 'properties', v_props);
end;
$$;

-- 經典輪流模式原子交棒（含冪等鎖避免重複換人）
create or replace function public.advance_battle_turn(
  p_room_code text,
  p_expected_turn integer,
  p_next_index smallint,
  p_log_entry jsonb default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.battle_rooms%rowtype;
  v_member boolean;
  v_logs jsonb;
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;

  select exists (
    select 1 from public.battle_players bp
    where bp.room_code = p_room_code and bp.user_id = v_uid
  ) into v_member;

  if not v_member then
    raise exception '你不在此對戰房間內';
  end if;

  select * into v_room
  from public.battle_rooms
  where room_code = p_room_code
  for update;

  if not found or v_room.status <> 'playing' then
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

  v_logs := coalesce(v_room.battle_log, '[]'::jsonb);
  if p_log_entry is not null then
    v_logs := (
      select coalesce(jsonb_agg(elem), '[]'::jsonb)
      from (
        select elem
        from jsonb_array_elements(v_logs || jsonb_build_array(p_log_entry)) with ordinality as t(elem, ord)
        order by ord desc
        limit 30
      ) sub
    );
  end if;

  update public.battle_rooms
  set turn_number = v_room.turn_number + 1,
      current_turn_index = greatest(0, p_next_index),
      turn_deadline = now() + make_interval(secs => v_room.turn_timeout_sec),
      battle_log = v_logs,
      updated_at = now()
  where room_code = p_room_code;

  return jsonb_build_object(
    'ok', true,
    'turn_number', v_room.turn_number + 1,
    'current_turn_index', greatest(0, p_next_index)
  );
end;
$$;

alter table public.battle_rooms replica identity full;
alter table public.battle_players replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'battle_rooms'
  ) then
    alter publication supabase_realtime add table public.battle_rooms;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'battle_players'
  ) then
    alter publication supabase_realtime add table public.battle_players;
  end if;
end $$;
