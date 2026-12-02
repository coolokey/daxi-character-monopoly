-- 每房一場競速；所有變更都經過房間列鎖及授權 RPC。
alter table public.battle_rooms add column if not exists race_state jsonb;

create or replace function private.guard_active_battle_race()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.race_state->>'status' = 'running' and new.status = 'finished' then
    raise exception '搞笑障礙賽進行中，主對戰暫停結算';
  end if;
  return new;
end;
$$;
create or replace trigger trg_guard_active_battle_race before update on public.battle_rooms
  for each row execute function private.guard_active_battle_race();
revoke all on function private.guard_active_battle_race() from public,anon;

create table if not exists public.battle_race_host_history (
  host_user_id uuid primary key references auth.users(id) on delete cascade,
  last_tile integer not null check (last_tile between 0 and 406)
);
alter table public.battle_race_host_history enable row level security;
revoke all on public.battle_race_host_history from public, anon, authenticated;

create table if not exists public.battle_race_questions (
  id smallint primary key,
  prompt text not null,
  choices jsonb not null,
  answer smallint not null check (answer between 0 and 3)
);
alter table public.battle_race_questions enable row level security;
revoke all on public.battle_race_questions from public, anon, authenticated;
insert into public.battle_race_questions (id, prompt, choices, answer) values
 (1,'走廊有人跌倒，先怎麼做？','["停下並確認狀況，必要時找老師","從旁邊跳過去","拍照取笑","裝作沒看見"]',0),
 (2,'撿到同學的錢包，怎麼處理？','["自己保管到放學","交給師長或失物招領處","拿去買飲料","丟回地上"]',1),
 (3,'排隊時朋友邀你插隊，怎麼做？','["跟著插隊","請後面的人讓位","回到隊伍後方依序排隊","假裝沒人看見"]',2),
 (4,'借用同學的文具，最合適的做法是？','["直接拿走","用完放桌上就好","先詢問，同意後使用並歸還","借到就不必還"]',2),
 (5,'發現有人在網路群組嘲笑同學，怎麼做？','["一起轉傳","提醒停止，並向可信任的大人求助","保持匿名加入","把截圖當笑話分享"]',1),
 (6,'操場上輸了比賽，可以怎麼回應？','["責怪隊友","拒絕下次參加","祝賀對手，與隊友討論改進","把球藏起來"]',2),
 (7,'看到教室的水龍頭沒關緊，怎麼做？','["關緊並提醒大家珍惜用水","當作沒看到","讓水流到下課","推給別班處理"]',0),
 (8,'不小心弄壞公用物品，怎麼做？','["藏起來","說是別人做的","主動告知師長並討論補救","繼續使用到更壞"]',2)
on conflict (id) do nothing;

create or replace function public.configure_battle_race(p_room_code text, p_candidates integer[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_room public.battle_rooms%rowtype;
  v_previous integer;
  v_tile integer;
begin
  if v_uid is null then raise exception '尚未登入帳號'; end if;
  if v_code = '' then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if (select count(distinct candidate) from unnest(p_candidates) as candidate) < 20
     or exists (select 1 from unnest(p_candidates) as candidate where candidate is null or candidate < 0 or candidate > 406) then
    return jsonb_build_object('ok', false, 'reason', 'invalid_candidates');
  end if;
  select * into v_room from public.battle_rooms
    where room_code = v_code for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if v_room.host_user_id <> v_uid then return jsonb_build_object('ok', false, 'reason', 'not_host'); end if;
  if v_room.mode <> 'realtime' or v_room.status <> 'lobby' then
    return jsonb_build_object('ok', false, 'reason', 'race_unavailable');
  end if;
  if v_room.race_state is not null then return jsonb_build_object('ok', true, 'race_state', v_room.race_state); end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_uid::text));
  select last_tile into v_previous from public.battle_race_host_history where host_user_id = v_uid;
  select candidate into v_tile from unnest(p_candidates) as candidate
    where candidate is distinct from v_previous order by pg_catalog.random() limit 1;
  insert into public.battle_race_host_history(host_user_id,last_tile) values(v_uid,v_tile)
    on conflict(host_user_id) do update set last_tile = excluded.last_tile;
  update public.battle_rooms set race_state = jsonb_build_object('status','ready','tile',v_tile), updated_at=now()
    where room_code=v_code;
  return jsonb_build_object('ok',true,'tile',v_tile);
end;
$$;

