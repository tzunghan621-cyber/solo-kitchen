// ============================================================
//  hud.js — DOM 介面：訂單小卡、計時/分數/連擊、飄字、橫幅、各畫面（標題/選關/關卡說明/結算/暫停）。
//  只讀 state；按鈕回呼由 main.js 傳進來。
// ============================================================
import { RECIPES, INGREDIENTS, PART_ICON } from './config.js';
import { LEVELS } from './levels.js';
import { starsFor } from './sim.js';

const $ = id => document.getElementById(id);
const ordersEl = $('orders'), popEl = $('popups'), bannerEl = $('banner'), screenEl = $('screen'), boxEl = $('screen-box');

// ---------------- 存檔 ----------------
const KEY = 'solokitchen_v1';
let save = { best: {} };
try { save = { best: {}, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} };
export const bestOf = i => save.best[LEVELS[i].id] || 0;
export const starsOf = i => starsFor(LEVELS[i], bestOf(i));
export const unlocked = i => i === 0 || starsOf(i - 1) >= 1 || new URLSearchParams(location.search).has('unlock');
/** 記錄成績，回傳是否新紀錄。 */
export function record(i, score) { const id = LEVELS[i].id; if (score > (save.best[id] || 0)) { save.best[id] = score; persist(); return true; } return false; }

// ---------------- 訂單小卡 ----------------
const cards = new Map(); // order.id → el
function recipeParts(r) {
  return RECIPES[r].parts.map(k => k.startsWith('soup_') ? `<span class="soup">${INGREDIENTS[k.slice(5)].icon}×3</span>` : PART_ICON[k]).join('');
}
export function updateOrders(s) {
  const live = new Set();
  for (const o of s.orders) {
    live.add(o.id);
    let el = cards.get(o.id);
    if (!el) {
      el = document.createElement('div');
      el.className = 'ticket enter';
      const R = RECIPES[o.recipe];
      el.innerHTML = `<div class="tk-top"><span class="tk-ic">${R.icon}</span><span class="tk-nm">${R.name}</span></div><div class="tk-parts">${recipeParts(o.recipe)}</div><div class="tk-bar"><i></i></div>`;
      el._bar = el.querySelector('.tk-bar i');
      ordersEl.appendChild(el); cards.set(o.id, el);
      requestAnimationFrame(() => el.classList.remove('enter'));
    }
    const k = Math.max(0, o.left / o.patience);
    el._bar.style.width = (k * 100).toFixed(1) + '%';
    el._bar.style.background = k > 0.5 ? '#5cc46a' : k > 0.25 ? '#f2b33d' : '#e8504a';
    el.classList.toggle('hurry', k < 0.2);
  }
  for (const [id, el] of cards) if (!live.has(id) && !el._leaving) { el._leaving = true; el.classList.add('gone'); setTimeout(() => { el.remove(); cards.delete(id); }, 450); }
}
export function markOrder(id, cls) { const el = cards.get(id); if (el) { el.classList.add(cls); el._leaving = true; setTimeout(() => { el.remove(); cards.delete(id); }, 600); } }
export function clearOrders() { ordersEl.innerHTML = ''; cards.clear(); }

// ---------------- 右上：時間 / 分數 / 連擊 ----------------
let lastScore = -1, lastStreak = -1;
export function updateStatus(s) {
  const left = Math.max(0, s.level.duration - s.t);
  const m = Math.floor(left / 60), sec = Math.floor(left % 60);
  $('timer').textContent = `${m}:${String(sec).padStart(2, '0')}`;
  $('timer').classList.toggle('low', left <= 30 && left > 0);
  if (s.score !== lastScore) { $('score').textContent = s.score; if (lastScore >= 0) bump($('score')); lastScore = s.score; }
  if (s.streak !== lastStreak) { $('streak').textContent = s.streak > 1 ? `連擊 ×${s.streak}` : ''; if (s.streak > 1) bump($('streak')); lastStreak = s.streak; }
  const L = s.level, st = starsFor(L, s.score);
  $('mini-stars').innerHTML = [0, 1, 2].map(i => `<span class="${i < st ? 'on' : ''}">★</span>`).join('');
  const next = L.stars[st];
  $('next-star').textContent = next ? `下一顆 ${next}` : '滿星！';
}
function bump(el) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
export function resetStatus() { lastScore = -1; lastStreak = -1; }

