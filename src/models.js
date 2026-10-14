// ============================================================
//  models.js — 所有造型：零件拼裝 → 合併成「頂點色、無法線」的幾何（材質 flatShading，一個材質畫全部）。
//  單位：一格 = 1×1，檯面高度 H。物品的原點在底部中央。
//  整間廚房的固定部分（地板、牆、檯面、箱子…）合併成 1 個幾何 = 1 次 draw call（kitchenGeometry）。
// ============================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const H = 0.6; // 檯面高度

const _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();
/** part = [geometry, color, x, y, z, rx?, ry?, rz?, sx?, sy?, sz?] → 合併幾何 */
export function mergeColored(parts) {
  const geos = parts.map(([g, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1]) => {
    const geo = g.index ? g.toNonIndexed() : g.clone();
    g.dispose();
    for (const k of Object.keys(geo.attributes)) if (k !== 'position') geo.deleteAttribute(k);
    geo.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)));
    const n = geo.attributes.position.count, arr = new Float32Array(n * 3);
    _c.setHex(col);
    for (let i = 0; i < n; i++) { arr[i * 3] = _c.r; arr[i * 3 + 1] = _c.g; arr[i * 3 + 2] = _c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return geo;
  });
  const out = mergeGeometries(geos);
  geos.forEach(g => g.dispose());
  out.computeBoundingSphere();
  return out;
}
/** 零件清單整體平移（拼大模型用）。 */
const at = (parts, dx, dy, dz) => parts.map(p => { const q = p.slice(); q[2] = (q[2] || 0) + dx; q[3] = (q[3] || 0) + dy; q[4] = (q[4] || 0) + dz; return q; });

const Box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const Cyl = (rt, rb, h, s = 10) => new THREE.CylinderGeometry(rt, rb, h, s);
const Sph = (r, ws = 10, hs = 8) => new THREE.SphereGeometry(r, ws, hs);
const Dome = (r, ws = 10) => new THREE.SphereGeometry(r, ws, 5, 0, Math.PI * 2, 0, Math.PI / 2);
const Cone = (r, h, s = 6) => new THREE.ConeGeometry(r, h, s);
const Ico = (r) => new THREE.IcosahedronGeometry(r, 0);

export const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.75, metalness: 0 });

// ---------------- 顏色 ----------------
const C = {
  tomato: 0xe8453a, tomatoIn: 0xff8a6a, leaf: 0x4caf50, lettuce: 0x86c95a, lettuce2: 0xb5e07a,
  onion: 0xa8608e, onionIn: 0xf0dcea, mush: 0xb98a5e, mushIn: 0xf3e6cf, bun: 0xe3a24e, bunIn: 0xf6d79a,
  meat: 0xe86a78, fat: 0xfbe0e0, pattyRaw: 0xdc7480, patty: 0x7a4a2e, grill: 0x4a2c1a, burnt: 0x2a2220,
  plate: 0xf6f4ee, plateIn: 0xe6e8ea, dirt: 0x9a8060, white: 0xf8f8f8, steel: 0xc0c8d0, dark: 0x3a3a42,
  cab: 0x5f9fb2, cabDark: 0x467f90, top: 0xe2c9a4, wood: 0xc8935a, woodDark: 0x9a6a3e,
  floorA: 0xeedcbc, floorB: 0xd9bd96, wall: 0xf1e3cc, tile: 0x9fd0d6, red: 0xe04848, gold: 0xf2c04a,
};
export const SOUP_COLOR = { tomato: 0xe0503a, onion: 0xe8c070, mushroom: 0xa07452 };

