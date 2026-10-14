// ============================================================
//  view.js — 把模擬狀態（sim.js 的 state）畫成 3D：廚房、物品、廚師動畫、提示框、進度條浮標、特效。
//  只讀 state，不改 state。物品用 id 對應 Mesh；外觀變了（ver / 內容）才換幾何。
// ============================================================
import * as THREE from 'three';
import { scene, camera, fitKitchen } from './three-setup.js';
import { material, kitchenGeometry, ingGeo, plateGeo, stackGeo, extGeo, potGeo, panGeo, soupDisc, chefParts, H, SOUP_COLOR } from './models.js';
import { FX, updateFx, clearFx } from './fx.js';
import { INGREDIENTS, TIME, PART_ICON } from './config.js';
import { eachItem } from './sim.js';

const root = new THREE.Group();
scene.add(root);
let S = null, kitchen = null;
const tileObjs = [];   // 每格的動態物件（鍋、湯、煎鍋、盤子疊、火光）
const items = new Map(); // item.id → { mesh, key, pop }

const glowMat = new THREE.MeshBasicMaterial({ color: 0xff6a20, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
const ringGeo = new THREE.TorusGeometry(0.2, 0.03, 4, 18).rotateX(Math.PI / 2);

// ---------------- 廚師 ----------------
const CP = chefParts();
const chef = new THREE.Group();
const chefBody = new THREE.Mesh(CP.body, material), chefHead = new THREE.Mesh(CP.head, material);
const hands = [new THREE.Mesh(CP.hand, material), new THREE.Mesh(CP.hand, material)];
const feet = [new THREE.Mesh(CP.foot, material), new THREE.Mesh(CP.foot, material)];
const chefInner = new THREE.Group(); // 身體（壓扁/彈跳用）
chefInner.add(chefBody, chefHead, ...hands);
chef.add(chefInner, ...feet);
chefHead.position.y = 0.66;
chef.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
const chefShadow = new THREE.Mesh(new THREE.CircleGeometry(0.3, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.15, depthWrite: false }));
chefShadow.position.y = 0.03;
chef.add(chefShadow);
chef.scale.setScalar(1.2);
root.add(chef);
const anim = { yaw: 0, phase: 0, squash: 0, lastX: 0, lastZ: 0, work: 0 };

// ---------------- 目標格提示框 ----------------
const hl = new THREE.Group();
{
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false });
  for (const [w, d, x, z] of [[1.02, 0.06, 0, -0.5], [1.02, 0.06, 0, 0.5], [0.06, 1.02, -0.5, 0], [0.06, 1.02, 0.5, 0]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), m); b.position.set(x, 0, z); hl.add(b);
  }
  hl.userData.mat = m;
}
root.add(hl);

// ---------------- 點擊目的地標記 ----------------
const tapMark = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.38, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.9, depthWrite: false, depthTest: false }));
tapMark.visible = false; tapMark.renderOrder = 20; // 畫在最上層（不被箱子裡的食材擋住）
root.add(tapMark);
let tapTile = null, tapT = 0;
export function setTapTile(t) { if (t !== tapTile) tapT = 0; tapTile = t; }

/** 螢幕座標 → 格子：先看檯面高度的平面（點到檯面），再看地板平面。 */
const _ray = new THREE.Raycaster(), _ndc = new THREE.Vector2(), _hit = new THREE.Vector3();
export function pickTile(sx, sy) {
  if (!S) return null;
  _ndc.set(sx / window.innerWidth * 2 - 1, -(sy / window.innerHeight) * 2 + 1);
  _ray.setFromCamera(_ndc, camera);
  const at = (y) => {
    const r = _ray.ray; if (Math.abs(r.direction.y) < 1e-6) return null;
    const k = (y - r.origin.y) / r.direction.y; if (k < 0) return null;
    _hit.copy(r.origin).addScaledVector(r.direction, k);
    const x = Math.floor(_hit.x), z = Math.floor(_hit.z);
    return (x < 0 || z < 0 || x >= S.w || z >= S.h) ? null : S.tiles[z * S.w + x];
  };
  const top = at(H + 0.1);
  if (top && top.type !== 'floor' && top.type !== 'void') return top;
  const fl = at(0);
  return fl && fl.type !== 'void' ? fl : null;
}

