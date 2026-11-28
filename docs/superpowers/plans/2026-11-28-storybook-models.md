# 立體童話校園模型實作計畫

> 執行方式：本對話逐項執行與驗證，單一寫入者；遵守專案同目錄接續規範，不另派平行寫入者。

**目標：** 依使用者已確認的提案，改善 34 類建築與 14 類景物的主體輪廓，保留三年級固定模板與現有玩法。

**架構：** 使用現有 Three.js 工廠與快取。新增原創曲面造型工具及依用途製作的建築殼體，沿用既有可辨識的用途構件；場景與模型工坊共用輸出。用途變體只影響外觀，不改房間 ID、分類及題庫。

**技術：** JavaScript ES Modules、Three.js 0.170.0、Vite、Node test、Playwright。

## 基準與授權

- 使用者於本輪「請進行」確認 A 方案；不再要求同一設計的重複批准。
- 原分支 `main`，HEAD `653c2ae`；本輪分支 `codex/dev-002-storybook-models`。
- 保留原五份協作文件及提案的未提交內容；不 push、不部署，不變更遊戲引擎或存檔版本。
- 每個子任務完成即更新 TASKS／HANDOFF。提交僅含本輪來源、測試、專用文件，不混入開始前的未提交文件。

## 步驟

- [x] 1．認領 DEV-002 並記錄設計已確認、分支與可寫範圍。
- [x] 2．先在 `tests/buildings.test.js` 增加用途變體的行為測試：生物與理化、檔案與器材、不同組織辦公應有不同幾何，同用途仍共用快取；執行並確認舊模型無此差異。

```powershell
node --test tests/buildings.test.js
```

- [x] 3．新增 `src/model-shapes.js`：封閉曲面、圓弧門窗、葉片屋面、曲線構件、車棚與植栽等可重用原創幾何；與現有材質快取整合，不加入渲染器／網路依賴。
- [x] 4．新增 `src/building-forms.js` 並修改 `src/buildings.js`：以 `addBuildingForm(group, theme, helpers)` 建立依用途不同的完整殼體；三年級與圖書館先行。取代共用方屋，保留 `createRoomBuilding(room, {preview})` 輸出契約。擴至其餘用途前以實際瀏覽器觀察代表模型。
- [x] 5．依實際原始房間名稱加入純視覺變體快取鍵：生物／理化、油印／檔案／器材、志工校友／教師會／家長會。普通年級忽略此變體，維持固定模板。
- [x] 6．完成其餘建築殼體與用途構件，更新 `building-catalog.js` 說明但不改 footprint，執行建築／版面測試，觀察完整分類。

```powershell
node --test tests/buildings.test.js tests/layout.test.js
```

- [x] 7．認領 DEV-003，改造 `src/scenery-props.js` 的攤車、棚布、圓窯、水池、風車、植栽及其他景物；在 `src/scene.js` 改善樹木、校門、景觀與布置配件，維持位置及遊戲接線。
- [x] 8．新增 `scripts/storybook-models-qa.mjs`，使用獨立 `qa/storybook/` 產物；檢視三年級、各用途、景物、主場景、鳥瞰、手機及替代模式；圖片須實際開啟檢查，不能只以測試通過替代視覺評估。

```powershell
node --test tests/buildings.test.js tests/scenery-props.test.js tests/scenery-layout.test.js tests/scenery-render.test.js
npm test
npm run build
```

- [x] 9．更新 `docs/BUILDING-MODELS.md`、本輪視覺驗證文件、來源與 Skill 使用紀錄；實際網站版本調整為 4.1.0，存檔鍵維持 v4。
- [x] 10．差異審查、`git diff --check`、單獨列檔建立本機 checkpoint；更新 TASKS／HANDOFF／CHANGELOG 的實際測試、未驗證項目與提交資訊。停止自己啟動的服務。

## 驗收與效能界線

- 95 空間皆建立、落地、符合原 footprint；同年級／同用途共享不可變幾何，變體不互相污染。
- 建築維持每座不超過 16 個材質網格；景物維持不超過 18 個，66 座景物的 instancing 與選取保持有效。
- 固定路線、回合、骰數、題目、購地、存檔、鏡頭及降低動畫模式行為不變。
- 三年級、處室與專科的整體輪廓可區分；建築背側與近看接點合理，外挑構件不堵路。
- 本機測試、建置、瀏覽器與發布為不同結果；本輪沒有發布授權。

## 執行結果

全套 Node 測試 84 項通過，建置及兩份瀏覽器報告通過；背窗與布置資源審查問題已修正，原保護模組無差異。三種布置升級、扣幣、三級上限與存檔重新載入另由 `scripts/storybook-property-qa.mjs` 實測。代表畫面及限制見 `docs/VALIDATION-STORYBOOK.md`。僅本機 checkpoint，保留原有未提交協作文件，不推送或部署。