// ---------------- 食材 ----------------
function ingParts(type, state) {
  if (type === 'tomato') return state === 'raw'
    ? [[Sph(0.13), C.tomato, 0, 0.12, 0, 0, 0, 0, 1, 0.85, 1], [Cone(0.06, 0.05, 5), C.leaf, 0, 0.24, 0]]
    : [-0.07, 0, 0.07].flatMap((x, i) => [[Cyl(0.08, 0.08, 0.03, 10), C.tomato, x, 0.02 + i * 0.012, i * 0.03 - 0.03, 0.3, 0, 0.2], [Cyl(0.06, 0.06, 0.032, 10), C.tomatoIn, x, 0.022 + i * 0.012, i * 0.03 - 0.03, 0.3, 0, 0.2]]);
  if (type === 'lettuce') return state === 'raw'
    ? [[Ico(0.15), C.lettuce, 0, 0.13, 0, 0, 0, 0, 1, 0.85, 1], [Ico(0.1), C.lettuce2, 0, 0.2, 0.03]]
    : [[0, 0], [0.08, 0.04], [-0.08, 0.03], [0.03, -0.08], [-0.04, 0.08]].map(([x, z], i) => [Box(0.11, 0.025, 0.09), i % 2 ? C.lettuce : C.lettuce2, x, 0.02 + i * 0.01, z, 0.2 * i, i, 0.15]);
  if (type === 'onion') return state === 'raw'
    ? [[Sph(0.12), C.onion, 0, 0.12, 0, 0, 0, 0, 1, 0.9, 1], [Cone(0.04, 0.08, 5), 0xd8c08a, 0, 0.25, 0]]
    : [[-0.06, 0], [0.06, 0.02], [0, -0.06]].map(([x, z], i) => [new THREE.TorusGeometry(0.05, 0.018, 4, 8), C.onionIn, x, 0.025 + i * 0.01, z, Math.PI / 2, 0, 0]);
  if (type === 'mushroom') return state === 'raw'
    ? [[Dome(0.12), C.mush, 0, 0.1, 0, 0, 0, 0, 1, 0.8, 1], [Cyl(0.04, 0.05, 0.1, 6), C.mushIn, 0, 0.05, 0]]
    : [-0.06, 0, 0.06].map((x, i) => [Cyl(0.06, 0.06, 0.025, 8), i % 2 ? C.mushIn : 0xe0c9a8, x, 0.02 + i * 0.01, 0.02 * i, 0.3, 0, 0]);
  if (type === 'bread') return [[Dome(0.12), C.bun, 0, 0.05, 0, 0, 0, 0, 1, 0.8, 1], [Cyl(0.12, 0.11, 0.05, 10), C.bunIn, 0, 0.025, 0]];
  if (type === 'meat') {
    if (state === 'raw') return [[Box(0.26, 0.08, 0.18), C.meat, 0, 0.04, 0, 0, 0.3, 0], [Box(0.27, 0.03, 0.04), C.fat, 0, 0.07, 0.03, 0, 0.3, 0]];
    const col = state === 'chopped' ? C.pattyRaw : state === 'cooked' ? C.patty : C.burnt;
    const p = [[Cyl(0.12, 0.12, 0.05, 10), col, 0, 0.025, 0]];
    if (state === 'cooked') for (const z of [-0.05, 0, 0.05]) p.push([Box(0.2, 0.01, 0.015), C.grill, 0, 0.052, z]);
    return p;
  }
  return [[Box(0.1, 0.1, 0.1), 0xff00ff, 0, 0.05, 0]];
}
const geoCache = new Map();
const cached = (key, fn) => { if (!geoCache.has(key)) geoCache.set(key, mergeColored(fn())); return geoCache.get(key); };
export const ingGeo = (type, state) => cached(`ing:${type}:${state}`, () => ingParts(type, state));

