// ============================================================
//  sim.js — 遊戲核心模擬（純邏輯：不碰 DOM / Three.js，Node 可跑）。
//
//  createGame(levelIndex, seed?) → state
//  step(state, input, dt)  input = { mx, mz, interact, work, dash }
//    mx/mz：移動方向（-1~1）；interact：這一幀按下「拿/放」；work：按住「動作」（切/洗/滅火）；dash：這一幀按下衝刺。
//  畫面與音效只讀 state + 消化 state.events（{type, ...}），不改 state。
//  建議固定 dt = 1/60（main.js 用累加器）→ 同 seed 同輸入 = 同結果（機器人/測試可重播）。
// ============================================================
import { INGREDIENTS, RECIPES, TIME, CHEF, SCORE } from './config.js';
import { LEVELS } from './levels.js';

const CRATE = { T: 'tomato', L: 'lettuce', O: 'onion', M: 'mushroom', B: 'bread', F: 'meat' };
const TYPE = { '.': 'floor', ' ': 'void', '#': 'counter', E: 'counter', C: 'board', S: 'stove', G: 'pan',
  P: 'plates', R: 'plates', W: 'window', X: 'trash', K: 'sink', D: 'dirty' };

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------------- 物品 ----------------
// ing   { kind:'ing', type, state:'raw'|'chopped'|'cooked'|'burnt', chop:0~1 }
// plate { kind:'plate', parts:[key...] }
// dirty { kind:'dirty', n }        髒盤（一疊）
// ext   { kind:'ext' }             滅火器
// 每個物品有 id（畫面用來對應 3D 物件）、ver（外觀變了就 +1）。

/** 食材 → 盤子上的零件 key；還不能上盤回傳 null。 */
export function ingKey(it) {
  if (!it || it.kind !== 'ing') return null;
  const d = INGREDIENTS[it.type];
  if (it.type === 'meat') return it.state === 'cooked' ? 'patty' : null;
  if (d.chop === 0) return it.type;
  return it.state === 'chopped' ? it.type + '_c' : null;
}

function multisetSub(a, b) { // a ⊆ b ?
  const m = new Map();
  for (const k of b) m.set(k, (m.get(k) || 0) + 1);
  for (const k of a) { const n = m.get(k) || 0; if (!n) return false; m.set(k, n - 1); }
  return true;
}
export function sameParts(a, b) { return a.length === b.length && multisetSub(a, b); }

/** 這個盤子再加上 key 之後，還是不是本關菜單上某道菜的「一部分」？ */
export function plateAccepts(s, plate, key) {
  if (!key || plate.kind !== 'plate') return false;
  const next = [...plate.parts, key];
  return s.menuKeys.some(r => multisetSub(next, RECIPES[r].parts));
}

// ---------------- 建立 ----------------
export function createGame(levelIndex = 0, seed = 1) {
  const L = LEVELS[levelIndex];
  const h = L.map.length, w = Math.max(...L.map.map(r => r.length));
  const s = {
    level: L, levelIndex, w, h, t: 0, over: false, rand: rng(seed * 7919 + levelIndex + 1), nextId: 1,
    tiles: [], chef: null, orders: [], nextOrderAt: 2, orderSeq: 0,
    returns: [], score: 0, streak: 0, stats: { served: 0, expired: 0, burnt: 0, fires: 0, tips: 0, washed: 0 },
    events: [], menuKeys: Object.keys(L.menu),
  };
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    const ch = L.map[z][x] ?? ' ';
    const t = { x, z, ch, type: CRATE[ch] ? 'crate' : (TYPE[ch] || 'counter'), item: null, fire: false, fireT: 0, ext: 0 };
    if (t.type === 'crate') t.ing = CRATE[ch];
    if (t.type === 'stove') t.pot = { kind: null, n: 0, state: 'empty', t: 0, id: s.nextId++, ver: 0 };
    if (t.type === 'pan') t.pan = { item: null, t: 0, id: s.nextId++ };
    if (t.type === 'plates') t.n = 0;
    if (t.type === 'dirty') t.n = 0;
    if (t.type === 'sink') { t.n = 0; t.wash = 0; }
    if (ch === 'E') t.item = newItem(s, { kind: 'ext' });
    s.tiles.push(t);
  }
  const plateTile = s.tiles.find(t => t.ch === (L.sink ? 'R' : 'P')) || s.tiles.find(t => t.type === 'plates');
  plateTile.n = L.plates;
  s.plateHome = plateTile;
  s.dirtyTile = s.tiles.find(t => t.type === 'dirty') || null;
  const [sx, sz] = L.spawn;
  s.chef = { x: sx + 0.5, z: sz + 0.5, fx: 0, fz: 1, held: null, target: null, working: false, dashT: 0, dashCd: 0, moving: false };
  return s;
}

