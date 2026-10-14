// 截圖：標題（機器人示範）→ 第 N 關說明 → 機器人代打中 → 結算。
// node tools/cdp.mjs "http://127.0.0.1:8780/index.html?debug=1&bot=1&unlock" tools/shots.mjs
export async function run(api) {
  const lv = +(process.env.LV || 4);
  await api.sleep(3000);
  await api.shot('title');
  await api.eval(`(()=>{ try { __startLevel(${lv - 1}); return 'ok' } catch(e) { return String(e) } })()`);
  await api.sleep(1500);
  await api.shot('count');
  await api.sleep(+(process.env.WAIT || 20000));
  await api.shot('play');
  console.log('STATE', await api.eval(`JSON.stringify({mode:__mode(), score:__s.score, served:__s.stats.served, t:__s.t.toFixed(1)})`));
  await api.eval('__finish()');
  await api.sleep(3500);
  await api.shot('results');
}
