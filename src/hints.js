// ============================================================
//  hints.js — 情境提示：看「現在的狀態」決定下一步該去哪一格（畫面用箭頭 + 一句話指出來）。
//  每關只教「這關的新東西」，玩家做到一次就不再出現；火災提示在火災關一直有效。
//  純邏輯（Node 可測）：hint(state, touch) → { tile, text } | null
// ============================================================
import { RECIPES } from './config.js';

export function hint(s, touch = false) {
  const K = touch ? { grab: '點它', work: '點它' } : { grab: 'Space', work: '按住 E' };
  const c = s.chef, h = c.held, id = s.level.id;
  const find = f => s.tiles.find(f);
  const at = (tile, text) => tile ? { tile, text } : null;

  // 火災：任何火災關都提示
  const fire = find(t => t.fire);
  if (fire) {
    if (h?.kind === 'ext') return at(fire, touch ? '點火滅掉它' : `對著火 ${K.work}`);
    const ext = find(t => t.item?.kind === 'ext');
    if (ext) return at(ext, h ? '先放下手上的東西，拿滅火器！' : `拿滅火器！（${K.grab}）`);
    return null;
  }
  // 盤子做好了 → 出餐（各教學關共用）
  const complete = h?.kind === 'plate' && h.parts.length && s.orders.some(o => { const P = RECIPES[o.recipe].parts; return P.length === h.parts.length && P.every(p => h.parts.includes(p)); });
  const tutorial = (id === 1 && s.stats.served < 2) || (id === 2 && s.stats.served < 1) || (id === 4 && s.stats.served < 1);
  if (tutorial && complete) return at(find(t => t.type === 'window'), `送到出餐窗口（${K.grab}）`);
  const board = find(t => t.type === 'board' && t.item?.kind === 'ing') || find(t => t.type === 'board' && !t.item);
  const onBoard = board?.item;
  const emptyBoard = find(t => t.type === 'board' && !t.item) || board;

  // 第 1 關：沙拉的每一步（出兩份就畢業）
  if (id === 1 && s.stats.served < 2) {
    if (h?.kind === 'plate') {
      if (h.parts.length && s.orders.some(o => RECIPES[o.recipe].parts.length === h.parts.length && RECIPES[o.recipe].parts.every(p => h.parts.includes(p)))) return at(find(t => t.type === 'window'), `送到出餐窗口（${K.grab}）`);
      if (onBoard?.state === 'chopped') return at(board, `把切好的裝到盤子上（${K.grab}）`);
      return null;
    }
    if (h?.kind === 'ing' && h.state === 'raw') return at(emptyBoard, `放上砧板（${K.grab}）`);
    if (!h && onBoard?.state === 'raw') return at(board, `${K.work} 切菜`);
    if (!h && onBoard?.state === 'chopped') return at(s.plateHome, `拿一個盤子（${K.grab}）`);
    if (!h && s.orders.length) return at(find(t => t.ing === 'lettuce'), `拿生菜（${K.grab}）`);
    return null;
  }
  // 第 2 關：湯（出第一碗就畢業）
  if (id === 2 && s.stats.served < 1) {
    const pot = find(t => t.pot && t.pot.state !== 'empty') || find(t => t.pot);
    const p = pot.pot;
    if (h?.kind === 'plate' && h.parts.some(k => k.startsWith('soup_'))) return at(find(t => t.type === 'window'), '送出去！');
    if (p.state === 'done') return h?.kind === 'plate' ? at(pot, `盛湯（${K.grab}）`) : !h ? at(s.plateHome, '湯好了！拿盤子來盛') : null;
    if (h?.kind === 'ing' && h.type === 'tomato' && h.state === 'chopped' && (p.state === 'empty' || p.state === 'filling')) return at(pot, `下鍋（${p.n}/3）`);
    if (h?.kind === 'ing' && h.state === 'raw') return at(emptyBoard, '先切');
    if (!h && onBoard?.state === 'raw') return at(board, `${K.work} 切`);
    if (!h && onBoard?.type === 'tomato' && onBoard.state === 'chopped' && p.state !== 'cooking') return at(board, `拿起切好的番茄（${K.grab}）`);
    if (p.state === 'cooking') return at(pot, '煮的時候可以去做別的事');
    if (!h && (p.state === 'empty' || p.state === 'filling')) return at(find(t => t.ing === 'tomato'), `番茄 ×3 下鍋才會煮（${p.n}/3）`);
    return null;
  }
  // 第 3 關：洗碗（洗好第一個就畢業）
  if (id === 3 && s.stats.washed < 1) {
    const sink = find(t => t.type === 'sink');
    if (h?.kind === 'dirty') return at(sink, `放進水槽（${K.grab}）`);
    if (!h && sink.n > 0) return at(sink, `${K.work} 洗盤子`);
    if (!h && s.dirtyTile?.n > 0 && s.plateHome.n === 0) return at(s.dirtyTile, '沒盤子了！髒盤在這裡');
    return null;
  }
  // 第 4 關：漢堡（出第一個就畢業）
  if (id === 4 && s.stats.served < 1) {
    const pan = find(t => t.pan);
    if (h?.kind === 'ing' && h.type === 'meat' && h.state === 'raw') return at(emptyBoard, '肉要先切成肉排');
    if (!h && onBoard?.type === 'meat' && onBoard.state === 'chopped') return at(board, `拿起肉排（${K.grab}）`);
    if (h?.kind === 'ing' && h.type === 'meat' && h.state === 'chopped') return at(pan, `放上煎台（${K.grab}）`);
    if (!h && onBoard?.type === 'meat' && onBoard.state === 'raw') return at(board, `${K.work} 切`);
    if (h?.kind === 'plate' && !h.parts.includes('bread')) return at(find(t => t.ing === 'bread'), '拿盤子點麵包箱 = 放上麵包');
    if (h?.kind === 'plate' && !h.parts.includes('patty') && pan.pan.item?.state === 'cooked') return at(pan, '夾肉排');
    if (!h && pan.pan.item?.state === 'cooked') return at(s.plateHome, '肉好了！拿盤子');
    if (!h && pan.pan.item?.state === 'chopped') return at(s.plateHome, '煎的時候先拿盤子準備麵包');
    if (!h && !pan.pan.item && !find(t => t.item?.type === 'meat')) return at(find(t => t.ing === 'meat'), '拿生肉');
    return null;
  }
  return null;
}
