-- 大溪品德奇旅：線上雙軌登入、每日 3 題快閃與週榜資料庫遷移
-- 注意：本檔為可稽核離線遷移腳本，請於確認要連結之 Supabase 專案後再套用。

create table if not exists public.public_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  class_code text not null check (class_code ~ '^[789][0-9]{2}$'),
  nickname text not null check (char_length(trim(nickname)) between 1 and 16),
  hero_id text not null default 'basketball-ace',
  streak_days integer not null default 0 check (streak_days >= 0),
  last_blitz_date date,
  freeze_used_week text,
  gacha_coins integer not null default 0 check (gacha_coins >= 0),
  unlocked_landmarks text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.private_student_meta (
  user_id uuid primary key references auth.users(id) on delete cascade,
  seat_no smallint not null check (seat_no between 1 and 45),
  auth_mode text not null check (auth_mode in ('google', 'class-pin')),
  updated_at timestamptz not null default now()
);

create table if not exists public.weekly_stats (
  id bigint generated always as identity primary key,
  week_key text not null check (week_key ~ '^[0-9]{4}-W[0-9]{2}$'),
  user_id uuid not null references public.public_profiles(user_id) on delete cascade,
  class_code text not null check (class_code ~ '^[789][0-9]{2}$'),
  league_group integer not null default 1 check (league_group >= 1),
  weekly_points integer not null default 0 check (weekly_points >= 0),
  helper_points integer not null default 0 check (helper_points >= 0),
  unique_correct_count integer not null default 0 check (unique_correct_count >= 0),
  daily_board_points integer not null default 0 check (daily_board_points between 0 and 200),
  daily_board_date date,
  updated_at timestamptz not null default now(),
  unique (week_key, user_id)
);

create table if not exists public.daily_blitz_runs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.public_profiles(user_id) on delete cascade,
  blitz_date date not null,
  question_ids text[] not null check (cardinality(question_ids) = 3),
  first_try_correct smallint not null check (first_try_correct between 0 and 3),
  elapsed_ms integer not null check (elapsed_ms >= 4500),
  points_awarded integer not null check (points_awarded between 0 and 120),
  created_at timestamptz not null default now(),
  unique (user_id, blitz_date)
);

create table if not exists public.solved_questions (
  user_id uuid not null references public.public_profiles(user_id) on delete cascade,
  question_id text not null,
  first_try_correct boolean not null default false,
  solved_at timestamptz not null default now(),
  primary key (user_id, question_id)
);

