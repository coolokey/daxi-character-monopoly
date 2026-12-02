-- Each realtime room has one immutable three-game draw. Old active rooms keep their old rules.
alter table public.battle_rooms add column if not exists minigame_ids text[];
alter table public.battle_rooms add column if not exists finished_at timestamptz;

create or replace function private.valid_battle_minigame_ids(p_ids text[])
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(
    cardinality(p_ids) = 3
    and array_position(p_ids, null) is null
    and p_ids <@ array['k13','b05','k08','b23','b08','b20','b21']::text[]
    and p_ids[1] <> p_ids[2] and p_ids[1] <> p_ids[3] and p_ids[2] <> p_ids[3],
    false
  );
$$;

alter table public.battle_rooms add constraint battle_rooms_minigame_ids_valid
  check (minigame_ids is null or private.valid_battle_minigame_ids(minigame_ids));

create or replace function private.set_battle_room_minigames_and_finish_time()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if old.minigame_ids is not null then new.minigame_ids := old.minigame_ids; end if;
    if old.status <> 'finished' and new.status = 'finished' then
      new.finished_at := now();
    elsif old.finished_at is not null then
      new.finished_at := old.finished_at;
    end if;
  end if;
  if new.mode = 'realtime' and new.minigame_ids is null and new.status = 'lobby' then
    select array_agg(id) into new.minigame_ids from (
      select id from unnest(array['k13','b05','k08','b23','b08','b20','b21']::text[]) as games(id)
      order by random() limit 3
    ) picked;
  end if;
  return new;
end;
$$;

create trigger trg_battle_room_minigames_and_finish_time
  before insert or update on public.battle_rooms
  for each row execute function private.set_battle_room_minigames_and_finish_time();

-- Preexisting waiting rooms receive their selection; matches already playing stay unchanged.
update public.battle_rooms set status = status
where mode = 'realtime' and status = 'lobby' and minigame_ids is null;
update public.battle_rooms set finished_at = coalesce(updated_at, ends_at, created_at)
where status = 'finished' and finished_at is null;

revoke all on function private.valid_battle_minigame_ids(text[]) from public, anon, authenticated;
revoke all on function private.set_battle_room_minigames_and_finish_time() from public, anon, authenticated;

-- Cleanup is limited to rooms whose terminal/expiry time is at least seven days old.
create or replace function private.cleanup_expired_battle_rooms()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  delete from public.battle_rooms
  where (status = 'finished' and coalesce(finished_at, updated_at) < now() - interval '7 days')
     or (status = 'playing' and mode = 'realtime' and ends_at < now() - interval '7 days')
     or (status = 'playing' and mode = 'turn' and updated_at < now() - interval '7 days')
     or (status = 'lobby' and created_at < now() - interval '7 days');
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function private.cleanup_expired_battle_rooms() from public, anon, authenticated;

create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule(
  'daxi-battle-room-retention',
  '17 3 * * *',
  'select private.cleanup_expired_battle_rooms()'
);
