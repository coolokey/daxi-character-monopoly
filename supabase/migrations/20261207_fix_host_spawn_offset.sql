-- Fix host spawn offset so host (seat 0) and joining players share the same room-based spawn offset
-- Prevents seat 0 and seat N from colliding on the same starting zone when the room code offset wraps.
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
  v_seed_offset integer;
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

      v_seed_offset := ascii(substr(v_code, 1, 1)) % 6;
      select s.spawn_id, s.spawn_tile into v_spawn
      from private.resolve_battle_spawn(0::smallint, v_seed_offset) s;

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

revoke all on function public.create_battle_room(text, smallint, smallint, smallint, smallint, text, text, text) from public, anon;
grant execute on function public.create_battle_room(text, smallint, smallint, smallint, smallint, text, text, text) to authenticated;