// ---------------- 盤子 ----------------
const plateBase = () => [[Cyl(0.23, 0.18, 0.04, 14), C.plate, 0, 0.02, 0], [Cyl(0.17, 0.17, 0.005, 14), C.plateIn, 0, 0.043, 0]];
/** 盤子 + 上面的零件（依內容排成看得懂的樣子：湯 = 碗、有麵包或肉 = 疊成漢堡、其他 = 沙拉）。 */
export function plateGeo(parts) {
  const key = 'plate:' + parts.slice().sort().join(',');
  return cached(key, () => {
    const p = plateBase(), y0 = 0.045, has = k => parts.includes(k);
    const soup = parts.find(k => k.startsWith('soup_'));
    if (soup) {
      p.push([Cyl(0.15, 0.1, 0.11, 12), 0xf0e6d6, 0, y0 + 0.055, 0], [Cyl(0.135, 0.135, 0.01, 12), SOUP_COLOR[soup.slice(5)], 0, y0 + 0.105, 0]);
      p.push([Sph(0.025, 6, 4), C.leaf, 0.04, y0 + 0.115, 0.02]);
    } else if (has('bread') || has('patty')) {
      let y = y0;
      if (has('bread')) { p.push([Cyl(0.12, 0.11, 0.045, 10), C.bunIn, 0, y + 0.022, 0]); y += 0.045; }
      if (has('patty')) { p.push([Cyl(0.125, 0.125, 0.05, 10), C.patty, 0, y + 0.025, 0]); y += 0.05; }
      if (has('lettuce_c')) { p.push([Cyl(0.14, 0.13, 0.02, 9), C.lettuce, 0, y + 0.01, 0, 0, 0.3, 0]); y += 0.02; }
      if (has('tomato_c')) { p.push([Cyl(0.1, 0.1, 0.025, 10), C.tomato, 0, y + 0.012, 0]); y += 0.025; }
      if (has('bread')) p.push([Dome(0.125), C.bun, 0, y, 0, 0, 0, 0, 1, 0.75, 1], [Sph(0.012, 4, 3), 0xfff2c0, 0.04, y + 0.08, 0.03], [Sph(0.012, 4, 3), 0xfff2c0, -0.03, y + 0.085, -0.02]);
    } else {
      if (has('lettuce_c')) p.push(...at(ingParts('lettuce', 'chopped'), 0, y0, 0));
      if (has('tomato_c')) p.push(...at(ingParts('tomato', 'chopped'), 0, y0 + 0.03, 0.02));
    }
    return p;
  });
}
/** 一疊盤子（n 個；dirty = 髒的）。 */
export function stackGeo(n, dirty = false) {
  return cached(`stack:${n}:${dirty}`, () => {
    const p = [];
    for (let i = 0; i < n; i++) {
      p.push(...at(plateBase(), (i % 2) * 0.01, i * 0.045, 0));
      if (dirty) p.push([Cyl(0.05, 0.05, 0.004, 6), C.dirt, 0.06 - (i % 3) * 0.04, i * 0.045 + 0.046, 0.04 - (i % 2) * 0.07]);
    }
    if (!n) p.push([Box(0.01, 0.01, 0.01), C.plate, 0, -1, 0]);
    return p;
  });
}
export const extGeo = () => cached('ext', () => [
  [Cyl(0.08, 0.08, 0.3, 10), C.red, 0, 0.15, 0], [Dome(0.08), C.red, 0, 0.3, 0],
  [Cyl(0.03, 0.03, 0.06, 6), C.dark, 0, 0.36, 0], [Box(0.16, 0.03, 0.03), C.dark, 0.06, 0.38, 0], [Cyl(0.02, 0.035, 0.08, 6), C.dark, 0.14, 0.36, 0, 0, 0, 0.6],
  [Box(0.1, 0.06, 0.005), C.white, 0, 0.18, 0.08],
]);
/** 湯鍋（不含湯，湯是另一個會變色/變高的圓片）。 */
export const potGeo = () => cached('pot', () => [
  [Cyl(0.25, 0.22, 0.26, 14), C.steel, 0, 0.13, 0], [Cyl(0.215, 0.215, 0.005, 14), 0x60666e, 0, 0.255, 0],
  [Box(0.1, 0.04, 0.06), C.dark, 0.3, 0.2, 0], [Box(0.1, 0.04, 0.06), C.dark, -0.3, 0.2, 0],
]);
export const soupDisc = () => cached('soupdisc', () => [[Cyl(0.21, 0.21, 0.02, 14), 0xffffff, 0, 0, 0]]);
export const panGeo = () => cached('pan', () => [
  [Cyl(0.24, 0.21, 0.06, 14), C.dark, 0, 0.03, 0], [Cyl(0.205, 0.205, 0.005, 14), 0x55555e, 0, 0.062, 0],
  [Box(0.32, 0.04, 0.06), C.woodDark, 0.38, 0.05, 0],
]);

