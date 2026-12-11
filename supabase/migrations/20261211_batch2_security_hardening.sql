-- Batch 2（#3、#20、#21）：後端防作弊原子 RPC、RLS 最小權限收斂、雲端存檔樂觀鎖、對戰金幣扣除與 PIN 鎖定／教師重設
-- 注意：本檔為未套用之正式遷移草稿，待老師審閱並執行測試資料清理後再套用至正式 Supabase。
-- 設計準則：不依賴 DROP 破壞性語句；所有 SECURITY DEFINER 皆鎖定 set search_path = '' 並明確驗證 auth.uid()。

begin;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- ============================================================================
-- 1. 伺服器端權威價格與棋盤位置查表（與 src/data.js、src/booths.js 完全對齊）
-- ============================================================================

create or replace function private.battle_room_price(p_room_id text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_room_id
    when 'art-4f' then 120
    when '706' then 110 when '707' then 110 when '708' then 110
    when '806' then 110 when '808' then 110 when '809' then 110
    when '901' then 110 when '902' then 110 when '903' then 110
    when 'lang-lab' then 110 when 'spec-staff-back' then 110 when 'spec-staff-3' then 110
    when 'teacher-study' then 110 when 'woodwork-front' then 110 when 'boardgame' then 110
    when 'native-lang' then 110 when 'drama-room' then 110 when 'inter-disc' then 110
    when 'sped-classroom' then 110 when 'new7-staff' then 110 when 'music-3f' then 110
    when '702' then 100 when '703' then 100 when '704' then 100 when '705' then 100
    when '801' then 100 when '802' then 100 when '803' then 100 when '804' then 100
    when '805' then 100 when '807' then 100 when '904' then 100 when '905' then 100
    when 'general' then 100 when 'personnel-accounting' then 100 when 'accounting' then 100
    when 'reception' then 100 when 'academic' then 100 when 'principal' then 100
    when 'mid-325' then 100 when 'mid-324' then 100 when 'math-research' then 100
    when 'g9-clubs' then 100 when 'math-lab' then 100 when 'pe-office' then 100
    when 'pe-storage' then 100 when 'tech-nw-2' then 100 when 'physics-lab' then 100
    when 'maker-lab' then 100 when 'tech-smart' then 100 when 'computer-lab-2' then 100
    when 'music-2f' then 100 when 'collab-conf' then 100 when 'large-computer' then 100
    when 'multi-622' then 100 when 'it-server' then 100 when 'gym-balcony' then 100
    when '701' then 90 when '709' then 90 when '906' then 90 when '907' then 90
    when '908' then 90 when '909' then 90 when 'admin-reception-1f' then 90
    when 'student-affairs' then 90 when 'coach-room' then 90 when 'admin-g89-staff' then 90
    when 'admin-g89-staff-east' then 90 when 'kindergarten' then 90 when 'mid-315' then 90
    when 'wood-craft-206' then 90 when 'woodwork-1' then 90 when 'mid-311' then 90
    when 'new7-meeting' then 90 when 'resource-room' then 90 when 'sped-leader' then 90
    when 'health' then 90 when 'coop' then 90 when 'audiovisual-1f' then 90
    when 'life-tech-1' then 90 when 'tech-sw-1' then 90 when 'life-tech-2' then 90
    when 'computer-lab-1' then 90 when 'broadwood' then 90 when 'history-room' then 90
    when 'food-classroom' then 90 when 'sped-614' then 90 when 'sped-office' then 90
    when 'sped-612' then 90 when 'library' then 90 when 'recycling' then 90
    when 'gym' then 90 when 'weight-room' then 90 when 'fire-room' then 90
    else null::integer
  end;
$$;

create or replace function private.battle_room_tile(p_room_id text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_room_id
    when 'admin-reception-1f' then 17 when 'student-affairs' then 18
    when 'coach-room' then 19 when 'admin-g89-staff' then 20
    when 'admin-g89-staff-east' then 21 when 'principal' then 25
    when 'academic' then 26 when 'reception' then 27
    when 'accounting' then 28 when 'personnel-accounting' then 29
    when 'general' then 30 when 'lang-lab' then 33
    when 'spec-staff-back' then 34 when 'spec-staff-3' then 35
    when 'teacher-study' then 36 when '906' then 48
    when '907' then 49 when '908' then 50
    when '905' then 53 when '904' then 54
    when 'g9-clubs' then 55 when '901' then 58
    when '902' then 59 when '903' then 60
    when 'mid-315' then 68 when 'wood-craft-206' then 69
    when '909' then 70 when 'woodwork-1' then 71
    when 'mid-311' then 72 when '804' then 75
    when '805' then 76 when 'math-research' then 77
    when 'mid-324' then 78 when 'mid-325' then 79
    when 'native-lang' then 82 when 'drama-room' then 83
    when 'inter-disc' then 84 when '809' then 85
    when 'kindergarten' then 96 when '803' then 102
    when '802' then 103 when '801' then 104
    when '807' then 105 when 'woodwork-front' then 108
    when '806' then 109 when '808' then 110
    when 'boardgame' then 111 when 'gym' then 135
    when 'weight-room' then 136 when 'fire-room' then 137
    when 'gym-balcony' then 142 when 'recycling' then 152
    when 'broadwood' then 190 when 'music-2f' then 193
    when 'music-3f' then 196 when 'art-4f' then 199
    when 'audiovisual-1f' then 210 when 'life-tech-1' then 211
    when 'tech-sw-1' then 212 when 'life-tech-2' then 213
    when 'computer-lab-1' then 214 when 'computer-lab-2' then 217
    when 'tech-smart' then 218 when 'maker-lab' then 219
    when 'physics-lab' then 220 when 'tech-nw-2' then 221
    when 'history-room' then 236 when 'food-classroom' then 237
    when 'sped-614' then 238 when 'sped-office' then 239
    when 'sped-612' then 240 when 'library' then 241
    when 'it-server' then 246 when 'multi-622' then 247
    when 'large-computer' then 248 when 'collab-conf' then 249
    when 'new7-meeting' then 258 when '709' then 259
    when '701' then 260 when 'resource-room' then 261
    when 'sped-leader' then 262 when '705' then 265
    when '704' then 266 when '703' then 267
    when '702' then 268 when 'math-lab' then 269
    when 'sped-classroom' then 272 when '706' then 273
    when '707' then 274 when '708' then 275
    when 'new7-staff' then 276 when 'health' then 313
    when 'coop' then 314 when 'pe-storage' then 317
    when 'pe-office' then 318
    else null::integer
  end;
$$;

create or replace function private.is_open_booth_tile(p_tile_index integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_tile_index = any(array[
    2,3,5,6,8,9,11,12,14,15,16,22,23,31,37,39,42,44,45,47,51,61,62,63,65,66,67,
    73,80,86,87,89,90,92,93,97,98,99,100,106,112,113,114,116,117,119,120,121,
    123,124,126,128,129,131,132,138,140,141,143,144,146,147,149,150,151,153,
    155,156,157,158,159,161,165,167,168,170,171,172,173,176,177,178,180,181,
    182,183,185,186,188,189,191,194,197,200,201,204,206,207,209,215,222,224,
    225,227,228,230,231,233,234,235,242,244,245,250,252,254,255,257,263,270,
    277,278,279,282,284,285,287,288,290,291,292,295,296,297,298,300,302,303,
    305,308,309,311,312,319,320,321,323,326,327,329,330,332,333,334,335,336,
    338,339,340,341,343,344,345,346,347,349,350,351,353,354,356,359,360,361,
    362,363,365,366,368,369,371,372,373,374,375,377,378,380,381,384,385,386,
    387,389,390,392,393,396,397,398,401,402,404,405,406,407,408,409,410,411,
    412,413,414,416,419,420,422,423,425,427,428,429,431,434,435,437,438,439,
    440,441,443
  ]::integer[]);
$$;

create or replace function private.battle_booth_price(p_booth_type text, p_target_level smallint)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
    when p_target_level = 1 then
      case p_booth_type
        when 'milk-tea' then 80
        when 'book-swap' then 90
        when 'ring-toss' then 100
        when 'tofu-craft' then 110
        else null::integer
      end
    when p_target_level = 2 then 40
    when p_target_level = 3 then 55
    else null::integer
  end;
$$;

revoke all on function private.battle_room_price(text) from public, anon, authenticated;
revoke all on function private.battle_room_tile(text) from public, anon, authenticated;
revoke all on function private.is_open_booth_tile(integer) from public, anon, authenticated;
revoke all on function private.battle_booth_price(text, smallint) from public, anon, authenticated;

-- ============================================================================
-- 2. 問題 #3a/#3b/#3e：週榜與每日快閃後端原子化 + 權限回收
-- ============================================================================

create or replace function private.guard_public_profile_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_allow text := pg_catalog.current_setting('app.allow_profile_stats', true);
begin
  if new.user_id is distinct from old.user_id then
    raise exception '禁止變更帳號識別碼';
  end if;

  if coalesce(v_allow, '') <> '1' and (
     new.class_code is distinct from old.class_code
     or new.streak_days is distinct from old.streak_days
     or new.last_blitz_date is distinct from old.last_blitz_date
     or new.freeze_used_week is distinct from old.freeze_used_week
     or new.gacha_coins is distinct from old.gacha_coins
     or new.unlocked_landmarks is distinct from old.unlocked_landmarks
  ) then
    raise exception '成績、連勝、金幣與地標紀錄必須經由伺服器驗證 RPC 更新';
  end if;

  return new;
end;
$$;
revoke all on function private.guard_public_profile_update() from public, anon, authenticated;

create or replace trigger trg_guard_public_profile_update
  before update on public.public_profiles
  for each row
  execute function private.guard_public_profile_update();

-- 收回前端對排行榜成績表與個人統計欄位之直接寫入權限
revoke insert, update on public.weekly_stats from public, anon, authenticated;
revoke insert, update on public.daily_blitz_runs from public, anon, authenticated;
revoke insert, update on public.solved_questions from public, anon, authenticated;
revoke insert, update on public.public_profiles from public, anon, authenticated;
grant update (nickname, hero_id, updated_at) on public.public_profiles to authenticated;

create or replace function public.ensure_student_profile_atomic(
  p_class_code text,
  p_seat_no smallint default 1,
  p_nickname text default '大溪探險家',
  p_hero_id text default 'basketball-ace',
  p_auth_mode text default 'google'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_cls text := trim(coalesce(p_class_code, ''));
  v_nick text := left(trim(coalesce(p_nickname, '')), 16);
  v_hero text := case when p_hero_id = any(private.valid_battle_hero_ids()) then p_hero_id else 'basketball-ace' end;
  v_seat smallint := greatest(1::smallint, least(45::smallint, coalesce(p_seat_no, 1::smallint)));
  v_mode text := case when p_auth_mode in ('google', 'class-pin') then p_auth_mode else 'google' end;
  v_date date := (now() at time zone 'Asia/Taipei')::date;
  v_week text := pg_catalog.to_char(v_date, 'IYYY-"W"IW');
  v_row public.public_profiles%rowtype;
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;
  if v_cls !~ '^[789][0-9]{2}$' then
    v_cls := '803';
  end if;
  if char_length(v_nick) < 1 then
    v_nick := '大溪探險家';
  end if;

  perform pg_catalog.set_config('app.allow_profile_stats', '1', true);

  insert into public.public_profiles (user_id, class_code, nickname, hero_id)
  values (v_uid, v_cls, v_nick, v_hero)
  on conflict (user_id) do update
    set class_code = excluded.class_code,
        nickname = excluded.nickname,
        hero_id = excluded.hero_id,
        updated_at = now()
  returning * into v_row;

  insert into public.private_student_meta (user_id, seat_no, auth_mode, updated_at)
  values (v_uid, v_seat, v_mode, now())
  on conflict (user_id) do update
    set seat_no = excluded.seat_no,
        auth_mode = excluded.auth_mode,
        updated_at = now();

  insert into public.weekly_stats (week_key, user_id, class_code, league_group)
  values (v_week, v_uid, v_row.class_code, 1)
  on conflict (week_key, user_id) do nothing;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'profile', to_jsonb(v_row),
    'auth_mode', v_mode
  );
end;
$$;

create or replace function public.submit_daily_blitz_atomic(
  p_question_ids text[],
  p_first_try_count smallint,
  p_elapsed_ms integer,
  p_first_try_results boolean[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_prof public.public_profiles%rowtype;
  v_date date := (now() at time zone 'Asia/Taipei')::date;
  v_week text := pg_catalog.to_char(v_date, 'IYYY-"W"IW');
  v_clean_first_try smallint := greatest(0::smallint, least(3::smallint, coalesce(p_first_try_count, 0::smallint)));
  v_elapsed integer := greatest(4500, coalesce(p_elapsed_ms, 4500));
  v_points integer;
  v_coins integer := 75; -- 3 * 15 + 30
  v_streak integer;
  v_freeze text;
  v_used_freeze boolean := false;
  v_solved_total integer := 0;
  v_idx integer;
  v_qid text;
  v_first_try_flag boolean;
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;
  if p_question_ids is null or cardinality(p_question_ids) <> 3 then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_question_count');
  end if;
  if coalesce(p_elapsed_ms, 0) < 4500 then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'elapsed_too_short');
  end if;
  if exists (select 1 from unnest(p_question_ids) as q where trim(coalesce(q, '')) = '') then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_question_id');
  end if;
  if (select count(distinct q) from unnest(p_question_ids) as q) <> 3 then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'duplicate_questions');
  end if;

  select * into v_prof
  from public.public_profiles
  where user_id = v_uid
  for update;

  if not found then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'profile_not_found');
  end if;

  if v_prof.last_blitz_date = v_date then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'already_completed_today');
  end if;

  v_points := least(120, (3 * 20) + (v_clean_first_try * 10) + 30);

  if v_prof.last_blitz_date is null then
    v_streak := 1;
    v_freeze := v_prof.freeze_used_week;
  elsif v_prof.last_blitz_date = v_date - 1 then
    v_streak := coalesce(v_prof.streak_days, 0) + 1;
    v_freeze := v_prof.freeze_used_week;
  elsif v_prof.last_blitz_date = v_date - 2 and v_prof.freeze_used_week is distinct from v_week then
    v_streak := coalesce(v_prof.streak_days, 0) + 1;
    v_freeze := v_week;
    v_used_freeze := true;
  else
    v_streak := 1;
    v_freeze := v_prof.freeze_used_week;
  end if;

  insert into public.daily_blitz_runs (
    user_id, blitz_date, question_ids, first_try_correct, elapsed_ms, points_awarded
  ) values (
    v_uid, v_date, p_question_ids, v_clean_first_try, v_elapsed, v_points
  );

  for v_idx in 1..3 loop
    v_qid := left(trim(p_question_ids[v_idx]), 80);
    v_first_try_flag := case
      when p_first_try_results is not null and cardinality(p_first_try_results) >= v_idx then coalesce(p_first_try_results[v_idx], false)
      else v_clean_first_try >= v_idx
    end;
    insert into public.solved_questions (user_id, question_id, first_try_correct)
    values (v_uid, v_qid, v_first_try_flag)
    on conflict (user_id, question_id) do update
      set first_try_correct = public.solved_questions.first_try_correct or excluded.first_try_correct;
  end loop;

  select count(*)::integer into v_solved_total
  from public.solved_questions
  where user_id = v_uid;

  perform pg_catalog.set_config('app.allow_profile_stats', '1', true);

  update public.public_profiles
  set streak_days = v_streak,
      last_blitz_date = v_date,
      freeze_used_week = v_freeze,
      gacha_coins = coalesce(gacha_coins, 0) + v_coins,
      updated_at = now()
  where user_id = v_uid;

  insert into public.weekly_stats (
    week_key, user_id, class_code, league_group, weekly_points,
    helper_points, unique_correct_count, daily_board_points, daily_board_date, updated_at
  ) values (
    v_week, v_uid, v_prof.class_code, 1, v_points,
    0, v_solved_total, 0, v_date, now()
  )
  on conflict (week_key, user_id) do update
    set weekly_points = public.weekly_stats.weekly_points + v_points,
        unique_correct_count = v_solved_total,
        updated_at = now();

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'date_key', to_char(v_date, 'YYYY-MM-DD'),
    'week_key', v_week,
    'points_awarded', v_points,
    'coins_awarded', v_coins,
    'first_try_count', v_clean_first_try,
    'streak_days', v_streak,
    'used_freeze', v_used_freeze,
    'unique_correct_count', v_solved_total
  );