function newItem(s, o) { return { id: s.nextId++, ver: 0, ...o }; }
export const tileAt = (s, x, z) => (x < 0 || z < 0 || x >= s.w || z >= s.h) ? null : s.tiles[z * s.w + x];
const solid = (s, x, z) => { const t = tileAt(s, x, z); return !t || t.type !== 'floor'; };
const ev = (s, type, o = {}) => s.events.push({ type, t: s.t, ...o });

// ---------------- 移動 ----------------
function collide(s, c) {
  const r = CHEF.radius;
  for (let it = 0; it < 2; it++) {
    const cx = Math.floor(c.x), cz = Math.floor(c.z);
    for (let z = cz - 1; z <= cz + 1; z++) for (let x = cx - 1; x <= cx + 1; x++) {
      if (!solid(s, x, z)) continue;
      const px = Math.max(x, Math.min(x + 1, c.x)), pz = Math.max(z, Math.min(z + 1, c.z));
      const dx = c.x - px, dz = c.z - pz, d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (r - d) / d; c.x += dx * k; c.z += dz * k; }
        else { c.z += r; } // 中心卡在方塊裡（不該發生）
      }
    }
  }
}

/** 面前要操作的檯面：周圍 8 格中，方向與面向最一致、又夠近的那格（輔助對準）。 */
function pickTarget(s) {
  const c = s.chef, cx = Math.floor(c.x), cz = Math.floor(c.z);
  let best = null, bestScore = -1e9;
  for (let z = cz - 1; z <= cz + 1; z++) for (let x = cx - 1; x <= cx + 1; x++) {
    const t = tileAt(s, x, z);
    if (!t || t.type === 'floor' || t.type === 'void') continue;
    const dx = x + 0.5 - c.x, dz = z + 0.5 - c.z, d = Math.hypot(dx, dz);
    if (d > CHEF.reach) continue;
    const dot = (dx * c.fx + dz * c.fz) / d;
    if (dot < 0.45) continue;
    // 拿著滅火器時優先選著火的格子
    const sc = dot * 1.5 - d + (c.held?.kind === 'ext' && t.fire ? 2 : 0);
    if (sc > bestScore) { bestScore = sc; best = t; }
  }
  c.target = best;
}

// ---------------- 拿 / 放 ----------------
function interact(s) {
  const c = s.chef, t = c.target, h = c.held;
  if (!t) return;
  if (t.fire) return ev(s, 'blocked', { x: t.x, z: t.z, why: 'fire' });
  const ok = (type, o) => ev(s, type, { x: t.x, z: t.z, ...o });
  const no = (why) => ev(s, 'blocked', { x: t.x, z: t.z, why });

  switch (t.type) {
    case 'crate':
      if (!h) { c.held = newItem(s, { kind: 'ing', type: t.ing, state: 'raw', chop: 0 }); return ok('pickup', { item: c.held }); }
      if (h.kind === 'plate') { // 拿盤子點麵包箱：直接放一個麵包上去
        const it = { kind: 'ing', type: t.ing, state: 'raw' };
        if (plateAccepts(s, h, ingKey(it))) { h.parts.push(ingKey(it)); h.ver++; return ok('plateAdd', { key: ingKey(it) }); }
      }
      if (h.kind === 'ing' && h.type === t.ing && h.state === 'raw') { c.held = null; return ok('place'); } // 放回箱子
      return no('crate');
    case 'window':
      if (h?.kind === 'plate' && h.parts.length) return serve(s, t);
      return no('window');
    case 'trash':
      if (h?.kind === 'ing') { c.held = null; return ok('trash'); }
      if (h?.kind === 'plate' && h.parts.length) { h.parts = []; h.ver++; return ok('trash'); }
      return no('trash');
    case 'plates':
      if (!h && t.n > 0) { t.n--; c.held = newItem(s, { kind: 'plate', parts: [] }); return ok('pickup', { item: c.held }); }
      if (h?.kind === 'plate' && !h.parts.length) { t.n++; c.held = null; return ok('place'); }
      return no('plates');
    case 'dirty':
      if (!h && t.n > 0) { c.held = newItem(s, { kind: 'dirty', n: t.n }); t.n = 0; return ok('pickup', { item: c.held }); }
      if (h?.kind === 'dirty') { t.n += h.n; c.held = null; return ok('place'); }
      return no('dirty');
    case 'sink':
      if (h?.kind === 'dirty') { t.n += h.n; c.held = null; return ok('sinkIn'); }
      return no('sink');
    case 'stove': return stove(s, t, h, ok, no);
    case 'pan': return pan(s, t, h, ok, no);
    default: return surface(s, t, h, ok, no); // 檯面、砧板
  }
}