// ---------------- 廚房（固定部分，合併成一個幾何） ----------------
function cabinet(col = C.cab, topCol = C.top) {
  return [
    [Box(0.96, H - 0.08, 0.96), col, 0, (H - 0.08) / 2 + 0.02, 0],
    [Box(0.92, 0.04, 0.92), C.cabDark, 0, 0.02, 0],          // 踢腳
    [Box(1.0, 0.07, 1.0), topCol, 0, H - 0.035, 0],          // 檯面板
    [Box(0.5, 0.03, 0.02), 0xe8e0d0, 0, H - 0.17, 0.49],       // 抽屜把手（正面）
  ];
}
function crate(ing) {
  const p = [...cabinet(), [Box(0.8, 0.2, 0.8), C.wood, 0, H + 0.1, 0]];
  for (const z of [-0.25, 0.25]) p.push([Box(0.82, 0.05, 0.03), C.woodDark, 0, H + 0.12, z * 1.6]);
  const pos = [[-0.18, -0.15], [0.17, -0.12], [0, 0.15], [-0.2, 0.18], [0.2, 0.18]];
  const lift = ing === 'meat' ? 0.19 : ing === 'bread' ? 0.15 : 0.12;
  for (const [x, z] of pos) p.push(...at(ingParts(ing, 'raw'), x, H + lift, z));
  return p;
}
function fixture(t) {
  switch (t.type) {
    case 'counter': return cabinet();
    case 'crate': return crate(t.ing);
    case 'board': return [...cabinet(), [Box(0.66, 0.04, 0.5), 0xdcae72, 0, H + 0.02, 0], [Box(0.04, 0.012, 0.22), C.steel, 0.24, H + 0.046, 0.05], [Box(0.05, 0.03, 0.1), C.dark, 0.24, H + 0.05, -0.12]];
    case 'stove':
    case 'pan': return [
      [Box(0.96, H - 0.06, 0.96), 0x5a5e66, 0, (H - 0.06) / 2, 0], [Box(1.0, 0.06, 1.0), 0x2e3036, 0, H - 0.03, 0],
      [new THREE.TorusGeometry(0.2, 0.025, 4, 14), 0x15161a, 0, H + 0.005, 0, Math.PI / 2, 0, 0],
      [Box(0.08, 0.06, 0.03), 0xd0d0d0, -0.25, H - 0.15, 0.49], [Box(0.08, 0.06, 0.03), 0xd0d0d0, 0.25, H - 0.15, 0.49],
      [Box(0.7, 0.08, 0.02), 0x2a2c30, 0, H - 0.32, 0.49],
    ];
    case 'plates': return [...cabinet(), [Box(0.6, 0.02, 0.6), C.woodDark, 0, H + 0.01, 0]];
    case 'dirty': return [...cabinet(), [Box(0.7, 0.03, 0.7), 0x3a3030, 0, H + 0.005, 0], [Box(0.78, 0.06, 0.06), C.steel, 0, H + 0.03, -0.36], [Box(0.78, 0.06, 0.06), C.steel, 0, H + 0.03, 0.36]];
    case 'sink': return [...cabinet(0x8ec4d0), [Box(0.72, 0.02, 0.62), 0x5fa2c0, 0, H - 0.02, 0], [Box(0.76, 0.06, 0.04), C.steel, 0, H + 0.01, -0.33], [Box(0.76, 0.06, 0.04), C.steel, 0, H + 0.01, 0.33],
      [Cyl(0.03, 0.03, 0.3, 6), C.steel, 0, H + 0.15, -0.42], [Box(0.04, 0.04, 0.2), C.steel, 0, H + 0.3, -0.33]];
    case 'window': return [...cabinet(0xf2c46a, 0xc8935a), [Box(0.86, 0.03, 0.7), 0xfff6e0, 0, H + 0.015, 0],
      [Dome(0.07, 8), C.gold, 0.3, H + 0.03, 0.25], [Cyl(0.015, 0.015, 0.04, 6), C.gold, 0.3, H + 0.1, 0.25]];
    case 'trash': return [[Cyl(0.32, 0.27, H + 0.05, 12), 0x8a949c, 0, (H + 0.05) / 2, 0], [Cyl(0.34, 0.34, 0.05, 12), 0x6a747c, 0, H + 0.07, 0], [Box(0.16, 0.04, 0.05), 0x50585e, 0, H + 0.11, 0]];
    default: return [];
  }
}
export function kitchenGeometry(s) {
  const p = [];
  const w = s.w, h = s.h;
  // 底座（像一個放在桌上的模型）
  p.push([Box(w + 0.8, 0.4, h + 0.8), 0xb98a62, w / 2, -0.2, h / 2], [Box(w + 0.9, 0.06, h + 0.9), 0xa5764e, w / 2, -0.38, h / 2]);
  // 後牆：牆面 + 磁磚 + 層架
  p.push([Box(w + 0.8, 2.3, 0.3), C.wall, w / 2, 1.15, -0.15 - 0.0], [Box(w + 0.8, 0.55, 0.04), C.tile, w / 2, H + 0.32, 0.01]);
  for (let x = 0.5; x < w; x += 2.5) p.push([Box(1.4, 0.05, 0.22), C.wood, x + 0.7, 1.55, 0.1], [Box(0.12, 0.2, 0.12), [0xe0a050, 0x7ab4c2, 0xe86a78][Math.floor(x) % 3], x + 0.4, 1.68, 0.1], [Cyl(0.08, 0.08, 0.16, 8), 0xf0e8d8, x + 0.85, 1.66, 0.1]);
  for (const t of s.tiles) {
    const cx = t.x + 0.5, cz = t.z + 0.5;
    if (t.type === 'floor') { p.push([Box(0.98, 0.04, 0.98), (t.x + t.z) % 2 ? C.floorA : C.floorB, cx, 0.0, cz]); continue; }
    if (t.type === 'void') continue;
    p.push([Box(1, 0.04, 1), C.floorB, cx, 0, cz]);
    p.push(...at(fixture(t), cx, 0, cz));
    if (t.type === 'window' && t.z === 0) { // 牆上的出餐口：窗框 + 招牌
      p.push([Box(1.0, 0.08, 0.36), C.wood, cx, 1.62, 0.02], [Box(0.08, 1.0, 0.36), C.wood, cx - 0.5, 1.12, 0.02], [Box(0.08, 1.0, 0.36), C.wood, cx + 0.5, 1.12, 0.02],
        [Box(0.92, 0.95, 0.05), 0xffe7b0, cx, 1.12, -0.25], [Box(0.7, 0.24, 0.05), C.red, cx, 1.86, 0.06]);
    }
  }
  return mergeColored(p);
}