exception
  when unique_violation then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'already_completed_today');
end;
$$;

create or replace function public.record_board_activity_atomic(
  p_points_delta integer default 0,
  p_helper_delta integer default 0,
  p_solved_question_id text default null,
  p_first_try boolean default true,
  p_unlocked_landmarks text[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_prof public.public_profiles%rowtype;
  v_date date := (now() at time zone 'Asia/Taipei')::date;
  v_week text := pg_catalog.to_char(v_date, 'IYYY-"W"IW');
  v_req_pts integer := greatest(0, least(90, coalesce(p_points_delta, 0)));
  v_req_helper integer := greatest(0, least(10, coalesce(p_helper_delta, 0)));
  v_qid text := left(trim(coalesce(p_solved_question_id, '')), 80);
  v_used_today integer := 0;
  v_granted_pts integer := 0;
  v_next_daily integer := 0;
  v_solved_total integer := 0;
  v_merged_landmarks text[];
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;

  select * into v_prof
  from public.public_profiles
  where user_id = v_uid
  for update;

  if not found then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'profile_not_found');
  end if;

  if p_unlocked_landmarks is not null and cardinality(p_unlocked_landmarks) > 0 then
    select coalesce(array_agg(distinct lm), '{}'::text[]) into v_merged_landmarks
    from (
      select unnest(coalesce(v_prof.unlocked_landmarks, '{}'::text[])) as lm
      union
      select lm_in as lm
      from unnest(p_unlocked_landmarks) as lm_in
      where lm_in = any(private.valid_battle_landmarks())
    ) t;

    v_merged_landmarks := coalesce(v_merged_landmarks[1:5], '{}'::text[]);
    if v_merged_landmarks is distinct from v_prof.unlocked_landmarks then
      perform pg_catalog.set_config('app.allow_profile_stats', '1', true);
      update public.public_profiles
      set unlocked_landmarks = v_merged_landmarks,
          updated_at = now()
      where user_id = v_uid;
    end if;
  else
    v_merged_landmarks := coalesce(v_prof.unlocked_landmarks, '{}'::text[]);
  end if;

  if v_qid <> '' then
    insert into public.solved_questions (user_id, question_id, first_try_correct)
    values (v_uid, v_qid, coalesce(p_first_try, true))
    on conflict (user_id, question_id) do update
      set first_try_correct = public.solved_questions.first_try_correct or excluded.first_try_correct;
  end if;

  select count(*)::integer into v_solved_total
  from public.solved_questions
  where user_id = v_uid;

  insert into public.weekly_stats (
    week_key, user_id, class_code, league_group, weekly_points,
    helper_points, unique_correct_count, daily_board_points, daily_board_date, updated_at
  ) values (
    v_week, v_uid, v_prof.class_code, 1, 0,
    0, v_solved_total, 0, v_date, now()
  )
  on conflict (week_key, user_id) do nothing;

  select case when w.daily_board_date = v_date then coalesce(w.daily_board_points, 0) else 0 end
  into v_used_today
  from public.weekly_stats w
  where w.week_key = v_week and w.user_id = v_uid
  for update;

  v_granted_pts := least(greatest(0, 200 - v_used_today), v_req_pts);
  v_next_daily := v_used_today + v_granted_pts;

  update public.weekly_stats
  set weekly_points = weekly_points + v_granted_pts,
      helper_points = helper_points + v_req_helper,
      unique_correct_count = v_solved_total,
      daily_board_points = v_next_daily,
      daily_board_date = v_date,
      updated_at = now()
  where week_key = v_week and user_id = v_uid;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'granted', v_granted_pts,
    'dailyBoardPoints', v_next_daily,
    'dailyBoardDate', to_char(v_date, 'YYYY-MM-DD'),
    'capped', v_granted_pts < v_req_pts,
    'unlockedLandmarks', v_merged_landmarks
  );
