// ============================================================
//  three-setup.js — renderer / 場景 / 固定斜俯視鏡頭（自動框住整間廚房）/ 燈光陰影 / 自動畫質。
//  廚房是一個小模型（像桌上的透視模型），鏡頭不旋轉：操作遊戲需要「上 = 螢幕上方」固定不變。
// ============================================================
import * as THREE from 'three';

export const IS_TOUCH = window.matchMedia?.('(pointer: coarse)').matches || false;

export const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('game'), antialias: true, powerPreference: 'high-performance' });
const DPR_MAX = Math.min(window.devicePixelRatio || 1, IS_TOUCH ? 1.75 : 2);
let dpr = DPR_MAX;
renderer.setPixelRatio(dpr);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

export const scene = new THREE.Scene();
const BG = new THREE.Color(0xf2c9a0);
scene.background = BG;

export const camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 0.5, 200);

export const hemi = new THREE.HemisphereLight(0xfff2e0, 0x7a6a8a, 1.25);
scene.add(hemi);
export const sun = new THREE.DirectionalLight(0xffeccc, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(IS_TOUCH ? 1024 : 2048, IS_TOUCH ? 1024 : 2048);
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
sun.shadow.radius = 2;
scene.add(sun, sun.target);

let fit = { w: 10, h: 5 };
/** 鏡頭框住 w×h 的廚房（世界座標：x 0~w、z 0~h，地板 y=0）。留出上方給訂單列、下方給手機按鈕。 */
export function fitKitchen(w, h) {
  fit = { w, h };
  const cx = w / 2, cz = h / 2;
  sun.position.set(cx - 6, 14, cz + 7);
  sun.target.position.set(cx, 0, cz);
  const c = sun.shadow.camera, r = Math.max(w, h) / 2 + 2;
  c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.near = 1; c.far = 40;
  c.updateProjectionMatrix();
  if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }

  const aspect = window.innerWidth / window.innerHeight;
  camera.aspect = aspect;
  // 仰角：橫向螢幕看得比較斜（立體感），直向螢幕看得比較正上（要塞下較寬的廚房）
  const tilt = THREE.MathUtils.degToRad(aspect < 1 ? 62 : 54);
  const dir = new THREE.Vector3(0, Math.sin(tilt), Math.cos(tilt));
  const target = new THREE.Vector3(cx, 0, cz + 0.25);
  // 上方留給訂單列、下方留給按鈕：用 NDC 邊界判斷
  const top = 0.62, bottom = IS_TOUCH ? -0.55 : -0.8, side = 0.92, half = (top - bottom) / 2;
  camera.clearViewOffset();
  const corners = [];
  for (const x of [-0.4, w + 0.4]) for (const z of [-1.2, h + 0.3]) for (const y of [0, 1.6]) corners.push(new THREE.Vector3(x, y, z));
  let lo = 4, hi = 80;
  for (let i = 0; i < 30; i++) {
    const d = (lo + hi) / 2;
    camera.position.copy(target).addScaledVector(dir, d);
    camera.lookAt(target);
    camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    const okFit = corners.every(p => { const v = p.clone().project(camera); return Math.abs(v.x) < side && Math.abs(v.y) < half; });
    if (okFit) hi = d; else lo = d;
  }
  camera.position.copy(target).addScaledVector(dir, hi);
  // 先以畫面中心框好，再整體平移到可用區的中間（NDC 0 → mid）
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const mid = (top + bottom) / 2;
  camera.setViewOffset(window.innerWidth, window.innerHeight, 0, mid * window.innerHeight / 2, window.innerWidth, window.innerHeight);
  camera.updateProjectionMatrix();
}

const _resize = [];
export function onResize(fn) { _resize.push(fn); }
window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  fitKitchen(fit.w, fit.h);
  for (const f of _resize) f();
});

// ---- 自動畫質：平均 > 22ms 先降陰影，再降像素比 ----
let acc = 0, n = 0, cool = 0;
export function adaptQuality(ms) {
  if (ms <= 0 || ms > 250) return;
  if (cool > 0) { cool--; return; }
  acc += ms; n++;
  if (n < 90) return;
  const avg = acc / n; acc = 0; n = 0;
  if (avg > 22) {
    if (sun.shadow.mapSize.x > 1024) { sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 1; sun.shadow.map?.dispose(); sun.shadow.map = null; }
    else if (dpr > 0.75) setDpr(dpr - 0.25);
    cool = 60;
  } else if (avg < 11 && dpr < DPR_MAX) { setDpr(Math.min(DPR_MAX, dpr + 0.25)); cool = 120; }
}
function setDpr(v) { dpr = v; renderer.setPixelRatio(dpr); renderer.setSize(window.innerWidth, window.innerHeight); }
