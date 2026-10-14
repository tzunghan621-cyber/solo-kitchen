// trace.mjs — 逐步印出機器人在某關的決策與狀態（除錯/調平衡用）。
// node tools/trace.mjs <關卡1~6> [從第幾秒] [到第幾秒]　環境變數：SEED、EVERY（覆寫出單間隔）
import { createGame, step } from '../src/sim.js';
import { createBot, botInput } from '../src/bot.js';
import { LEVELS } from '../src/levels.js';
const li = +process.argv[2] - 1, from = +(process.argv[3] || 0), to = +(process.argv[4] || 999);
if (process.env.EVERY) LEVELS[li].orderEvery = +process.env.EVERY;
const s = createGame(li, +(process.env.SEED || 1)), bot = createBot();
let last = '';
while (!s.over) {
  const inp = botInput(bot, s, 1/60); step(s, inp, 1/60);
  const g = bot.goal ? `${bot.goal.op}@${bot.goal.tile.ch}(${bot.goal.tile.x},${bot.goal.tile.z})` : 'none';
  const h = s.chef.held;
  const k = g + ' held=' + (h ? h.kind + ':' + (h.type ? h.type + '/' + h.state : '') + (h.parts || '') : '-');
  const evs = s.events.map(e => e.type).filter(t => t !== 'chop' && t !== 'scrub' && t !== 'dash');
  if ((k !== last || evs.length) && s.t >= from && s.t <= to) {
    const pots = s.tiles.filter(t => t.pot).map(t => `${t.pot.kind||'-'}${t.pot.n}:${t.pot.state}`).join(' ');
    const pans = s.tiles.filter(t => t.pan).map(t => t.pan.item ? t.pan.item.state : '-').join(' ');
    const fires = s.tiles.filter(t => t.fire).map(t => t.ch + t.x + ',' + t.z).join(' ');
    console.log(s.t.toFixed(1), k, '| ord', s.orders.map(o => o.recipe).join(','), '| pots', pots, '| pans', pans, fires ? '| FIRE ' + fires : '', '| plates', s.plateHome.n, 'dirty', s.dirtyTile?.n, evs.join(','));
    last = k;
  }
  s.events.length = 0;
}
console.log('score', s.score, s.stats);
