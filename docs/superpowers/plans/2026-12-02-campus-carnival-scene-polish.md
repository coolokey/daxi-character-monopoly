# 校園嘉年華場景精修 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 在不改變遊戲規則的前提下，改善校園午後光影、外圍嘉年華細節與已購教室的鳥瞰辨識。

**Architecture:** `scene-lighting.js` 管理唯一可投影的日照與環境光；`scene-environment.js` 沿用既有避障與 instancing 新增外圍彩旗和樹冠層次；`scene-property-markers.js` 只從現有 `properties`／玩家英雄資料建立共用實例化標記。`scene.js` 只接線並保留原有景物、相機和遊戲狀態來源。

**Tech Stack:** Three.js 0.170、Vite 6、Node `node:test`、Playwright Chrome／Edge。

---

## 檔案責任

- 新增 `src/scene-lighting.js`：光照設定與唯一陰影光源。
- 新增 `src/scene-property-markers.js`：全體已購地塊的實例化色面、邊框、旗桿和彩旗，`update(game)`／`dispose()`。
- 修改 `src/scene.js`：接入上述兩模組，移除舊的細框與小旗，保留布置與地標群組。
- 修改 `src/scene-environment.js`：延續既有避障與資源管理，加入低面數彩旗和分層樹冠。
- 新增 `tests/scene-polish.test.js`：真實 Three.js 物件的光源、標記與環境行為測試。
- 新增或調整 `scripts/scene-polish-qa.mjs`：桌機及手機的實際畫面、減少動畫、兩位所有者及繪製成本檢查。
- 更新 `TASKS.md`、`HANDOFF.md`：每項子任務的狀態與驗收結果。規則及資料模組不修改。

### Task 1：午後光照

- [x] **Step 1：先寫失敗測試**。以 `node:test` 建立 `scene`，呼叫 `addCampusLighting(scene)`，驗證僅一盞 `castShadow` 方向光、暖色日照與環境光、陰影相機覆蓋校園且有 target。執行 `node --test tests/scene-polish.test.js`，預期因模組不存在而失敗。
- [x] **Step 2：實作最小模組**。在 `src/scene-lighting.js` 匯出 `addCampusLighting(scene)`，建立 `HemisphereLight` 和 `DirectionalLight`、設定 target、2048 陰影圖與 soft shadow camera；在 `scene.js` 使用它，保留 renderer 的 PCFSoftShadowMap。重跑專項測試及 `npm run build`。
- [x] **Step 3：更新 TASKS／HANDOFF**。記錄實際參數及測試結果。

### Task 2：外圍嘉年華細節

- [x] **Step 1：先寫失敗測試**。以 `addCampusEnvironment` 建立環境，確認存在命名 `perimeter-bunting` 的低面數旗群、旗幟使用 `InstancedMesh`、減少動畫時位置不變，並能釋放資源。執行 `node --test tests/scene-polish.test.js`，預期缺少彩旗群而失敗。
- [x] **Step 2：實作最小裝飾**。沿用 `isClear` 避障、現有材質與 `disposables`，把彩旗放到外圍空地而非路面或地塊；新樹冠以一個共享 `InstancedMesh` 增加層次。動作只更新少數旗群，減少動畫時停擺。重跑專項測試及場景建置。
- [x] **Step 3：更新 TASKS／HANDOFF**。記錄物件數、減少動畫行為與測試結果。

### Task 3：已購土地辨識

- [x] **Step 1：先寫失敗測試**。用兩位不同英雄與兩間教室的遊戲物件測試 `createPropertyMarkers(world).update(game)`；檢查只有已購土地出現、代表色不同、布置等級變動時仍維持所有權、清空與 `dispose()` 後無殘留。執行 `node --test tests/scene-polish.test.js`，預期因模組不存在而失敗。
- [x] **Step 2：實作共用實例標記**。以 `ROOM_MAP` 的地塊中心、長寬及 yaw 建立可更新的薄色面、較粗邊框、旗桿和彩旗；用 `InstancedMesh.setColorAt` 填入英雄色，`update` 僅依 `game.properties` 及英雄資料重建矩陣。`scene.js` 移除舊細框、小旗，保留布置模型與地標。重跑專項測試及建置。
- [x] **Step 3：更新 TASKS／HANDOFF**。記錄 0／3 級與不同所有者的驗證結果。

### Task 4：瀏覽器驗收與本機 checkpoint

- [x] **Step 1：執行 `npm test`、`npm run build`、`git diff --check`**。預期全部通過；若失敗，先處理具體錯誤。
- [x] **Step 2：以本機 Vite 服務執行 Playwright**。檢查桌機 1280×800、手機 390×844 的第三人稱與鳥瞰，未購／已購及 0／3 級土地、兩位所有者、減少動畫、頁面錯誤與溢位。截圖目視確認標記不擋教室標牌或路線，報告繪製呼叫；停止本輪啟動的服務。
- [x] **Step 3：更新 TASKS／HANDOFF 並建立精確檔案的本機 checkpoint**。保留原有未追蹤檔；不推送、不部署。回報實際測試、限制及工作分支。