// ---------------- 浮標（DOM：進度條、圖示、警告） ----------------
const overlayEl = document.getElementById('overlays');
const pool = [];
let poolUsed = 0;
const _v = new THREE.Vector3();
function overlay(x, y, z, html, cls = '') {
  let el = pool[poolUsed];
  if (!el) { el = document.createElement('div'); overlayEl.appendChild(el); pool.push(el); el._h = ''; el._c = ''; }
  poolUsed++;
  _v.set(x, y, z).project(camera);
  el.style.transform = `translate(${((_v.x + 1) / 2 * window.innerWidth).toFixed(1)}px, ${((1 - _v.y) / 2 * window.innerHeight).toFixed(1)}px) translate(-50%, -100%)`;
  if (el._h !== html) { el.innerHTML = html; el._h = html; }
  const c = 'ov ' + cls;
  if (el._c !== c) { el.className = c; el._c = c; }
  el.style.display = '';
}
const bar = (v, cls) => `<div class="pbar ${cls}"><i style="width:${Math.round(Math.min(1, v) * 100)}%"></i></div>`;

// ---------------- 建立 / 清除 ----------------
export function buildView(s) {
  S = s;
  if (kitchen) { root.remove(kitchen); kitchen.geometry.dispose(); }
  for (const o of tileObjs) root.remove(o.group);
  tileObjs.length = 0;
  for (const it of items.values()) root.remove(it.mesh);
  items.clear();
  clearFx();
  kitchen = new THREE.Mesh(kitchenGeometry(s), material);
  kitchen.receiveShadow = true; kitchen.castShadow = true;
  root.add(kitchen);
  for (const t of s.tiles) {
    const o = { t, group: new THREE.Group() };
    o.group.position.set(t.x + 0.5, H, t.z + 0.5);
    if (t.pot) {
      o.pot = new THREE.Mesh(potGeo(), material); o.pot.castShadow = true;
      o.soupMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.4 });
      o.soup = new THREE.Mesh(soupDisc(), o.soupMat);
      o.group.add(o.pot, o.soup);
    }
    if (t.pan) { o.pan = new THREE.Mesh(panGeo(), material); o.pan.castShadow = true; o.group.add(o.pan); }
    if (t.pot || t.pan) { o.ring = new THREE.Mesh(ringGeo, glowMat.clone()); o.ring.position.y = 0.01; o.group.add(o.ring); }
    if (t.type === 'plates' || t.type === 'dirty' || t.type === 'sink') {
      o.stack = new THREE.Mesh(stackGeo(0), material); o.stack.castShadow = true; o.stackN = -1;
      if (t.type === 'sink') o.stack.position.y = -0.1;
      o.group.add(o.stack);
    }
    if (o.group.children.length) { root.add(o.group); tileObjs.push(o); }
  }
  fitKitchen(s.w, s.h);
  chef.position.set(s.chef.x, 0, s.chef.z);
  anim.lastX = s.chef.x; anim.lastZ = s.chef.z;
}

// ---------------- 每幀同步 ----------------
const ingColor = { tomato: 0xe8453a, lettuce: 0x86c95a, onion: 0xf0dcea, mushroom: 0xe0c9a8, meat: 0xe86a78, bread: 0xe3a24e };
const handPos = new THREE.Vector3();
let flameAcc = 0;

