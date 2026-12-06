-- Explicit game choices. Old rooms keep NULL and the legacy presentation fallback.
begin;
alter table public.duel_matches add column if not exists game_mode text
  check (game_mode in ('duel','tug','tank'));
alter table public.duel_matches add column if not exists pending_shot jsonb;

create or replace function public.duel_create_practice_mode(p_name text,p_hero text,p_game_mode text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_result jsonb;
begin
  if p_game_mode is null or p_game_mode not in ('duel','tug','tank') then
    return pg_catalog.jsonb_build_object('ok',false,'reason','invalid_game_mode');
  end if;
  v_result:=public.duel_create_practice(p_name,p_hero);
  if (v_result->>'ok')::boolean then
    update public.duel_matches set game_mode=p_game_mode where id=(v_result->>'id')::uuid;
  end if;
  return v_result;
end;
$$;
create or replace function public.duel_create_formal_mode(p_room_code text,p_target_user_id uuid,p_tile_index integer,p_game_mode text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_result jsonb;
begin
  if p_game_mode is null or p_game_mode not in ('duel','tug','tank') then
    return pg_catalog.jsonb_build_object('ok',false,'reason','invalid_game_mode');
  end if;
  v_result:=public.duel_create_formal(p_room_code,p_target_user_id,p_tile_index);
  if (v_result->>'ok')::boolean then
    update public.duel_matches set game_mode=p_game_mode where id=(v_result->>'id')::uuid;
  end if;
  return v_result;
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
    'pendingShot',v_match.pending_shot,'gameMode',v_match.game_mode,'expiresAt',v_match.expires_at);
end;
$$;


revoke all on function public.duel_create_practice_mode(text,text,text) from public,anon;
revoke all on function public.duel_create_formal_mode(text,uuid,integer,text) from public,anon;
grant execute on function public.duel_create_practice_mode(text,text,text) to authenticated;
grant execute on function public.duel_create_formal_mode(text,uuid,integer,text) to authenticated;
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
  if v_correct and v_match.game_mode='tank' then
    update public.duel_matches set eligible_users='{}'::uuid[],pending_shot=pg_catalog.jsonb_build_object('player',v_uid),
      event_seq=event_seq+1,last_event=pg_catalog.jsonb_build_object('seq',event_seq+1,'player',v_uid,
      'correct',true,'kind','aim','questionIndex',p_question_index) where id=p_id;
    return public.duel_get_state(p_id);
  end if;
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
  elsif v_match.game_mode='tank' and v_match.health_challenger>v_match.health_opponent then v_winner:=v_match.challenger_user_id;
  elsif v_match.game_mode='tank' and v_match.health_opponent>v_match.health_challenger then v_winner:=v_match.opponent_user_id;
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


create or replace function public.duel_tank_fire(p_id uuid,p_angle double precision,p_power double precision)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_match public.duel_matches%rowtype; v_uid uuid:=auth.uid();
  v_distance double precision; v_landing double precision; v_miss double precision; v_damage integer;
begin
  if v_uid is null then return pg_catalog.jsonb_build_object('ok',false,'reason','login_required'); end if;
  select * into v_match from public.duel_matches where id=p_id for update;
  if not found or v_match.status<>'playing' or v_match.expires_at<=now() or v_match.game_mode<>'tank'
    or v_match.pending_shot->>'player' is distinct from v_uid::text then
    return pg_catalog.jsonb_build_object('ok',false,'reason','shot_unavailable');
  end if;
  if p_angle is null or p_power is null or not (p_angle between 15 and 75) or not (p_power between 30 and 75) then
    return pg_catalog.jsonb_build_object('ok',false,'reason','invalid_aim');
  end if;
  v_distance:=240+(v_match.question_index%3)*30;
  v_landing:=p_power*p_power*pg_catalog.sin(p_angle*pg_catalog.pi()/90)/9.8;
  v_miss:=pg_catalog.abs(v_landing-v_distance);
  v_damage:=case when v_miss<=14 then 10 when v_miss<=32 then 5 else 0 end;
  update public.duel_matches set pending_shot=null,question_index=question_index+1,
    eligible_users=array[challenger_user_id,opponent_user_id],
    score_challenger=score_challenger+case when v_uid=challenger_user_id and v_damage>0 then 1 else 0 end,
    score_opponent=score_opponent+case when v_uid=opponent_user_id and v_damage>0 then 1 else 0 end,
    health_challenger=greatest(0,health_challenger-case when v_uid=opponent_user_id then v_damage else 0 end),
    health_opponent=greatest(0,health_opponent-case when v_uid=challenger_user_id then v_damage else 0 end),
    event_seq=event_seq+1,last_event=pg_catalog.jsonb_build_object('seq',event_seq+1,'player',v_uid,
      'kind','shot','correct',v_damage>0,'answeredCorrect',true,'hit',v_damage>0,'damage',v_damage,
      'angle',p_angle,'power',p_power,'landing',v_landing,'distance',v_distance,'questionIndex',question_index)
    where id=p_id;
  select * into v_match from public.duel_matches where id=p_id;
  if v_match.question_index>=5 or v_match.health_challenger=0 or v_match.health_opponent=0 then perform public._duel_finish(p_id); end if;
  return public.duel_get_state(p_id);
end;
$$;
revoke all on function public.duel_tank_fire(uuid,double precision,double precision) from public,anon;
grant execute on function public.duel_tank_fire(uuid,double precision,double precision) to authenticated;

create or replace function public.duel_join_practice_mode(p_code text,p_name text,p_hero text,p_game_mode text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_mode text;
begin
  if auth.uid() is null then return pg_catalog.jsonb_build_object('ok',false,'reason','login_required'); end if;
  if p_game_mode is null or p_game_mode not in ('duel','tug','tank') then
    return pg_catalog.jsonb_build_object('ok',false,'reason','invalid_game_mode');
  end if;
  select game_mode into v_mode from public.duel_matches where practice_code=upper(pg_catalog.regexp_replace(coalesce(p_code,''),'[^A-Za-z0-9]','','g')) for update;
  if v_mode is not null and v_mode<>p_game_mode then return pg_catalog.jsonb_build_object('ok',false,'reason','mode_mismatch'); end if;
  return public.duel_join_practice(p_code,p_name,p_hero);
end;
$$;
revoke all on function public.duel_join_practice_mode(text,text,text,text) from public,anon;
grant execute on function public.duel_join_practice_mode(text,text,text,text) to authenticated;
notify pgrst, 'reload schema';
commit;
