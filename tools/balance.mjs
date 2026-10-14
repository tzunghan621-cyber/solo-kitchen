#!/usr/bin/env node
// ============================================================
//  balance.mjs — 廚師機器人實測每一關：分數、出餐數、過期數、燒焦/火災、卡住次數。
//  用法：node tools/balance.mjs [局數=8] [只跑第幾關(1~6)]
//  星等建議：1★ ≈ 機器人 35%、2★ ≈ 65%、3★ ≈ 90%（機器人反應快但不做長期規劃）。
// ============================================================
import { createGame, step } from '../src/sim.js';
import { createBot, botInput } from '../src/bot.js';
import { LEVELS } from '../src/levels.js';

const N = +(process.argv[2] || 8), only = +(process.argv[3] || 0);
const DT = 1 / 60;
if (process.env.EVERY) for (const L of LEVELS) L.orderEvery = +process.env.EVERY; // 掃出單間隔（EVERY=3 量最大產能）
for (let li = 0; li < LEVELS.length; li++) {
  if (only && only !== li + 1) continue;
  const rows = [];
  for (let seed = 1; seed <= N; seed++) {
    const s = createGame(li, seed), bot = createBot();
    while (!s.over) { step(s, botInput(bot, s, DT), DT); s.events.length = 0; }
    rows.push({ score: s.score, ...s.stats, stuck: bot.stuck });
  }
  const avg = k => rows.reduce((a, r) => a + r[k], 0) / rows.length;
  const sc = rows.map(r => r.score).sort((a, b) => a - b);
  const L = LEVELS[li], a = avg('score');
  console.log(`L${L.id} ${L.name.padEnd(6, '　')} 分數 avg ${a.toFixed(0)} [${sc[0]}~${sc[sc.length - 1]}]  出餐 ${avg('served').toFixed(1)}  過期 ${avg('expired').toFixed(1)}  焦 ${avg('burnt').toFixed(1)}  火 ${avg('fires').toFixed(1)}  卡住 ${avg('stuck').toFixed(1)}`
    + `  → 建議星等 [${Math.round(a * 0.35 / 10) * 10}, ${Math.round(a * 0.65 / 10) * 10}, ${Math.round(a * 0.9 / 10) * 10}]  現在 [${L.stars}]`);
}