end;
$$;

-- ============================================================================
-- 3. 問題 #20：雲端存檔樂觀鎖（版本時間戳衝突偵測）
-- ============================================================================

revoke insert, update on public.cloud_saves from public, anon, authenticated;

create or replace function public.save_cloud_game_if_latest(
  p_save_version integer,
  p_payload jsonb,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_existing public.cloud_saves%rowtype;
  v_now timestamptz := now();
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;
  if coalesce(p_save_version, 0) <> 4 or p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_save_payload');
  end if;

  select * into v_existing
  from public.cloud_saves
  where user_id = v_uid
  for update;

  if found and p_expected_updated_at is not null
     and date_trunc('milliseconds', v_existing.updated_at) > date_trunc('milliseconds', p_expected_updated_at) then
    return pg_catalog.jsonb_build_object(
      'ok', false,
      'conflict', true,
      'server_updated_at', v_existing.updated_at,
      'server_payload', v_existing.payload
    );
  end if;

  insert into public.cloud_saves (user_id, save_version, payload, updated_at)
  values (v_uid, p_save_version, p_payload, v_now)
  on conflict (user_id) do update
    set save_version = excluded.save_version,
        payload = excluded.payload,
        updated_at = v_now;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'conflict', false,
    'updated_at', v_now
  );
end;
$$;

-- ============================================================================
-- 4. 問題 #3a/#3b/#3c/#3d：對戰金幣保護、贈幣扣款冷卻上限防重、領地／攤位位置與付款驗證
-- ============================================================================

alter table public.battle_players
  add column if not exists sent_coins integer not null default 0 check (sent_coins >= 0 and sent_coins <= 1000000),
  add column if not exists last_peer_transfer_at timestamptz,
  add column if not exists last_permit_room_id text,
  add column if not exists last_permit_turn integer,
  add column if not exists last_permit_at timestamptz,
  add column if not exists last_reward_at timestamptz,
  add column if not exists last_landmark_share_at timestamptz,
  add column if not exists toolkit_credits integer not null default 0 check (toolkit_credits >= 0 and toolkit_credits <= 5);