function surface(s, t, h, ok, no) {
  const c = s.chef, it = t.item;
  if (!h && it) { c.held = it; t.item = null; return ok('pickup', { item: it }); }
  if (h && !it) {
    if (t.type === 'board' && h.kind !== 'ing') return no('board'); // 砧板只放食材
    t.item = h; c.held = null; return ok('place', { item: h });
  }
  if (h && it) {
    if (h.kind === 'plate' && it.kind === 'ing' && plateAccepts(s, h, ingKey(it))) { // 拿盤子去裝
      h.parts.push(ingKey(it)); h.ver++; t.item = null; return ok('plateAdd', { key: ingKey(it) });
    }
    if (h.kind === 'ing' && it.kind === 'plate' && plateAccepts(s, it, ingKey(h))) { // 把食材放到盤子上
      it.parts.push(ingKey(h)); it.ver++; c.held = null; return ok('plateAdd', { key: ingKey(h) });
    }
    if (h.kind === 'plate' && it.kind === 'plate' && !h.parts.length && it.parts.length) { // 空盤 ↔ 有料的盤子：換手
      t.item = h; c.held = it; return ok('pickup', { item: it });
    }
    return no('full');
  }
}

function stove(s, t, h, ok, no) {
  const p = t.pot, c = s.chef;
  if (h?.kind === 'ing' && h.state === 'chopped' && INGREDIENTS[h.type].soup) {
    if ((p.state === 'empty' || p.state === 'filling') && (!p.kind || p.kind === h.type) && p.n < 3) {
      p.kind = h.type; p.n++; p.ver++; c.held = null;
      if (p.n === 3) { p.state = 'cooking'; p.t = 0; } else p.state = 'filling';
      return ok('potAdd', { n: p.n });
    }
    return no('pot');
  }
  if (h?.kind === 'plate' && p.state === 'done') {
    const key = 'soup_' + p.kind;
    if (!plateAccepts(s, h, key)) return no('plate');
    h.parts.push(key); h.ver++; resetPot(p); return ok('pour', { key });
  }
  if (!h && p.state === 'burnt') { resetPot(p); return ok('dump'); }
  return no('pot');
}
function resetPot(p) { p.kind = null; p.n = 0; p.state = 'empty'; p.t = 0; p.ver++; }

function pan(s, t, h, ok, no) {
  const p = t.pan, c = s.chef, it = p.item;
  if (h?.kind === 'ing' && h.type === 'meat' && !it && (h.state === 'chopped' || h.state === 'cooked')) {
    p.item = h; c.held = null; p.t = h.state === 'cooked' ? TIME.panCook : 0; return ok('panAdd');
  }
  if (it && it.state === 'cooked') {
    if (h?.kind === 'plate' && plateAccepts(s, h, 'patty')) { h.parts.push('patty'); h.ver++; p.item = null; return ok('plateAdd', { key: 'patty' }); }
    if (!h) { c.held = it; p.item = null; return ok('pickup', { item: it }); }
  }
  if (!h && it && it.state === 'burnt') { p.item = null; return ok('dump'); }
  return no('pan');
}

function serve(s, t) {
  const c = s.chef, plate = c.held;
  // 同一道菜有多張單：給最急的那張
  let best = null;
  for (const o of s.orders) if (sameParts(plate.parts, RECIPES[o.recipe].parts) && (!best || o.left < best.left)) best = o;
  if (!best) return ev(s, 'reject', { x: t.x, z: t.z });
  const R = RECIPES[best.recipe];
  s.streak = Math.min(SCORE.streakMax, s.streak + 1);
  const tip = Math.round(SCORE.tipMax * Math.max(0, best.left / best.patience)) * s.streak;
  s.score += R.value + tip;
  s.stats.served++; s.stats.tips += tip;
  s.orders.splice(s.orders.indexOf(best), 1);
  c.held = null;
  s.returns.push(s.t + TIME.plateReturn);
  ev(s, 'serve', { x: t.x, z: t.z, recipe: best.recipe, value: R.value, tip, streak: s.streak, orderId: best.id });
}