// ---------------- 廚師（分零件，動畫用） ----------------
export function chefParts() {
  return {
    body: mergeColored([
      [Cyl(0.2, 0.25, 0.42, 12), C.white, 0, 0.21, 0],
      [Box(0.26, 0.28, 0.03), 0x6aa8d8, 0, 0.18, 0.22, -0.12, 0, 0],        // 圍裙
      [Cyl(0.205, 0.205, 0.06, 12), C.red, 0, 0.42, 0],                     // 領巾
      [Sph(0.025, 6, 4), 0xd8d8d8, 0, 0.32, 0.205], [Sph(0.025, 6, 4), 0xd8d8d8, 0, 0.22, 0.235],
    ]),
    head: mergeColored([
      [Sph(0.2, 14, 10), 0xffdcc0, 0, 0, 0],
      [Sph(0.03, 6, 4), 0x2a2030, -0.075, 0.02, 0.18], [Sph(0.03, 6, 4), 0x2a2030, 0.075, 0.02, 0.18],
      [Sph(0.035, 6, 4), 0xffa0a0, -0.12, -0.05, 0.15, 0, 0, 0, 1, 0.6, 0.5], [Sph(0.035, 6, 4), 0xffa0a0, 0.12, -0.05, 0.15, 0, 0, 0, 1, 0.6, 0.5],
      [Box(0.06, 0.015, 0.01), 0x6a3a30, 0, -0.07, 0.19],
      [Cyl(0.16, 0.15, 0.16, 12), C.white, 0, 0.2, 0], [Sph(0.17, 10, 7), C.white, 0, 0.32, 0, 0, 0, 0, 1.1, 0.7, 1.1],
      [Sph(0.1, 8, 6), C.white, 0.1, 0.33, 0.05], [Sph(0.1, 8, 6), C.white, -0.1, 0.33, -0.03],
    ]),
    hand: mergeColored([[Sph(0.065, 8, 6), 0xffdcc0, 0, 0, 0]]),
    foot: mergeColored([[Box(0.11, 0.08, 0.16), 0x40384a, 0, 0.04, 0.02]]),
  };
}
