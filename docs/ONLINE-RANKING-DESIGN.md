# 大溪品德奇旅｜線上排行、雙軌登入與每日快閃挑戰設計規範

> 本文件依據全域技能 `hooked-ux`（Hook Model ＋ 操弄矩陣倫理檢核）、`gamification-loops`（核心循環／防刷分／正向排行檢核）與 `supabase`／`supabase-postgres-best-practices`（Postgres RLS ＋ `security_invoker` 視圖規範）撰寫，適用於分支 `antigravity/dev-015-online-ranking`。

---

## 1. 遊戲化模型與數值經濟細化

### 1.1 `hooked-ux` 四階段迴圈對應（Facilitator 倫理等級）

| 階段 | 大溪國中玩家對應設計 | 倫理與教育護欄 |
|---|---|---|
| **Trigger（觸發）** | 外部觸發：頂部「⚡ 快閃 0/3」今日挑戰徽章、週一 00:00 倒數條；內部觸發：「今天會抽到哪 3 題？」「我們班現在第幾名？」 | 不寄送高壓推播或製造缺席罪惡感；訪客不登入仍可完整遊玩單機棋盤 |
| **Action（極簡行動）** | Fogg 模型 $B = MAP$：打開「⚡ 快閃」，3 題全校同題校園幽默情境，3 分鐘內完成；或於棋盤順手解決情境題 | 雙軌極簡登入：Google OAuth 一鍵登入，或「班級＋座號＋4 碼 PIN」3 秒建檔 |
| **Variable Reward（多變獎勵）** | **Tribe（社群）**：班級榮譽榜、校園神隊友榜；**Hunt（探索）**：每日輪換 3 題與大溪金品獎扭蛋（80 金幣）；**Self（成就）**：連勝火苗 🔥、百景圖鑑完成度 | 答錯無懲罰、不扣分，提示後可重試；只針對「不重複新題」與「幫助他人」給最高肯定 |
| **Investment（正向投入）** | 累計連勝火苗、解鎖 5 座大溪金品獎 3D 地標並布置到棋盤，替全班貢獻班級榮譽分與神隊友祝福次數 | 投入直接提升下一次遊戲體驗，絕不綁架既有存檔，且支援週一次「晴天傘補簽」 |

### 1.2 `gamification-loops` 驗證與防刷分護欄

| 風險（`sharp_edges.md`） | 本作防呆與設計解方 |
|---|---|
| **No-Off-Ramp（無退場機制）** | **晴天傘補簽機制**：每週一自動補充 1 次免費補簽，漏打卡 1 天時自動耗用保住連勝火苗，不讓國中生因段考或忙碌一天就灰心棄坑 |
| **Demotivating Leaderboard（永遠同一人霸榜）** | 採 **每週一 00:00 重置之 20 人小聯盟**＋**班級榮譽共創榜**＋**神隊友榜**＋**百景探索榜** 四榜分流 |
| **Metric Gaming（瞎猜亂點刷分）** | 設 `MIN_READ_MS = 1500` 閱讀檢核：小於 1.5 秒送出僅顯示溫和幽默提醒，讀完再作答才計入「一次答對」加分；主棋盤單日榮譽分上限 **200 分** |
| **Never-Ending Grind（無限肝進度）** | 每日快閃固定 **3 題即收工（滿額 120 榮譽分 ＋ 75 金幣）**，連同棋盤單日上限共 **320 分／日**，保護學生視力與作息 |

### 1.3 細化經濟數值總表

| 項目 | 數值 | 說明 |
|---|---|---|
| 每日快閃｜每題基本獎勵 | ＋15 金幣、＋20 本週榮譽分 | 完成即給，答錯提示後可重試 |
| 每日快閃｜神算手加碼（一次答對且閱讀 $\ge 1.5\text{s}$） | ＋10 本週榮譽分／題 | 鼓勵真正看懂幽默故事與線索 |
| 每日快閃｜全 3 題完成獎勵 | ＋30 金幣、＋30 本週榮譽分、連勝 ＋1 | 單日共得 **75 金幣**（約兩天可轉 1 次 80 金幣 3D 地形卡扭蛋）＋ 最高 **120 榮譽分** |
| 主棋盤｜新題首答完成 | ＋20 本週榮譽分（每日上限 200） | 同題重複不重覆計分 |
| 神隊友積分｜大聲公加油 | ＋2 神隊友分 | 搭配優先 1 平衡後「對方 ＋35／自己 ＋25（或 ＋35）」 |
| 神隊友積分｜3D 地標祝福他人 | ＋1 神隊友分 | 許願井／藤中寶花拱門／滿級木藝涼亭觸發祝福時累計 |
| 班級榮譽共創公式 | $\text{round}(\text{班級平均週分}) + \min(30, \text{活躍人數}) \times 15 + \text{不重複 3D 地標數} \times 20$ | 兼顧小班參與度公平性與拉同學一起玩的凝聚力 |

---

## 2. 系統架構與本機／雲端雙模式

