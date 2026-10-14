// ============================================================
//  bot.js — 廚師機器人：跟玩家用「同一套輸入」（搖桿方向 + 拿/放 + 按住動作）玩遊戲。
//  用途：tools/balance.mjs 實測每關分數（訂星等、確認每關可完成）、標題畫面的示範。
//
//  每次閒下來 decide() 挑一個目標 { tile, op:'interact'|'work', done? }，
//  然後 BFS 走到目標旁邊的地板、面向它、按鍵。策略是「貪心但懂得並行」：
//    被動的先開（湯先下鍋、肉先上煎台）→ 趁煮的時候切菜/洗碗 → 煮好優先盛起來（不然會焦）。
//  機器人不偷看隨機數、不瞬移，能拿到的分數 = 一個反應很快但不做長期規劃的玩家。
// ============================================================
import { INGREDIENTS, RECIPES } from './config.js';
import { tileAt, ingKey, plateAccepts, sameParts } from './sim.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function createBot(opts = {}) { return { goal: null, path: null, timer: 0, pulse: false, stuck: 0, dist: null, dash: opts.dash ?? true }; }

/** 每幀呼叫：回傳 input。 */
export function botInput(bot, s, dt = 1 / 60, decideFn = decide) {
  const input = { mx: 0, mz: 0, interact: false, work: false, dash: false };
  if (s.over) return input;
  if (bot.goal) {
    bot.timer += dt;
    if (bot.timer > 8) { bot.goal = null; bot.stuck++; } // 卡住保險
  }
  if (!bot.goal) {
    bot.goal = decideFn(s);
    bot.timer = 0; bot.path = null;
    if (!bot.goal) return input;
  }
  const g = bot.goal, c = s.chef;
  if (!bot.path) bot.path = g.op === 'move' ? findPath(s, g.tile, true) : findPath(s, g.tile);
  if (!bot.path) { bot.goal = null; return input; }
  // 沿路徑走
  while (bot.path.length) {
    const [px, pz] = bot.path[0];
    const dx = px + 0.5 - c.x, dz = pz + 0.5 - c.z, d = Math.hypot(dx, dz);
    if (d < (bot.path.length > 1 ? 0.3 : 0.12)) { bot.path.shift(); continue; }
    input.mx = dx / d; input.mz = dz / d;
    if (d < 0.25) { input.mx *= d / 0.25; input.mz *= d / 0.25; }
    // 長直線衝刺
    if (bot.dash && bot.path.length >= 4 && Math.abs(input.mx) + Math.abs(input.mz) > 0.99 && c.dashCd <= 0) input.dash = true;
    return input;
  }
  if (g.op === 'move') { bot.goal = null; return input; } // 只是走過去
  // 到了：面向目標
  const tx = g.tile.x + 0.5 - c.x, tz = g.tile.z + 0.5 - c.z, td = Math.hypot(tx, tz);
  input.mx = tx / td; input.mz = tz / td;
  if (c.target !== g.tile) return input;
  if (g.op === 'interact') { input.interact = true; bot.goal = null; return input; }
  // work：按住直到完成
  input.mx = 0; input.mz = 0;
  if (g.done(s)) { bot.goal = null; return input; }
  input.work = true;
  return input;
}

