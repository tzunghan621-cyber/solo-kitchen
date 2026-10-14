// ============================================================
//  audio.js — 音效 + 背景音樂（WebAudio 即時合成，無音檔）。
//  音樂：輕快的廚房小調（貝斯 + 反拍和弦 + 沙鈴 + 偶爾的旋律），最後 30 秒加速、加一層緊張的節奏。
//  排程：AudioContext 時鐘 lookahead（setInterval 只負責往前排 0.2 秒）。
// ============================================================
let ctx = null, master, musicBus, sfxBus, noiseBuf, sizzle, sizzleGain;
let musicOn = true, playing = false, nextT = 0, step = 0, tempo = 1, rush = false;
try { musicOn = localStorage.getItem('solokitchen_music') !== 'off'; } catch {}

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.7;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(ctx.destination);
  musicBus = ctx.createGain(); musicBus.gain.value = musicOn ? 0.32 : 0; musicBus.connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // 煎台滋滋聲：一直播放的濾波噪音，音量依「正在煎的鍋數」調整
  sizzle = ctx.createBufferSource(); sizzle.buffer = noiseBuf; sizzle.loop = true;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3000;
  sizzleGain = ctx.createGain(); sizzleGain.gain.value = 0;
  sizzle.connect(hp).connect(sizzleGain).connect(sfxBus); sizzle.start();
  nextT = ctx.currentTime + 0.1;
  setInterval(schedule, 50);
}

const hz = m => 440 * Math.pow(2, (m - 69) / 12);
function tone(freq, t, dur, peak, type = 'triangle', bus = sfxBus, slideTo = 0, cutoff = 0) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let n = o; if (cutoff) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; o.connect(f); n = f; }
  n.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
const note = (m, t, dur, peak, type, bus, cutoff) => tone(hz(m), t, dur, peak, type, bus, 0, cutoff);
function noise(t, dur, peak, type = 'highpass', freq = 6000, bus = sfxBus, q = 1, sweepTo = 0) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(bus); src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
}

// ---- 音樂：F 大調，I–vi–ii–V，16 分音符格 ----
const PROG = [[53, 57, 60, 64], [50, 53, 57, 60], [55, 58, 62, 65], [48, 52, 55, 58]]; // F Dm Gm C7
const SCALE = [0, 2, 4, 7, 9]; // 五聲（以 F 為主音）
let melodyNext = 0;
function schedule() {
  if (!ctx || ctx.state !== 'running' || !playing) { if (ctx) nextT = Math.max(nextT, ctx.currentTime + 0.05); return; }
  const sixteenth = 60 / (112 * tempo) / 4;
  while (nextT < ctx.currentTime + 0.2) {
    const t = nextT, s16 = step % 16, bar = Math.floor(step / 16), ch = PROG[bar % 4];
    // 貝斯：1、3 拍根音，「and of 2」五度
    if (s16 === 0 || s16 === 8) note(ch[0] - 12, t, sixteenth * 3, 0.22, 'triangle', musicBus, 900);
    if (s16 === 6 || s16 === 14) note(ch[0] - 5, t, sixteenth * 1.5, 0.14, 'triangle', musicBus, 900);
    // 反拍和弦（輕快的 skank）
    if (s16 % 4 === 2) for (const m of ch.slice(1)) note(m + 12, t, sixteenth * 1.2, 0.035, 'square', musicBus, 2400);
    // 沙鈴 / 鼓
    noise(t, 0.03, s16 % 2 ? 0.02 : 0.045, 'highpass', 8000, musicBus);
    if (s16 === 0 || s16 === 8) tone(120, t, 0.12, 0.25, 'sine', musicBus, 50);
    if (s16 === 4 || s16 === 12) noise(t, 0.08, 0.08, 'bandpass', 1800, musicBus, 0.8);
    if (rush && s16 % 2 === 0) noise(t, 0.02, 0.05, 'highpass', 9000, musicBus); // 最後衝刺：密集的沙鈴
    // 旋律：偶爾一小句
    if (step >= melodyNext && s16 % 2 === 0 && Math.random() < 0.5) {
      const m = 65 + 12 + SCALE[Math.floor(Math.random() * 5)] + (Math.random() < 0.2 ? -12 : 0);
      note(m, t, sixteenth * 2.5, 0.06, 'triangle', musicBus, 3000);
      if (Math.random() < 0.15) melodyNext = step + 16;
    }
    nextT += sixteenth; step++;
  }
}
export function setMusic(on, { rushMode = false } = {}) {
  playing = on; rush = rushMode; tempo = rushMode ? 1.18 : 1;
  if (on && ctx) { nextT = Math.max(nextT, ctx.currentTime + 0.05); }
}

