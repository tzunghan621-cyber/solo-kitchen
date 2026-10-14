// ============================================================
//  input.js — 鍵盤 + 觸控（左半邊虛擬搖桿、右邊三顆按鈕）→ { mx, mz, interact, work, dash }。
//  interact / dash 是「按下的那一下」（邊緣觸發），被 readInput() 讀走後清掉；work 是按住。
//  點擊：點廚房裡的格子 → 自己走過去做事（tap.js）；拖曳 = 搖桿。
//  鍵盤：WASD / 方向鍵 移動 · Space / J 拿放 · E / K（按住）切、洗、滅火 · Shift / L 衝刺 · Esc / P 暫停
// ============================================================
const keys = new Set();
let interactQ = false, dashQ = false, workTouch = false;
let stick = null; // { id, ox, oy, x, y }
const listeners = { pause: [] };
export const onPause = fn => listeners.pause.push(fn);
let enabled = true;
export function setInputEnabled(v) { enabled = v; if (!v) { keys.clear(); stick = null; press = null; workTouch = false; interactQ = dashQ = false; updateStickEl(); } }

addEventListener('keydown', e => {
  if (e.repeat) { if (gameKey(e.code)) e.preventDefault(); return; }
  if (e.code === 'Escape' || e.code === 'KeyP') { listeners.pause.forEach(f => f()); return; }
  if (!enabled) return;
  keys.add(e.code);
  if (e.code === 'Space' || e.code === 'KeyJ') interactQ = true;
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyL') dashQ = true;
  if (gameKey(e.code)) e.preventDefault();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const gameKey = c => /^(Arrow|Key[WASDJKEL]|Space|Shift)/.test(c);

// ---- 觸控 ----
const stickEl = document.getElementById('stick'), knobEl = document.getElementById('knob');
const canvas = document.getElementById('game');
const R = 52; // 搖桿半徑（px）
// 點一下 = 點擊移動（tap.js）；按著拖曳 = 虛擬搖桿（觸控）。滑鼠只有點擊。
let press = null;
const listenersTap = [];
export const onTap = fn => listenersTap.push(fn);
canvas.addEventListener('pointerdown', e => {
  if (!enabled || press) return;
  press = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), touch: e.pointerType !== 'mouse' };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (!press || e.pointerId !== press.id) return;
  press.x = e.clientX; press.y = e.clientY;
  if (!stick && press.touch && Math.hypot(press.x - press.ox, press.y - press.oy) > 14) { stick = press; listenersTap.forEach(f => f(null)); } // 開始拖 → 變搖桿（取消點擊任務）
  if (stick) updateStickEl();
});
const endPress = e => {
  if (!press || e.pointerId !== press.id) return;
  if (!stick && enabled && performance.now() - press.t0 < 600) listenersTap.forEach(f => f({ x: press.x, y: press.y }));
  press = null; stick = null; updateStickEl();
};
canvas.addEventListener('pointerup', endPress);
canvas.addEventListener('pointercancel', endPress);
function updateStickEl() {
  if (!stickEl) return;
  if (!stick) { stickEl.classList.add('idle'); knobEl.style.transform = ''; return; }
  stickEl.classList.remove('idle');
  stickEl.style.left = stick.ox + 'px'; stickEl.style.top = stick.oy + 'px';
  let dx = stick.x - stick.ox, dy = stick.y - stick.oy; const d = Math.hypot(dx, dy);
  if (d > R) { dx *= R / d; dy *= R / d; }
  knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
}
function bindButton(id, down, up) {
  const el = document.getElementById(id); if (!el) return;
  el.addEventListener('pointerdown', e => { e.preventDefault(); if (!enabled) return; el.classList.add('on'); down(); navigator.vibrate?.(8); });
  const off = () => { el.classList.remove('on'); up?.(); };
  el.addEventListener('pointerup', off); el.addEventListener('pointerleave', off); el.addEventListener('pointercancel', off);
}
bindButton('btn-grab', () => { interactQ = true; });
bindButton('btn-work', () => { workTouch = true; }, () => { workTouch = false; });
bindButton('btn-dash', () => { dashQ = true; });

export function readInput() {
  let mx = 0, mz = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) mz -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) mz += 1;
  if (stick) {
    const dx = stick.x - stick.ox, dy = stick.y - stick.oy, d = Math.hypot(dx, dy);
    if (d > 8) { const k = Math.min(1, d / R) / d; mx = dx * k; mz = dy * k; }
  }
  const work = keys.has('KeyE') || keys.has('KeyK') || workTouch;
  const out = { mx, mz, interact: interactQ, work, dash: dashQ };
  interactQ = false; dashQ = false;
  return out;
}