// ---------------- 路徑 ----------------
function floorAt(s, x, z) { const t = tileAt(s, x, z); return t && t.type === 'floor'; }
function bfs(s) {
  const c = s.chef, sx = Math.floor(c.x), sz = Math.floor(c.z);
  const dist = new Int32Array(s.w * s.h).fill(-1), prev = new Int32Array(s.w * s.h).fill(-1);
  const q = [sz * s.w + sx]; dist[q[0]] = 0;
  for (let i = 0; i < q.length; i++) {
    const k = q[i], x = k % s.w, z = (k - x) / s.w;
    for (const [dx, dz] of DIRS) {
      const nx = x + dx, nz = z + dz;
      if (!floorAt(s, nx, nz)) continue;
      const nk = nz * s.w + nx;
      if (dist[nk] >= 0) continue;
      dist[nk] = dist[k] + 1; prev[nk] = k; q.push(nk);
    }
  }
  return { dist, prev };
}
/** 到某格檯面的步數（站在它旁邊的地板）；到不了 = Infinity。 */
function costTo(s, B, t) {
  let best = Infinity;
  for (const [dx, dz] of DIRS) {
    const x = t.x + dx, z = t.z + dz;
    if (!floorAt(s, x, z)) continue;
    const d = B.dist[z * s.w + x];
    if (d >= 0 && d < best) best = d;
  }
  return best;
}
export function findPath(s, t, onto = false) {
  const B = bfs(s);
  let best = -1, bd = Infinity;
  for (const [dx, dz] of onto ? [[0, 0]] : DIRS) {
    const x = t.x + dx, z = t.z + dz;
    if (!floorAt(s, x, z)) continue;
    const k = z * s.w + x;
    if (B.dist[k] >= 0 && B.dist[k] < bd) { bd = B.dist[k]; best = k; }
  }
  if (best < 0) return null;
  const path = [];
  for (let k = best; k >= 0; k = B.prev[k]) path.unshift([k % s.w, (k - (k % s.w)) / s.w]);
  return path;
}

// ---------------- 盤點：還缺什麼 ----------------
function analyze(s) {
  const orders = s.orders.slice().sort((a, b) => a.left - b.left);
  const need = new Map();
  const add = (k, n = 1) => need.set(k, (need.get(k) || 0) + n);
  for (const o of orders) for (const p of RECIPES[o.recipe].parts) add(p);
  const take = (k) => { const n = need.get(k) || 0; if (n > 0) { need.set(k, n - 1); return true; } return false; };

  const plates = [], loose = [];
  const held = s.chef.held;
  if (held?.kind === 'plate') plates.push(held);
  if (held?.kind === 'ing') loose.push(held);
  for (const t of s.tiles) {
    if (t.item?.kind === 'plate') plates.push(t.item);
    if (t.item?.kind === 'ing' && t.item.state !== 'burnt') loose.push(t.item);
    if (t.pan?.item && t.pan.item.state !== 'burnt') take('patty');
  }
  for (const p of plates) for (const k of p.parts) take(k);
  // 鍋子：已經有料的鍋算一份湯
  const potNeed = { tomato: 0, onion: 0, mushroom: 0 };
  const pots = s.tiles.filter(t => t.pot && !t.fire);
  for (const t of pots) { const p = t.pot; if (p.kind && p.state !== 'burnt') { take('soup_' + p.kind); if (p.state === 'filling') potNeed[p.kind] += 3 - p.n; } }
  const potPlan = new Map(); // 空鍋 → 打算煮什麼
  for (const t of pots) {
    if (t.pot.state !== 'empty') continue;
    for (const kind of ['tomato', 'onion', 'mushroom']) if (take('soup_' + kind)) { potPlan.set(t, kind); potNeed[kind] += 3; break; }
  }
  const raw = { tomato: potNeed.tomato, onion: potNeed.onion, mushroom: potNeed.mushroom, lettuce: 0, bread: 0, meat: 0 };
  raw.tomato += need.get('tomato_c') || 0;
  raw.lettuce += need.get('lettuce_c') || 0;
  raw.bread += need.get('bread') || 0;
  raw.meat += need.get('patty') || 0;
  for (const it of loose) if (raw[it.type] > 0) raw[it.type]--;
  return { orders, need, raw, potNeed, potPlan };
}

/** 盤子加上 key 後，是不是某張「現在的訂單」的一部分。 */
function contributes(s, plate, key) {
  if (!plateAccepts(s, plate, key)) return false;
  const next = [...plate.parts, key];
  return s.orders.some(o => { const parts = RECIPES[o.recipe].parts; return next.every((k, i) => next.filter(x => x === k).length <= parts.filter(x => x === k).length); });
}
const completes = (s, plate) => plate.parts.length && s.orders.some(o => sameParts(plate.parts, RECIPES[o.recipe].parts));

