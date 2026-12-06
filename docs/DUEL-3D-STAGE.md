# 小遊戲 Blender／Three.js 舞台（DEV-060）

## 範圍與入口

- 拔河、坦克以真正 GLB 模型與 Three.js 繪製，採固定三分之四視角，不移動攝影機。不打不相識沿用 DD2P 攻擊舞台。
- 首頁按鈕為「單人練習」「建立對戰房」「加入對戰房」。任何遊戲卡的加入入口，都依有效房號進入房主選定玩法。呼叫既有 `duel_join_practice`，保留登入、同帳號、過期及滿房檢查。
- 95 格土地結構、題庫格式、登入／排行榜 API 欄位與伺服器傷害計算未修改。本次無資料庫遷移。

## 可重建素材

使用 `3dviz-pro-max` 與 `edu_3d_game_workflow` 的建模交接方法。自製模型來源為 `tools/build_duel_models.py`，參數為 `tools/duel-heroes.json`，角色顏色取自既有 `src/characters.js`。

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' -b -t 2 --python tools/build_duel_models.py -- 'F:\1151128---校園品德大富翁【搞笑版】\daxi-character-monopoly'
```

成功輸出應含 `DUEL_ASSETS_READY 25`，並有 `public/models/duel/` 共 25 個 GLB：12 位角色各有握繩與坐姿，加上共用坦克。總計 13,822,072 bytes，最大單檔 572,388 bytes；遊戲只按需載入當場兩位角色與共用坦克。沒有外部貼圖。

模型以 Blender Z-up 製作、glTF Y-up 匯出。坦克朝 +X，具 `TankRoot`、`TurretYaw`、`BarrelPitch`、`PilotAnchor`、`MuzzleRing` 節點。角色雙手握繩，腳底接地；坦克角色依錨點坐入艙內。模型為依既有角色配色製作的 Q 版造型，不是原圖自動重建。

## 執行與降級

- `src/duel/scene3d.js`：光照、陰影、校門場地、GLB 載入、拉繩、砲管及立體彈道。彈道從真實砲口世界座標開始；視覺縮尺不參與伺服器命中判定。
- `src/duel/view.js`：動態載入 3D；保留同一個 canvas 跨同步更新，結束時取消動畫、ResizeObserver 與 renderer。
- `src/duel/modes.css`：3D 準備完成才隱藏舊 SVG；模型失敗或 WebGL 遺失恢復替代畫面。`src/duel/modes.js` 保留原替代素材。
- 使用固定鏡頭、按需繪圖及 pixel ratio 上限 1.6；減少動畫設定縮短動作，不加入鏡頭震動。

## 驗證

```powershell
npm test
npm run build
node scripts/duel-modes-qa.mjs
$env:QA_MODE='duel'; node scripts/duel-room-regression-qa.mjs
$env:QA_MODE='tug'; node scripts/duel-room-regression-qa.mjs
$env:QA_MODE='tank'; node scripts/duel-room-regression-qa.mjs
node scripts/duel-3d-resources-qa.mjs
```

`QA_URL` 可指定公開站。單人測試涵蓋 1280／390 寬度的三款完整 5 題、瞄準、音效及返回。雙人腳本使用隔離模擬 Supabase，不讀寫正式學生資料；驗證不同遊戲卡加入、房主玩法一致、同一 canvas 跨回合、退出移除及失敗重試。資源測試另驗證 context 釋放、再進入及阻斷 GLB 時仍可作答。實體裝置與正式站兩個真實帳號對戰仍需現場驗證。
