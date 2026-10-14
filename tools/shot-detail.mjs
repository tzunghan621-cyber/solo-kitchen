// 近看：第 5 關機器人代打 25 秒後，強制讓一個鍋子燒焦起火，截圖看物品/特效/浮標。
// WIN=1920,1080 node tools/cdp.mjs "http://127.0.0.1:8780/index.html?debug=1&bot=1&unlock" tools/shot-detail.mjs
export async function run(api) {
  await api.sleep(1500);
  await api.eval(`__startLevel(${(+process.env.LV || 5) - 1})`);
  await api.sleep(4000 + (+process.env.WAIT || 22000));
  await api.shot('detail-play');
  await api.eval(`(()=>{ const t = __s.tiles.find(t => t.pot); Object.assign(t.pot, { kind: 'tomato', n: 3, state: 'burnt', t: 3.9 }); })()`);
  await api.sleep(1800);
  await api.shot('detail-fire');
}