create table if not exists public.battle_coin_transfers (
  id uuid primary key default gen_random_uuid(),
  idempotency_key uuid unique,
  room_code text not null references public.battle_rooms(room_code) on delete cascade,
  sender_user_id uuid not null references auth.users(id) on delete cascade,
  target_user_id uuid not null references auth.users(id) on delete cascade,
  amount integer not null check (amount between 1 and 60),
  reason text,
  created_at timestamptz not null default now()
);
create index if not exists idx_battle_coin_transfers_room_sender
  on public.battle_coin_transfers (room_code, sender_user_id, created_at desc);

alter table public.battle_coin_transfers enable row level security;
revoke all on public.battle_coin_transfers from public, anon, authenticated;
grant select on public.battle_coin_transfers to authenticated;

create policy "battle_coin_transfers_select_participant"
  on public.battle_coin_transfers for select
  to authenticated
  using (
    (select auth.uid()) = sender_user_id
    or (select auth.uid()) = target_user_id
  );

create or replace function private.recompute_battle_player_score(
  p_room public.battle_rooms,
  p_player public.battle_players
)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_uid_txt text := p_player.user_id::text;
  v_owned_rooms integer := 0;
  v_decor_levels integer := 0;
  v_prop_landmarks integer := 0;
  v_owned_booths integer := 0;
  v_booth_levels integer := 0;
  v_prop_key text;
  v_prop_val jsonb;
  v_booth_key text;
  v_booth_val jsonb;
begin
  for v_prop_key, v_prop_val in
    select key, value from jsonb_each(coalesce(p_room.properties, '{}'::jsonb))
  loop
    if coalesce(v_prop_val->>'ownerUserId', '') = v_uid_txt
       or (coalesce(v_prop_val->>'ownerUserId', '') = '' and coalesce((v_prop_val->>'owner')::int, -1) = p_player.seat_index) then
      v_owned_rooms := v_owned_rooms + 1;
      v_decor_levels := v_decor_levels + greatest(0, least(3, coalesce((v_prop_val->>'level')::int, 0)));
      if coalesce(v_prop_val->>'landmark', '') <> '' then
        v_prop_landmarks := v_prop_landmarks + 1;
      end if;
    end if;
  end loop;

  for v_booth_key, v_booth_val in
    select key, value from jsonb_each(coalesce(p_room.booths, '{}'::jsonb))
  loop
    if coalesce(v_booth_val->>'ownerUserId', '') = v_uid_txt
       or (coalesce(v_booth_val->>'ownerUserId', '') = '' and coalesce((v_booth_val->>'owner')::int, -1) = p_player.seat_index) then
      v_owned_booths := v_owned_booths + 1;
      v_booth_levels := v_booth_levels + greatest(1, least(3, coalesce((v_booth_val->>'level')::int, 1)));
    end if;
  end loop;

  return (coalesce(p_player.stars, 0) * 40)
    + (v_owned_rooms * 50)
    + (v_decor_levels * 20)
    + (v_prop_landmarks * 35)
    + (v_owned_booths * 25)
    + (v_booth_levels * 20)
    + (greatest(0, coalesce(p_player.helper_count, 0)) * 20)
    + floor(greatest(0, coalesce(p_player.coins, 0)) / 20.0)::integer
    + (greatest(0, coalesce(p_player.laps, 0)) * 45);
end;
$$;
revoke all on function private.recompute_battle_player_score(public.battle_rooms, public.battle_players) from public, anon, authenticated;

-- 收回前端對 battle_players 戰績／金幣／星星／分數／地標的直接 UPDATE 授權，僅保留位置與預備狀態
revoke update on public.battle_players from authenticated;
grant update (hero_id, position, is_ready, last_seen_at) on public.battle_players to authenticated;

create or replace function private.guard_battle_player_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_bad_landmark boolean;
  v_allow_peer text := pg_catalog.current_setting('app.allow_peer_coins', true);
  v_allow_battle text := pg_catalog.current_setting('app.allow_battle_mutation', true);
  v_trusted boolean := coalesce(v_allow_battle, '') = '1' or coalesce(v_allow_peer, '') = '1';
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

  if not v_trusted and (
     new.coins is distinct from old.coins
     or new.received_coins is distinct from old.received_coins
     or new.sent_coins is distinct from old.sent_coins
     or new.stars is distinct from old.stars
     or new.laps is distinct from old.laps
     or new.helper_count is distinct from old.helper_count
     or new.owned_rooms is distinct from old.owned_rooms
     or new.unlocked_landmarks is distinct from old.unlocked_landmarks
     or new.score is distinct from old.score
     or new.last_permit_room_id is distinct from old.last_permit_room_id
     or new.last_permit_turn is distinct from old.last_permit_turn
     or new.last_permit_at is distinct from old.last_permit_at
     or new.toolkit_credits is distinct from old.toolkit_credits
  ) then
    raise exception '禁止直接修改金幣、分數、星星、地標或購地資格欄位';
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
     or new.received_coins is distinct from old.received_coins
     or new.sent_coins is distinct from old.sent_coins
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

-- 贈送同房夥伴金幣：必須原子扣除贈與者餘額＋冷卻＋每場上限＋冪等防重
create or replace function private.exec_grant_battle_peer_coins(
  p_room_code text,
  p_target_user_id uuid,
  p_amount integer,
  p_reason text default null,
  p_idempotency_key uuid default null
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
  v_sender public.battle_players%rowtype;
  v_target public.battle_players%rowtype;
  v_existing_tx public.battle_coin_transfers%rowtype;
  v_sender_score integer;
  v_target_score integer;
  v_new_sender_coins integer;
  v_new_target_coins integer;
  v_new_received integer;
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;
  if v_code = '' or p_target_user_id is null or p_target_user_id = v_uid then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_target');
  end if;
  if p_amount is null or p_amount < 1 or p_amount > 60 then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_amount');
  end if;

  if p_idempotency_key is not null then
    select * into v_existing_tx
    from public.battle_coin_transfers
    where idempotency_key = p_idempotency_key;

    if found then
      select * into v_sender from public.battle_players where room_code = v_code and user_id = v_uid;
      select * into v_target from public.battle_players where room_code = v_code and user_id = p_target_user_id;
      return pg_catalog.jsonb_build_object(
        'ok', true,
        'deduplicated', true,
        'target_user_id', p_target_user_id,
        'amount', v_existing_tx.amount,
        'coins', v_target.coins,
        'received_coins', v_target.received_coins,
        'sender_coins', v_sender.coins
      );
    end if;
  end if;

  select * into v_room
  from public.battle_rooms
  where room_code = v_code
  for update;

  if not found then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if v_room.status <> 'playing' then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'room_not_playing');
  end if;

  -- 固定順序鎖定兩位玩家列避免死鎖
  if v_uid < p_target_user_id then
    select * into v_sender from public.battle_players where room_code = v_code and user_id = v_uid for update;
    select * into v_target from public.battle_players where room_code = v_code and user_id = p_target_user_id for update;
  else
    select * into v_target from public.battle_players where room_code = v_code and user_id = p_target_user_id for update;
    select * into v_sender from public.battle_players where room_code = v_code and user_id = v_uid for update;
  end if;

  if v_sender.user_id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_member');
  end if;
  if v_target.user_id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'target_not_member');
  end if;

  if v_sender.last_peer_transfer_at is not null
     and now() - v_sender.last_peer_transfer_at < interval '2 seconds' then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'transfer_cooldown');
  end if;

  if coalesce(v_sender.sent_coins, 0) + p_amount > 600 then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'transfer_limit_reached');
  end if;

  if coalesce(v_sender.coins, 0) < p_amount then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'insufficient_coins');
  end if;

  perform pg_catalog.set_config('app.allow_peer_coins', '1', true);
  perform pg_catalog.set_config('app.allow_battle_mutation', '1', true);

  v_sender.coins := v_sender.coins - p_amount;
  v_sender.sent_coins := coalesce(v_sender.sent_coins, 0) + p_amount;
  v_target.coins := v_target.coins + p_amount;
  v_target.received_coins := coalesce(v_target.received_coins, 0) + p_amount;

  v_sender_score := private.recompute_battle_player_score(v_room, v_sender);
  v_target_score := private.recompute_battle_player_score(v_room, v_target);

  update public.battle_players
  set coins = v_sender.coins,
      sent_coins = v_sender.sent_coins,
      last_peer_transfer_at = now(),
      score = v_sender_score,
      last_seen_at = now()
  where room_code = v_code and user_id = v_uid
  returning coins into v_new_sender_coins;

  update public.battle_players
  set coins = v_target.coins,
      received_coins = v_target.received_coins,
      score = v_target_score,
      last_seen_at = now()
  where room_code = v_code and user_id = p_target_user_id
  returning coins, received_coins into v_new_target_coins, v_new_received;

  insert into public.battle_coin_transfers (
    idempotency_key, room_code, sender_user_id, target_user_id, amount, reason
  ) values (
    p_idempotency_key, v_code, v_uid, p_target_user_id, p_amount, left(trim(coalesce(p_reason, '')), 40)
  );

  update public.battle_rooms
  set updated_at = now()
  where room_code = v_code;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'target_user_id', p_target_user_id,
    'amount', p_amount,
    'coins', v_new_target_coins,
    'received_coins', v_new_received,
    'sender_coins', v_new_sender_coins
  );