create or replace function public.start_battle_race(p_room_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_room public.battle_rooms%rowtype;
  v_position integer;
  v_roster jsonb;
  v_progress jsonb := '{}'::jsonb;
  v_player record;
begin
  if v_uid is null then raise exception '尚未登入帳號'; end if;
  if v_code = '' then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  select * into v_room from public.battle_rooms where room_code=v_code for update;
  if not found then return jsonb_build_object('ok',false,'reason','not_found'); end if;
  if v_room.status <> 'playing' or v_room.mode <> 'realtime' or coalesce(v_room.race_state->>'status', '') <> 'ready'
     or v_room.ends_at <= now() then
    return jsonb_build_object('ok',false,'reason','race_unavailable');
  end if;
  select position into v_position from public.battle_players where room_code=v_code and user_id=v_uid;
  if v_position is distinct from (v_room.race_state->>'tile')::integer then
    return jsonb_build_object('ok',false,'reason','not_on_race_tile');
  end if;
  select jsonb_agg(user_id::text order by seat_index) into v_roster from public.battle_players where room_code=v_code;
  for v_player in select user_id from public.battle_players where room_code=v_code loop
    v_progress := v_progress || jsonb_build_object(v_player.user_id::text,jsonb_build_object('step',0,'attempts',0));
  end loop;
  update public.battle_rooms set race_state=jsonb_build_object(
    'status','running','tile',v_room.race_state->'tile','startedAt',now(),
    'roster',v_roster,'progress',v_progress), updated_at=now() where room_code=v_code;
  return jsonb_build_object('ok',true);
end;
$$;

create or replace function public.get_battle_race_question(p_room_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_code text := upper(regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_status text;
  v_state jsonb;
  v_attempts integer;
  v_question public.battle_race_questions%rowtype;
begin
  if auth.uid() is null or v_code = '' then
    return jsonb_build_object('ok',false,'reason','race_unavailable');
  end if;
  select status, race_state into v_status, v_state from public.battle_rooms where room_code=v_code;
  if v_status is distinct from 'playing' or coalesce(v_state->>'status', '') <> 'running'
     or not coalesce(v_state->'roster' ? auth.uid()::text, false) then
    return jsonb_build_object('ok',false,'reason','race_unavailable');
  end if;
  v_attempts := coalesce((v_state->'progress'->auth.uid()::text->>'attempts')::integer,0);
  select * into v_question from public.battle_race_questions where id = (v_attempts % 8) + 1;
  return jsonb_build_object('ok',true,'id',v_question.id,'prompt',v_question.prompt,'choices',v_question.choices);
end;
$$;

create or replace function public.answer_battle_race(p_room_code text, p_question_id integer, p_choice integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_room public.battle_rooms%rowtype;
  v_state jsonb;
  v_attempts integer;
  v_step integer;
  v_last timestamptz;
  v_answer smallint;
  v_correct boolean;
  v_runner text;
  v_award integer;
  v_member text;
  v_started timestamptz;
begin
  if v_uid is null then raise exception '尚未登入帳號'; end if;
  if v_code = '' then return jsonb_build_object('ok',false,'reason','not_found'); end if;
  select * into v_room from public.battle_rooms where room_code=v_code for update;
  if not found then return jsonb_build_object('ok',false,'reason','not_found'); end if;
  v_state := v_room.race_state;
  if v_room.status <> 'playing' or coalesce(v_state->>'status', '') <> 'running'
     or not coalesce(v_state->'roster' ? v_uid::text, false) then
    return jsonb_build_object('ok',false,'reason','race_unavailable');
  end if;
  v_attempts := coalesce((v_state->'progress'->v_uid::text->>'attempts')::integer,0);
  v_step := coalesce((v_state->'progress'->v_uid::text->>'step')::integer,0);
  v_last := nullif(v_state->'progress'->v_uid::text->>'lastAt','')::timestamptz;
  if v_last is not null and now() < v_last + interval '2 seconds' then
    return jsonb_build_object('ok',false,'reason','too_fast');
  end if;
  if p_question_id is distinct from (v_attempts % 8) + 1 then
    return jsonb_build_object('ok',false,'reason','stale_question');
  end if;
  if p_choice is null or p_choice < 0 or p_choice > 3 then
    return jsonb_build_object('ok',false,'reason','invalid_choice');
  end if;
  select answer into v_answer from public.battle_race_questions where id=p_question_id;
  v_correct := p_choice = v_answer;
  v_step := least(10,v_step + case when v_correct then 2 else 0 end);
  v_state := jsonb_set(v_state,array['progress',v_uid::text],
    jsonb_build_object('step',v_step,'attempts',v_attempts+1,'lastAt',now()));
  if v_step >= 10 then
    select member into v_runner from jsonb_array_elements_text(v_state->'roster') as member
      where member <> v_uid::text
      order by (v_state->'progress'->member->>'step')::integer desc,
               array_position(array(select jsonb_array_elements_text(v_state->'roster')),member) asc limit 1;
    for v_member in select jsonb_array_elements_text(v_state->'roster') loop
      v_award := case when v_member=v_uid::text then 60 when v_member=v_runner then 30 else 20 end;
      update public.battle_players set coins=coins+v_award where room_code=v_code and user_id=v_member::uuid;
    end loop;
    v_state := v_state || jsonb_build_object('status','finished','winner',v_uid::text,
      'runnerUp',v_runner,'finishedAt',now());
    v_started := (v_state->>'startedAt')::timestamptz;
    update public.battle_rooms set race_state=v_state,
      ends_at=v_room.ends_at + (now()-v_started),updated_at=now() where room_code=v_code;
  else
    update public.battle_rooms set race_state=v_state,updated_at=now() where room_code=v_code;
  end if;
  return jsonb_build_object('ok',true,'correct',v_correct,'step',v_step,'finished',v_step>=10);
end;
$$;

revoke all on function public.configure_battle_race(text,integer[]) from public,anon;
revoke all on function public.start_battle_race(text) from public,anon;
revoke all on function public.get_battle_race_question(text) from public,anon;
revoke all on function public.answer_battle_race(text,integer,integer) from public,anon;
grant execute on function public.configure_battle_race(text,integer[]) to authenticated;
grant execute on function public.start_battle_race(text) to authenticated;
grant execute on function public.get_battle_race_question(text) to authenticated;
grant execute on function public.answer_battle_race(text,integer,integer) to authenticated;
