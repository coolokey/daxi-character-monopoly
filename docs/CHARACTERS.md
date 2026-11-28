# Q 版社團英雄立體人物資產

製作日期：2026-11-28。

## 來源與轉化

依使用者明確指定，參考同使用者經營的 [DD2P 知識對決](https://coolokey.github.io/dd2p-quiz-web/) 中 12 位原創校園社團英雄。已核對正式站 `assets/battle/manifest.json?v=a552f6d` 與實際選角畫面。`public/portraits/*.webp` 是此站對應角色的原始縮圖，用於人物選擇與玩家資訊；來源為 `https://coolokey.github.io/dd2p-quiz-web/assets/battle/campus-heroes/<角色 ID>/thumb.webp`。本次為使用者指定之自身作品再利用，不將其宣告為第三方可任意重用的 CC0 素材。

3D 模型由程式重新建模，未把 2D 人像用作面向鏡頭的平面人物。模型包含實體頭部、耳鼻、層次髮束、服裝、手腳、鞋與社團配件。臉部表情是本專案程式繪製之透明曲面貼花，用於眼睛高光、眉、微笑與腮紅；側面及背面仍具有實際髮型和服裝幾何。

人物以大頭小身、清楚五官與校園社團服裝為方向。12 位以髮型、髮色、外套輪廓與配件區分，包含馬尾、短髮、雙丸子、髮髻、短鮑伯、側分、雙馬尾與長髮。配件包含籃球、護目鏡、耳機、竹劍、腕帶、平板、眼鏡、星形徽章、放大鏡、書與葉片。

「桃弦」在本作品顯示為「策略夥伴」，不加入數學題目、數學解謎或數學能力要求。其他角色的社團身分也僅用於造型，不引入 DD2P 的攻擊戰鬥機制。

## API

- `HEROES`：12 個 `{ id, name, role, color, portrait, … }` 角色資料。縮圖路徑相對於網站根目錄。
- `createCharacter(heroId)`：回傳 `THREE.Group`，腳底約為 `y = 0`，臉朝 `+Z`，人物高約 5～5.7 個場景單位。父層可設定位置、縮放、旋轉，或以 `heroId` 數字索引建立。
- `animateCharacter(group, time, moving, reduced = false)`：`time` 使用 `requestAnimationFrame` 的毫秒時間；控制手腳擺動、身體輕微起伏與待機頭部微動。不修改人物根群組的 `position`、`rotation` 或 `scale`，避免干擾沿路線移動及第三人稱鏡頭。`reduced` 為真時關閉擺動。

材質與基礎幾何共用；臉貼圖依角色快取。沒有網路模型載入依賴。角色縮圖隨網站提供，正式遊戲不需再存取 DD2P 網站。

## 檢查

以 `node --check src/characters.js` 檢查語法，並以 Three.js 計算角色包圍盒與檢查動畫不覆寫根變換。外觀仍需在整合場景與第三人稱鏡頭中實際驗收。
