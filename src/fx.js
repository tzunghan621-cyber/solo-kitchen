// ============================================================
//  fx.js — 粒子（GPU Points，2 次 draw call：一般混合 + 加亮混合）。
//  蒸氣、煙、切菜碎屑、水花、星星、火焰、衝刺煙塵。CPU 更新位置（最多 ~700 顆，很便宜）。
// ============================================================
import * as THREE from 'three';
import { scene, renderer, camera } from './three-setup.js';

const MAX = 700;
function makeLayer(additive) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 4), size = new Float32Array(MAX);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    uniforms: { scale: { value: window.innerHeight } },
    vertexShader: `attribute float size; attribute vec4 color; varying vec4 vC; uniform float scale;
      void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec4 vC; void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d,d)*4.0; if (r > 1.0) discard; gl_FragColor = vec4(vC.rgb, vC.a * (1.0 - r*r)); }`,
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = additive ? 11 : 10;
  scene.add(pts);
  return { geo, mat, pos, col, size, list: [] };
}
const normal = makeLayer(false), glow = makeLayer(true);

const _c = new THREE.Color();
/** 噴一顆：o = {x,y,z, vx,vy,vz, life, size, grow, color, alpha, grav, drag, add} */
export function emit(o) {
  const L = o.add ? glow : normal;
  if (L.list.length >= MAX) L.list.shift();
  _c.set(o.color ?? 0xffffff);
  L.list.push({ x: o.x, y: o.y, z: o.z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, life: o.life || 1, age: 0,
    size: o.size || 0.2, grow: o.grow || 0, r: _c.r, g: _c.g, b: _c.b, a: o.alpha ?? 1, grav: o.grav || 0, drag: o.drag ?? 0.98 });
}
const R = (a) => (Math.random() - 0.5) * a;

// ---- 預設效果 ----
export const FX = {
  steam(x, y, z, k = 1) { emit({ x: x + R(0.3), y, z: z + R(0.3), vy: 0.5 + Math.random() * 0.3, vx: R(0.1), life: 1.4, size: 0.18 * k, grow: 0.3, color: 0xffffff, alpha: 0.45 }); },
  smoke(x, y, z) { emit({ x: x + R(0.3), y, z: z + R(0.3), vy: 0.7, vx: R(0.2), life: 2, size: 0.25, grow: 0.5, color: 0x4a4448, alpha: 0.6 }); },
  bubble(x, y, z, col) { emit({ x: x + R(0.3), y, z: z + R(0.3), vy: 0.3, life: 0.35, size: 0.07, color: col, alpha: 0.9 }); },
  chop(x, y, z, col) { for (let i = 0; i < 4; i++) emit({ x, y, z, vx: R(2), vy: 1 + Math.random(), vz: R(2), life: 0.45, size: 0.07, color: col, grav: -6, drag: 0.95 }); },
  splash(x, y, z) { for (let i = 0; i < 5; i++) emit({ x: x + R(0.3), y, z: z + R(0.2), vx: R(1.5), vy: 1.2 + Math.random(), vz: R(1.5), life: 0.5, size: 0.08, color: 0xbfe8ff, alpha: 0.8, grav: -6 }); },
  dust(x, z) { for (let i = 0; i < 6; i++) emit({ x: x + R(0.3), y: 0.08, z: z + R(0.3), vx: R(1.6), vy: 0.3, vz: R(1.6), life: 0.5, size: 0.16, grow: 0.3, color: 0xe8dcc8, alpha: 0.7, drag: 0.9 }); },
  stars(x, y, z, n = 14) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28; emit({ x, y, z, vx: Math.cos(a) * 2.2, vy: 1.5 + Math.random() * 2, vz: Math.sin(a) * 2.2, life: 0.8, size: 0.13, color: [0xffd84a, 0xffffff, 0x7fe0a0][i % 3], add: true, grav: -5, drag: 0.93 }); } },
  flame(x, y, z) {
    emit({ x: x + R(0.7), y, z: z + R(0.7), vy: 1.4 + Math.random() * 1.2, vx: R(0.3), life: 0.7, size: 0.5, grow: -0.3, color: Math.random() < 0.5 ? 0xff7a20 : 0xffc040, add: true });
    if (Math.random() < 0.3) FX.smoke(x, y + 0.6, z);
  },
  glow(x, y, z) { emit({ x, y, z, life: 0.25, size: 1.6, color: 0xff6a10, alpha: 0.35, add: true }); },
  foam(x, y, z, fx, fz) { for (let i = 0; i < 3; i++) emit({ x, y, z, vx: fx * 3 + R(0.8), vy: R(0.6), vz: fz * 3 + R(0.8), life: 0.5, size: 0.14, grow: 0.5, color: 0xf2f6ff, alpha: 0.8, drag: 0.92 }); },
  sparkle(x, y, z) { emit({ x: x + R(0.3), y: y + Math.random() * 0.2, z: z + R(0.3), vy: 0.5, life: 0.6, size: 0.1, color: 0xfff6c0, add: true }); },
};

export function updateFx(dt) {
  // 世界尺寸 → 像素：畫布高度 / (2·tan(fov/2))
  normal.mat.uniforms.scale.value = glow.mat.uniforms.scale.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
  for (const L of [normal, glow]) {
    const list = L.list;
    let w = 0;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      p.age += dt;
      if (p.age >= p.life) continue;
      p.vy += p.grav * dt;
      const d = Math.pow(p.drag, dt * 60);
      p.vx *= d; p.vy *= d; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      list[w++] = p;
    }
    list.length = w;
    for (let i = 0; i < w; i++) {
      const p = list[i], k = p.age / p.life;
      L.pos[i * 3] = p.x; L.pos[i * 3 + 1] = p.y; L.pos[i * 3 + 2] = p.z;
      L.col[i * 4] = p.r; L.col[i * 4 + 1] = p.g; L.col[i * 4 + 2] = p.b; L.col[i * 4 + 3] = p.a * (1 - k) * Math.min(1, k * 8 + 0.2);
      L.size[i] = Math.max(0.01, p.size * (1 + p.grow * k * 3));
    }
    L.geo.setDrawRange(0, w);
    L.geo.attributes.position.needsUpdate = L.geo.attributes.color.needsUpdate = L.geo.attributes.size.needsUpdate = true;
  }
}
export function clearFx() { normal.list.length = 0; glow.list.length = 0; }
