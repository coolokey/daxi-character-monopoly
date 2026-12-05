-- DEV-054：雙人數學快打。私有題表與對決表不開放直接讀取；僅 RPC 回傳去除答案的狀態。
-- 不更動 95 格土地、品德題庫及登入／排行榜 API 欄位。

create table if not exists public.duel_math_questions (
  id integer primary key check (id between 1 and 60),
  kind text not null check (kind in ('multiplication','two-digit-addition','small-addition')),
  prompt text not null unique,
  choices jsonb not null,
  answer smallint not null check (answer between 0 and 3)
);
alter table public.duel_math_questions enable row level security;
revoke all on public.duel_math_questions from public, anon, authenticated;

with operands as (
  select i,
    case when i <= 20 then 'multiplication' when i <= 40 then 'two-digit-addition' else 'small-addition' end as kind,
    case when i <= 20 then 1 + ((i-1) % 9)
         when i <= 40 then 10 + (((i-21)*19) % 90)
         else 1 + ((i-41) % 9) end as lhs,
    case when i <= 20 then 1 + (((i-1)*5 + ((i-1)/9)) % 9)
         when i <= 40 then 10 + (((i-21)*31) % 90)
         else 1 + (((i-41)*5 + ((i-41)/9)) % 9) end as rhs
  from pg_catalog.generate_series(1,60) as series(i)
), arithmetic as (
  select i,kind,lhs,rhs,
    case when kind='multiplication' then lhs*rhs else lhs+rhs end as result
  from operands
)
insert into public.duel_math_questions(id,kind,prompt,choices,answer)
select i,kind,lhs::text || case when kind='multiplication' then ' × ' else ' ＋ ' end || rhs::text || ' ＝ ？',
  case i%4
    when 0 then pg_catalog.jsonb_build_array(result::text,(result+1)::text,(result+3)::text,(result+10)::text)
    when 1 then pg_catalog.jsonb_build_array((result+1)::text,result::text,(result+3)::text,(result+10)::text)
    when 2 then pg_catalog.jsonb_build_array((result+1)::text,(result+3)::text,result::text,(result+10)::text)
    else pg_catalog.jsonb_build_array((result+1)::text,(result+3)::text,(result+10)::text,result::text)
  end,
  (i%4)::smallint
from arithmetic
on conflict (id) do update set kind=excluded.kind,prompt=excluded.prompt,choices=excluded.choices,answer=excluded.answer;

create table if not exists public.duel_matches (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('formal','practice')),
  room_code text references public.battle_rooms(room_code) on delete cascade,
  practice_code text unique check (practice_code ~ '^[A-Z0-9]{6}$'),
  tile_index integer,
  challenger_user_id uuid not null references auth.users(id) on delete cascade,
  opponent_user_id uuid references auth.users(id) on delete cascade,
  challenger_name text not null,
  opponent_name text,
  challenger_hero text not null,
  opponent_hero text,
  status text not null default 'waiting' check (status in ('waiting','playing','ended','cancelled')),
  question_ids integer[] not null default '{}',
  question_index integer not null default 0,
  eligible_users uuid[] not null default '{}',
  score_challenger integer not null default 0,
  score_opponent integer not null default 0,
  health_challenger integer not null default 50,
  health_opponent integer not null default 50,
  winner_user_id uuid,
  last_event jsonb,
  event_seq integer not null default 0,
  started_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '45 seconds'),
  check ((kind='formal' and room_code is not null and practice_code is null and opponent_user_id is not null)
      or (kind='practice' and room_code is null and practice_code is not null))
);
create index if not exists idx_duel_matches_room on public.duel_matches(room_code,created_at desc);
create index if not exists idx_duel_matches_expiry on public.duel_matches(expires_at);
alter table public.duel_matches enable row level security;
revoke all on public.duel_matches from public, anon, authenticated;
alter table public.battle_rooms add column if not exists duel_id uuid;
alter table public.battle_rooms add column if not exists duel_status text;

create or replace function public.prevent_battle_finish_during_duel()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.duel_status='playing' and new.status='finished' then
    raise exception '雙人對決進行中，請先完成或認輸返回';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_prevent_battle_finish_during_duel on public.battle_rooms;
