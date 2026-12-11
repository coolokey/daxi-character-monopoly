# 大溪品德奇旅｜Batch 2 Supabase 安全性強化、版本衝突與資料清理方案（已產出本地程式碼與 Migration，待授權套用）

> [!IMPORTANT]
> 本次 Batch 2 已完成 **Supabase SQL Migration、Edge Function、清理腳本、前端雙軌整合與回歸測試**，但依專案安全原則 **尚未對正式 Supabase 專案（`lazxypgrywfmfqszqhsr`）執行 `db push`、Edge Function 部署或測試資料刪除**。
> 請老師確認下列清單與手動部署步驟後再套用至正式環境：
> - Migration：[20261211_batch2_security_hardening.sql](file:///f:/1151128---校園品德大富翁【搞笑版】/daxi-character-monopoly/supabase/migrations/20261211_batch2_security_hardening.sql)
> - Edge Function：[class-pin-auth/index.ts](file:///f:/1151128---校園品德大富翁【搞笑版】/daxi-character-monopoly/supabase/functions/class-pin-auth/index.ts)
> - 測試資料清理 SQL（唯讀預覽＋交易式刪除）：[cleanup_test_data.sql](file:///f:/1151128---校園品德大富翁【搞笑版】/daxi-character-monopoly/docs/cleanup_test_data.sql)

---

## 一、Batch 1 與 Batch 2 整體保護架構

在不動正式 Supabase 資料庫的前提下，Batch 1 + Batch 2 已完成以下前後端與資料庫雙軌實作：

1. **週榜展示過濾（對應問題 #11）**
   - [online-logic.js](file:///f:/1151128---校園品德大富翁【搞笑版】/daxi-character-monopoly/src/online-logic.js) `isTestLeaderboardEntry()` 排除 `988 / 997 / 998 / 999` 班級與含 `測試`、`系統驗證`、`test`、`803・溪羽驗證` 等測試帳號；各分頁過濾 `0` 分玩家並顯示 **「尚未上榜」**；另產出獨立手動清理腳本 [cleanup_test_data.sql](file:///f:/1151128---校園品德大富翁【搞笑版】/daxi-character-monopoly/docs/cleanup_test_data.sql)。
2. **雲端存檔去抖動與樂觀鎖版本衝突（對應問題 #20）**
   - `save()` 使用 `1500ms` debounce 與 `cloudSaveChain` 序列化；新增 `public.save_cloud_game_if_latest` RPC 比對 `updated_at`，[online-client.js](file:///f:/1151128---校園品德大富翁【搞笑版】/daxi-character-monopoly/src/online-client.js) 與 [app.js](file:///f:/1151128---校園品德大富翁【搞笑版】/daxi-character-monopoly/src/app.js) 支援偵測到較新雲端進度時跳出「保留雲端 / 覆蓋為本機」衝突確認對話框（並保留缺 RPC 時的相容降級）。
3. **本機＋雲端 PIN 防猜測與教師重設（對應問題 #21）**
   - 本機 `localStorage['daxi-online-v1']` 改存 SHA-256 `pinHash` 且實作 **5 次失敗鎖定 15 分鐘**；雲端對應 [class-pin-auth/index.ts](file:///f:/1151128---校園品德大富翁【搞笑版】/daxi-character-monopoly/supabase/functions/class-pin-auth/index.ts) 與 `private.pin_auth_attempts`、`private.teacher_users`、`public.pin_reset_audit`，[app.js](file:///f:/1151128---校園品德大富翁【搞笑版】/daxi-character-monopoly/src/app.js) 名片視窗僅於教師帳號登入時顯示「重設學生 PIN 並解除鎖定」面板（維持學生端 3 秒免信箱登入，不需額外班級開通碼）。

---

## 二、Batch 2 待套用至正式 Supabase 之項目（對應問題 #3、#11、#20、#21）

### 項目 A｜週榜與每日快閃後端原子化結算（問題 #3a、#3b、#3e）

#### 現況盤點（已於現行程式與 migration 確認）
- 依 [20261129_online_ranking.sql](file:///f:/1151128---校園品德大富翁【搞笑版】/daxi-character-monopoly/supabase/migrations/20261129_online_ranking.sql)：
  - `public_profiles`、`weekly_stats`、`daily_blitz_runs`、`solved_questions` 目前皆允許已登入使用者透過 RLS `WITH CHECK (auth.uid() = user_id)` 直接 `INSERT`／`UPDATE`。
- 依 [online-client.js](file:///f:/1151128---校園品德大富翁【搞笑版】/daxi-character-monopoly/src/online-client.js) `submitDailyBlitz()` 與 `recordBoardActivity()`：
  - 前端依序分多次獨立寫入 `daily_blitz_runs` → `solved_questions` → `weekly_stats` → `public_profiles`，若中途斷線會造成 **「已打卡紀錄寫入，但週分或連勝未入帳」** 的半完成狀態；且有心者可繞過前端 UI 直接 `.from('weekly_stats').upsert(...)` 寫入高分（`weekly_points`、`helper_points`）或更新 `public_profiles` 之連勝／金幣／地標清單。

#### 建議修改方案
1. 新增單一事務 RPC：
   - `public.submit_daily_blitz_atomic(p_question_ids text[], p_first_try_count smallint, p_elapsed_ms integer)`
   - 由伺服器端依台北時區 (`Asia/Taipei`) 計算 `blitz_date` 與 `week_key`，檢查當日唯一鍵避免重複打卡，寫入 `daily_blitz_runs`、`solved_questions`，依 `last_blitz_date` 與 `freeze_used_week` 結算連勝與本週傘補簽，最後於同一 Transaction 更新 `weekly_stats` 與 `public_profiles`。
2. 新增棋盤積分安全增量 RPC：
   - `public.record_board_activity_atomic(p_points_delta integer, p_helper_delta integer, p_solved_question_id text, p_first_try boolean, p_unlocked_landmarks text[])`
   - 伺服器端強制限制單日 `daily_board_points <= 200`（對應 `DAILY_BOARD_PTS_CAP`）、單次 `p_helper_delta` 上限、並以白名單驗證地標 ID（`wishing-well`, `balloon`, `wood-pavilion`, `vine-arch`, `star-dome`）。
3. 權限收緊：
   - 對 `authenticated` 執行 `REVOKE INSERT, UPDATE ON public.weekly_stats FROM authenticated;`，改為僅透過上述 `SECURITY DEFINER` RPC 寫入；`public_profiles` 收回對分數／連勝／地標欄位（`streak_days`, `last_blitz_date`, `freeze_used_week`, `gacha_coins`, `unlocked_landmarks`）的直接 `UPDATE` 權限，僅允許修改 `nickname` 與 `hero_id`（或一併改走 RPC）。

---

### 項目 B｜多人對戰狀態驗證、搶地／建攤與贈幣原子扣款（問題 #3a、#3b、#3c、#3d）

#### 現況盤點（已於現行程式與 migration 確認）
- 依 [20261201_harden_battle_rls_and_rpc.sql](file:///f:/1151128---校園品德大富翁【搞笑版】/daxi-character-monopoly/supabase/migrations/20261201_harden_battle_rls_and_rpc.sql#L242-L254) 與 [battle-client.js](file:///f:/1151128---校園品德大富翁【搞笑版】/daxi-character-monopoly/src/battle-client.js#L632-L666)：
  - `battle_players` 仍授權 `authenticated` 直接 `UPDATE (hero_id, position, coins, stars, laps, helper_count, owned_rooms, unlocked_landmarks, score, is_ready, last_seen_at)`，`syncMyBattlePlayer()` 由前端計算並直接送出 `coins`、`stars`、`score`、`owned_rooms`。
- 依現行 `claim_battle_property`、`claim_battle_booth`（[20261208_audit_fixes.sql](file:///f:/1151128---校園品德大富翁【搞笑版】/daxi-character-monopoly/supabase/migrations/20261208_audit_fixes.sql)、[20261208_campus_booths.sql](file:///f:/1151128---校園品德大富翁【搞笑版】/daxi-character-monopoly/supabase/migrations/20261208_campus_booths.sql)）與 `grant_battle_peer_coins`（[20261208_battle_sync_integrity.sql](file:///f:/1151128---校園品德大富翁【搞笑版】/daxi-character-monopoly/supabase/migrations/20261208_battle_sync_integrity.sql)）：
  - `grant_battle_peer_coins` 未從贈與者帳號扣除對應金幣，且缺乏冷卻與每場總額上限／冪等性檢查，存在無限刷幣風險。
  - `claim_battle_property` 與 `claim_battle_booth` 需在後端完整驗證：呼叫者當前棋盤位置／持有權、答題資格紀錄與伺服器端價格表（扣除餘額後才寫入地契／攤位）。

#### 建議修改方案
1. **贈與金幣安全化 (`grant_battle_peer_coins` v2)**
   - 新增交易紀錄表 `public.battle_coin_transfers (id uuid, idempotency_key uuid unique, room_code text, sender_user_id uuid, target_user_id uuid, amount integer, reason text, created_at timestamptz)`。
   - 採 `FOR UPDATE` 鎖定贈與者與受贈者列：
     - 驗證 `sender.coins >= p_amount` 後才同時執行 `sender.coins - p_amount` 與 `target.received_coins + p_amount`。
     - 加入冷卻時間檢查（例如同房同轉帳者間隔 >= 5 秒）及單場累積贈出上限（例如每場每玩家最高贈出 600 枚；過路支持費類則另記原因白名單且依實際攤位等級核對固定費用）。
     - 透過 `p_idempotency_key uuid` 防止重試重複入帳。
2. **領地與擺攤權限驗證 (`claim_battle_property` / `claim_battle_booth` v2)**
   - 建立伺服器端只讀對照表或 IMMUTABLE 函式（95 格教室 `id -> price / tile_indices` 與校慶攤位 `booth_type -> price / upgrade_cost`）。
   - 購買未擁有地塊時，驗證呼叫者目前 `battle_players.position` 確實位在該教室／空地，且在對應回合或近期已通過 `record_battle_question` 紀錄（教室購地）；餘額充足時由伺服器端原子扣款 `coins = coins - v_cost` 並寫入 `properties`／`booths`。
   - 升級自家教室／攤位／套用地標時，驗證既有擁有者為呼叫者且扣除對應升級費用後再更新 JSONB。
3. **收回對戰分數／金幣／星星直寫權限**
   - 新增事件驅動結算 RPC（例如移動補給、過關答題結算、對決獎勵、繞圈計算）後，從 `authenticated` 收回 `battle_players` 對 `coins`、`stars`、`score`、`owned_rooms`、`unlocked_landmarks` 的直接 `UPDATE` 授權；並在觸發器中由伺服器端統一重算 `score`（對應 `computeBattleScores` 公式），確保前端無法自報總分。

---

### 項目 C｜雲端存檔樂觀鎖 / 版本衝突檢查（問題 #20）

#### 建議修改方案
- 新增 RPC `public.save_cloud_game_if_latest(p_save_version integer, p_payload jsonb, p_expected_updated_at timestamptz)`：
  - 若目前 `cloud_saves.updated_at` 晚於 `p_expected_updated_at`（代表另一台裝置較晚寫入）：不覆蓋資料，回傳 `{ ok: false, conflict: true, server_updated_at, server_payload }`。
  - 前端收到 `conflict: true` 後跳出確認視窗：「雲端已有較新的裝置存檔（時間…），要載入雲端進度或覆蓋為這台裝置的進度？」並提供強制覆蓋選項。
- 相依前端修改：待此 RPC 套用後，再更新 `src/online-client.js` `saveCloudGame()` 傳遞 `cloudSaveInfo?.updatedAt`。

---

### 項目 D｜班級＋座號＋PIN 帳號防猜測與教師復原機制（問題 #21）

#### 現況風險
- 目前以固定規則 email（`buildClassPinCredentials`）+ 4 位數 PIN (`10,000` 種組合) 進行 `signInWithPassword`。雖然 Supabase Auth 本身有基本速率限制，但缺乏：
  1. 依「班級＋座號」鎖定連續錯誤嘗試；
  2. 防止外人搶先註冊尚未啟用之班級座號；
  3. 忘記 PIN 或被鎖定時的教師核發重置流程。

#### 建議架構選項（請老師擇一或組合確認）
1. **方案 1（推薦、不中斷現有 3 秒免信箱登入體驗）**
   - 建置 Supabase Edge Function `class-pin-auth`：
     - 於私有表 `private.pin_auth_attempts (subject_key text primary key, fail_count int, locked_until timestamptz)` 記錄錯誤次數；連續錯 5 次鎖定 15 分鐘。
     - 密碼改由 Edge Function 使用環境變數密碼學椒鹽 (`PIN_PEPPER_SECRET` + `class_code` + `seat_no` + `pin`) 推導長密碼，前端不接觸真實 Auth secret 格式（對既有帳號可於首次登入時無痛遷移）。
   - 教師保護選項：**班級註冊密碼鎖（Class Join Code）或名冊開通**：每個班級設 1 組教師公告的開通碼，首次註冊新座號時須輸入，防止他人跨班搶註座號。
   - **教師重設 PIN RPC / 後台介面**：教師登入老師專用帳號後，可一鍵為指定「班級＋座號」清除錯誤鎖定並重設臨時 4 碼 PIN。
2. **方案 2（簡化版，無教師開通碼）**
   - 僅加裝 Edge Function 錯誤次數鎖定 + 教師重設流程，維持學生端原有 4 欄位介面不變。

---

### 項目 E｜正式資料庫測試帳號與殘留資料清理 SQL（問題 #11，待核准後才執行）

> [!WARNING]
> 以下 SQL **尚未執行**。請務必先執行「步驟 1：唯讀預覽查詢」確認受影響筆數與清單後，再決定是否執行「步驟 2：刪除」。

```sql
-- 步驟 1：唯讀預覽會被清理的測試帳號（請先在 Supabase SQL Editor 執行並核對結果）
select p.user_id, p.class_code, p.nickname, p.streak_days, p.gacha_coins, p.created_at
from public.public_profiles p
where p.class_code in ('988', '997', '998', '999')
   or p.nickname ~ '(測試|系統驗證|^驗證[0-9]+$|^線上驗證|^賽跑[主客][0-9]*$|^\s*test\s*$)'
order by p.class_code, p.created_at desc;

select w.week_key, w.class_code, p.nickname, w.weekly_points, w.helper_points, w.unique_correct_count
from public.weekly_stats w
join public.public_profiles p on p.user_id = w.user_id
where w.class_code in ('988', '997', '998', '999')
   or p.nickname ~ '(測試|系統驗證|^驗證[0-9]+$|^線上驗證|^賽跑[主客][0-9]*$|^\s*test\s*$)'
order by w.week_key desc, w.weekly_points desc;
```

```sql
-- 步驟 2：確認上述清單皆為測試資料後，才於單一交易內清理相關排行榜與打卡資料
-- （若欲連同 Supabase auth.users 刪除，建議透過 Supabase Dashboard Authentication 清單或 Admin API 刪除對應 UID，觸發 ON DELETE CASCADE）
begin;

with test_users as (
  select user_id
  from public.public_profiles
  where class_code in ('988', '997', '998', '999')
     or nickname ~ '(測試|系統驗證|^驗證[0-9]+$|^線上驗證|^賽跑[主客][0-9]*$|^\s*test\s*$)'
)
delete from public.daily_blitz_runs where user_id in (select user_id from test_users);

with test_users as (
  select user_id
  from public.public_profiles
  where class_code in ('988', '997', '998', '999')
     or nickname ~ '(測試|系統驗證|^驗證[0-9]+$|^線上驗證|^賽跑[主客][0-9]*$|^\s*test\s*$)'
)
delete from public.weekly_stats where user_id in (select user_id from test_users);

-- 注意：若要同時從 public_profiles 移除，建議確認無真實學生誤列後再從 Dashboard -> Authentication -> Users 刪除對應帳號
commit;
```

---

## 三、正式套用前需要您確認的事項

1. **測試資料清理名單確認**：
   - 上述 `class_code IN ('988','997','998','999')` 與暱稱關鍵字（含 `測試玩家A`、`803・溪羽驗證`、`溪羽神算` 等）是否全部可以自正式資料庫刪除，或是有老師保留用來現場教學示範的帳號需要保留？
2. **教師授權白名單（問題 #21）**：
   - 請提供預計擔任系統管理的老師 Supabase User UID（透過老師帳號在專案以 Google / PIN 登入後於 Dashboard Auth 查看 UID），加入 `private.teacher_users` 後即可在名片介面啟用「教師重設學生 PIN」面板。
3. **前後端同步上線順序建議**：
   - 因 Batch 2 前端支援缺失 RPC 時的自動相容降級，建議先執行 `supabase db push` 與部署 `class-pin-auth`，再建置發布新版前端，避免空窗期發生權限拒寫。

---

## 四、授權後正式環境部署檢核清單（手動執行）

1. **套用資料庫 Migration**：
   - 執行 `npx supabase db push`（或於 Dashboard SQL Editor 執行 [20261211_batch2_security_hardening.sql](file:///f:/1151128---校園品德大富翁【搞笑版】/daxi-character-monopoly/supabase/migrations/20261211_batch2_security_hardening.sql)）。
2. **部署 Edge Function**：
   - 執行 `npx supabase functions deploy class-pin-auth --no-verify-jwt`（Function 內部在執行 `teacher_reset` 時會自行呼叫 `auth.getUser(token)` 並驗證 `private.is_teacher_user(uid)`；可選設密鑰 `PIN_AUTH_PEPPER` 或使用預設安全相容鍵以支援既有學生帳號無痛登入）。
3. **指定教師帳號**：
   - 於 Supabase SQL Editor 執行：
     ```sql
     insert into private.teacher_users (user_id, role_note)
     values ('<教師-UUID>', '資訊組／品德課程指導老師')
     on conflict (user_id) do nothing;
     ```
4. **執行測試資料預覽與清理**：
   - 開啟 [cleanup_test_data.sql](file:///f:/1151128---校園品德大富翁【搞笑版】/daxi-character-monopoly/docs/cleanup_test_data.sql)，先單獨執行 Step 1 `SELECT` 確認命中清單無誤，再取消註解 Step 2 `BEGIN ... COMMIT` 執行清理。
5. **雙裝置衝突處理確認（問題 #20）**：
   - 偵測到雲端 `updated_at` 較新時，目前會自動彈出視窗顯示雙方回合數與時間差並讓學生選擇「改載入雲端進度」或「仍以這台覆蓋雲端」，待確認沒問題後再安排發布新版網頁。