end;
$$;
revoke all on function private.exec_grant_battle_peer_coins(text, uuid, integer, text, uuid) from public, anon, authenticated;

-- 維持既有 4 參數簽章覆寫取代舊版，避免 PostgREST overload 衝突
create or replace function public.grant_battle_peer_coins(
  p_room_code text,
  p_target_user_id uuid,
  p_amount integer,
  p_reason text default null
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private.exec_grant_battle_peer_coins(p_room_code, p_target_user_id, p_amount, p_reason, null::uuid);
$$;

-- 支援具明確 UUID 冪等鍵的 v2 贈幣 RPC
create or replace function public.grant_battle_peer_coins_v2(
  p_room_code text,
  p_target_user_id uuid,
  p_amount integer,
  p_reason text default null,
  p_idempotency_key uuid default null
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private.exec_grant_battle_peer_coins(p_room_code, p_target_user_id, p_amount, p_reason, p_idempotency_key);
$$;

-- 記錄教室答題通過資格（購地前驗證必須停留於該教室格）
create or replace function public.grant_battle_room_permit(
  p_room_code text,
  p_room_id text,
  p_question_id text default null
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
  v_player public.battle_players%rowtype;
  v_tile integer := private.battle_room_tile(p_room_id);
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;
  if v_tile is null then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_room_id');
  end if;

  select * into v_room from public.battle_rooms where room_code = v_code;
  if not found or v_room.status <> 'playing' then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'room_not_playing');
  end if;

  select * into v_player
  from public.battle_players
  where room_code = v_code and user_id = v_uid
  for update;

  if not found then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_member');
  end if;
  if v_player.position <> v_tile then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_on_room_tile');
  end if;

  perform pg_catalog.set_config('app.allow_battle_mutation', '1', true);
  update public.battle_players
  set last_permit_room_id = p_room_id,
      last_permit_turn = v_room.turn_number,
      last_permit_at = now(),
      last_seen_at = now()
  where room_code = v_code and user_id = v_uid;

  return pg_catalog.jsonb_build_object('ok', true, 'room_id', p_room_id);
end;
$$;

-- 領地購買／布置／升級／地標：維持既有 5 參數簽章取代舊版，驗證位置、購地答題資格、伺服器定價與餘額扣款
create or replace function private.exec_claim_battle_property(
  p_room_code text,
  p_room_id text,
  p_level smallint default 0,
  p_style text default null,
  p_landmark text default null,
  p_used_toolkit boolean default false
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
  v_player public.battle_players%rowtype;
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
  v_room_tile integer;
  v_cost integer := 0;
  v_has_pavilion boolean := false;
  v_owned_count integer := 0;
  v_landmarks text[];
  v_score integer;
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;

  select * into v_room
  from public.battle_rooms br
  where br.room_code = v_code
  for update;

  if not found or v_room.status <> 'playing' then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'room_not_playing');
  end if;

  select * into v_player
  from public.battle_players bp
  where bp.room_code = v_code and bp.user_id = v_uid
  for update;

  if not found then
    raise exception '你不在此對戰房間內';
  end if;
  v_seat := v_player.seat_index;

  v_room_tile := private.battle_room_tile(p_room_id);
  if v_room_tile is null then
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
    v_prev_level := greatest(0, least(3, coalesce((v_existing ->> 'level')::smallint, 0)));
    v_target_level := greatest(v_prev_level, least(3, least(v_prev_level + 1, coalesce(p_level, v_prev_level))));
    if v_target_level > v_prev_level then
      if coalesce(p_used_toolkit, false) then
        if coalesce(v_player.toolkit_credits, 0) < 1 then
          return pg_catalog.jsonb_build_object('ok', false, 'reason', 'no_toolkit_credit', 'properties', v_props);
        end if;
        v_cost := 0;
      else
        select exists (
          select 1
          from jsonb_each(v_props) as kv
          where coalesce(kv.value->>'ownerUserId', '') = v_uid::text
            and coalesce(kv.value->>'landmark', '') = 'wood-pavilion'
        ) into v_has_pavilion;
        v_cost := case when v_has_pavilion then 30 else 40 end;
      end if;
    end if;
  else
    -- 新購教室必須站在對應教室格、持有本回合／近期答題通過資格、且餘額充足
    if v_player.position <> v_room_tile then
      return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_on_room_tile', 'properties', v_props);
    end if;
    if v_player.last_permit_room_id is distinct from p_room_id
       or v_player.last_permit_at is null
       or now() - v_player.last_permit_at > interval '15 minutes' then
      return pg_catalog.jsonb_build_object('ok', false, 'reason', 'permit_required', 'properties', v_props);
    end if;
    v_target_level := 0;
    v_cost := private.battle_room_price(p_room_id);
  end if;

  if v_cost > coalesce(v_player.coins, 0) then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'insufficient_coins', 'properties', v_props);
  end if;

  v_next := pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
    'owner', v_seat,
    'ownerUserId', v_uid::text,
    'level', v_target_level,
    'style', coalesce(p_style, v_existing ->> 'style'),
    'landmark', coalesce(p_landmark, v_existing ->> 'landmark')
  ));

  v_props := pg_catalog.jsonb_set(v_props, array[p_room_id], v_next, true);
  v_room.properties := v_props;

  select count(*)::integer into v_owned_count
  from jsonb_each(v_props) as kv
  where coalesce(kv.value->>'ownerUserId', '') = v_uid::text;

  if p_landmark is not null then
    select coalesce(array_agg(distinct lm), '{}'::text[]) into v_landmarks
    from (
      select unnest(coalesce(v_player.unlocked_landmarks, '{}'::text[])) as lm
      union
      select p_landmark as lm
    ) s;
    v_landmarks := coalesce(v_landmarks[1:5], '{}'::text[]);
  else
    v_landmarks := coalesce(v_player.unlocked_landmarks, '{}'::text[]);
  end if;

  perform pg_catalog.set_config('app.allow_battle_mutation', '1', true);

  v_player.coins := v_player.coins - v_cost;
  v_player.owned_rooms := v_owned_count;
  v_player.unlocked_landmarks := v_landmarks;
  if v_existing is not null and v_target_level > v_prev_level and coalesce(p_used_toolkit, false) then
    v_player.toolkit_credits := greatest(0, coalesce(v_player.toolkit_credits, 0) - 1);
  end if;
  v_score := private.recompute_battle_player_score(v_room, v_player);

  update public.battle_rooms
  set properties = v_props,
      updated_at = now()
  where room_code = v_code;

  update public.battle_players
  set coins = v_player.coins,
      owned_rooms = v_owned_count,
      unlocked_landmarks = v_landmarks,
      toolkit_credits = v_player.toolkit_credits,
      last_permit_room_id = case when v_existing is null then null else last_permit_room_id end,
      score = v_score,
      last_seen_at = now()
  where room_code = v_code and user_id = v_uid;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'properties', v_props,
    'coins', v_player.coins,
    'owned_rooms', v_owned_count,
    'unlocked_landmarks', v_landmarks,
    'score', v_score
  );
