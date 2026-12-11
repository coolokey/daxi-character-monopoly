-- ============================================================================
-- 大溪品德奇旅｜正式資料庫測試帳號與週榜殘留資料清理腳本（問題 #11）
-- ============================================================================
-- 使用說明：
--   1. 本檔僅供老師於 Supabase SQL Editor 手動檢視後執行，並未自動套用。
--   2. 請先單獨選取「步驟 1：唯讀預覽查詢」執行，核對名單無誤後再執行「步驟 2」。
--   3. 清理範圍涵蓋：
--      - 班級代碼 988 / 997 / 998 / 999
--      - 暱稱含「測試」、「系統驗證」、「驗證<數字>」、「線上驗證」、「賽跑主/客」、「test」
--      - 驗收過程中曾更新暱稱之既有 QA 測試帳號（如 803・溪羽驗證／溪羽神算）
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 步驟 1：唯讀預覽會被清理的帳號與週榜明細（先檢查！不動任何資料）
-- ----------------------------------------------------------------------------
select
  p.user_id,
  p.class_code,
  p.nickname,
  p.streak_days,
  p.gacha_coins,
  p.created_at
from public.public_profiles p
where p.class_code in ('988', '997', '998', '999')
   or p.nickname ~ '(測試|系統驗證|^驗證[0-9]+$|^線上驗證|^賽跑[主客][0-9]*$|^溪羽驗證$|^\s*test\s*$)'
order by p.class_code, p.created_at desc;

select
  w.week_key,
  w.class_code,
  p.nickname,
  w.weekly_points,
  w.helper_points,
  w.unique_correct_count,
  w.updated_at
from public.weekly_stats w
join public.public_profiles p on p.user_id = w.user_id
where w.class_code in ('988', '997', '998', '999')
   or p.nickname ~ '(測試|系統驗證|^驗證[0-9]+$|^線上驗證|^賽跑[主客][0-9]*$|^溪羽驗證$|^\s*test\s*$)'
order by w.week_key desc, w.weekly_points desc;

-- 若您只希望將 803・12 號（「溪羽驗證」）復原為原 QA 暱稱而非刪除，可改執行下方註解查詢：
-- update public.public_profiles set nickname = '溪羽神算' where class_code = '803' and nickname = '溪羽驗證';

-- ----------------------------------------------------------------------------
-- 步驟 2：確認上述預覽清單無真實學生後，手動選取以下 TRANSACTION 區塊執行清理
-- ----------------------------------------------------------------------------
/*
begin;

create temp table tmp_cleanup_test_users on commit drop as
select p.user_id
from public.public_profiles p
where p.class_code in ('988', '997', '998', '999')
   or p.nickname ~ '(測試|系統驗證|^驗證[0-9]+$|^線上驗證|^賽跑[主客][0-9]*$|^溪羽驗證$|^\s*test\s*$)';

delete from public.daily_blitz_runs
where user_id in (select user_id from tmp_cleanup_test_users);

delete from public.solved_questions
where user_id in (select user_id from tmp_cleanup_test_users);

delete from public.weekly_stats
where user_id in (select user_id from tmp_cleanup_test_users);

delete from public.cloud_saves
where user_id in (select user_id from tmp_cleanup_test_users);

delete from public.private_student_meta
where user_id in (select user_id from tmp_cleanup_test_users);

delete from public.public_profiles
where user_id in (select user_id from tmp_cleanup_test_users);

-- 提醒：刪除 auth.users 主帳號請於 Supabase Dashboard -> Authentication -> Users 搜尋上方列出的 user_id 刪除，
-- 或於 SQL Editor 確認後執行：delete from auth.users where id in (select user_id from tmp_cleanup_test_users);

commit;
*/
