# 立體童話校園改版驗證

日期：2026-11-28。任務：DEV-002／DEV-003。基準：`653c2ae`。本機分支：`codex/dev-002-storybook-models`。本文件記錄本輪證據，不改寫 v4 歷史驗證。

## 變更與界線

- 34 種用途分類的主體輪廓、門窗與屋頂；三年級固定模板，95 空間維持原 ID、分類與 footprint。
- 生物／理化、檔案／器材／油印、不同組織及辦公用途的幾何變體。
- 14 類景物、主場景樹木與校門、購地布置配件與角色衣身；66 座景物維持 instancing 及可選取身分。
- 引擎、題庫、路線、存檔鍵、骰子結果、音訊與相機操作不變；模型工坊只調整初始縮放使模型更易看清。
- 依已批准提案製作原創程序幾何；沒有匯入新外部模型、商業遊戲圖片或 Skill 套件展示素材。

## 已完成的驗證

| 驗證 | 命令／證據 | 實際結果 |
|---|---|---|
| 用途變體回歸 | `node --test tests/buildings.test.js` | 新測試先在舊版以生物／理化幾何相同而失敗；改版後 7 項通過 |
| 建築、地塊、景物與 instancing | `node --test tests/buildings.test.js tests/scenery-props.test.js tests/scenery-layout.test.js tests/scenery-render.test.js tests/layout.test.js` | 20 項通過；95 空間落地、尺寸邊界、道路間距、幾何共享及 66 座景物身分通過 |
| 完整規則與資料測試 | `npm test` | 最終 84 項通過、0 項失敗，含新增背窗掛接回歸；完整輸出 `qa/storybook-final/node-tests.txt` |
| 正式建置 | `npm run build` | 4.1.0 最終建置成功；Three.js chunk 為 546.08 kB，保留既有超過 500 kB 提示，非錯誤 |
| 桌機／手機瀏覽器 | `$env:QA_OUT='qa/storybook-final'; node scripts/storybook-models-qa.mjs` | 最終 34 類模型、14 類景物、手機不橫向溢出、雙骰走格、焦點探索不扣幣／移動玩家、WebGL 替代模式皆通過，頁面錯誤為空 |
| 三種購地布置升級與存檔 | `node scripts/storybook-property-qa.mjs` | 隔離瀏覽器匯入模擬測試局，透過真實介面將 garden／library／studio 升至 3 級；金幣各扣 80、3 級上限與重新載入皆通過，頁面錯誤為空 |

## 實際畫面檢查

已開啟第一輪三年級、八年級近景、圖書館、校長室、章魚燒、釣鴨池、主遊戲第三人稱及手機截圖。確認主要量體不再共用同一方屋，圖書館與小教室保持尺寸差異，曲線攤車及橢圓池可辨識，手機控制可見。

檢視後修整：八年級葉頂下方封口、書頁曲面層次、棚柱接到底框與較平順的棚布。獨立程式審查另找出背窗埋入／浮離及布置升級資源問題，均已修正、通過回歸並複查。單座模型的初始放大倍率也調整為 1.85，避免大型書頁緊貼畫面上緣。

## 環境與限制

- Windows、本機 Chrome headless、Playwright 1.56.1、WebGL；桌機 1440 × 1000、手機 viewport 390 × 844。
- 手機 viewport 驗證不等於所有實體 Android／iOS 裝置已測；未做低階 GPU 及長時間耗電／效能量測。
- Node 幾何與包圍盒通過不等於主觀美術品質或所有視角皆完美。模型為遊戲原創建築，非校舍實測、結構或教育成效認證。
- 本輪尚未 push 或部署；既有線上站仍是先前版本。

## 最終重驗

最終 Node 測試、建置與兩份瀏覽器報告皆通過。獨立審查確認兩項 P2 已修正，複查無阻擋問題。`git diff --check` 通過，受保護的引擎、資料、題庫、遷移、相機操作、骰子與音訊模組無差異。

最終證據：

- `qa/storybook-final/report.json`：34 類模型、14 類景物及桌機／手機流程。
- `qa/storybook-final/property-report.json`：三種模擬布置升級、扣幣與存檔驗證，不是真實學生遊玩紀錄。
- `qa/storybook-final/grades.png`、`offices.png`、`specialists.png`：相同比例比較。
- `qa/storybook-final/building-library.png`、`grade8-rear.png`：大型書頁及背側接點。
- `qa/storybook-final/contact-buildings-1.jpg`、`contact-buildings-2.jpg`：從 34 張實際模型截圖裁切排列的檢視表，非生成示意圖。
- `qa/storybook-final/scenery-takoyaki.png`、`campus-follow.png`、`mobile-game.png`、`property-library.png`：景物、角色視角、手機及布置實際畫面。

已開啟最終三年級、處室、圖書館、八年級背側、34 類接觸表及主場景／手機／布置代表圖檢查。原始逐座截圖約 11 MB 留在本機；Git 僅保留代表證據與報告，其餘可由腳本重建。最終 checkpoint 及服務停止狀態另以 `HANDOFF.md` 與 Git 為準；沒有推送或部署。