create table if not exists public.cloud_saves (
  user_id uuid primary key references auth.users(id) on delete cascade,
  save_version smallint not null default 4,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

-- 複合索引：優化週榜、班級榮譽榜、神隊友榜與快閃查重
create index if not exists idx_public_profiles_class
  on public.public_profiles (class_code);

create index if not exists idx_weekly_stats_week_pts
  on public.weekly_stats (week_key, weekly_points desc, user_id);

create index if not exists idx_weekly_stats_week_class
  on public.weekly_stats (week_key, class_code);

create index if not exists idx_weekly_stats_week_league
  on public.weekly_stats (week_key, league_group, weekly_points desc);

create index if not exists idx_weekly_stats_week_helper
  on public.weekly_stats (week_key, helper_points desc);

create index if not exists idx_weekly_stats_user_id
  on public.weekly_stats (user_id);

create index if not exists idx_daily_blitz_date
  on public.daily_blitz_runs (blitz_date, user_id);

-- 啟用 RLS
alter table public.public_profiles enable row level security;
alter table public.private_student_meta enable row level security;
alter table public.weekly_stats enable row level security;
alter table public.daily_blitz_runs enable row level security;
alter table public.solved_questions enable row level security;
alter table public.cloud_saves enable row level security;

-- RLS 政策：public_profiles（零個資公開讀、本人可寫）
drop policy if exists "public_profiles_select_all" on public.public_profiles;
create policy "public_profiles_select_all"
  on public.public_profiles for select
  to anon, authenticated
  using (true);

drop policy if exists "public_profiles_insert_own" on public.public_profiles;
create policy "public_profiles_insert_own"
  on public.public_profiles for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "public_profiles_update_own" on public.public_profiles;
create policy "public_profiles_update_own"
  on public.public_profiles for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- RLS 政策：private_student_meta（座號與登入模式僅本人可讀寫）
drop policy if exists "private_meta_select_own" on public.private_student_meta;
create policy "private_meta_select_own"
  on public.private_student_meta for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "private_meta_insert_own" on public.private_student_meta;
create policy "private_meta_insert_own"
  on public.private_student_meta for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "private_meta_update_own" on public.private_student_meta;
create policy "private_meta_update_own"
  on public.private_student_meta for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- RLS 政策：weekly_stats（排行榜公開讀、本人可寫）
drop policy if exists "weekly_stats_select_all" on public.weekly_stats;
create policy "weekly_stats_select_all"
  on public.weekly_stats for select
  to anon, authenticated
  using (true);

drop policy if exists "weekly_stats_insert_own" on public.weekly_stats;
create policy "weekly_stats_insert_own"
  on public.weekly_stats for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "weekly_stats_update_own" on public.weekly_stats;
create policy "weekly_stats_update_own"
  on public.weekly_stats for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- RLS 政策：daily_blitz_runs / solved_questions / cloud_saves（僅本人可存取）
drop policy if exists "blitz_runs_select_own" on public.daily_blitz_runs;
create policy "blitz_runs_select_own"
  on public.daily_blitz_runs for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "blitz_runs_insert_own" on public.daily_blitz_runs;
create policy "blitz_runs_insert_own"
  on public.daily_blitz_runs for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "solved_questions_select_own" on public.solved_questions;
create policy "solved_questions_select_own"
  on public.solved_questions for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "solved_questions_insert_own" on public.solved_questions;
create policy "solved_questions_insert_own"
  on public.solved_questions for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "solved_questions_update_own" on public.solved_questions;
create policy "solved_questions_update_own"
  on public.solved_questions for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "cloud_saves_select_own" on public.cloud_saves;
create policy "cloud_saves_select_own"
  on public.cloud_saves for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "cloud_saves_insert_own" on public.cloud_saves;
create policy "cloud_saves_insert_own"
  on public.cloud_saves for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "cloud_saves_update_own" on public.cloud_saves;
create policy "cloud_saves_update_own"
  on public.cloud_saves for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 安全排行榜視圖（明確採用 security_invoker = true，避免繞過 RLS）
create or replace view public.v_weekly_individual_board
with (security_invoker = true) as
select
  w.week_key,
  w.user_id,
  w.class_code,
  w.league_group,
  p.nickname,
  p.hero_id,
  p.streak_days,
  coalesce(cardinality(p.unlocked_landmarks), 0) as landmark_count,
  w.weekly_points,
  w.helper_points,
  w.unique_correct_count,
  w.updated_at
from public.weekly_stats w
join public.public_profiles p on p.user_id = w.user_id;

create or replace view public.v_weekly_class_honor_board
with (security_invoker = true) as
select
  w.week_key,
  w.class_code,
  count(*)::integer as active_count,
  round(avg(w.weekly_points))::integer as avg_points,
  coalesce(
    (
      select count(distinct lm)
      from public.public_profiles p2
      cross join lateral unnest(p2.unlocked_landmarks) as lm
      where p2.class_code = w.class_code
    ),
    0
  )::integer as unique_landmarks,
  (
    round(avg(w.weekly_points))::integer
    + least(30, count(*)::integer) * 15
    + coalesce(
        (
          select count(distinct lm)
          from public.public_profiles p2
          cross join lateral unnest(p2.unlocked_landmarks) as lm
          where p2.class_code = w.class_code
        ),
        0
      )::integer * 20
  ) as honor_score
from public.weekly_stats w
group by w.week_key, w.class_code;

-- Data API 授權（配合 Supabase 預設與 RLS）
grant select on public.public_profiles, public.weekly_stats, public.v_weekly_individual_board, public.v_weekly_class_honor_board to anon, authenticated;
grant insert, update on public.public_profiles, public.private_student_meta, public.weekly_stats, public.solved_questions, public.cloud_saves to authenticated;
grant select on public.private_student_meta, public.daily_blitz_runs, public.solved_questions, public.cloud_saves to authenticated;
grant insert on public.daily_blitz_runs to authenticated;