export function updateView(dt, time, hintInfo = null) {
  const s = S; if (!s) return;
  const c = s.chef;
  // ---- 廚師 ----
  chef.position.set(c.x, 0, c.z);
  const moved = Math.hypot(c.x - anim.lastX, c.z - anim.lastZ);
  anim.lastX = c.x; anim.lastZ = c.z;
  const targetYaw = Math.atan2(c.fx, c.fz);
  let dy = targetYaw - anim.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  anim.yaw += dy * (1 - Math.pow(0.001, dt * 1.6));
  chef.rotation.y = anim.yaw;
  anim.phase += moved * 7;
  const walking = moved > 0.002;
  const sw = walking ? Math.sin(anim.phase) : 0;
  feet[0].position.set(-0.1, 0, sw * 0.12); feet[1].position.set(0.1, 0, -sw * 0.12);
  anim.squash *= Math.pow(0.0005, dt);
  const bob = walking ? Math.abs(Math.sin(anim.phase)) * 0.05 : Math.sin(time * 2.5) * 0.008;
  chefInner.position.y = 0.06 + bob;
  chefInner.scale.set(1 + anim.squash * 0.25, 1 - anim.squash * 0.3, 1 + anim.squash * 0.25);
  chefInner.rotation.z = walking ? Math.sin(anim.phase) * 0.06 : 0;
  chefInner.rotation.x = walking ? 0.12 : 0;
  // 手：拿東西 → 往前伸；切菜 → 上下剁；洗碗 → 畫圈；滅火 → 往前
  anim.work = c.working ? anim.work + dt : 0;
  if (c.held) { hands[0].position.set(-0.17, 0.42, 0.27); hands[1].position.set(0.17, 0.42, 0.27); }
  else if (c.working && c.target?.type === 'board') { const k = Math.abs(Math.sin(anim.work * 14)); hands[0].position.set(-0.12, 0.42, 0.28); hands[1].position.set(0.12, 0.4 + k * 0.18, 0.3); }
  else if (c.working && c.target?.type === 'sink') { const a = anim.work * 10; hands[0].position.set(-0.1 + Math.cos(a) * 0.06, 0.36, 0.3 + Math.sin(a) * 0.05); hands[1].position.set(0.1 - Math.cos(a) * 0.06, 0.36, 0.3 - Math.sin(a) * 0.05); }
  else { hands[0].position.set(-0.24, 0.24 + sw * 0.03, sw * 0.08); hands[1].position.set(0.24, 0.24 - sw * 0.03, -sw * 0.08); }
  chef.updateMatrixWorld();
  handPos.set(0, 0.42 + chefInner.position.y, 0.34).applyMatrix4(chef.matrixWorld);

  // ---- 提示框 ----
  const tg = c.target;
  hl.visible = !!tg && !s.over;
  if (tg) {
    hl.position.set(tg.x + 0.5, H + (tg.type === 'crate' ? 0.21 : tg.type === 'trash' ? 0.1 : 0.015), tg.z + 0.5);
    hl.userData.mat.opacity = 0.55 + Math.sin(time * 8) * 0.25;
    hl.userData.mat.color.set(tg.fire ? 0xff6040 : 0xffffff);
  }

  // ---- 點擊目的地 ----
  tapMark.visible = !!tapTile;
  if (tapTile) {
    tapT += dt;
    tapMark.position.set(tapTile.x + 0.5, tapTile.type === 'floor' ? 0.04 : H + (tapTile.type === 'crate' ? 0.22 : 0.03), tapTile.z + 0.5);
    const k = 1 + Math.max(0, 0.6 - tapT * 3) + Math.sin(time * 6) * 0.05;
    tapMark.scale.setScalar(k);
  }

  // ---- 每格動態物件 ----
  poolUsed = 0;
  flameAcc += dt;
  const flameTick = flameAcc > 0.03; if (flameTick) flameAcc = 0;
  for (const o of tileObjs) {
    const t = o.t, gx = t.x + 0.5, gz = t.z + 0.5;
    if (o.pot) {
      const p = t.pot;
      o.soup.visible = p.n > 0;
      o.soup.position.y = 0.06 + 0.06 * p.n;
      const col = p.state === 'burnt' ? 0x2a2220 : SOUP_COLOR[p.kind] ?? 0xffffff;
      o.soupMat.color.setHex(col);
      if (p.state === 'filling') o.soupMat.color.multiplyScalar(0.8);
      const hot = p.state === 'cooking' || p.state === 'done';
      o.ring.material.opacity += ((hot ? 0.8 : 0) - o.ring.material.opacity) * Math.min(1, dt * 6);
      if (p.state === 'cooking' && Math.random() < dt * 8) FX.bubble(gx, H + 0.3, gz, col);
      if (p.state === 'done' && Math.random() < dt * 10) FX.steam(gx, H + 0.35, gz);
      if (p.state === 'burnt' && Math.random() < dt * 6) FX.smoke(gx, H + 0.35, gz);
      // 浮標
      const icon = INGREDIENTS[p.kind]?.icon || '';
      if (p.state === 'filling') overlay(gx, H + 0.75, gz, `<span class="ic">${icon.repeat(p.n)}<b>${'·'.repeat(3 - p.n)}</b></span>`);
      else if (p.state === 'cooking') overlay(gx, H + 0.75, gz, `<span class="ic">${icon}</span>${bar(p.t / TIME.potCook, 'cook')}`);
      else if (p.state === 'done') {
        const danger = (p.t - TIME.potCook) / TIME.potBurn;
        overlay(gx, H + 0.75, gz, danger > 0.35 ? `<span class="warn">!</span>${bar(1 - danger, 'danger')}` : '<span class="ok">✓</span>', danger > 0.35 ? 'blink' : '');
      } else if (p.state === 'burnt') overlay(gx, H + 0.75, gz, '<span class="bad">焦</span>');
    }
    if (o.pan) {
      const it = t.pan.item;
      o.ring.material.opacity += ((it && it.state !== 'burnt' ? 0.8 : 0) - o.ring.material.opacity) * Math.min(1, dt * 6);
      if (it && it.state === 'chopped' && Math.random() < dt * 10) FX.steam(gx, H + 0.15, gz, 0.6);
      if (it && it.state === 'cooked' && Math.random() < dt * 6) FX.steam(gx, H + 0.15, gz, 0.6);
      if (it && it.state === 'burnt' && Math.random() < dt * 6) FX.smoke(gx, H + 0.2, gz);
      if (it?.state === 'chopped') overlay(gx, H + 0.6, gz, bar(t.pan.t / TIME.panCook, 'cook'));
      else if (it?.state === 'cooked') {
        const danger = (t.pan.t - TIME.panCook) / TIME.panBurn;
        overlay(gx, H + 0.6, gz, danger > 0.35 ? `<span class="warn">!</span>${bar(1 - danger, 'danger')}` : '<span class="ok">✓</span>', danger > 0.35 ? 'blink' : '');
      } else if (it?.state === 'burnt') overlay(gx, H + 0.6, gz, '<span class="bad">焦</span>');
    }
    if (o.stack) {
      const n = Math.min(t.n, 8), dirty = t.type !== 'plates';
      if (n !== o.stackN) { o.stack.geometry = stackGeo(n, dirty); o.stackN = n; }
      if (t.type === 'sink' && t.n > 0 && t.wash > 0) overlay(gx, H + 0.6, gz, bar(t.wash, 'wash'));
    }
  }
  for (const t of S.tiles) {
    const gx = t.x + 0.5, gz = t.z + 0.5;
    if (t.fire) {
      if (flameTick) { FX.flame(gx, H + 0.1, gz); FX.flame(gx, H + 0.1, gz); FX.flame(gx, H + 0.25, gz); }
      if (Math.random() < dt * 20) FX.glow(gx, H + 0.3, gz);
      if (t.ext > 0) overlay(gx, H + 0.9, gz, bar(t.ext, 'wash'));
    }
    if (t.type === 'board' && t.item?.kind === 'ing' && t.item.chop > 0 && t.item.state === 'raw') overlay(gx, H + 0.55, gz, bar(t.item.chop, 'chop'));
    if (t.item?.kind === 'plate' && t.item.parts.length) overlay(gx, H + 0.55, gz, plateIcons(t.item.parts), 'mini');
  }
  if (c.held?.kind === 'plate' && c.held.parts.length) overlay(c.x, 1.55, c.z, plateIcons(c.held.parts), 'mini');
  if (hintInfo?.tile) { const t = hintInfo.tile; overlay(t.x + 0.5, H + (t.type === 'crate' ? 0.75 : 0.6), t.z + 0.5, `<div class="hint-txt">${hintInfo.text}</div><div class="hint-arrow">▼</div>`, 'hint'); }
  if (c.held?.kind === 'ext' && c.working && tg?.fire) FX.foam(handPos.x, handPos.y, handPos.z, c.fx, c.fz);
  for (let i = poolUsed; i < pool.length; i++) if (pool[i].style.display !== 'none') pool[i].style.display = 'none';

  // ---- 物品 ----
  const seen = new Set();
  eachItem(s, (it, where, tile) => {
    seen.add(it.id);
    const key = itemKey(it);
    let rec = items.get(it.id);
    if (!rec) {
      rec = { mesh: new THREE.Mesh(itemGeometry(it), material), key, pop: 1 };
      rec.mesh.castShadow = true;
      // 新拿出來的（從箱子/盤子堆）：從面前那格飛到手上
      if (where === 'held' && c.target) rec.mesh.position.set(c.target.x + 0.5, H + 0.15, c.target.z + 0.5); else rec.mesh.position.copy(targetPos(it, where, tile));
      root.add(rec.mesh); items.set(it.id, rec);
    } else if (rec.key !== key) { rec.mesh.geometry = itemGeometry(it); rec.key = key; rec.pop = 1; }
    const tp = targetPos(it, where, tile);
    rec.mesh.position.lerp(tp, 1 - Math.pow(0.00002, dt));
    rec.mesh.rotation.y = where === 'held' ? anim.yaw : 0;
    rec.pop *= Math.pow(0.002, dt);
    const sc = 1 + Math.sin(rec.pop * Math.PI) * 0.35 * rec.pop;
    rec.mesh.scale.setScalar(sc);
  });
  for (const [id, rec] of items) if (!seen.has(id)) { root.remove(rec.mesh); items.delete(id); }

  updateFx(dt);
}
const _tp = new THREE.Vector3();
function targetPos(it, where, tile) {
  if (where === 'held') return _tp.copy(handPos).setY(handPos.y - 0.12);
  if (where === 'pan') return _tp.set(tile.x + 0.5, H + 0.065, tile.z + 0.5);
  const y = H + (tile.type === 'board' ? 0.04 : 0.005);
  return _tp.set(tile.x + 0.5, y, tile.z + 0.5);
}
function itemKey(it) {
  if (it.kind === 'ing') return `i:${it.type}:${it.state}`;
  if (it.kind === 'plate') return 'p:' + it.parts.slice().sort().join(',');
  if (it.kind === 'dirty') return 'd:' + it.n;
  return it.kind;
}
function itemGeometry(it) {
  if (it.kind === 'ing') return ingGeo(it.type, it.state === 'burnt' && it.type !== 'meat' ? 'chopped' : it.state);
  if (it.kind === 'plate') return plateGeo(it.parts);
  if (it.kind === 'dirty') return stackGeo(Math.min(it.n, 6), true);
  return extGeo();
}
function plateIcons(parts) { return parts.map(k => PART_ICON[k] || '?').join(''); }