// ---- 音效 ----
export function sfx(name, arg = 0) {
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime;
  switch (name) {
    case 'chop': noise(t, 0.05, 0.3, 'bandpass', 2500, sfxBus, 2); tone(220, t, 0.06, 0.25, 'sine', sfxBus, 110); break;
    case 'chopped': note(76, t, 0.08, 0.12, 'square', sfxBus, 3000); note(83, t + 0.06, 0.12, 0.12, 'square', sfxBus, 3000); break;
    case 'pickup': tone(520, t, 0.08, 0.15, 'triangle', sfxBus, 820); break;
    case 'place': tone(300, t, 0.08, 0.2, 'triangle', sfxBus, 180); noise(t, 0.03, 0.08, 'lowpass', 900); break;
    case 'plateAdd': tone(1600, t, 0.15, 0.08, 'sine'); tone(2400, t + 0.02, 0.12, 0.05, 'sine'); tone(500, t, 0.06, 0.12, 'triangle', sfxBus, 700); break;
    case 'potAdd': tone(500, t, 0.15, 0.25, 'sine', sfxBus, 140); noise(t + 0.03, 0.12, 0.1, 'lowpass', 1200); break;
    case 'panAdd': noise(t, 0.4, 0.2, 'highpass', 4000); break;
    case 'pour': noise(t, 0.35, 0.15, 'bandpass', 900, sfxBus, 1, 400); break;
    case 'serve': {
      tone(1568, t, 1.2, 0.18, 'sine'); tone(2352, t, 0.8, 0.06, 'sine'); // 叮！
      const k = Math.min(4, arg);
      [72, 76, 79, 84, 88].slice(0, k + 1).forEach((m, i) => note(m, t + 0.08 + i * 0.06, 0.25, 0.1, 'triangle'));
      break;
    }
    case 'reject': case 'blocked': note(45, t, 0.12, 0.15, 'square', sfxBus, 600); break;
    case 'order': note(84, t, 0.3, 0.08, 'sine'); note(79, t + 0.15, 0.4, 0.08, 'sine'); break;
    case 'expire': note(62, t, 0.25, 0.14, 'sawtooth', sfxBus, 900); note(57, t + 0.18, 0.4, 0.14, 'sawtooth', sfxBus, 800); break;
    case 'cooked': [79, 84, 91].forEach((m, i) => note(m, t + i * 0.07, 0.2, 0.08, 'triangle')); break;
    case 'warn': note(88, t, 0.07, 0.07, 'square', sfxBus, 4000); break;
    case 'burnt': noise(t, 0.6, 0.2, 'lowpass', 1500, sfxBus, 1, 300); note(50, t, 0.4, 0.12, 'sawtooth', sfxBus, 500); break;
    case 'fire': noise(t, 0.8, 0.3, 'bandpass', 600, sfxBus, 0.7, 2500); break;
    case 'alarm': note(86, t, 0.12, 0.08, 'square', sfxBus, 3500); note(81, t + 0.15, 0.12, 0.08, 'square', sfxBus, 3500); break;
    case 'spray': noise(t, 0.12, 0.08, 'highpass', 3000); break;
    case 'extinguish': noise(t, 0.6, 0.25, 'highpass', 2000, sfxBus, 1, 6000); break;
    case 'scrub': noise(t, 0.12, 0.08, 'bandpass', 1500, sfxBus, 2, 3000); break;
    case 'washed': tone(1800, t, 0.15, 0.08, 'sine'); tone(2700, t + 0.05, 0.15, 0.06, 'sine'); break;
    case 'sinkIn': noise(t, 0.25, 0.15, 'bandpass', 800, sfxBus, 1); break;
    case 'trash': case 'dump': noise(t, 0.25, 0.2, 'lowpass', 600); tone(150, t, 0.15, 0.2, 'sine', sfxBus, 60); break;
    case 'dash': noise(t, 0.18, 0.15, 'bandpass', 800, sfxBus, 1, 3000); break;
    case 'plateBack': tone(1300, t, 0.1, 0.05, 'sine'); break;
    case 'count': note(arg ? 84 : 72, t, arg ? 0.5 : 0.15, 0.15, 'square', sfxBus, 3000); break;
    case 'star': note(72 + arg * 4, t, 0.5, 0.15, 'triangle'); note(79 + arg * 4, t + 0.05, 0.5, 0.1, 'triangle'); break;
    case 'end': [84, 79, 76, 72].forEach((m, i) => note(m, t + i * 0.1, 0.3, 0.12, 'triangle')); tone(1568, t + 0.45, 1.2, 0.15, 'sine'); break;
    case 'click': tone(900, t, 0.04, 0.08, 'square', sfxBus, 0, 3000); break;
  }
}
export function setSizzle(n) { if (sizzleGain) sizzleGain.gain.setTargetAtTime(Math.min(2, n) * 0.05, ctx.currentTime, 0.1); }
export function toggleMusic() {
  musicOn = !musicOn;
  try { localStorage.setItem('solokitchen_music', musicOn ? 'on' : 'off'); } catch {}
  if (musicBus) musicBus.gain.setTargetAtTime(musicOn ? 0.32 : 0, ctx.currentTime, 0.1);
  return musicOn;
}
export const isMusicOn = () => musicOn;
