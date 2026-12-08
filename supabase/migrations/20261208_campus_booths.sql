-- Campus open-plot booths: allows players to claim empty outdoor tiles and build themed booths
-- Non-destructive migration (no DROP statements), security definer with locked search_path.

begin;

alter table public.battle_rooms
  add column if not exists booths jsonb not null default '{}'::jsonb;

create or replace function private.valid_battle_booth_types()
returns text[]
language sql
immutable
as $$
  select array['milk-tea', 'book-swap', 'ring-toss', 'tofu-craft']::text[];
$$;

create or replace function public.claim_battle_booth(
  p_room_code text,
  p_tile_index integer,
  p_booth_type text,
  p_level smallint default 1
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
  v_seat smallint;
  v_seats smallint[];
  v_count integer;
  v_active_seat smallint;
  v_key text;
  v_booths jsonb;
  v_existing jsonb;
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
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'room_not_playing');
  end if;

  if p_tile_index is null or p_tile_index < 1 or p_tile_index > 600 then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_tile');
  end if;

  if p_booth_type is null or not (p_booth_type = any(private.valid_battle_booth_types())) then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_booth_type');
  end if;

  if v_room.duel_tiles is not null and (
    (v_room.duel_tiles->>'duel')::integer = p_tile_index
    or (v_room.duel_tiles->>'tug')::integer = p_tile_index
    or (v_room.duel_tiles->>'tank')::integer = p_tile_index
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'tile_reserved');
  end if;

  if v_room.mode = 'turn' then
    select array_agg(bp.seat_index order by bp.seat_index) into v_seats
    from public.battle_players bp
    where bp.room_code = v_code;

    v_count := coalesce(array_length(v_seats, 1), 0);
    if v_count > 0 then
      v_active_seat := v_seats[(v_room.current_turn_index % v_count) + 1];
      if v_seat <> v_active_seat then
        return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_your_turn');
      end if;
    end if;
  end if;

  v_key := p_tile_index::text;
  v_booths := coalesce(v_room.booths, '{}'::jsonb);
  v_existing := v_booths -> v_key;

  if v_existing is not null then
    if coalesce(v_existing->>'ownerUserId', '') <> v_uid::text then
      return pg_catalog.jsonb_build_object(
        'ok', false,
        'reason', 'already_owned',
        'booths', v_booths
      );
    end if;
    if coalesce(v_existing->>'type', '') <> p_booth_type then
      return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_booth_type');
    end if;
    v_prev_level := coalesce((v_existing->>'level')::smallint, 1);
    v_target_level := greatest(v_prev_level, least(3::smallint, coalesce(p_level, v_prev_level)));
    if v_target_level > v_prev_level + 1 then
      return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_level_jump');
    end if;
    v_next := pg_catalog.jsonb_build_object(
      'owner', v_seat,
      'ownerUserId', v_uid::text,
      'type', p_booth_type,
      'level', v_target_level
    );
  else
    if coalesce(p_level, 1) <> 1 then
      return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_initial_level');
    end if;
    v_next := pg_catalog.jsonb_build_object(
      'owner', v_seat,
      'ownerUserId', v_uid::text,
      'type', p_booth_type,
      'level', 1
    );
  end if;

  v_booths := jsonb_set(v_booths, array[v_key], v_next, true);

  update public.battle_rooms
  set booths = v_booths,
      updated_at = now()
  where room_code = v_code;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'booths', v_booths
  );
end;
$$;

revoke all on function private.valid_battle_booth_types() from public, anon, authenticated;
revoke all on function public.claim_battle_booth(text, integer, text, smallint) from public, anon;
grant execute on function public.claim_battle_booth(text, integer, text, smallint) to authenticated;

commit;
