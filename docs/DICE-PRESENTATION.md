# 原創 3D 擲骰舞臺

2026-11-28。使用者提供影片 `https://www.youtube.com/watch?v=ou7DuxxzP1c`；主代理實際查看前段約 24 秒的立體骰子、圓盤與停定節奏，僅借鑑注意力集中與動作節奏，未使用影片畫面、角色、音軌或貼圖。

本作採原創青藍金邊承接圓盤、藍／珊瑚色實體骰子、跳躍旋轉、動態陰影與落定波紋。圓角骰子的 6 個面均有實體 pip，相對面合計 7；演出結束時，上面 pip 數量與傳入結果相符。點數由引擎先決定，演出不產生或改變遊戲隨機結果。

## 整合

```js
import './dice-stage.css';
import {createDiceStage} from './dice-stage.js';
const diceStage=createDiceStage();
// 先由引擎 roll(game) 決定 game.diceValues，再播放；等 Promise 完成後才走格。
await diceStage.roll(game.diceValues,{
  reduced:settings.reduced,
  onLand:()=>play('land',settings),
});
// 頁面離開或不再使用元件時呼叫：
diceStage.dispose();
```

- API：`createDiceStage()` 回傳 `roll(values,{reduced,onLand})` 與 `dispose()`。
- `values` 接受 1 或 2 個整數，各為 1～6；不接受空值或稀疏陣列。
- 正常 WebGL 演出為 1,450 毫秒翻滾與 800 毫秒結果揭曉；減少動畫為立即停定後約 200 毫秒，不跳躍、不閃爍。
- `onLand` 於正常完成的每次演出恰好呼叫一次；中途被新演出取消或 dispose 的舊演出不播放落定音，但舊 Promise 仍會完成。
- WebGL 初始化或繪圖失敗切換 pip DOM 替代模式；不阻塞回合。
- overlay 只於演出期間攔截點擊及滾輪；演出完成立即隱藏。重新呼叫與 dispose 會取消 RAF、完成舊 Promise；dispose 另清理 ResizeObserver、DOM 事件及 GPU 資源。

## 驗證

`node --test tests/dice-stage.test.js`：3 項通過。實際檢查 6 面的最終法線、相對面、pip 數量、輸入格式及雙骰軌跡。

元件瀏覽器腳本為 `scripts/dice-stage-browser-qa.mjs`，只適用啟動 Vite 後的本機 `/src` 模組路徑；整合後由主代理統一執行。腳本涵蓋真實 WebGL、結果、時間、onLand、重複 roll、減少動畫、390 px 手機、dispose 與禁止 WebGL 的替代模式。分工期間已實際查看桌機翻滾畫面（`qa/dice/rolling.png`）；完整腳本曾因主程式 HMR 導航中斷，未宣稱完整瀏覽器流程已通過。

結果停留計時從實際揭曉時才開始，避免低幀率跳過點數顯示。擲骰期間暫停背景校園繪製；減少動畫直接呈現 DOM 點數，避免首次建立 WebGL 的成本。
