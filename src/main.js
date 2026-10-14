// ============================================================
//  main.js — 進入點：畫面流程（標題 → 選關 → 說明 → 倒數 → 遊戲 → 結算）+ 主迴圈。
//  模擬用固定步長 1/60（累加器），畫面每幀同步一次。標題畫面背景是機器人在玩第 4 關。
//  網址參數：?debug=1 開放 window.__s 等；?bot=1 遊戲中由機器人代打；?level=n 直接進第 n 關說明；?unlock 全關解鎖。
// ============================================================
import * as THREE from 'three';
import { renderer, scene, camera, adaptQuality, IS_TOUCH } from './three-setup.js';
import { createGame, step } from './sim.js';
import { createBot, botInput } from './bot.js';
import { buildView, updateView, viewEvent, toScreen, pickTile, setTapTile } from './view.js';
import { createTap, tapTo, cancelTap, tapInput, tapActive } from './tap.js';
import { readInput, onPause, setInputEnabled, onTap } from './input.js';
import { initAudio, sfx, setMusic, setSizzle, toggleMusic, isMusicOn } from './audio.js';
import * as HUD from './hud.js';
import { LEVELS } from './levels.js';
import { RECIPES, TIME } from './config.js';
import { H } from './models.js';
import { hint } from './hints.js';

const params = new URLSearchParams(location.search);
const DEBUG = params.has('debug'), BOTPLAY = params.has('bot');
const DT = 1 / 60;
document.body.classList.toggle('touch', IS_TOUCH);

let mode = 'title';           // title | menu | count | play | paused | results
let S = null, levelIdx = 0, bot = null, tap = createTap(), acc = 0, countT = 0, rushShown = false, warnT = 0, alarmT = 0, sprayT = 0;

function load(i, demo = false) {
  levelIdx = i;
  S = createGame(i, demo ? (Math.random() * 1e6) | 0 : (Date.now() & 0xffff));
  bot = demo || BOTPLAY ? createBot() : null;
  cancelTap(tap);
  buildView(S);
  HUD.clearOrders(); HUD.resetStatus();
  rushShown = false; acc = 0;
  if (DEBUG) Object.assign(window, { __s: S, __bot: bot });
}

// ---------------- 畫面流程 ----------------
function toTitle() {
  mode = 'title'; setInputEnabled(false); document.body.classList.add('menu');
  load(3, true);
  HUD.showTitle({ onStart: () => { initAudio(); sfx('click'); toLevels(); }, onMusic: () => { initAudio(); return toggleMusic(); }, musicOn: isMusicOn() });
  setMusic(true);
}
function toLevels() {
  mode = 'menu'; setInputEnabled(false); document.body.classList.add('menu');
  if (!S || !bot) load(3, true);
  HUD.showLevels({ onPick: i => { sfx('click'); toIntro(i); }, onBack: () => { sfx('click'); toTitle(); } });
}
function toIntro(i) {
  mode = 'menu'; setInputEnabled(false); document.body.classList.add('menu');
  load(i, false); bot = null;
  HUD.showIntro(i, { onGo: () => { initAudio(); sfx('click'); startCount(); }, onBack: () => { sfx('click'); toLevels(); }, touch: IS_TOUCH });
  setMusic(false);
}
function startCount() {
  HUD.hideScreen(); document.body.classList.remove('menu');
  load(levelIdx, false);
  mode = 'count'; countT = 3; setInputEnabled(true);
  HUD.banner('3', 'count', 900); sfx('count', 0);
}
function pause() {
  if (mode !== 'play') return;
  mode = 'paused'; setInputEnabled(false); setMusic(false); setSizzle(0);
  HUD.showPause({
    onResume: resume, onRetry: () => { sfx('click'); startCount(); }, onLevels: () => { sfx('click'); toLevels(); },
    onMusic: () => toggleMusic(), musicOn: isMusicOn(),
  });
}
function resume() { HUD.hideScreen(); mode = 'play'; setInputEnabled(true); setMusic(true, { rushMode: rushShown }); }
onTap(p => {
  if (mode !== 'play' || bot) return;
  if (!p) { cancelTap(tap); return; } // 開始拖曳搖桿
  const t = pickTile(p.x, p.y);
  if (t) { tapTo(tap, S, t); sfx('click'); }
});
onPause(() => { if (mode === 'play') pause(); else if (mode === 'paused') resume(); });
document.getElementById('btn-pause').onclick = () => { sfx('click'); pause(); };

function finish() {
  mode = 'results'; setInputEnabled(false); setMusic(false); setSizzle(0);
  sfx('end'); HUD.banner('收工！', 'big', 1300);
  const isRecord = HUD.record(levelIdx, S.score);
  const s = S;
  setTimeout(() => {
    if (mode !== 'results') return;
    document.body.classList.add('menu');
    const hasNext = levelIdx < LEVELS.length - 1;
    HUD.showResults(s, isRecord, {
      onRetry: () => { sfx('click'); startCount(); }, onLevels: () => { sfx('click'); toLevels(); },
      onNext: () => { sfx('click'); toIntro(levelIdx + 1); }, hasNext, nextUnlocked: hasNext && HUD.unlocked(levelIdx + 1),
    }, sfx);
  }, 1400);
}

