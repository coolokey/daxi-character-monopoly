# V3 音效來源與使用紀錄

確認及下載日期：2026-11-28。

本版選用 Casper's Sidekick 音效庫的 9 段實際 MP3，隨遊戲靜態資源發布；遊玩時不向外站載入音檔。原本的原創背景音樂與 Kenney 骰子、腳步音仍可搭配使用。這些素材只作為遊戲回饋，沒有另行包裝音效庫或提供音效套件下載。

| 遊戲事件 | 原站音效名稱 | 本機素材 | 原站 ID |
| --- | --- | --- | --- |
| 購買土地 `purchase` | 硬幣閃亮聲 | `public/audio/casper/purchase.mp3` | `arcade-coin-sparkle` |
| 答題成功 `correct` | 明亮答對音 | `public/audio/casper/correct.mp3` | `ui-confirm-bright` |
| 友善重試 `retry` | 柔和低沉重試音 | `public/audio/casper/retry.mp3` | `try-again-soft-low-boop` |
| 初次布置 `build` | 成就解鎖叮聲 | `public/audio/casper/build.mp3` | `achievement-unlock-ding` |
| 升級布置 `upgrade` | 升級上升鈴聲 | `public/audio/casper/upgrade.mp3` | `level-up-rising-chime` |
| 機會／命運抽卡 `card` | 翻牌聲 | `public/audio/casper/card.mp3` | `card-flip-snap` |
| 換下一位 `turn` | 雙音標記聲 | `public/audio/casper/turn.mp3` | `fantasy-marker-dual` |
| 共同完成旅程 `victory` | 任務完成鈴聲 | `public/audio/casper/victory.mp3` | `quest-complete-chimes` |
| 骰子落定 `land` | 近距離輕敲聲 | `public/audio/casper/land.mp3` | `arcade-coin-close` |

完整來源頁、原始 CDN URL、授權網址、SHA-256、位元組數、實際 MP3 時長與聲道資訊記錄於 [`public/audio/casper/manifest.json`](../public/audio/casper/manifest.json)。各檔均經 `ffprobe` 確認為可解碼 MP3。

## 授權依據

來源：[Casper 音效庫](https://www.casper.tw/sound-effects/zh-tw/)；[音效授權說明](https://www.casper.tw/sound-effects/zh-tw/license/)（頁面標示更新日期為 2026-11-26）。

原站說明允許遊戲、App、商業作品及教學使用；署名非強制。本專案仍保留來源。不得將素材用於訓練／微調生成式 AI，不得登記 Content ID，不得重新包裝成自己的音效包或音效庫。

這是原站提供的特定使用許可，不標示為 CC0、公有領域或「無版權」。本專案保留原始 MP3，只在程式控制播放音量；微調、變速或變調並不會消除原素材的授權義務。

原站以 Stable Audio 製作素材，以下保留其授權聲明及連結：

> Powered by Stability AI
>
> This Stability AI Model is licensed under the [Stability AI Community License](https://stability.ai/community-license-agreement), Copyright © Stability AI Ltd. All Rights Reserved.

正式參賽或再次發布時，請保留本清冊；若主辦單位有其他素材要求，依競賽辦法補充。
