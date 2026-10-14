// ============================================================
//  input.js — 鍵盤 + 觸控（左半邊虛擬搖桿、右邊三顆按鈕）→ { mx, mz, interact, work, dash }。
//  interact / dash 是「按下的那一下」（邊緣觸發），被 readInput() 讀走後清掉；work 是按住。
//  鍵盤：WASD / 方向鍵 移動 · Space / J 拿放 · E / K（按住）切、洗、滅火 · Shift / L 衝刺 · Esc / P 暫停
// ============================================================
const keys = new Set();
let interactQ = false, dashQ = false, workTouch = false;
let stick = null; // { id, ox, oy, x, y }
const listeners = { pause: [] };
export const onPause = fn => listeners.pause.push(fn);
let enabled = true;
export function setInputEnabled(v) { enabled = v; if (!v) { keys.clear(); stick = null; workTouch = false; interactQ = dashQ = false; updateStickEl(); } }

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
canvas.addEventListener('pointerdown', e => {
  if (!enabled || e.pointerType === 'mouse' || stick) return;
  if (e.clientX > window.innerWidth * 0.62) return; // 右邊留給按鈕
  stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
  updateStickEl();
});
canvas.addEventListener('pointermove', e => { if (stick && e.pointerId === stick.id) { stick.x = e.clientX; stick.y = e.clientY; updateStickEl(); } });
const endStick = e => { if (stick && e.pointerId === stick.id) { stick = null; updateStickEl(); } };
canvas.addEventListener('pointerup', endStick);
canvas.addEventListener('pointercancel', endStick);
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