```mermaid
flowchart LR
  UI["遊戲前端 (GitHub Pages / 本機 Vite 4173)"] --> Client["src/online-client.js"]
  Logic["src/online-logic.js (純計算 / Node 測試)"] --> Client
  Client -->|未設 Supabase 環境變數| Local["Local Preview 模式 (localStorage + 12 位模擬同校同學)"]
  Client -->|已設 VITE_SUPABASE_URL & PUBLISHABLE_KEY| Supa["Supabase Cloud"]
  Supa --> Auth["Supabase Auth (Google OAuth / 班級座號 PIN)"]
  Supa --> DB["Postgres 17 + RLS 政策 + 排行榜視圖"]
```

- **無設定立即試玩**：未填入 `VITE_SUPABASE_URL` 與 `VITE_SUPABASE_PUBLISHABLE_KEY` 時，自動切換至 **本機預覽模式**，內建 5 個模擬班級、12 位大溪同學資料，與真實使用者即時混排演算，所有 UI 流程與數值計算完全一致。
- **隱私隔離設計**：排行榜視圖（`v_weekly_individual_board`、`v_weekly_class_honor_board`）僅讀取 `public_profiles`（班級代碼、自訂暱稱、角色 ID、連勝、解鎖地標數）；學生座號存於受限的 `private_student_meta`，只有帳號本人（`auth.uid() = user_id`）可讀寫，不公開真實姓名與座號。

---

## 3. 資料庫結構與 RLS 安全性（對應 `supabase/migrations/20261129_online_ranking.sql`）

1. **`public.public_profiles`**：公開展示用名片（`user_id`, `class_code`, `nickname`, `hero_id`, `streak_days`, `last_blitz_date`, `freeze_used_week`, `gacha_coins`, `unlocked_landmarks`）。全員可讀，本人可寫。
2. **`public.private_student_meta`**：隱私座號表（`user_id`, `seat_no`, `auth_mode`）。嚴格限定 `auth.uid() = user_id` 才能 `SELECT`／`INSERT`／`UPDATE`。
3. **`public.weekly_stats`**：每週戰績（`week_key`, `user_id`, `class_code`, `league_group`, `weekly_points`, `helper_points`, `unique_correct_count`, `daily_board_points`, `daily_board_date`）。搭配 `(week_key, weekly_points desc, user_id)` 等複合索引。
4. **`public.daily_blitz_runs`**：每日快閃作答紀錄（唯一鍵 `(user_id, blitz_date)` 防重複領獎、`elapsed_ms >= 4500` 與 `points_awarded <= 120` 資料庫檢查約束）。
5. **`public.solved_questions`**：不重複解題紀錄（主鍵 `(user_id, question_id)`），支撐百景探索榜與個人學習歷程。
6. **`public.cloud_saves`**：主棋盤 `v4` 雲端存檔備份。
7. **安全視圖（`WITH (security_invoker = true)`）**：`v_weekly_individual_board` 與 `v_weekly_class_honor_board`，避免繞過 RLS 權限。

---

## 4. 畫面流程與響應式設計

1. **頂部工具列膠囊（`index.html` `#blitz-btn`、`#rank-btn`、`#account-btn`）**：
   - 未打卡顯示脈動提示 `⚡ 快閃 0/3`；已完成顯示 `⚡ 已打卡 🔥1`。
   - 登入後 `#account-btn` 顯示 `🔥1 803・溪羽神算`；手機寬度 `390x844` 自動收合換行並維持 `scrollWidth <= innerWidth`。
2. **雙軌登入彈窗（`#account-btn`）**：
   - 分頁一「🏫 班級座號速登」：選年級班別（如 `803`）、座號（`1..45`）、4 碼 PIN、暱稱與 12 位英雄頭像小圖。
   - 分頁二「🔑 Google 一鍵登入」：填入班別與暱稱後串接 `supabase.auth.signInWithOAuth({ provider: 'google' })`（本機預覽模式提供一鍵模擬體驗）。
3. **每日 3 題快閃賽彈窗（`#blitz-btn`）**：
   - 進度點（`1/3`、`2/3`、`3/3`）＋ 閱讀保護提醒（$\ge 1.5\text{s}$ 才計一次答對）＋ 結算粒子／跳字回饋與連勝／晴天傘補簽顯示。
4. **校園榮譽榜彈窗（`#rank-btn`）**：
   - 顯示「距週一 00:00 重置倒數」與 4 大頁籤：**🏆 班級榮譽榜**、**📅 本週小聯盟**、**🤝 校園神隊友**、**🗺️ 百景探索榜**。

---

## 5. 正式連線 Supabase 步驟

1. 複製 `.env.example` 為 `.env.local`（已被 `.gitignore` 忽略，不應提交）。
2. 於選定的 Supabase 專案（新專案或既有專案）執行 `supabase/migrations/20261129_online_ranking.sql`。
3. 於 Supabase Authentication 開啟 Email/Password 與（選用）Google Provider，並將正式網址加入 Redirect URLs。
4. 在 `.env.local` 填入 `VITE_SUPABASE_URL` 與 `VITE_SUPABASE_PUBLISHABLE_KEY` 後重新建置即可上線。