create trigger trg_prevent_battle_finish_during_duel before update of status on public.battle_rooms
  for each row execute function public.prevent_battle_finish_during_duel();
revoke all on function public.prevent_battle_finish_during_duel() from public,anon,authenticated;

create or replace function public._duel_start(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_ids integer[];
  v_first integer;
  v_second integer;
begin
  select id into v_first from public.duel_math_questions where kind='multiplication' order by pg_catalog.random() limit 1;
  select id into v_second from public.duel_math_questions where kind='multiplication' and id<>v_first order by pg_catalog.random() limit 1;
  v_ids:=array[v_first,v_second];
  select id into v_first from public.duel_math_questions where kind='two-digit-addition' order by pg_catalog.random() limit 1;
  select id into v_second from public.duel_math_questions where kind='two-digit-addition' and id<>v_first order by pg_catalog.random() limit 1;
  v_ids:=v_ids||array[v_first,v_second];
  select id into v_first from public.duel_math_questions where kind='small-addition' order by pg_catalog.random() limit 1;
  v_ids:=v_ids||v_first;
  select pg_catalog.array_agg(id order by pg_catalog.random()) into v_ids from pg_catalog.unnest(v_ids) as question(id);
  update public.duel_matches set status='playing',question_ids=v_ids,question_index=0,
    eligible_users=array[challenger_user_id,opponent_user_id],started_at=now(),
    expires_at=now()+interval '3 minutes' where id=p_id;
  update public.battle_rooms set duel_status='playing',updated_at=now()
    where duel_id=p_id;
end;
$$;

create or replace function public.duel_create_formal(p_room_code text,p_target_user_id uuid,p_tile_index integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid:=auth.uid();
  v_code text:=upper(pg_catalog.regexp_replace(coalesce(p_room_code,''),'[^A-Za-z0-9]','','g'));
  v_room public.battle_rooms%rowtype;
  v_me public.battle_players%rowtype;
  v_them public.battle_players%rowtype;
  v_existing public.duel_matches%rowtype;
  v_id uuid;
begin
  if v_uid is null then return pg_catalog.jsonb_build_object('ok',false,'reason','login_required'); end if;
  select * into v_room from public.battle_rooms where room_code=v_code for update;
  if not found or v_room.status<>'playing' or v_room.mode<>'realtime'
      or coalesce(v_room.race_state->>'status','')='running' then
    return pg_catalog.jsonb_build_object('ok',false,'reason','room_unavailable');
  end if;
  if p_tile_index is null or p_tile_index not in (31,47,89,123,151,165,183,225,252,277,323,347,360,390) then
    return pg_catalog.jsonb_build_object('ok',false,'reason','not_on_duel_tile');
  end if;
  select * into v_me from public.battle_players where room_code=v_code and user_id=v_uid;
  select * into v_them from public.battle_players where room_code=v_code and user_id=p_target_user_id;
  if v_me.user_id is null or v_me.position is distinct from p_tile_index then
    return pg_catalog.jsonb_build_object('ok',false,'reason','not_on_duel_tile');
  end if;
  if v_them.user_id is null or p_target_user_id=v_uid then
    return pg_catalog.jsonb_build_object('ok',false,'reason','invalid_target');
  end if;
  if v_room.duel_id is not null then
    select * into v_existing from public.duel_matches where id=v_room.duel_id;
    if v_existing.status='playing' and v_existing.expires_at<=now() then
      perform public._duel_finish(v_existing.id);
      v_existing.status:='ended';
    elsif v_existing.status='waiting' and v_existing.expires_at<=now() then
      update public.duel_matches set status='cancelled' where id=v_existing.id;
      update public.battle_rooms set duel_status='cancelled' where room_code=v_code and duel_id=v_existing.id;
      v_existing.status:='cancelled';
    end if;
    if v_existing.status in ('waiting','playing') then
      return pg_catalog.jsonb_build_object('ok',false,'reason','duel_busy');
    end if;
  end if;
  select * into v_room from public.battle_rooms where room_code=v_code;
  if v_room.ends_at<=now() then
    return pg_catalog.jsonb_build_object('ok',false,'reason','room_unavailable');
  end if;
  if exists(select 1 from public.duel_matches where room_code=v_code and challenger_user_id=v_uid
            and tile_index=p_tile_index and status in ('playing','ended')) then
    return pg_catalog.jsonb_build_object('ok',false,'reason','tile_already_played');
  end if;
  insert into public.duel_matches(kind,room_code,tile_index,challenger_user_id,opponent_user_id,
    challenger_name,opponent_name,challenger_hero,opponent_hero)
  values('formal',v_code,p_tile_index,v_uid,p_target_user_id,
    v_me.nickname,v_them.nickname,v_me.hero_id,v_them.hero_id) returning id into v_id;
  update public.battle_rooms set duel_id=v_id,duel_status='waiting',updated_at=now() where room_code=v_code;
  return pg_catalog.jsonb_build_object('ok',true,'id',v_id);
end;
$$;

create or replace function public.duel_create_practice(p_name text,p_hero text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid:=auth.uid();
  v_code text;
  v_id uuid;
  v_attempt integer;
begin
  if v_uid is null then return pg_catalog.jsonb_build_object('ok',false,'reason','login_required'); end if;
  for v_attempt in 1..10 loop
    v_code:=upper(pg_catalog.substr(pg_catalog.md5(pg_catalog.random()::text || pg_catalog.clock_timestamp()::text),1,6));
    if not exists(select 1 from public.duel_matches where practice_code=v_code) then exit; end if;
  end loop;
  if exists(select 1 from public.duel_matches where practice_code=v_code) then
    return pg_catalog.jsonb_build_object('ok',false,'reason','code_unavailable');
  end if;
  insert into public.duel_matches(kind,practice_code,challenger_user_id,challenger_name,challenger_hero,expires_at)
  values('practice',v_code,v_uid,pg_catalog.left(pg_catalog.btrim(coalesce(p_name,'練習玩家')),16),
    pg_catalog.left(coalesce(p_hero,'basketball-ace'),40),now()+interval '10 minutes') returning id into v_id;
  return pg_catalog.jsonb_build_object('ok',true,'id',v_id,'code',v_code);
end;
$$;

create or replace function public.duel_join_practice(p_code text,p_name text,p_hero text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid:=auth.uid();
  v_match public.duel_matches%rowtype;
begin
  if v_uid is null then return pg_catalog.jsonb_build_object('ok',false,'reason','login_required'); end if;
  select * into v_match from public.duel_matches
    where practice_code=upper(pg_catalog.regexp_replace(coalesce(p_code,''),'[^A-Za-z0-9]','','g')) for update;
  if not found or v_match.status<>'waiting' or v_match.expires_at<=now() then
    return pg_catalog.jsonb_build_object('ok',false,'reason','room_unavailable');
  end if;
  if v_match.challenger_user_id=v_uid then
    return pg_catalog.jsonb_build_object('ok',false,'reason','same_player');
  end if;
  update public.duel_matches set opponent_user_id=v_uid,
    opponent_name=pg_catalog.left(pg_catalog.btrim(coalesce(p_name,'練習玩家')),16),
    opponent_hero=pg_catalog.left(coalesce(p_hero,'basketball-ace'),40) where id=v_match.id;
  perform public._duel_start(v_match.id);
  return pg_catalog.jsonb_build_object('ok',true,'id',v_match.id);
end;
$$;

create or replace function public.duel_accept_formal(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_match public.duel_matches%rowtype;
  v_room public.battle_rooms%rowtype;
begin
  select * into v_match from public.duel_matches where id=p_id for update;
  if not found or v_match.kind<>'formal' or v_match.status<>'waiting' or v_match.expires_at<=now()
      or v_match.opponent_user_id is distinct from auth.uid() then
    return pg_catalog.jsonb_build_object('ok',false,'reason','duel_unavailable');
  end if;
  select * into v_room from public.battle_rooms where room_code=v_match.room_code for update;
  if not found or v_room.status<>'playing' or v_room.ends_at<=now() then
    update public.duel_matches set status='cancelled' where id=p_id;
    update public.battle_rooms set duel_status='cancelled',updated_at=now() where duel_id=p_id;
    return pg_catalog.jsonb_build_object('ok',false,'reason','room_unavailable');
  end if;
  perform public._duel_start(p_id);
  return pg_catalog.jsonb_build_object('ok',true,'id',p_id);
end;
$$;

create or replace function public._duel_finish(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_match public.duel_matches%rowtype;
  v_winner uuid;
begin
  select * into v_match from public.duel_matches where id=p_id for update;
  if not found or v_match.status<>'playing' then return; end if;
  if v_match.health_challenger=0 then v_winner:=v_match.opponent_user_id;
  elsif v_match.health_opponent=0 then v_winner:=v_match.challenger_user_id;
  elsif v_match.score_challenger>v_match.score_opponent then v_winner:=v_match.challenger_user_id;
  elsif v_match.score_opponent>v_match.score_challenger then v_winner:=v_match.opponent_user_id;
  else v_winner:=null;
  end if;
  update public.duel_matches set status='ended',winner_user_id=v_winner,expires_at=now()+interval '10 minutes'
    where id=p_id;
  if v_match.kind='formal' then
    if v_winner is not null then
      update public.battle_players set coins=coins+30
        where room_code=v_match.room_code and user_id=v_winner;
    end if;
    update public.battle_rooms set duel_status='ended',ends_at=ends_at+least(now()-v_match.started_at,interval '3 minutes'),
      updated_at=now() where room_code=v_match.room_code and duel_id=p_id;
  end if;
end;
$$;

create or replace function public.duel_get_state(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_match public.duel_matches%rowtype;
  v_question public.duel_math_questions%rowtype;
begin
  if auth.uid() is null then return pg_catalog.jsonb_build_object('ok',false,'reason','login_required'); end if;
  select * into v_match from public.duel_matches where id=p_id;
  if not found or (auth.uid() is distinct from v_match.challenger_user_id
      and auth.uid() is distinct from v_match.opponent_user_id) then
    return pg_catalog.jsonb_build_object('ok',false,'reason','duel_unavailable');
  end if;
  if v_match.status='waiting' and v_match.expires_at<=now() then
    update public.duel_matches set status='cancelled' where id=p_id and status='waiting';
    update public.battle_rooms set duel_status='cancelled',updated_at=now()
      where duel_id=p_id;
  elsif v_match.status='playing' and v_match.expires_at<=now() then
    perform public._duel_finish(p_id);
  end if;
  select * into v_match from public.duel_matches where id=p_id;
  if v_match.status='playing' and v_match.question_index<5 then
    select * into v_question from public.duel_math_questions where id=v_match.question_ids[v_match.question_index+1];
  end if;
  return pg_catalog.jsonb_build_object('ok',true,'id',v_match.id,'kind',v_match.kind,
    'code',v_match.practice_code,'roomCode',v_match.room_code,'status',v_match.status,
    'challenger',pg_catalog.jsonb_build_object('id',v_match.challenger_user_id,'name',v_match.challenger_name,'hero',v_match.challenger_hero),
    'opponent',case when v_match.opponent_user_id is null then null else pg_catalog.jsonb_build_object('id',v_match.opponent_user_id,'name',v_match.opponent_name,'hero',v_match.opponent_hero) end,
    'questionIndex',v_match.question_index,'question',case when v_question.id is null then null else
      pg_catalog.jsonb_build_object('id',v_question.id,'prompt',v_question.prompt,'choices',v_question.choices) end,
    'eligible',v_match.eligible_users,'scores',pg_catalog.jsonb_build_array(v_match.score_challenger,v_match.score_opponent),
    'health',pg_catalog.jsonb_build_array(v_match.health_challenger,v_match.health_opponent),
    'winner',v_match.winner_user_id,'lastEvent',v_match.last_event,'eventSeq',v_match.event_seq,
    'expiresAt',v_match.expires_at);
end;
$$;

create or replace function public.duel_answer(p_id uuid,p_question_index integer,p_choice integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_match public.duel_matches%rowtype;
  v_uid uuid:=auth.uid();
  v_answer smallint;
  v_correct boolean;
  v_eligible uuid[];
  v_next integer;
  v_score_left integer;
  v_score_right integer;
  v_health_left integer;
  v_health_right integer;
begin
  if v_uid is null then return pg_catalog.jsonb_build_object('ok',false,'reason','login_required'); end if;
  select * into v_match from public.duel_matches where id=p_id for update;
  if not found or v_match.status<>'playing' or v_match.expires_at<=now()
      or v_match.question_index is distinct from p_question_index
      or not (v_uid=any(v_match.eligible_users)) or p_choice is null or p_choice<0 or p_choice>3 then
    return pg_catalog.jsonb_build_object('ok',false,'reason','answer_unavailable');
  end if;
  select answer into v_answer from public.duel_math_questions where id=v_match.question_ids[p_question_index+1];
  v_correct:=p_choice=v_answer;
  v_eligible:=v_match.eligible_users;
  v_next:=v_match.question_index;
  v_score_left:=v_match.score_challenger;
  v_score_right:=v_match.score_opponent;
  v_health_left:=v_match.health_challenger;
  v_health_right:=v_match.health_opponent;
  if v_correct then
    if v_uid=v_match.challenger_user_id then
      v_score_left:=v_score_left+1;v_health_right:=greatest(0,v_health_right-10);
    else
      v_score_right:=v_score_right+1;v_health_left:=greatest(0,v_health_left-10);
    end if;
    v_next:=v_next+1;
  else
    v_eligible:=pg_catalog.array_remove(v_eligible,v_uid);
    if coalesce(pg_catalog.array_length(v_eligible,1),0)=0 then v_next:=v_next+1; end if;
  end if;
  if v_next<>v_match.question_index then
    v_eligible:=array[v_match.challenger_user_id,v_match.opponent_user_id];
  end if;
  update public.duel_matches set question_index=v_next,eligible_users=v_eligible,
    score_challenger=v_score_left,score_opponent=v_score_right,
    health_challenger=v_health_left,health_opponent=v_health_right,
    event_seq=event_seq+1,last_event=pg_catalog.jsonb_build_object('seq',event_seq+1,
      'player',v_uid,'correct',v_correct,'questionIndex',p_question_index,'advanced',v_next<>p_question_index)
    where id=p_id;
  if v_next>=5 or v_health_left=0 or v_health_right=0 then perform public._duel_finish(p_id); end if;
  return public.duel_get_state(p_id);
end;
$$;

create or replace function public.duel_cancel(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_match public.duel_matches%rowtype;
begin
  select * into v_match from public.duel_matches where id=p_id for update;
  if not found or (auth.uid() is distinct from v_match.challenger_user_id
      and auth.uid() is distinct from v_match.opponent_user_id) then
    return pg_catalog.jsonb_build_object('ok',false,'reason','duel_unavailable');
  end if;
  if v_match.status='playing' then
    if auth.uid()=v_match.challenger_user_id then
      update public.duel_matches set health_challenger=0 where id=p_id;
    else
      update public.duel_matches set health_opponent=0 where id=p_id;
    end if;
    perform public._duel_finish(p_id);
  elsif v_match.status='waiting' then
    update public.duel_matches set status='cancelled',expires_at=now()+interval '10 minutes' where id=p_id;
    update public.battle_rooms set duel_status='cancelled',updated_at=now() where duel_id=p_id;
  end if;
  return public.duel_get_state(p_id);
end;
$$;

revoke all on function public._duel_start(uuid) from public,anon,authenticated;
revoke all on function public._duel_finish(uuid) from public,anon,authenticated;
revoke all on function public.duel_create_formal(text,uuid,integer) from public,anon;
revoke all on function public.duel_create_practice(text,text) from public,anon;
revoke all on function public.duel_join_practice(text,text,text) from public,anon;
revoke all on function public.duel_accept_formal(uuid) from public,anon;
revoke all on function public.duel_get_state(uuid) from public,anon;
revoke all on function public.duel_answer(uuid,integer,integer) from public,anon;
revoke all on function public.duel_cancel(uuid) from public,anon;
grant execute on function public.duel_create_formal(text,uuid,integer) to authenticated;
grant execute on function public.duel_create_practice(text,text) to authenticated;
grant execute on function public.duel_join_practice(text,text,text) to authenticated;
grant execute on function public.duel_accept_formal(uuid) to authenticated;
grant execute on function public.duel_get_state(uuid) to authenticated;
grant execute on function public.duel_answer(uuid,integer,integer) to authenticated;
grant execute on function public.duel_cancel(uuid) to authenticated;