end;
$$;
revoke all on function private.exec_claim_battle_property(text, text, smallint, text, text, boolean) from public, anon, authenticated;

create or replace function public.claim_battle_property(
  p_room_code text,
  p_room_id text,
  p_level smallint default 0,
  p_style text default null,
  p_landmark text default null
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private.exec_claim_battle_property(p_room_code, p_room_id, p_level, p_style, p_landmark, false);
$$;

create or replace function public.use_battle_toolkit_property(
  p_room_code text,
  p_room_id text,
  p_style text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(pg_catalog.regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_existing jsonb;
  v_prev_level smallint;
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;
  select br.properties -> p_room_id into v_existing
  from public.battle_rooms br
  where br.room_code = v_code;
  if v_existing is null then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_owned');
  end if;
  v_prev_level := greatest(0, least(3, coalesce((v_existing ->> 'level')::smallint, 0)));
  if v_prev_level >= 3 then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'max_level');
  end if;
  return private.exec_claim_battle_property(p_room_code, p_room_id, (v_prev_level + 1)::smallint, p_style, null, true);
end;
$$;

-- 擺設與升級校慶攤位：驗證位置在合法空地、檢查對決保留格與扣款餘額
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
  v_player public.battle_players%rowtype;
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
  v_cost integer := 0;
  v_score integer;
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;

  select * into v_room
  from public.battle_rooms br
  where br.room_code = v_code
  for update;

  if not found or v_room.status <> 'playing' then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'room_not_playing');
  end if;

  select * into v_player
  from public.battle_players bp
  where bp.room_code = v_code and bp.user_id = v_uid
  for update;

  if not found then
    raise exception '你不在此對戰房間內';
  end if;
  v_seat := v_player.seat_index;

  if p_tile_index is null or not private.is_open_booth_tile(p_tile_index) then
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
      return pg_catalog.jsonb_build_object('ok', false, 'reason', 'already_owned', 'booths', v_booths);
    end if;
    if coalesce(v_existing->>'type', '') <> p_booth_type then
      return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_booth_type');
    end if;
    v_prev_level := coalesce((v_existing->>'level')::smallint, 1);
    v_target_level := greatest(v_prev_level, least(3::smallint, coalesce(p_level, v_prev_level)));
    if v_target_level > v_prev_level + 1 then
      return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_level_jump');
    end if;
    if v_target_level > v_prev_level then
      v_cost := private.battle_booth_price(p_booth_type, v_target_level);
    end if;
  else
    if v_player.position <> p_tile_index then
      return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_on_booth_tile', 'booths', v_booths);
    end if;
    if coalesce(p_level, 1) <> 1 then
      return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_initial_level');
    end if;
    v_target_level := 1;
    v_cost := private.battle_booth_price(p_booth_type, 1::smallint);
  end if;

  if v_cost is null then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_booth_type');
  end if;
  if v_cost > coalesce(v_player.coins, 0) then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'insufficient_coins', 'booths', v_booths);
  end if;

  v_next := pg_catalog.jsonb_build_object(
    'owner', v_seat,
    'ownerUserId', v_uid::text,
    'type', p_booth_type,
    'level', v_target_level
  );
  v_booths := jsonb_set(v_booths, array[v_key], v_next, true);
  v_room.booths := v_booths;

  perform pg_catalog.set_config('app.allow_battle_mutation', '1', true);
  v_player.coins := v_player.coins - v_cost;
  v_score := private.recompute_battle_player_score(v_room, v_player);

  update public.battle_rooms
  set booths = v_booths,
      updated_at = now()
  where room_code = v_code;

  update public.battle_players
  set coins = v_player.coins,
      score = v_score,
      last_seen_at = now()
  where room_code = v_code and user_id = v_uid;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'booths', v_booths,
    'coins', v_player.coins,
    'score', v_score
  );
end;
$$;

-- 對戰結算事件驗證 RPC（取代直接寫入 battle_players.coins / stars / laps / score）
create or replace function public.apply_battle_turn_event(
  p_room_code text,
  p_event_kind text,
  p_payload jsonb default '{}'::jsonb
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
  v_player public.battle_players%rowtype;
  v_coin_delta integer := 0;
  v_star_delta integer := 0;
  v_lap_delta integer := 0;
  v_helper_delta integer := 0;
  v_pos integer;
  v_score integer;
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;

  select * into v_room from public.battle_rooms where room_code = v_code;
  if not found or v_room.status <> 'playing' then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'room_not_playing');
  end if;

  select * into v_player
  from public.battle_players
  where room_code = v_code and user_id = v_uid
  for update;

  if not found then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_member');
  end if;

  v_pos := greatest(0, least(600, coalesce((p_payload->>'position')::integer, v_player.position)));

  if p_event_kind = 'roll_supply' then
    if v_player.last_reward_at is not null and now() - v_player.last_reward_at < interval '1 second' then
      return pg_catalog.jsonb_build_object('ok', false, 'reason', 'cooldown');
    end if;
    v_coin_delta := 20;
  elsif p_event_kind = 'question_clear' then
    v_star_delta := case when coalesce((p_payload->>'repeat')::boolean, false) then 0 else 1 end;
    v_coin_delta := greatest(0, least(70, coalesce((p_payload->>'coins')::integer, 30)));
  elsif p_event_kind = 'lap_complete' then
    v_lap_delta := 1;
    v_coin_delta := 100;
    v_star_delta := 1;
  elsif p_event_kind = 'tile_bonus' then
    v_coin_delta := greatest(-60, least(60, coalesce((p_payload->>'coins')::integer, 0)));
  elsif p_event_kind = 'card_settle' then
    v_coin_delta := greatest(-60, least(80, coalesce((p_payload->>'coins')::integer, 0)));
  elsif p_event_kind = 'purchase_item' then
    v_coin_delta := -greatest(15, least(80, coalesce((p_payload->>'cost')::integer, 80)));
    if v_player.coins + v_coin_delta < 0 then
      return pg_catalog.jsonb_build_object('ok', false, 'reason', 'insufficient_coins');
    end if;
  elsif p_event_kind = 'grant_toolkit' then
    v_player.toolkit_credits := least(5, coalesce(v_player.toolkit_credits, 0) + 1);
  elsif p_event_kind = 'helper_action' then
    v_helper_delta := greatest(0, least(2, coalesce((p_payload->>'helperDelta')::integer, 1)));
    v_coin_delta := greatest(0, least(35, coalesce((p_payload->>'coins')::integer, 0)));
  elsif p_event_kind = 'position_sync' then
    v_coin_delta := 0;
  else
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_event_kind');
  end if;

  perform pg_catalog.set_config('app.allow_battle_mutation', '1', true);

  v_player.position := v_pos;
  v_player.coins := greatest(0, v_player.coins + v_coin_delta);
  v_player.stars := greatest(0, v_player.stars + v_star_delta);
  v_player.laps := greatest(0, v_player.laps + v_lap_delta);
  v_player.helper_count := greatest(0, v_player.helper_count + v_helper_delta);
  v_score := private.recompute_battle_player_score(v_room, v_player);

  update public.battle_players
  set position = v_player.position,
      coins = v_player.coins,
      stars = v_player.stars,
      laps = v_player.laps,
      helper_count = v_player.helper_count,
      toolkit_credits = v_player.toolkit_credits,
      score = v_score,
      last_reward_at = case when v_coin_delta > 0 then now() else last_reward_at end,
      last_seen_at = now()
  where room_code = v_code and user_id = v_uid;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'coins', v_player.coins,
    'stars', v_player.stars,
    'laps', v_player.laps,
    'helper_count', v_player.helper_count,
    'score', v_score
  );