// ---------------- 飄字 / 橫幅 ----------------
export function popup(x, y, html, cls = '') {
  const el = document.createElement('div');
  el.className = 'pop ' + cls; el.innerHTML = html;
  el.style.left = x + 'px'; el.style.top = y + 'px';
  popEl.appendChild(el);
  setTimeout(() => el.remove(), 1400);
}
let bannerTimer = 0;
export function banner(text, cls = '', ms = 1200) {
  bannerEl.className = 'show ' + cls; bannerEl.textContent = text;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { bannerEl.className = ''; }, ms);
}

// ---------------- 畫面 ----------------
export function hideScreen() { screenEl.classList.add('hidden'); boxEl.innerHTML = ''; }
function showScreen(html, cls = '') {
  screenEl.className = cls; boxEl.innerHTML = html;
  return boxEl;
}
const starRow = (n, big = false) => `<span class="stars ${big ? 'big' : ''}">${[0, 1, 2].map(i => `<b class="${i < n ? 'on' : ''}">★</b>`).join('')}</span>`;

export function showTitle({ onStart, onMusic, musicOn }) {
  const b = showScreen(`
    <div class="title">
      <h1>一人廚房</h1>
      <div class="sub">SOLO KITCHEN</div>
      <p>切菜、煮湯、煎肉、洗碗、滅火——<br>整間餐廳只有你一個人。</p>
      <button class="big" id="go">開始營業</button>
      <div class="row"><button class="ghost" id="music">${musicOn ? '♪ 音樂：開' : '♪ 音樂：關'}</button></div>
      <div class="demo-tag">背景是廚師機器人在示範第 4 關</div>
    </div>`, 'title-screen');
  b.querySelector('#go').onclick = onStart;
  b.querySelector('#music').onclick = e => { e.target.textContent = onMusic() ? '♪ 音樂：開' : '♪ 音樂：關'; };
}

export function showLevels({ onPick, onBack }) {
  const total = LEVELS.reduce((a, _, i) => a + starsOf(i), 0);
  const b = showScreen(`
    <h2>選擇關卡 <small>★ ${total} / ${LEVELS.length * 3}</small></h2>
    <div class="levels">${LEVELS.map((L, i) => `
      <button class="lv ${unlocked(i) ? '' : 'locked'}" data-i="${i}">
        <div class="lv-n">${L.id}</div><div class="lv-name">${L.name}</div>
        ${unlocked(i) ? `${starRow(starsOf(i))}<div class="lv-best">${bestOf(i) ? '最佳 ' + bestOf(i) : '未挑戰'}</div>` : '<div class="lv-lock">🔒 前一關拿 1 顆星</div>'}
      </button>`).join('')}</div>
    <button class="ghost" id="back">← 返回</button>`, 'levels-screen');
  b.querySelectorAll('.lv').forEach(el => el.onclick = () => { if (!el.classList.contains('locked')) onPick(+el.dataset.i); });
  b.querySelector('#back').onclick = onBack;
}

export function showIntro(i, { onGo, onBack, touch }) {
  const L = LEVELS[i];
  const steps = r => {
    const P = RECIPES[r].parts;
    return P.map(k => {
      if (k.startsWith('soup_')) { const ing = INGREDIENTS[k.slice(5)]; return `${ing.icon}🔪×3 → 🍲`; }
      if (k === 'patty') return '🥩🔪 → 🍳';
      if (k === 'bread') return '🍞';
      return PART_ICON[k] + '🔪';
    }).join(' + ');
  };
  const b = showScreen(`
    <div class="lv-head"><span class="lv-n">${L.id}</span><h2>${L.name}</h2></div>
    <p class="teach">${L.teach}</p>
    <div class="menu">${Object.keys(L.menu).map(r => `<div class="dish"><span class="dish-ic">${RECIPES[r].icon}</span><b>${RECIPES[r].name}</b><span class="dish-steps">${steps(r)} → 🍽️</span><span class="dish-pts">${RECIPES[r].value}</span></div>`).join('')}</div>
    <div class="goal">目標 ${starRow(1)} ${L.stars[0]}　${starRow(2)} ${L.stars[1]}　${starRow(3)} ${L.stars[2]}${bestOf(i) ? `　（最佳 ${bestOf(i)}）` : ''}</div>
    <div class="ctrl">${touch
      ? '<b>點</b>廚房裡的東西：廚師會自己走過去拿、放、切、洗<br>也可以拖曳當搖桿，配右下按鈕'
      : '<kbd>WASD</kbd> 移動 · <kbd>Space</kbd> 拿/放 · 按住 <kbd>E</kbd> 切/洗/滅火 · <kbd>Shift</kbd> 衝刺 · <kbd>Esc</kbd> 暫停<br>或用滑鼠<b>點</b>廚房裡的東西：自己走過去做'}</div>
    ${touch && window.innerHeight > window.innerWidth ? '<div class="rotate">📱 把手機轉成橫向，廚房會大很多</div>' : ''}
    <div class="row"><button class="ghost" id="back">← 選關</button><button class="big" id="go">開工！</button></div>`, 'intro-screen');
  b.querySelector('#go').onclick = onGo;
  b.querySelector('#back').onclick = onBack;
}

