// ============================================================
//  verify.mjs — 瀏覽器端到端：真的用鍵盤 / 觸控操作（不是直接呼叫函式），確認輸入 → 模擬 → 畫面整條通。
//  node tools/cdp.mjs "http://127.0.0.1:8780/index.html?debug=1&unlock" tools/verify.mjs
//  觸控測試另外跑（模擬手機）：TOUCH=1 node tools/cdp.mjs "...&unlock" tools/verify.mjs
// ============================================================
let pass = 0, fail = 0;
const results = [];
function check(name, cond, info = '') { (cond ? pass++ : fail++); results.push(`${cond ? '✓' : '✗'} ${name}${info ? '  ' + info : ''}`); }

export async function run(api) {
  const ev = async (js) => { const r = await api.eval(`(()=>{ try { return JSON.stringify((()=>{ ${js} })()) } catch(e) { return JSON.stringify({__error: String(e)}) } })()`); return r ? JSON.parse(r) : r; };
  const VK = { KeyW: 87, KeyA: 65, KeyS: 83, KeyD: 68, Space: 32, KeyE: 69, Escape: 27, ShiftLeft: 16 };
  const KEY = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', Space: ' ', KeyE: 'e', Escape: 'Escape', ShiftLeft: 'Shift' };
  const down = c => api.key('keyDown', KEY[c], c, VK[c]), up = c => api.key('keyUp', KEY[c], c, VK[c]);
  const tap = async c => { await down(c); await api.sleep(60); await up(c); await api.sleep(150); };
  // 把廚師放到某格旁邊並面向它（只改位置；之後的動作都用真的按鍵）
  const faceTile = (ch) => ev(`const s = __s, t = s.tiles.find(t => t.ch === '${ch}');
    for (const [dx,dz] of [[0,1],[0,-1],[1,0],[-1,0]]) { const f = s.tiles.find(q => q.x === t.x+dx && q.z === t.z+dz); if (f && f.type === 'floor') { s.chef.x = f.x+0.5; s.chef.z = f.z+0.5; s.chef.fx = -dx; s.chef.fz = -dz; return [t.x,t.z]; } } return null;`);

  await api.sleep(1500);
  // ---- 開始第 1 關 ----
  await ev(`__startLevel(0); return 1`);
  await api.sleep(4200); // 倒數 3 秒
  check('倒數結束進入遊戲', (await ev('return __mode()')) === 'play');

  // ---- 鍵盤移動 ----
  const p0 = await ev('return [__s.chef.x, __s.chef.z]');
  await down('KeyA'); await api.sleep(400); await up('KeyA');
  const p1 = await ev('return [__s.chef.x, __s.chef.z]');
  check('A 鍵往左走', p1[0] < p0[0] - 0.5, `x ${p0[0].toFixed(2)} → ${p1[0].toFixed(2)}`);
  await down('KeyW'); await api.sleep(250); await up('KeyW');
  const p2 = await ev('return [__s.chef.x, __s.chef.z]');
  check('W 鍵往上（畫面上方 = −z）', p2[1] < p1[1] - 0.3);

  // ---- 完整做一份沙拉：全部用按鍵 ----
  await faceTile('L'); await api.sleep(50); await tap('Space');
  check('Space 從生菜箱拿生菜', (await ev('return __s.chef.held?.type')) === 'lettuce');
  await faceTile('C'); await api.sleep(50); await tap('Space');
  check('Space 放上砧板', (await ev(`return __s.tiles.find(t => t.ch === 'C' && t.item)?.item.type`)) === 'lettuce');
  await down('KeyE'); await api.sleep(1400); await up('KeyE');
  check('按住 E 切好', (await ev(`return __s.tiles.find(t => t.ch === 'C' && t.item)?.item.state`)) === 'chopped');
  check('畫面上的切菜進度條有出現過（DOM 浮標池）', (await ev(`return document.querySelectorAll('#overlays .ov').length`)) > 0);
  await faceTile('P'); await api.sleep(50); await tap('Space');
  await faceTile('C'); await api.sleep(50); await tap('Space');
  check('拿盤子去裝', JSON.stringify(await ev('return __s.chef.held?.parts')) === '["lettuce_c"]');
  await ev(`__s.orders.length = 0; __s.orders.push({ id: 999, recipe: 'salad', patience: 50, left: 50, born: 0 }); __s.nextOrderAt = 1e9; return 1`);
  await api.sleep(200);
  const sc0 = await ev('return __s.score');
  await faceTile('W'); await api.sleep(50); await tap('Space');
  await api.sleep(200);
  const sc1 = await ev('return __s.score');
  check('出餐得分', sc1 > sc0, `${sc0} → ${sc1}`);
  check('出餐飄字出現', (await ev(`return document.querySelectorAll('#popups .pop.good').length`)) > 0);
  check('3D：廚房合併成 1 個大幾何 + 廚師/物品', (await ev(`let n = 0, big = 0; __scene.traverse(o => { if (o.isMesh && o.visible) { n++; if (o.geometry.attributes.position.count > 5000) big++; } }); return [n, big]`)).join() .split(',').every((v, i) => i ? +v === 1 : +v > 8));

  // ---- 衝刺 ----
  await ev(`__s.chef.x = 5.5; __s.chef.z = 3.5; return 1`);
  await down('KeyD'); await api.sleep(30); await tap('ShiftLeft'); await api.sleep(150); await up('KeyD');
  check('Shift 衝刺有觸發', (await ev('return __s.chef.dashCd')) > 0 || (await ev('return __s.chef.x')) > 6.5);

  // ---- 暫停 ----
  await tap('Escape');
  check('Esc 暫停', (await ev('return __mode()')) === 'paused');
  const t0 = await ev('return __s.t'); await api.sleep(600);
  check('暫停時時間不走', (await ev('return __s.t')) === t0);
  await ev(`document.getElementById('resume').click(); return 1`);
  await api.sleep(300);
  check('繼續', (await ev('return __mode()')) === 'play');

  // ---- 觸控：搖桿 + 按鈕（CDP 觸控事件） ----
  await ev(`__s.chef.x = 3.5; __s.chef.z = 3.5; return 1`);
  const vw = await ev('return [innerWidth, innerHeight]');
  const q0 = await ev('return [__s.chef.x, __s.chef.z]');
  const sx = vw[0] * 0.25, sy = vw[1] * 0.6;
  await api.cdpTouch('touchStart', [{ x: sx, y: sy, id: 1 }]);
  for (let i = 1; i <= 6; i++) { await api.cdpTouch('touchMove', [{ x: sx + i * 12, y: sy, id: 1 }]); await api.sleep(40); }
  await api.sleep(400);
  await api.cdpTouch('touchEnd', []);
  const q1 = await ev('return [__s.chef.x, __s.chef.z]');
  check('觸控搖桿往右拖 → 往右走', q1[0] > q0[0] + 0.4, `x ${q0[0].toFixed(2)} → ${q1[0].toFixed(2)}`);
  await faceTile('T');
  const b = await ev(`document.body.classList.add('touch'); const r = document.getElementById('btn-grab').getBoundingClientRect(); return [r.x + r.width/2, r.y + r.height/2]`);
  await api.sleep(100);
  await api.cdpTouch('touchStart', [{ x: b[0], y: b[1], id: 2 }]); await api.sleep(80); await api.cdpTouch('touchEnd', []);
  await api.sleep(200);
  check('觸控「拿/放」按鈕拿番茄', (await ev('return __s.chef.held?.type')) === 'tomato');

  // ---- 點擊操作：真的點螢幕上的格子 ----
  await ev(`__s.chef.held = null; __s.chef.x = 4.5; __s.chef.z = 3.5; __s.tiles.filter(t => t.type === 'board').forEach(t => t.item = null); return 1`);
  const tapAt = async (ch, wait) => { const p = await ev(`return __tileScreen('${ch}')`); await api.cdpTouch('touchStart', [{ x: p.x, y: p.y, id: 3 }]); await api.sleep(60); await api.cdpTouch('touchEnd', []); await api.sleep(wait); };
  await tapAt('L', 2200);
  check('點生菜箱 → 自己走過去拿', (await ev('return __s.chef.held?.type')) === 'lettuce');
  await tapAt('C', 3000);
  check('點砧板 → 放上去並自動切好', (await ev(`return __s.tiles.find(t => t.type === 'board' && t.item)?.item.state`)) === 'chopped');

  // ---- 結算 ----
  await ev('__finish(); return 1');
  await api.sleep(3200);
  check('時間到 → 結算畫面', (await ev(`return !!document.querySelector('.results-screen') || document.getElementById('screen').className`)) === true);
  check('結算有分數', (await ev(`return document.getElementById('res-n')?.textContent`)) !== '0');

  console.log(results.join('\n'));
  console.log(`\nVERIFY ${pass} 通過，${fail} 失敗`);
  if (fail) process.exitCode = 1;
}