end;
$$;

-- 踩中夥伴地標（許願井／藤拱門／滿級涼亭）與二手書攤的雙方系統獎勵：僅驗證位置與地標所有權後配發，不可無故洗幣
create or replace function public.claim_battle_landmark_share(
  p_room_code text,
  p_tile_index integer,
  p_kind text,
  p_target_user_id uuid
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
  v_visitor public.battle_players%rowtype;
  v_owner public.battle_players%rowtype;
  v_bonus integer;
  v_verified boolean := false;
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;
  if p_target_user_id is null or p_target_user_id = v_uid then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_target');
  end if;

  v_bonus := case p_kind
    when 'wishing-well' then 15
    when 'vine-arch' then 10
    when 'wood-pavilion' then 10
    when 'booth-book' then 10
    else null::integer
  end;
  if v_bonus is null then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_kind');
  end if;

  select * into v_room from public.battle_rooms where room_code = v_code for update;
  if not found or v_room.status <> 'playing' then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'room_not_playing');
  end if;

  if v_uid < p_target_user_id then
    select * into v_visitor from public.battle_players where room_code = v_code and user_id = v_uid for update;
    select * into v_owner from public.battle_players where room_code = v_code and user_id = p_target_user_id for update;
  else
    select * into v_owner from public.battle_players where room_code = v_code and user_id = p_target_user_id for update;
    select * into v_visitor from public.battle_players where room_code = v_code and user_id = v_uid for update;
  end if;

  if v_visitor.user_id is null or v_owner.user_id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_member');
  end if;

  if v_visitor.position <> p_tile_index then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_on_tile');
  end if;
  if v_visitor.last_landmark_share_at is not null and now() - v_visitor.last_landmark_share_at < interval '2 seconds' then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'transfer_cooldown');
  end if;

  if p_kind = 'booth-book' then
    select exists (
      select 1
      from jsonb_each(coalesce(v_room.booths, '{}'::jsonb)) kv
      where kv.key = p_tile_index::text
        and kv.value->>'type' = 'book-swap'
        and coalesce(kv.value->>'ownerUserId', '') = p_target_user_id::text
    ) into v_verified;
  else
    select exists (
      select 1
      from jsonb_each(coalesce(v_room.properties, '{}'::jsonb)) kv
      where private.battle_room_tile(kv.key) = p_tile_index
        and coalesce(kv.value->>'ownerUserId', '') = p_target_user_id::text
        and coalesce(kv.value->>'landmark', '') = p_kind
        and (p_kind <> 'wood-pavilion' or coalesce((kv.value->>'level')::int, 0) >= 3)
    ) into v_verified;
  end if;

  if not v_verified then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'tile_mismatch');
  end if;

  perform pg_catalog.set_config('app.allow_peer_coins', '1', true);
  perform pg_catalog.set_config('app.allow_battle_mutation', '1', true);

  v_visitor.coins := v_visitor.coins + v_bonus;
  v_owner.coins := v_owner.coins + v_bonus;
  v_owner.received_coins := coalesce(v_owner.received_coins, 0) + v_bonus;
  if p_kind = 'booth-book' then
    v_owner.helper_count := coalesce(v_owner.helper_count, 0) + 1;
  end if;

  update public.battle_players
  set coins = v_visitor.coins,
      last_landmark_share_at = now(),
      score = private.recompute_battle_player_score(v_room, v_visitor),
      last_seen_at = now()
  where room_code = v_code and user_id = v_uid;

  update public.battle_players
  set coins = v_owner.coins,
      received_coins = v_owner.received_coins,
      helper_count = v_owner.helper_count,
      score = private.recompute_battle_player_score(v_room, v_owner),
      last_seen_at = now()
  where room_code = v_code and user_id = p_target_user_id;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'bonus', v_bonus,
    'visitor_coins', v_visitor.coins,
    'owner_coins', v_owner.coins,
    'owner_received_coins', v_owner.received_coins
  );
end;
$$;

-- ============================================================================
-- 5. 問題 #21：班級＋座號＋4 碼 PIN 嘗試鎖定（5 次失敗鎖定 15 分鐘）＋教師重設 PIN 稽核表
-- ============================================================================

create table if not exists private.pin_auth_attempts (
  subject_key text primary key,
  fail_count integer not null default 0 check (fail_count >= 0),
  locked_until timestamptz,
  last_attempt_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
revoke all on private.pin_auth_attempts from public, anon, authenticated;

create table if not exists private.teacher_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role_note text,
  created_at timestamptz not null default now()
);
revoke all on private.teacher_users from public, anon, authenticated;

create or replace function private.is_teacher_user(p_uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.teacher_users tu where tu.user_id = p_uid
  );
$$;
revoke all on function private.is_teacher_user(uuid) from public, anon, authenticated;

create table if not exists public.pin_reset_audit (
  id bigint generated always as identity primary key,
  teacher_user_id uuid not null references auth.users(id) on delete cascade,
  target_class_code text not null check (target_class_code ~ '^[789][0-9]{2}$'),
  target_seat_no smallint not null check (target_seat_no between 1 and 45),
  created_at timestamptz not null default now()
);
alter table public.pin_reset_audit enable row level security;
revoke all on public.pin_reset_audit from public, anon, authenticated;
grant select on public.pin_reset_audit to authenticated;

create policy "pin_reset_audit_teacher_select"
  on public.pin_reset_audit for select
  to authenticated
  using (private.is_teacher_user((select auth.uid())));

-- 供教師確認自身權限與清除失敗鎖定（完整密碼更新由 Edge Function class-pin-auth 透過 Admin API 執行）
create or replace function public.check_teacher_role()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return false;
  end if;
  return private.is_teacher_user(v_uid)
    or coalesce((auth.jwt() -> 'app_metadata' ->> 'role'), '') = 'teacher';
end;
$$;

