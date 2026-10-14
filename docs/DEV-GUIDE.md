# 開發指南（DEV-GUIDE）

## 架構

```
config.js   數值：食材、料理、時間、計分             ┐
levels.js   關卡：地圖字元、菜單、出單節奏、星等       │ 純邏輯，不碰 DOM / Three.js
sim.js      模擬：createGame / step(state, input, dt) │ → Node 可直接測試、跑機器人
bot.js      廚師機器人（用跟玩家一樣的 input）        │
hints.js    情境教學提示                              │
tap.js      點擊操作：點一格 → 自己走過去做事          ┘
three-setup.js  renderer、固定鏡頭（fitKitchen）、燈光、自動畫質
models.js       所有造型（零件 → 合併頂點色幾何）；整間廚房 = 1 個幾何
view.js         state → 3D：物品同步、廚師動畫、目標框、DOM 浮標（進度條/圖示/提示）
fx.js           粒子（GPU Points）
hud.js          DOM 介面：訂單小卡、狀態、各畫面、存檔
input.js        鍵盤 + 觸控 → input
audio.js        WebAudio 合成音效 + 音樂
main.js         畫面流程 + 主迴圈（固定步長 1/60）
```

- **資料流**：`input → step(state) → state.events → view / audio / hud`。畫面只讀 state，不改。
- **決定性**：同 seed + 同輸入序列 = 同結果（隨機只用 `state.rand`）。測試會重播兩次比對。
- **座標**：格子 (x, z) 佔 [x, x+1] × [z, z+1]；x 往右、z 往下（畫面下方）；檯面高 `H = 0.6`。地圖第 0 列在後牆那一側。

## 常見修改

### 新增 / 修改關卡
`levels.js` 加一筆：`map`（字元說明在檔頭）、`spawn`、`menu`（料理: 權重）、`duration`、`orderEvery`、`maxOrders`、`plates`，
需要時 `sink: true`、`fire: true`、`firstOrders`。然後：
```bash
node tools/test-sim.mjs        # 地圖檢查：長方形、每個設施都走得到、菜單需要的設施都在
node tools/balance.mjs 10 7    # 機器人實測第 7 關 → 依建議填 stars
```

### 新增料理 / 食材
1. `config.js`：`INGREDIENTS`（切多久、能不能煮湯）、`RECIPES`（parts、分數、耐心）、`PART_ICON`。
2. `models.js`：`ingParts(type, state)` 加造型；盤子上的排法在 `plateGeo`。
3. 新的地圖字元 → `sim.js` 的 `CRATE` 對照表。
4. 機器人的優先順序在 `bot.js decide()` 的 `prio`。

### 調手感
`config.js`：`CHEF`（速度、衝刺、操作距離）、`TIME`（烹煮、燒焦、洗碗…）。改完跑 balance 看產能變化。

## 測試工具

| 工具 | 說明 |
|---|---|
| `tools/test-sim.mjs` | Node 單元測試 19 項：地圖、各流程、洗碗與火、計分、碰撞、機器人通關與重播一致、點擊操作、**只照提示做能完成教學** |
| `tools/balance.mjs [局數] [關卡]` | 機器人實測每關；`EVERY=3` 量最大產能 |
| `tools/trace.mjs <關卡> [從秒] [到秒]` | 逐步印機器人的決策與鍋子/盤子狀態（找機器人或規則的 bug） |
| `tools/verify.mjs` | 瀏覽器端到端 21 項：**真的按鍵盤/觸控**做一份沙拉、衝刺、暫停、搖桿、點擊格子、結算 |
| `tools/shots.mjs` / `shot-detail.mjs` / `shot-hint.mjs` | 截圖：標題/遊戲/結算、近看特效與火災、教學提示 |
| `tools/cdp.mjs` | 瀏覽器工具的執行器（headless Chrome + SwiftShader；`CHROME`、`SCRATCH`、`CDP_PORT`、`WIN=寬,高`） |

```bash
python -m http.server 8780
WIN=1280,720 node tools/cdp.mjs "http://127.0.0.1:8780/index.html?debug=1&unlock" tools/verify.mjs
```

網址參數：`?debug=1`（開放 `__s` 狀態、`__startLevel(i)`、`__finish()`、`__mode()`、`__scene`）、`?bot=1`（遊戲中機器人代打）、
`?level=n`（直接進第 n 關）、`?unlock`（全關解鎖）。

## 部署

正式站：https://solo-kitchen.vercel.app （Vercel 專案 `solo-kitchen`）。
純靜態：`.vercelignore` 讓部署只上傳 `index.html` + `src/`。本 repo 沒有 git remote，主分支 `master`。
```bash
vercel --prod
```