// ---------------- 按住動作：切 / 洗 / 滅火 ----------------
function work(s, dt) {
  const c = s.chef, t = c.target;
  c.working = false;
  if (!t) return;
  if (c.held?.kind === 'ext') {
    if (t.fire) {
      c.working = true; t.ext += dt / TIME.extinguish;
      if (t.ext >= 1) {
        t.fire = false; t.ext = 0; t.fireT = 0;
        // 滅火順便把燒焦的東西沖掉（不然爐上焦鍋的計時早已超過，會馬上再起火）
        if (t.pot?.state === 'burnt') resetPot(t.pot);
        if (t.pan?.item?.state === 'burnt') t.pan.item = null;
        ev(s, 'extinguish', { x: t.x, z: t.z });
      }
    }
    return;
  }
  if (c.held || t.fire) return;
  if (t.type === 'board' && t.item?.kind === 'ing' && t.item.state === 'raw' && INGREDIENTS[t.item.type].chop > 0) {
    c.working = true;
    const it = t.item, before = it.chop;
    it.chop += dt / INGREDIENTS[it.type].chop;
    if (Math.floor(before * 4) !== Math.floor(it.chop * 4)) ev(s, 'chop', { x: t.x, z: t.z, ing: it.type });
    if (it.chop >= 1) { it.state = 'chopped'; it.chop = 1; it.ver++; ev(s, 'chopped', { x: t.x, z: t.z, ing: it.type }); }
  } else if (t.type === 'sink' && t.n > 0) {
    c.working = true;
    const before = t.wash;
    t.wash += dt / TIME.wash;
    if (Math.floor(before * 3) !== Math.floor(t.wash * 3)) ev(s, 'scrub', { x: t.x, z: t.z });
    if (t.wash >= 1) { t.wash = 0; t.n--; s.plateHome.n++; s.stats.washed++; ev(s, 'washed', { x: t.x, z: t.z }); }
  }
}

// ---------------- 計時：鍋、煎台、火、盤子、訂單 ----------------
function timers(s, dt) {
  const L = s.level;
  for (const t of s.tiles) {
    if (t.pot) {
      const p = t.pot;
      if (p.state === 'cooking' || p.state === 'done') {
        p.t += dt;
        if (p.state === 'cooking' && p.t >= TIME.potCook) { p.state = 'done'; p.ver++; ev(s, 'cooked', { x: t.x, z: t.z }); }
        else if (p.state === 'done' && p.t >= TIME.potCook + TIME.potBurn) { p.state = 'burnt'; p.ver++; p.t = 0; s.stats.burnt++; ev(s, 'burnt', { x: t.x, z: t.z }); }
      } else if (p.state === 'burnt' && L.fire && !t.fire) {
        p.t += dt; if (p.t >= TIME.ignite) ignite(s, t);
      }
    }
    if (t.pan?.item) {
      const p = t.pan, it = p.item;
      p.t += dt;
      if (it.state === 'chopped' && p.t >= TIME.panCook) { it.state = 'cooked'; it.ver++; ev(s, 'cooked', { x: t.x, z: t.z }); }
      else if (it.state === 'cooked' && p.t >= TIME.panCook + TIME.panBurn) { it.state = 'burnt'; it.ver++; p.t = 0; s.stats.burnt++; ev(s, 'burnt', { x: t.x, z: t.z }); }
      else if (it.state === 'burnt' && L.fire && !t.fire && p.t >= TIME.ignite) ignite(s, t);
    }
    if (t.fire) {
      t.fireT += dt;
      if (t.item?.kind === 'ing') { t.item = null; } // 檯面上的食材燒掉
      if (t.fireT >= TIME.fireSpread) {
        t.fireT = 0;
        const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => tileAt(s, t.x + dx, t.z + dz))
          .filter(n => n && !n.fire && n.type !== 'floor' && n.type !== 'void' && n.type !== 'window');
        if (nb.length) ignite(s, nb[Math.floor(s.rand() * nb.length)]);
      }
    } else if (t.ext > 0) t.ext = Math.max(0, t.ext - dt * 0.5); // 放開會慢慢回復
  }
  while (s.returns.length && s.returns[0] <= s.t) {
    s.returns.shift();
    if (L.sink && s.dirtyTile) { s.dirtyTile.n++; ev(s, 'plateBack', { x: s.dirtyTile.x, z: s.dirtyTile.z, dirty: true }); }
    else { s.plateHome.n++; ev(s, 'plateBack', { x: s.plateHome.x, z: s.plateHome.z }); }
  }
  // 訂單
  for (let i = s.orders.length - 1; i >= 0; i--) {
    const o = s.orders[i];
    o.left -= dt;
    if (o.left <= 0) {
      s.orders.splice(i, 1);
      s.score = Math.max(0, s.score + SCORE.expire); s.streak = 0; s.stats.expired++;
      ev(s, 'expire', { recipe: o.recipe, orderId: o.id });
    }
  }
  const remain = L.duration - s.t;
  // 沒單可做時不讓玩家乾等：最多 3 秒就來一張
  if (s.orders.length === 0) { if (s.lastEmpty == null) s.lastEmpty = s.t; s.nextOrderAt = Math.min(s.nextOrderAt, s.lastEmpty + 3); }
  else s.lastEmpty = null;
  if (remain > 12 && s.orders.length < L.maxOrders && s.t >= s.nextOrderAt) addOrder(s);
}

