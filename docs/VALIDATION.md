# 初版驗證紀錄

日期：2026-11-28。工作分支：develop/first-playable；依使用者明確要求建立新 GitHub 專案並發布，原 daxi-campus-3d-explorer 未修改。

## 實際執行

- `npm test`：12 項通過。包含 11 校舍覆蓋、操場完整一圈、回合鎖定、重複發獎、建設、金幣下限、抽牌不重複、損壞存檔、事件結構及音效標頭／授權檔。
- `npm run build`：通過。Vite 會提示 Three.js vendor 大於 500 kB；已拆出獨立快取檔，屬套件體積提示，非建置失敗。
- `npm audit`：0 vulnerabilities（Vite 已更新至 6.4.6）。
- `node scripts/full-browser-qa.mjs`：本機 Chrome 實際操作完整兩人局，固定六點確保重現，兩人均走到第 121 格、到訪全部 11 校舍與操場、trackComplete=true。
- 完整瀏覽器測試實際處理 26 次事件、10 張卡片、10 次建設；檢查錯選重試、輕柔關門、步驟排序、換人、重載恢復、零音量保存、四人新局、備份匯入。
- 手機尺寸 390×844：無橫向捲動；截圖包含棋盤、玩家列與事件卡。
- 刻意禁用 WebGL：12 區文字路線替代介面可開局與擲骰，無未處理 JavaScript 錯誤。
- 上述本機完整流程：pageerror 0，fallback pageerror 0。詳見 `qa/full-browser-report.json` 與截圖。

## 審查及修正

獨立程式審查未發現 Critical 問題；修正已完成事件仍顯示獎勵、新局殘留建設與慶典、constructor 等繼承屬性誤通過存檔驗證，並補回歸測試。零音量重載被重設也已修正。

## 已知限制

- 初步參賽原型，不是已完成校方正式審核或具實驗成效的教材。
- 校園為主題樂園式示意，未照實際坐標重建；校舍清單以原導覽現行 11 個建築項目為依據，仍可由教師確認名稱與範圍。
- 音效檔案格式、來源及互動觸發已查核；未宣稱經真人聽感評比。
- 手機為 Chrome 模擬尺寸，未在實體 iOS／Android 裝置逐一驗證；低階裝置仍可能有 WebGL 效能差異。
- 目前為同機多人，沒有遠端連線、帳號、跨裝置同步或雲端儲存。
- 尚未實際測量課堂遊玩時間、學習成效或 FPS。
- 字體外部服務失敗時改用裝置字體；JS、模型與音效均由本站提供。

## 發布

GitHub Actions 執行測試與建置後部署 Pages；正式網址及最終發布狀態以 GitHub Actions 與正式站實際檢查為準。初始目標網址：https://coolokey.github.io/daxi-character-monopoly/ 。