create or replace function public.admin_clear_pin_lock(
  p_class_code text,
  p_seat_no smallint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_cls text := trim(coalesce(p_class_code, ''));
  v_seat smallint := coalesce(p_seat_no, 0::smallint);
  v_key text;
begin
  if v_uid is null then
    raise exception '尚未登入帳號';
  end if;
  if not (private.is_teacher_user(v_uid) or coalesce((auth.jwt() -> 'app_metadata' ->> 'role'), '') = 'teacher') then
    raise exception '只有授權教師帳號可解除學生 PIN 鎖定';
  end if;
  if v_cls !~ '^[789][0-9]{2}$' or v_seat < 1 or v_seat > 45 then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_student_key');
  end if;

  v_key := 'c' || v_cls || '-s' || pg_catalog.lpad(v_seat::text, 2, '0');
  update private.pin_auth_attempts
  set fail_count = 0,
      locked_until = null,
      updated_at = now()
  where subject_key = v_key;

  insert into public.pin_reset_audit (teacher_user_id, target_class_code, target_seat_no)
  values (v_uid, v_cls, v_seat);

  return pg_catalog.jsonb_build_object('ok', true, 'subject_key', v_key);
end;
$$;

-- 以下 5 支函式僅供 Edge Function (service_role) 內部呼叫，禁止任何用戶端角色執行
create or replace function public._pin_auth_precheck(p_subject_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row private.pin_auth_attempts%rowtype;
  v_rem integer := 0;
begin
  select * into v_row
  from private.pin_auth_attempts
  where subject_key = p_subject_key;

  if found and v_row.locked_until is not null and v_row.locked_until > now() then
    v_rem := ceil(extract(epoch from (v_row.locked_until - now())))::integer;
    return pg_catalog.jsonb_build_object(
      'locked', true,
      'fail_count', v_row.fail_count,
      'locked_until', v_row.locked_until,
      'remaining_sec', greatest(1, v_rem)
    );
  end if;

  return pg_catalog.jsonb_build_object(
    'locked', false,
    'fail_count', coalesce(v_row.fail_count, 0)
  );
end;
$$;

create or replace function public._pin_auth_record_failure(p_subject_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prev private.pin_auth_attempts%rowtype;
  v_next_count integer;
  v_locked timestamptz := null;
begin
  select * into v_prev
  from private.pin_auth_attempts
  where subject_key = p_subject_key
  for update;

  if not found or (v_prev.locked_until is not null and v_prev.locked_until <= now()) then
    v_next_count := 1;
  else
    v_next_count := coalesce(v_prev.fail_count, 0) + 1;
  end if;

  if v_next_count >= 5 then
    v_locked := now() + interval '15 minutes';
  end if;

  insert into private.pin_auth_attempts (subject_key, fail_count, locked_until, last_attempt_at, updated_at)
  values (p_subject_key, v_next_count, v_locked, now(), now())
  on conflict (subject_key) do update
    set fail_count = excluded.fail_count,
        locked_until = excluded.locked_until,
        last_attempt_at = now(),
        updated_at = now();

  return pg_catalog.jsonb_build_object(
    'locked', v_locked is not null,
    'fail_count', v_next_count,
    'remaining_attempts', greatest(0, 5 - v_next_count),
    'locked_until', v_locked
  );
end;
$$;

create or replace function public._pin_auth_clear(p_subject_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update private.pin_auth_attempts
  set fail_count = 0,
      locked_until = null,
      updated_at = now()
  where subject_key = p_subject_key;
end;
$$;

create or replace function public._pin_find_student_uid(p_class_code text, p_seat_no smallint)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cls text := trim(coalesce(p_class_code, ''));
  v_seat text := coalesce(p_seat_no, 0)::text;
  v_email text := 'c' || v_cls || 's' || pg_catalog.lpad(v_seat, 2, '0') || '@daxi-pin.app';
  v_uid uuid;
begin
  select u.id into v_uid
  from auth.users u
  where u.email = v_email
  limit 1;
  return v_uid;
end;
$$;

create or replace function public._pin_record_teacher_reset(
  p_teacher_uid uuid,
  p_class_code text,
  p_seat_no smallint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_teacher boolean;
  v_key text := 'c' || p_class_code || '-s' || pg_catalog.lpad(p_seat_no::text, 2, '0');
begin
  select exists (
    select 1 from private.teacher_users tu where tu.user_id = p_teacher_uid
  ) or exists (
    select 1 from auth.users u where u.id = p_teacher_uid and coalesce((u.raw_app_meta_data->>'role'), '') = 'teacher'
  ) into v_is_teacher;

  if not coalesce(v_is_teacher, false) then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_teacher');
  end if;

  update private.pin_auth_attempts
  set fail_count = 0,
      locked_until = null,
      updated_at = now()
  where subject_key = v_key;

  insert into public.pin_reset_audit (teacher_user_id, target_class_code, target_seat_no)
  values (p_teacher_uid, p_class_code, p_seat_no);

  return pg_catalog.jsonb_build_object('ok', true, 'subject_key', v_key);
end;
$$;

-- ============================================================================
-- 6. 統一函式執行權限（全面收回 public / anon，僅授權 authenticated）
-- ============================================================================

revoke all on function public.ensure_student_profile_atomic(text, smallint, text, text, text) from public, anon;
grant execute on function public.ensure_student_profile_atomic(text, smallint, text, text, text) to authenticated;

revoke all on function public.submit_daily_blitz_atomic(text[], smallint, integer, boolean[]) from public, anon;
grant execute on function public.submit_daily_blitz_atomic(text[], smallint, integer, boolean[]) to authenticated;

revoke all on function public.record_board_activity_atomic(integer, integer, text, boolean, text[]) from public, anon;
grant execute on function public.record_board_activity_atomic(integer, integer, text, boolean, text[]) to authenticated;

revoke all on function public.save_cloud_game_if_latest(integer, jsonb, timestamptz) from public, anon;
grant execute on function public.save_cloud_game_if_latest(integer, jsonb, timestamptz) to authenticated;

revoke all on function public.grant_battle_peer_coins(text, uuid, integer, text) from public, anon;
grant execute on function public.grant_battle_peer_coins(text, uuid, integer, text) to authenticated;

revoke all on function public.grant_battle_peer_coins_v2(text, uuid, integer, text, uuid) from public, anon;
grant execute on function public.grant_battle_peer_coins_v2(text, uuid, integer, text, uuid) to authenticated;

revoke all on function public.grant_battle_room_permit(text, text, text) from public, anon;
grant execute on function public.grant_battle_room_permit(text, text, text) to authenticated;

revoke all on function public.claim_battle_property(text, text, smallint, text, text) from public, anon;
grant execute on function public.claim_battle_property(text, text, smallint, text, text) to authenticated;

revoke all on function public.use_battle_toolkit_property(text, text, text) from public, anon;
grant execute on function public.use_battle_toolkit_property(text, text, text) to authenticated;

revoke all on function public.claim_battle_booth(text, integer, text, smallint) from public, anon;
grant execute on function public.claim_battle_booth(text, integer, text, smallint) to authenticated;

revoke all on function public.apply_battle_turn_event(text, text, jsonb) from public, anon;
grant execute on function public.apply_battle_turn_event(text, text, jsonb) to authenticated;

revoke all on function public.claim_battle_landmark_share(text, integer, text, uuid) from public, anon;
grant execute on function public.claim_battle_landmark_share(text, integer, text, uuid) to authenticated;

revoke all on function public.check_teacher_role() from public, anon;
grant execute on function public.check_teacher_role() to authenticated;

revoke all on function public.admin_clear_pin_lock(text, smallint) from public, anon;
grant execute on function public.admin_clear_pin_lock(text, smallint) to authenticated;

revoke all on function public._pin_auth_precheck(text) from public, anon, authenticated;
grant execute on function public._pin_auth_precheck(text) to service_role;

revoke all on function public._pin_auth_record_failure(text) from public, anon, authenticated;
grant execute on function public._pin_auth_record_failure(text) to service_role;

revoke all on function public._pin_auth_clear(text) from public, anon, authenticated;
grant execute on function public._pin_auth_clear(text) to service_role;

revoke all on function public._pin_find_student_uid(text, smallint) from public, anon, authenticated;
grant execute on function public._pin_find_student_uid(text, smallint) to service_role;

revoke all on function public._pin_record_teacher_reset(uuid, text, smallint) from public, anon, authenticated;
grant execute on function public._pin_record_teacher_reset(uuid, text, smallint) to service_role;

commit;
