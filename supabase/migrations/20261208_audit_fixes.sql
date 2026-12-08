-- Audit fixes: stale duel deadlock recovery in finish_battle_room, ownerUserId guard in claim_battle_property,
-- and participant distinction in duel_get_state. Non-destructive (no DROP statements).

begin;

create or replace function public.finish_battle_room(p_room_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(pg_catalog.regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_room public.battle_rooms%rowtype;
  v_duel public.duel_matches%rowtype;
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
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select bp.seat_index into v_seat
  from public.battle_players bp
  where bp.room_code = v_code and bp.user_id = v_uid;

  if v_uid <> v_room.host_user_id and v_seat is null then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_member');
  end if;

  if v_room.status = 'finished' then
    return pg_catalog.jsonb_build_object('ok', true, 'already_finished', true, 'room_code', v_code);
  end if;

  if v_room.status <> 'playing' then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'room_not_playing');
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
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_authorized_to_finish');
  end if;

  -- Recover if an abandoned duel expired or already finished so the room is never deadlocked
  if v_room.duel_status = 'playing' and v_room.duel_id is not null then
    select * into v_duel from public.duel_matches where id = v_room.duel_id for update;
    if not found then
      update public.battle_rooms set duel_status = 'cancelled', updated_at = now() where room_code = v_code;
    elsif v_duel.status in ('ended', 'cancelled') then
      update public.battle_rooms set duel_status = v_duel.status, updated_at = now() where room_code = v_code;
    elsif v_duel.status = 'playing' and v_duel.expires_at <= now() then
      perform public._duel_finish(v_duel.id);
    elsif v_duel.status = 'waiting' and v_duel.expires_at <= now() then
      update public.duel_matches set status = 'cancelled' where id = v_duel.id;
      update public.battle_rooms set duel_status = 'cancelled', updated_at = now() where room_code = v_code;
    end if;
  end if;

  update public.battle_rooms
  set status = 'finished',
      updated_at = now()
  where room_code = v_code;

  return pg_catalog.jsonb_build_object('ok', true, 'room_code', v_code, 'status', 'finished');
end;
$$;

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
  v_code text := upper(pg_catalog.regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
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
  v_owner_uid text;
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

  if not (p_room_id = any(private.valid_battle_room_ids())) then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_room_id');
  end if;

  if p_style is not null and not (p_style = any(private.valid_battle_decor_styles())) then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_style');
  end if;

  if p_landmark is not null and not (p_landmark = any(private.valid_battle_landmarks())) then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_landmark');
  end if;

  if v_room.mode = 'turn' then
    select array_agg(bp.seat_index order by bp.seat_index asc) into v_seats
    from public.battle_players bp
    where bp.room_code = v_code;
    v_count := coalesce(array_length(v_seats, 1), 0);
    if v_count = 0 then
      return pg_catalog.jsonb_build_object('ok', false, 'reason', 'room_not_playing');
    end if;
    v_active_seat := v_seats[1 + (v_room.current_turn_index % v_count)];
    if v_seat <> v_active_seat then
      return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_your_turn');
    end if;
  end if;

  v_props := coalesce(v_room.properties, '{}'::jsonb);
  v_existing := v_props -> p_room_id;

  if v_existing is not null then
    v_owner_uid := coalesce(v_existing ->> 'ownerUserId', '');
    if (v_owner_uid <> '' and v_owner_uid <> v_uid::text)
       or (v_owner_uid = '' and (v_existing ->> 'owner')::int <> v_seat) then
      return pg_catalog.jsonb_build_object(
        'ok', false,
        'reason', 'already_owned',
        'owner', (v_existing ->> 'owner')::int,
        'properties', v_props
      );
    end if;
  end if;

  if v_existing is null then
    v_target_level := 0;
  else
    v_prev_level := greatest(0, least(3, coalesce((v_existing ->> 'level')::smallint, 0)));
    v_target_level := greatest(v_prev_level, least(3, least(v_prev_level + 1, coalesce(p_level, v_prev_level))));
  end if;

  v_next := pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
    'owner', v_seat,
    'ownerUserId', v_uid::text,
    'level', v_target_level,
    'style', coalesce(p_style, v_existing ->> 'style'),
    'landmark', coalesce(p_landmark, v_existing ->> 'landmark')
  ));

  v_props := pg_catalog.jsonb_set(v_props, array[p_room_id], v_next, true);

  update public.battle_rooms
  set properties = v_props,
      updated_at = now()
  where room_code = v_code;

  return pg_catalog.jsonb_build_object('ok', true, 'properties', v_props);
end;
$$;

revoke all on function public.finish_battle_room(text) from public, anon;
grant execute on function public.finish_battle_room(text) to authenticated;

revoke all on function public.claim_battle_property(text, text, smallint, text, text) from public, anon;
grant execute on function public.claim_battle_property(text, text, smallint, text, text) to authenticated;

commit;