// ---------------- 決策 ----------------
function decide(s) {
  const B = bfs(s), c = s.chef, h = c.held;
  const reach = t => costTo(s, B, t) < Infinity && !t.fire;
  const nearest = (list) => { let b = null, bd = Infinity; for (const t of list) { const d = costTo(s, B, t); if (d < bd && !t.fire) { bd = d; b = t; } } return b; };
  const tiles = (f) => s.tiles.filter(f);
  const I = (tile) => tile && { tile, op: 'interact' };
  const freeCounter = () => nearest(tiles(t => t.type === 'counter' && !t.item));
  const A = analyze(s);

  const fires = tiles(t => t.fire && reach2(s, B, t));
  // ---- 拿著東西 ----
  if (h) {
    if (h.kind === 'ext') {
      if (fires.length) { const f = nearest2(s, B, fires); return { tile: f, op: 'work', done: () => !f.fire }; }
      return I(freeCounter());
    }
    if (h.kind === 'dirty') return I(nearest(tiles(t => t.type === 'sink')));
    if (h.kind === 'plate') {
      if (completes(s, h)) return I(nearest(tiles(t => t.type === 'window')));
      if (!h.parts.length) {
        const pot = nearest(tiles(t => t.pot?.state === 'done' && s.orders.some(o => RECIPES[o.recipe].parts.includes('soup_' + t.pot.kind))));
        if (pot) return I(pot);
      }
      const pan = nearest(tiles(t => t.pan?.item?.state === 'cooked' && contributes(s, h, 'patty')));
      if (pan) return I(pan);
      const item = nearest(tiles(t => t.item?.kind === 'ing' && contributes(s, h, ingKey(t.item))));
      if (item) return I(item);
      if (contributes(s, h, 'bread')) { const cr = nearest(tiles(t => t.ing === 'bread')); if (cr) return I(cr); }
      if (!h.parts.length) return I(s.plateHome.fire ? freeCounter() : s.plateHome); // 空盤沒事做 → 放回去
      return I(freeCounter());
    }
    // 食材
    const D = INGREDIENTS[h.type];
    if (h.state === 'burnt') return I(nearest(tiles(t => t.type === 'trash')));
    if (h.state === 'raw' && D.chop > 0) {
      const board = nearest(tiles(t => t.type === 'board' && !t.item));
      return I(board || freeCounter());
    }
    if (h.type === 'meat' && h.state === 'chopped') return I(nearest(tiles(t => t.pan && !t.pan.item)) || freeCounter());
    if (D.soup && h.state === 'chopped') {
      const pot = nearest(tiles(t => t.pot && (t.pot.state === 'filling' && t.pot.kind === h.type && A.potNeed[h.type] >= 0 ||
        t.pot.state === 'empty' && A.potPlan.get(t) === h.type)));
      if (pot) return I(pot);
    }
    const key = ingKey(h);
    if (key) {
      const plate = nearest(tiles(t => t.item?.kind === 'plate' && contributes(s, t.item, key)));
      if (plate) return I(plate);
      if (s.orders.some(o => RECIPES[o.recipe].parts.includes(key)) || D.soup) return I(freeCounter());
    }
    return I(nearest(tiles(t => t.type === 'trash'))); // 沒用了
  }

  // ---- 空手 ----
  if (fires.length) {
    const ext = nearest(tiles(t => t.item?.kind === 'ext'));
    if (ext) return I(ext);
  }
  const burnt = nearest(tiles(t => t.pot?.state === 'burnt' || t.pan?.item?.state === 'burnt'));
  if (burnt) return I(burnt);
  // 鍋/煎台好了 → 找盤子
  const doneSoup = tiles(t => t.pot?.state === 'done' && s.orders.some(o => RECIPES[o.recipe].parts.includes('soup_' + t.pot.kind)));
  const donePatty = tiles(t => t.pan?.item?.state === 'cooked');
  if (doneSoup.length || donePatty.length) {
    const want = doneSoup.length ? (p => !p.parts.length) : (p => contributes(s, p, 'patty'));
    const plate = nearest(tiles(t => t.item?.kind === 'plate' && want(t.item)));
    if (plate) return I(plate);
    if (s.plateHome.n > 0) return I(s.plateHome);
    if (donePatty.length && !doneSoup.length) { const ct = freeCounter(); if (ct) return I(donePatty[0]); } // 先夾起來放旁邊
  }
  // 完成的盤子 → 出餐
  const ready = nearest(tiles(t => t.item?.kind === 'plate' && completes(s, t.item)));
  if (ready) return I(ready);
  // 砧板：有生的就切、切好的拿走
  const toChop = nearest(tiles(t => t.type === 'board' && t.item?.kind === 'ing' && t.item.state === 'raw' && INGREDIENTS[t.item.type].chop > 0));
  if (toChop) return { tile: toChop, op: 'work', done: () => toChop.item?.state !== 'raw' };
  const chopped = nearest(tiles(t => t.type === 'board' && t.item?.kind === 'ing'));
  if (chopped) return I(chopped);
  // 檯面上有能用的料 → 有盤子就拿料去盤子；沒有就拿盤子
  const looseUse = tiles(t => t.type === 'counter' && t.item?.kind === 'ing' && looseUseful(s, A, t.item));
  if (looseUse.length) {
    for (const lt of looseUse) {
      const key = ingKey(lt.item);
      if (INGREDIENTS[lt.item.type].soup && lt.item.state === 'chopped' && nearest(tiles(t => t.pot && (t.pot.state === 'filling' && t.pot.kind === lt.item.type || t.pot.state === 'empty' && A.potPlan.get(t) === lt.item.type)))) return I(lt);
      if (lt.item.type === 'meat' && lt.item.state === 'chopped' && nearest(tiles(t => t.pan && !t.pan.item))) return I(lt);
      if (key && nearest(tiles(t => t.item?.kind === 'plate' && contributes(s, t.item, key)))) return I(lt);
    }
    const anyKey = looseUse.map(t => ingKey(t.item)).find(Boolean);
    if (anyKey && s.plateHome.n > 0) return I(s.plateHome);
  }
  // 髒盤
  if (s.dirtyTile && s.dirtyTile.n > 0) return I(s.dirtyTile);
  const sink = tiles(t => t.type === 'sink' && t.n > 0)[0];
  if (sink && s.plateHome.n === 0) return { tile: sink, op: 'work', done: () => sink.n === 0 || s.plateHome.n >= 2 };
  // 缺料 → 去拿。順序：先補滿裝到一半的鍋 → 肉上空煎台 → 開新鍋 → 盤子上的配料
  const prio = [];
  for (const t of tiles(t => t.pot?.state === 'filling')) prio.push(t.pot.kind);
  if (nearest(tiles(t => t.pan && !t.pan.item))) prio.push('meat');
  for (const k of A.potPlan.values()) prio.push(k);
  prio.push('lettuce', 'tomato', 'bread', 'meat', 'onion', 'mushroom');
  for (const type of new Set(prio)) {
    if (A.raw[type] > 0) {
      if (type === 'bread') { // 麵包直接用盤子去裝
        const plate = nearest(tiles(t => t.item?.kind === 'plate' && contributes(s, t.item, 'bread')));
        if (plate) return I(plate);
        if (s.plateHome.n > 0) return I(s.plateHome);
        continue;
      }
      const crate = nearest(tiles(t => t.ing === type));
      if (crate && (type !== 'lettuce' && type !== 'tomato' || A.potNeed[type] > 0 || tiles(t => t.type === 'board' && !t.item).length)) return I(crate);
    }
  }
  if (sink) return { tile: sink, op: 'work', done: () => sink.n === 0 };
  return null;
}
function looseUseful(s, A, it) {
  if (it.state === 'burnt') return false;
  return true;
}
function reach2(s, B, t) { return costTo(s, B, t) < Infinity; }
function nearest2(s, B, list) { let b = null, bd = Infinity; for (const t of list) { const d = costTo(s, B, t); if (d < bd) { bd = d; b = t; } } return b; }