export function showResults(s, isRecord, { onRetry, onNext, onLevels, hasNext, nextUnlocked }, sfx) {
  const L = s.level, st = starsFor(L, s.score);
  const b = showScreen(`
    <h2>收工！ <small>${L.id}. ${L.name}</small></h2>
    <div class="res-stars">${[0, 1, 2].map(i => `<b data-i="${i}">★</b>`).join('')}</div>
    <div class="res-score"><span id="res-n">0</span>${isRecord ? '<em>新紀錄！</em>' : ''}</div>
    <div class="res-goal">${L.stars.map((v, i) => `<span class="${s.score >= v ? 'hit' : ''}">${'★'.repeat(i + 1)} ${v}</span>`).join('')}</div>
    <div class="res-stats">
      <div><b>${s.stats.served}</b>出餐</div><div><b>${s.stats.tips}</b>小費</div>
      <div><b>${s.stats.expired}</b>過期</div><div><b>${s.stats.burnt}</b>燒焦</div>${L.fire ? `<div><b>${s.stats.fires}</b>起火</div>` : ''}
    </div>
    <p class="tip">${resultTip(s)}</p>
    <div class="row"><button class="ghost" id="lv">選關</button><button class="ghost" id="retry">再一次</button>${hasNext ? `<button class="big" id="next" ${nextUnlocked ? '' : 'disabled'}>${nextUnlocked ? '下一關 →' : '🔒 需要 1 顆星'}</button>` : ''}</div>`, 'results-screen');
  b.querySelector('#retry').onclick = onRetry;
  b.querySelector('#lv').onclick = onLevels;
  if (hasNext && nextUnlocked) b.querySelector('#next').onclick = onNext;
  // 分數跑上去、星星一顆顆亮
  const n = b.querySelector('#res-n'); const t0 = performance.now();
  const tick = () => { const k = Math.min(1, (performance.now() - t0) / 900); n.textContent = Math.round(s.score * (1 - Math.pow(1 - k, 3))); if (k < 1 && n.isConnected) requestAnimationFrame(tick); };
  tick();
  for (let i = 0; i < st; i++) setTimeout(() => { const el = b.querySelector(`.res-stars b[data-i="${i}"]`); if (el) { el.classList.add('on'); sfx('star', i); } }, 700 + i * 380);
}
function resultTip(s) {
  const st = s.stats;
  if (st.fires > 0) return '💡 鍋子煮好後有一段時間才會焦（會閃「!」）。先盛起來再去忙別的。';
  if (st.burnt > 1) return '💡 煮東西的時候去切下一份料，但聽到「嗶嗶」就要回去盛。';
  if (st.expired > 2) return '💡 小卡越左邊的越急。湯要煮 10 秒，先把湯開下去再切沙拉。';
  if (s.level.sink && st.served < 8) return '💡 等湯煮的空檔最適合洗碗。';
  if (st.tips < st.served * 8) return '💡 越快出餐小費越多，連續出餐小費還會加倍（最多 ×4）。';
  return '💡 試試衝刺（Shift / 衝）縮短走路時間。';
}

export function showPause({ onResume, onRetry, onLevels, onMusic, musicOn }) {
  const b = showScreen(`
    <h2>暫停</h2>
    <div class="col"><button class="big" id="resume">繼續</button><button class="ghost" id="retry">重來</button><button class="ghost" id="lv">選關</button><button class="ghost" id="music">${musicOn ? '♪ 音樂：開' : '♪ 音樂：關'}</button></div>`, 'pause-screen');
  b.querySelector('#resume').onclick = onResume;
  b.querySelector('#retry').onclick = onRetry;
  b.querySelector('#lv').onclick = onLevels;
  b.querySelector('#music').onclick = e => { e.target.textContent = onMusic() ? '♪ 音樂：開' : '♪ 音樂：關'; };
}
