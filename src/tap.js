// ============================================================
//  tap.js — 點擊操作：點一格 → 廚師自己走過去、面向它、做「那一格最自然的事」。
//    點地板          → 走過去
//    點有生菜的砧板  → 切到好（空手時）       點有髒盤的水槽 → 洗到完
//    拿著滅火器點火  → 滅到熄                 其他           → 拿 / 放一次
//    把生食材放上砧板、把髒盤放進水槽之後，會接著自動切 / 洗。
//  走路用機器人同一套尋路（bot.js），輸出的也是同一種 input → 跟鍵盤/搖桿完全等價，不是作弊。
//  切 / 洗期間廚師還是被綁在那裡（主動工作的代價不變）；點別的地方或動搖桿/按鍵就取消。
//  純邏輯（Node 可測）。
// ============================================================
import { INGREDIENTS } from './config.js';
import { createBot, botInput } from './bot.js';

/** 點這格「該做什麼」。 */
export function tapGoal(s, tile) {
  if (tile.type === 'floor') return { tile, op: 'move' };
  const h = s.chef.held;
  if (h?.kind === 'ext' && tile.fire) return { tile, op: 'work', done: () => !tile.fire };
  if (!h && tile.type === 'board' && tile.item?.kind === 'ing' && tile.item.state === 'raw' && INGREDIENTS[tile.item.type].chop > 0)
    return { tile, op: 'work', done: () => tile.item?.state !== 'raw' || !!s.chef.held };
  if (!h && tile.type === 'sink' && tile.n > 0) return { tile, op: 'work', done: () => tile.n === 0 || !!s.chef.held };
  return { tile, op: 'interact', chain: tile.type === 'board' || tile.type === 'sink' };
}

export function createTap() { return { bot: createBot({ dash: false }), queued: null, chainTile: null, tile: null }; }

export function tapTo(ctl, s, tile) {
  ctl.bot.goal = null; ctl.bot.path = null;
  ctl.queued = tapGoal(s, tile); ctl.chainTile = null; ctl.tile = tile;
}
export function cancelTap(ctl) { ctl.bot.goal = null; ctl.queued = null; ctl.chainTile = null; ctl.tile = null; }
export const tapActive = ctl => !!(ctl.bot.goal || ctl.queued || ctl.chainTile);

/** 每個模擬步呼叫；沒有點擊任務時回傳 null。 */
export function tapInput(ctl, s, dt) {
  if (!tapActive(ctl)) return null;
  const decide = st => {
    if (ctl.queued) { const g = ctl.queued; ctl.queued = null; if (g.chain) ctl.chainTile = g.tile; return g; }
    if (ctl.chainTile) { const t = ctl.chainTile; ctl.chainTile = null; const g = tapGoal(st, t); return g.op === 'work' ? g : null; }
    return null;
  };
  const input = botInput(ctl.bot, s, dt, decide);
  if (!tapActive(ctl)) ctl.tile = null;
  return input;
}