function ignite(s, t) {
  t.fire = true; t.fireT = 0; t.ext = 0; s.stats.fires++;
  ev(s, 'fire', { x: t.x, z: t.z });
}

function addOrder(s) {
  const menu = s.level.menu, keys = Object.keys(menu);
  const total = keys.reduce((a, k) => a + menu[k], 0);
  let r = s.rand() * total, recipe = keys[0];
  for (const k of keys) { r -= menu[k]; if (r <= 0) { recipe = k; break; } }
  if (s.level.firstOrders && s.orderSeq < s.level.firstOrders.length) recipe = s.level.firstOrders[s.orderSeq]; // 教學關：前幾張固定
  const P = RECIPES[recipe].patience;
  s.orders.push({ id: ++s.orderSeq, recipe, patience: P, left: P, born: s.t });
  // 越接近結束出單越快：間隔從 ×1.15 漸變到 ×0.8（尾段的忙亂是故意的）
  const ramp = 1.15 - 0.35 * Math.min(1, s.t / s.level.duration);
  s.nextOrderAt = s.t + s.level.orderEvery * ramp * (0.85 + s.rand() * 0.3);
  ev(s, 'order', { recipe });
}

// ---------------- 一步 ----------------
export function step(s, input, dt) {
  if (s.over) return;
  s.t += dt;
  const c = s.chef;
  // 移動
  let mx = input.mx || 0, mz = input.mz || 0;
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  c.moving = len > 0.15;
  if (c.moving) { const l = Math.hypot(mx, mz); c.fx = mx / l; c.fz = mz / l; }
  c.dashCd = Math.max(0, c.dashCd - dt);
  if (input.dash && c.dashCd <= 0) { c.dashT = CHEF.dashTime; c.dashCd = CHEF.dashCooldown; ev(s, 'dash'); }
  let vx = mx * CHEF.speed, vz = mz * CHEF.speed;
  if (c.dashT > 0) { c.dashT -= dt; vx = c.fx * CHEF.dashSpeed; vz = c.fz * CHEF.dashSpeed; }
  // 分小步移動避免穿牆（衝刺時一幀可走 0.18 格）
  const n = Math.ceil(Math.hypot(vx, vz) * dt / 0.1) || 1;
  for (let i = 0; i < n; i++) { c.x += vx * dt / n; c.z += vz * dt / n; collide(s, c); }
  pickTarget(s);
  if (input.interact) interact(s);
  if (input.work) work(s, dt); else c.working = false;
  timers(s, dt);
  if (s.t >= s.level.duration) { s.over = true; ev(s, 'over', { score: s.score, stars: starsFor(s.level, s.score) }); }
}

export function starsFor(L, score) { return L.stars.filter(v => score >= v).length; }

/** 所有物品的位置（畫面同步用）：[{item, where:'held'|'tile'|'pan', tile}]。 */
export function eachItem(s, fn) {
  if (s.chef.held) fn(s.chef.held, 'held', null);
  for (const t of s.tiles) {
    if (t.item) fn(t.item, 'tile', t);
    if (t.pan?.item) fn(t.pan.item, 'pan', t);
  }
}
