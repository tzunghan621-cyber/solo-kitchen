#!/usr/bin/env node
// ============================================================
//  test-sim.mjs — 純邏輯單元測試（Node，1 秒內跑完）。node tools/test-sim.mjs
// ============================================================
import { createGame, step, tileAt, starsFor } from '../src/sim.js';
import { createBot, botInput } from '../src/bot.js';
import { LEVELS } from '../src/levels.js';
import { RECIPES, TIME, SCORE } from '../src/config.js';
import { hint } from '../src/hints.js';
import { createTap, tapTo, tapInput, tapActive } from '../src/tap.js';

let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('  ✓', name); } catch (e) { fail++; console.log('  ✗', name, '\n     ', e.message); }
}
const eq = (a, b, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} 期望 ${JSON.stringify(b)}，實際 ${JSON.stringify(a)}`); };
const ok = (c, m) => { if (!c) throw new Error(m); };
const DT = 1 / 60;
const idle = { mx: 0, mz: 0 };
const run = (s, sec, input = idle) => { for (let i = 0; i < Math.round(sec / DT); i++) step(s, input, DT); };

/** 把廚師放到某格檯面旁邊、面向它，執行 interact（或按住 work 幾秒）。 */
function act(s, ch, opt = {}) {
  const t = typeof ch === 'string' ? s.tiles.find(t => t.ch === ch && (!opt.n || true)) : ch;
  ok(t, '找不到 ' + ch);
  for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const f = tileAt(s, t.x + dx, t.z + dz);
    if (f?.type !== 'floor') continue;
    s.chef.x = f.x + 0.5; s.chef.z = f.z + 0.5; s.chef.fx = -dx; s.chef.fz = -dz;
    if (opt.work) run(s, opt.work, { mx: 0, mz: 0, work: true });
    else step(s, { mx: 0, mz: 0, interact: true }, DT);
    ok(s.chef.target === t, `沒對準 ${t.ch}(${t.x},${t.z})`);
    return t;
  }
  throw new Error('站不到 ' + ch);
}
const boards = s => s.tiles.filter(t => t.type === 'board');
const counters = s => s.tiles.filter(t => t.type === 'counter' && !t.item && s.tiles.some(f => f.type === 'floor' && Math.abs(f.x - t.x) + Math.abs(f.z - t.z) === 1));
const forceOrder = (s, recipe) => { s.orders.length = 0; s.orders.push({ id: 99, recipe, patience: 60, left: 60, born: 0 }); s.nextOrderAt = 1e9; };

console.log('地圖');
test('每關：長方形、出生點在地板、所有可操作的格子都走得到', () => {
  for (const [i, L] of LEVELS.entries()) {
    const s = createGame(i);
    ok(L.map.every(r => r.length === L.map[0].length), `L${L.id} 每列長度不同`);
    ok(tileAt(s, ...L.spawn).type === 'floor', `L${L.id} 出生點不是地板`);
    // BFS
    const seen = new Set([L.spawn.join()]), q = [L.spawn];
    while (q.length) { const [x, z] = q.pop(); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const t = tileAt(s, x + dx, z + dz); if (t?.type === 'floor' && !seen.has(t.x + ',' + t.z)) { seen.add(t.x + ',' + t.z); q.push([t.x, t.z]); } } }
    for (const t of s.tiles) if (t.type !== 'floor' && t.type !== 'counter' && t.type !== 'void' || t.ch === 'E') {
      ok([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => seen.has((t.x + dx) + ',' + (t.z + dz))), `L${L.id} ${t.ch}(${t.x},${t.z}) 走不到`);
    }
  }
});
test('每關需要的設施都在（食材箱、砧板、爐/煎台、盤子、出餐口、水槽關有 K/R/D、火災關有 E）', () => {
  const need = { lettuce_c: 'L', tomato_c: 'T', bread: 'B', patty: 'FGC', soup_tomato: 'TSC', soup_onion: 'OSC', soup_mushroom: 'MSC' };
  for (const L of LEVELS) {
    const m = L.map.join('');
    for (const r of Object.keys(L.menu)) for (const p of RECIPES[r].parts) for (const c of need[p]) ok(m.includes(c), `L${L.id} ${r} 缺 ${c}`);
    ok(m.includes('W'), `L${L.id} 沒有出餐口`);
    if (L.sink) for (const c of 'KRD') ok(m.includes(c), `L${L.id} 缺 ${c}`);
    else ok(m.includes('P'), `L${L.id} 缺盤子 P`);
    if (L.fire) ok(m.includes('E'), `L${L.id} 火災關沒滅火器`);
  }
});

console.log('流程');
test('沙拉：拿生菜 → 切 → 裝盤 → 出餐，得分 = 基本分 + 小費', () => {
  const s = createGame(0); forceOrder(s, 'salad');
  act(s, 'L'); eq(s.chef.held.type, 'lettuce');
  const b = boards(s)[0]; act(s, b); eq(b.item.type, 'lettuce');
  act(s, b, { work: 0.5 }); eq(b.item.state, 'raw', '切一半');
  act(s, b, { work: 0.6 }); eq(b.item.state, 'chopped');
  act(s, 'P'); eq(s.chef.held.kind, 'plate');
  act(s, b); eq(s.chef.held.parts, ['lettuce_c']);
  const before = s.score; act(s, 'W');
  ok(s.score > before + RECIPES.salad.value - 1, '沒得分');
  eq(s.stats.served, 1); eq(s.chef.held, null);
});
test('拿著東西不能切；砧板不能放盤子', () => {
  const s = createGame(0);
  act(s, 'L'); const b = boards(s)[0]; act(s, b);
  act(s, 'T'); act(s, b, { work: 2 }); eq(b.item.state, 'raw', '手上有番茄還在切');
  const s2 = createGame(0); act(s2, 'P'); act(s2, boards(s2)[0]); eq(boards(s2)[0].item, null);
});
test('盤子只接受本關菜單上的組合', () => {
  const s = createGame(1); // 番茄湯 + 番茄沙拉
  const c = counters(s)[0];
  act(s, 'P'); act(s, c);              // 盤子放檯面
  act(s, 'L'); const b = boards(s)[0]; act(s, b); act(s, b, { work: 1.1 }); act(s, b); act(s, c);
  eq(c.item.parts, ['lettuce_c']);
  act(s, 'L'); act(s, b); act(s, b, { work: 1.1 }); act(s, b); act(s, c);
  eq(c.item.parts, ['lettuce_c'], '第二份生菜不該放得上去');
});
test('湯：3 份同種下鍋 → 煮好 → 燒焦；不同種放不進去；只能盛到空盤', () => {
  const s = createGame(1); const pot = s.tiles.find(t => t.pot);
  const b = boards(s)[0];
  const chopTomato = () => { act(s, 'T'); act(s, b); act(s, b, { work: 1.1 }); act(s, b); };
  chopTomato(); act(s, pot); chopTomato(); act(s, pot);
  eq(pot.pot.state, 'filling'); eq(pot.pot.n, 2);
  act(s, 'L'); act(s, b); act(s, b, { work: 1.1 }); act(s, b); act(s, pot); eq(pot.pot.n, 2, '生菜不能下鍋');
  act(s, 'X'); chopTomato(); act(s, pot); eq(pot.pot.state, 'cooking');
  run(s, TIME.potCook + 0.1); eq(pot.pot.state, 'done');
  act(s, 'P'); act(s, pot); eq(s.chef.held.parts, ['soup_tomato']); eq(pot.pot.state, 'empty');
  act(s, counters(s)[0]); // 湯盤先放旁邊
  chopTomato(); act(s, pot); chopTomato(); act(s, pot); chopTomato(); act(s, pot);
  run(s, TIME.potCook + TIME.potBurn + 0.1); eq(pot.pot.state, 'burnt'); eq(s.stats.burnt, 1);
  act(s, 'W'); act(s, pot); eq(pot.pot.state, 'empty', '空手點焦鍋 = 倒掉');
});
test('漢堡：生肉要先切才能煎；零件順序不限', () => {
  const s = createGame(3); forceOrder(s, 'burger');
  const pan = s.tiles.find(t => t.pan), b = boards(s)[0], c = counters(s)[0];
  act(s, 'F'); act(s, pan); eq(pan.pan.item, null, '生肉直接上煎台');
  act(s, b); act(s, b, { work: 1.4 }); act(s, b); act(s, pan); eq(pan.pan.item.state, 'chopped');
  run(s, TIME.panCook + 0.1); eq(pan.pan.item.state, 'cooked');
  act(s, 'P'); act(s, pan); eq(s.chef.held.parts, ['patty']);
  act(s, 'B'); eq(s.chef.held.parts, ['patty', 'bread'], '拿盤子點麵包箱 = 放麵包');
  act(s, 'W'); eq(s.stats.served, 1);
});

console.log('洗碗與火');
test('有水槽的關：出餐 5 秒後髒盤回到 D，洗好回到 R', () => {
  const s = createGame(2); forceOrder(s, 'salad2');
  const R = s.plateHome, D = s.dirtyTile, K = s.tiles.find(t => t.type === 'sink');
  eq(R.n, 3);
  act(s, R); eq(R.n, 2); s.chef.held.parts = ['lettuce_c', 'tomato_c'];
  act(s, 'W'); eq(s.stats.served, 1);
  run(s, TIME.plateReturn + 0.1); eq(D.n, 1);
  act(s, D); eq(s.chef.held.kind, 'dirty'); act(s, K); eq(K.n, 1);
  act(s, K, { work: TIME.wash + 0.1 }); eq(K.n, 0); eq(R.n, 3);
});
test('沒開放火災的關：燒焦不會起火', () => {
  const s = createGame(1), pot = s.tiles.find(t => t.pot).pot;
  Object.assign(pot, { kind: 'tomato', n: 3, state: 'burnt', t: 0 });
  run(s, 20); eq(s.stats.fires, 0);
});
test('火災關：焦鍋起火 → 蔓延 → 滅火器滅火並清掉焦鍋', () => {
  const s = createGame(4), st = s.tiles.find(t => t.pot);
  Object.assign(st.pot, { kind: 'tomato', n: 3, state: 'burnt', t: 0 });
  run(s, TIME.ignite + 0.1); ok(st.fire, '沒起火');
  act(s, st); ok(s.events.some(e => e.type === 'blocked' && e.why === 'fire'), '著火的格子應該不能操作');
  run(s, TIME.fireSpread + 0.1); ok(s.stats.fires >= 2, '沒蔓延');
  act(s, 'E'); eq(s.chef.held.kind, 'ext');
  for (const f of s.tiles.filter(t => t.fire)) act(s, f, { work: TIME.extinguish + 0.1 });
  run(s, 0.5);
  ok(!s.tiles.some(t => t.fire), '還有火'); eq(st.pot.state, 'empty', '焦鍋沒清掉');
});

console.log('訂單與計分');
test('訂單過期：扣分、連擊歸零、分數不低於 0', () => {
  const s = createGame(0); forceOrder(s, 'salad'); s.streak = 3;
  run(s, 61); eq(s.stats.expired, 1); eq(s.streak, 0); eq(s.score, 0);
});
test('連擊：連續出餐小費倍率上升（上限 4）', () => {
  const s = createGame(0); const tips = [];
  for (let i = 0; i < 5; i++) {
    forceOrder(s, 'salad'); s.chef.held = { id: 800 + i, ver: 0, kind: 'plate', parts: ['lettuce_c'] };
    act(s, 'W'); tips.push(s.events.filter(e => e.type === 'serve').pop().streak);
  }
  eq(tips, [1, 2, 3, 4, 4]);
});
test('同時有兩張同樣的單：出給比較急的那張', () => {
  const s = createGame(0); s.nextOrderAt = 1e9;
  s.orders = [{ id: 1, recipe: 'salad', patience: 50, left: 40, born: 0 }, { id: 2, recipe: 'salad', patience: 50, left: 10, born: 0 }];
  s.chef.held = { id: 700, ver: 0, kind: 'plate', parts: ['lettuce_c'] }; act(s, 'W');
  eq(s.orders.map(o => o.id), [1]);
});
test('星等', () => { const L = LEVELS[0]; eq([0, L.stars[0], L.stars[1], L.stars[2] + 5].map(v => starsFor(L, v)), [0, 1, 2, 3]); });

console.log('移動');
test('走不穿檯面（含衝刺）', () => {
  const s = createGame(0);
  for (let i = 0; i < 300; i++) step(s, { mx: 0, mz: -1, dash: i % 40 === 0 }, DT);
  ok(s.chef.z > 1 + 0.3 - 1e-6, '穿過上方檯面 z=' + s.chef.z);
  for (let i = 0; i < 300; i++) step(s, { mx: 1, mz: 0, dash: i % 40 === 0 }, DT);
  ok(s.chef.x < s.w - 1 - 0.3 + 1e-6, '穿過右邊 x=' + s.chef.x);
});

console.log('機器人（同一套輸入玩完整關）');
test('每關都打得完、有出餐、不會卡住；同 seed 結果相同', () => {
  for (let i = 0; i < LEVELS.length; i++) {
    const play = () => { const s = createGame(i, 3), b = createBot(); while (!s.over) { step(s, botInput(b, s, DT), DT); s.events.length = 0; } return [s.score, s.stats.served, b.stuck]; };
    const a = play(), b = play();
    eq(a, b, `L${i + 1} 重播不一致`);
    ok(a[1] >= 5, `L${i + 1} 只出了 ${a[1]} 份`);
    ok(a[2] === 0, `L${i + 1} 卡住 ${a[2]} 次`);
    ok(a[0] >= LEVELS[i].stars[1], `L${i + 1} 機器人 ${a[0]} 分沒到 2 星 ${LEVELS[i].stars[1]}`);
  }
});

console.log('點擊操作');
test('只用「點」做一份沙拉：點生菜箱 → 點砧板（自動放上並切好）→ 點盤子 → 點砧板裝盤 → 點出餐口', () => {
  const s = createGame(0, 2); forceOrder(s, 'salad');
  const ctl = createTap(), T = ch => s.tiles.find(t => t.ch === ch);
  const go = (tile) => { tapTo(ctl, s, tile); let n = 0; while (tapActive(ctl) && n++ < 900) step(s, tapInput(ctl, s, DT), DT); ok(!tapActive(ctl), '點擊任務沒結束'); };
  go(T('L')); eq(s.chef.held?.type, 'lettuce');
  const b = boards(s)[0]; go(b); eq(b.item?.state, 'chopped', '放上砧板後應該自動切好');
  go(T('P')); go(b); eq(s.chef.held.parts, ['lettuce_c']);
  go(T('W')); eq(s.stats.served, 1);
  const f = s.tiles.find(t => t.type === 'floor' && t.x === 2 && t.z === 1); go(f);
  eq([Math.floor(s.chef.x), Math.floor(s.chef.z)], [2, 1], '點地板走過去');
});
test('點擊：髒盤放進水槽後自動洗完；拿滅火器點火會滅到熄', () => {
  const s = createGame(4, 2); s.nextOrderAt = 1e9; s.plateHome.n = 0; s.dirtyTile.n = 2;
  const ctl = createTap(), go = (tile) => { tapTo(ctl, s, tile); let n = 0; while (tapActive(ctl) && n++ < 1200) step(s, tapInput(ctl, s, DT), DT); };
  go(s.dirtyTile); go(s.tiles.find(t => t.type === 'sink'));
  eq(s.stats.washed, 2); eq(s.plateHome.n, 2);
  const st = s.tiles.find(t => t.pot); Object.assign(st.pot, { kind: 'tomato', n: 3, state: 'burnt', t: 0 }); st.fire = true;
  go(s.tiles.find(t => t.item?.kind === 'ext')); eq(s.chef.held?.kind, 'ext');
  go(st); ok(!st.fire, '沒滅火');
});

console.log('教學提示');
test('只照著提示箭頭做（不看別的）就能完成教學：第 1 關出 2 份、第 2 關出湯、第 3 關洗碗、第 4 關出漢堡', () => {
  // 「只會看提示的玩家」：走到提示的格子；提示是「按住 E…」就按住直到提示改變，否則按一下拿/放
  const follower = s => {
    const h = hint(s); if (!h) return null;
    if (h.text.includes('按住 E')) return { tile: h.tile, op: 'work', done: s2 => { const n = hint(s2); return !n || n.text !== h.text || n.tile !== h.tile; } };
    return { tile: h.tile, op: 'interact' };
  };
  const goals = { 0: s => s.stats.served >= 2, 1: s => s.stats.served >= 1, 2: s => s.stats.washed >= 1, 3: s => s.stats.served >= 1 };
  for (const [li, done] of Object.entries(goals)) {
    const s = createGame(+li, 5), b = createBot();
    if (+li === 2) { s.plateHome.n = 0; s.dirtyTile.n = 2; } // 第 3 關：直接從「沒盤子、有髒盤」開始
    while (!s.over && !done(s) && s.t < 120) { step(s, botInput(b, s, DT, follower), DT); s.events.length = 0; }
    ok(done(s), `L${+li + 1} 照提示做沒完成（t=${s.t.toFixed(0)}，出餐 ${s.stats.served}，洗 ${s.stats.washed}，提示「${hint(s)?.text}」）`);
  }
});

console.log(`\n${pass} 通過，${fail} 失敗`);
process.exit(fail ? 1 : 0);