// ---------------- 事件 → 特效 / 動畫 ----------------
export function viewEvent(e) {
  const x = (e.x ?? 0) + 0.5, z = (e.z ?? 0) + 0.5;
  switch (e.type) {
    case 'chop': FX.chop(x, H + 0.1, z, ingColor[e.ing] || 0xffffff); anim.squash = 0.15; break;
    case 'chopped': for (let i = 0; i < 5; i++) FX.sparkle(x, H + 0.1, z); break;
    case 'pickup': case 'place': case 'plateAdd': case 'potAdd': case 'panAdd': case 'pour': anim.squash = 0.35; break;
    case 'serve': FX.stars(x, H + 0.4, z, 18); anim.squash = 0.5; break;
    case 'scrub': FX.splash(x, H + 0.05, z); break;
    case 'washed': FX.splash(x, H + 0.1, z); FX.sparkle(x, H + 0.2, z); break;
    case 'dash': FX.dust(S.chef.x, S.chef.z); break;
    case 'extinguish': for (let i = 0; i < 8; i++) FX.steam(x, H + 0.2, z, 1.5); break;
    case 'dump': case 'trash': for (let i = 0; i < 4; i++) FX.smoke(x, H + 0.3, z); break;
    case 'cooked': for (let i = 0; i < 6; i++) FX.sparkle(x, H + 0.4, z); break;
  }
}
/** 世界座標 → 螢幕像素（給 HUD 的飄字用）。 */
export function toScreen(x, y, z) {
  _v.set(x, y, z).project(camera);
  return { x: (_v.x + 1) / 2 * window.innerWidth, y: (1 - _v.y) / 2 * window.innerHeight };
}
