// 截圖：第 1 關開場的教學提示（真人模式，不用機器人）+ 第 5 關火災。
// WIN=1280,720 node tools/cdp.mjs "http://127.0.0.1:8780/index.html?debug=1&unlock" tools/shot-hint.mjs
export async function run(api) {
  await api.sleep(1500);
  await api.eval('__startLevel(0)');
  await api.sleep(6500);
  await api.shot('hint-l1');
  await api.eval('__startLevel(4)');
  await api.sleep(4500);
  await api.eval(`(()=>{ const t = __s.tiles.find(t => t.pot); Object.assign(t.pot, { kind: 'tomato', n: 3, state: 'burnt', t: 3.9 }); __s.chef.x = 6.5; __s.chef.z = 3.5; })()`);
  await api.sleep(1500);
  await api.shot('hint-fire');
}