// ---------------- 事件：音效 / 特效 / 飄字 ----------------
function handleEvents() {
  const quiet = mode === 'title' || mode === 'menu'; // 示範關不出聲
  for (const e of S.events) {
    viewEvent(e);
    if (quiet) continue;
    switch (e.type) {
      case 'serve': {
        sfx('serve', e.streak);
        const p = toScreen(e.x + 0.5, H + 0.6, e.z + 0.5);
        HUD.popup(p.x, p.y, `+${e.value}${e.tip ? `<small>小費 +${e.tip}${e.streak > 1 ? ` (×${e.streak})` : ''}</small>` : ''}`, 'good');
        HUD.markOrder(e.orderId, 'served');
        break;
      }
      case 'expire': sfx('expire'); HUD.markOrder(e.orderId, 'expired'); { const p = toScreen(S.chef.x, 1.4, S.chef.z); HUD.popup(p.x, p.y - 30, `${RECIPES[e.recipe].icon} 客人走了 −10`, 'bad'); } break;
      case 'reject': sfx('reject'); { const p = toScreen(e.x + 0.5, H + 0.6, e.z + 0.5); HUD.popup(p.x, p.y, '沒人點這個', 'bad'); } break;
      case 'fire': sfx('fire'); HUD.banner('🔥 失火了！', 'fire', 1500); break;
      case 'burnt': sfx('burnt'); break;
      case 'blocked': if (e.why === 'fire') sfx('blocked'); break;
      default: sfx(e.type);
    }
  }
  S.events.length = 0;
}

// 持續的聲音：煎台滋滋、快焦的警告嗶聲、火災警報
function ambient(dt) {
  if (mode !== 'play') return;
  let pans = 0, danger = false, fire = false;
  for (const t of S.tiles) {
    if (t.pan?.item && t.pan.item.state !== 'burnt') pans++;
    if (t.pot?.state === 'done' && t.pot.t - TIME.potCook > TIME.potBurn * 0.35) danger = true;
    if (t.pan?.item?.state === 'cooked' && t.pan.t - TIME.panCook > TIME.panBurn * 0.35) danger = true;
    if (t.fire) fire = true;
  }
  setSizzle(pans);
  warnT -= dt; alarmT -= dt; sprayT -= dt;
  if (danger && warnT <= 0) { sfx('warn'); warnT = 0.45; }
  if (fire && alarmT <= 0) { sfx('alarm'); alarmT = 1.4; }
  if (S.chef.working && S.chef.held?.kind === 'ext' && sprayT <= 0) { sfx('spray'); sprayT = 0.1; }
}

// ---------------- 主迴圈 ----------------
const timer = new THREE.Timer();
let fpsAcc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  timer.update(now);
  const dt = Math.min(0.1, timer.getDelta());
  if (S) {
    if (mode === 'count') {
      const before = Math.ceil(countT);
      countT -= dt;
      const after = Math.ceil(countT);
      if (after !== before) { if (after > 0) { HUD.banner(String(after), 'count', 900); sfx('count', 0); } else { HUD.banner('開工！', 'go', 900); sfx('count', 1); mode = 'play'; setMusic(true); } }
    }
    const running = mode === 'play' || mode === 'title' || (mode === 'menu' && bot);
    if (running) {
      acc += dt;
      let first = true;
      const human = mode === 'play' && !bot ? readInput() : null;
      // 玩家自己動（鍵盤/搖桿/按鈕）→ 取消點擊任務
      if (human && (Math.hypot(human.mx, human.mz) > 0.15 || human.interact || human.work || human.dash)) cancelTap(tap);
      while (acc >= DT) {
        acc -= DT;
        const auto = human && tapActive(tap) ? tapInput(tap, S, DT) : null;
        const input = bot ? botInput(bot, S, DT) : auto || (first ? human : { ...human, interact: false, dash: false });
        step(S, input, DT);
        first = false;
        if (S.over) break;
      }
      if (S.over && (mode === 'title' || mode === 'menu')) load(3, true); // 示範：結束就重開
    }
    if (mode === 'play') {
      HUD.updateOrders(S); HUD.updateStatus(S);
      const left = S.level.duration - S.t;
      if (!rushShown && left <= 30) { rushShown = true; HUD.banner('最後 30 秒！', 'rush', 1400); setMusic(true, { rushMode: true }); }
      if (S.over) finish();
    } else if (mode === 'count' || mode === 'paused' || mode === 'results') HUD.updateStatus(S);
    handleEvents();
    ambient(dt);
    setTapTile(mode === 'play' && tapActive(tap) ? tap.tile : null);
    updateView(dt, now / 1000, mode === 'play' && !bot ? hint(S, IS_TOUCH) : null);
  }
  const t0 = performance.now();
  renderer.render(scene, camera);
  adaptQuality(dt * 1000);
  fpsAcc = performance.now() - t0;
}

// 切到背景自動暫停
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') pause(); });

if (DEBUG) Object.assign(window, { __renderer: renderer, __scene: scene, __camera: camera, __startLevel: i => { toIntro(i); startCount(); }, __mode: () => mode, __finish: () => { S.t = S.level.duration - 0.01; }, __tileScreen: (ch) => { const t = S.tiles.find(t => t.ch === ch); return toScreen(t.x + 0.5, t.type === 'crate' ? H + 0.2 : H, t.z + 0.5); } });
const lv = +params.get('level');
if (lv >= 1 && lv <= LEVELS.length) toIntro(lv - 1); else toTitle();
requestAnimationFrame(frame);
