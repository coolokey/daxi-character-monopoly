# 第三方素材與授權紀錄

查核日期：2026-11-28。

## 2.0 新增素材

- `public/audio/kindness-parade.mp3`：本專案原創合成的 32 秒循環曲，以 CC0 提供；生成結構、雜湊及播放 API 見 `docs/MUSIC.md`。
- `public/portraits/*.webp`：使用者指定 DD2P 原站的 12 位角色縮圖，來源及自身作品再利用範圍見 `docs/CHARACTERS.md`；不將原站縮圖宣告為第三方可任意取用的 CC0。
- `src/characters.js`：參考上述原創角色形象後重新以幾何建模，包含實體頭髮、服裝與配件，不使用外部商業角色模型。
- `src/campus-source.json`：使用者指定校園站的校舍、樓層與名稱資料快照，參考原作者游貿仁老師（大貿險家）的校園導覽作品；來源 URL 已保留於檔案內。

## 音效：Kenney Casino Audio

- 原作者：Kenney。
- 官方來源：https://kenney.nl/assets/casino-audio
- 授權：CC0 1.0 Universal，https://creativecommons.org/publicdomain/zero/1.0/
- 選用：dice-shake-1.ogg、dice-throw-1.ogg、card-slide-1.ogg、card-place-1.ogg、chip-lay-1.ogg。
- 本專案保留原始檔案，未以變速、移調或微調規避著作權。使用權來自原作者的 CC0 釋出。
- `public/audio/License.txt` 為下載包原始授權；`manifest.json` 保留 SHA-256；`SOURCES.md` 記載官方下載路徑與用途。
- 成功提示等旋律由 `src/audio.js` 使用 Web Audio 合成，沒有採樣商業遊戲配樂。

## 程式依賴

- Three.js，MIT License：https://github.com/mrdoob/three.js/blob/r170/LICENSE
- Vite，MIT License：https://github.com/vitejs/vite/blob/main/LICENSE
- Playwright（開發／測試），Apache License 2.0：https://github.com/microsoft/playwright/blob/main/LICENSE
- 確切版本及其他間接依賴見 package-lock.json 與各套件 LICENSE；Three.js 授權文字附於 public/licenses/three.txt。

## 字體

- Noto Sans TC、Noto Serif TC，SIL Open Font License 1.1，透過 Google Fonts 載入。
- https://fonts.google.com/noto/specimen/Noto+Sans+TC
- https://fonts.google.com/noto/specimen/Noto+Serif+TC
- https://openfontlicense.org/
- 字體服務無法載入時使用裝置字體，不影響遊戲。

## 校方文件與校園資料

資料連結與版本見 README.md。遊戲情境為摘要精神後的原創教學改編，沒有整份重製校方文件。校舍名稱為事實資料，遊戲幾何模型與主題外觀為原創。

使用者提供的商業遊戲截圖僅作討論參考，未納入網站或公開儲存庫。微調受保護音效不會自動取得重製、改作或公開傳輸授權；參考經濟部智慧財產局說明：https://www.tipo.gov.tw/tw/copyright/692-15936.html 。
