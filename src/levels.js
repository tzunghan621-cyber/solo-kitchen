// ============================================================
//  levels.js — 關卡：地圖 + 菜單 + 出單節奏 + 星等門檻。
//  每關只「新教一件事」：沙拉（切+裝盤）→ 湯（被動烹煮、燒焦）→ 洗碗（盤子有限）
//  → 漢堡（煎台+組裝）→ 火災（滅火）→ 分隔廚房（動線規劃，全菜單）。
//
//  地圖字元（x 往右、z 往下；廚師只能走 '.'）：
//    .  地板        #  檯面（可放東西）   E  檯面 + 滅火器
//    T 番茄箱  L 生菜箱  O 洋蔥箱  M 蘑菇箱  B 麵包箱  F 生肉箱
//    C  砧板        S  爐子（湯鍋）       G  煎台
//    P  盤子堆（無水槽關卡：盤子乾淨地回到這裡）
//    R  洗好的盤子架（有水槽關卡：盤子從這裡開始、洗好放這裡）
//    K  水槽        D  髒盤回收口         W  出餐窗口     X  垃圾桶
//
//  stars：1~3 星門檻，由 tools/balance.mjs 用廚師機器人實測後訂（見 docs/DESIGN.md）。
// ============================================================

export const LEVELS = [
  {
    id: 1, name: '沙拉入門', teach: '拿生菜 → 放上砧板按住切 → 拿盤子裝 → 送到出餐窗口',
    map: [
      '##LT###W##',
      'C........#',
      '#...##...X',
      'C........#',
      '###P######',
    ],
    spawn: [5, 3],
    menu: { salad: 3, salad2: 2 }, firstOrders: ['salad', 'salad'],
    duration: 150, orderEvery: 16, maxOrders: 3, plates: 4,
    stars: [250, 460, 640],
  },
  {
    id: 2, name: '番茄湯', teach: '3 份切好的番茄下鍋會自己煮。煮好要快點盛起來，放太久會燒焦！',
    map: [
      '##T#S#S#W#',
      'C........#',
      '#...##...X',
      'C........#',
      '###P#L####',
    ],
    spawn: [5, 3],
    menu: { soup_t: 3, salad2: 2 }, firstOrders: ['soup_t'],
    duration: 150, orderEvery: 18, maxOrders: 3, plates: 4,
    stars: [140, 260, 360],
  },
  {
    id: 3, name: '洗碗時間', teach: '盤子只有 3 個。出餐後髒盤會回到回收口，拿去水槽按住洗。',
    map: [
      '##T#S#S##W#',
      'C.........D',
      '#...##....#',
      'C.........#',
      '##L#O##KR##',
    ],
    spawn: [5, 3],
    menu: { soup_t: 2, soup_o: 2, salad2: 2 },
    duration: 180, orderEvery: 22, maxOrders: 4, plates: 3, sink: true,
    stars: [130, 250, 340],
  },
  {
    id: 4, name: '漢堡店', teach: '生肉切成肉排 → 放上煎台 → 煎好夾到有麵包的盤子上。',
    map: [
      '##B#G#G##W#',
      'C.........#',
      '#...##.##.X',
      'C.........#',
      '##F#L#P#T##',
    ],
    spawn: [5, 3],
    menu: { burger: 2, burger_l: 3, burger_lt: 2 }, firstOrders: ['burger'],
    duration: 180, orderEvery: 18, maxOrders: 4, plates: 4,
    stars: [240, 440, 610],
  },
  {
    id: 5, name: '失火了！', teach: '燒焦的鍋子放著會起火，火會蔓延。拿滅火器對著火按住！',
    map: [
      '#S#S#G#B##W##',
      'C...........D',
      '#...##E##...#',
      'C...........#',
      '##T#O#F#L#KR#',
    ],
    spawn: [6, 3],
    menu: { soup_t: 2, soup_o: 2, burger_l: 2, salad2: 1 },
    duration: 180, orderEvery: 24, maxOrders: 4, plates: 4, sink: true, fire: true,
    stars: [120, 230, 320],
  },
  {
    id: 6, name: '分隔廚房', teach: '中間有一道長檯面隔開。想好動線：哪些事在左邊做、哪些在右邊做。',
    map: [
      '##T#S#S##G#B###W#',
      'C.......#.......D',
      '#.......#.......#',
      'C...............#',
      '#.......#.......X',
      '##L#O#M##E#F#KR##',
    ],
    spawn: [8, 3],
    menu: { soup_t: 1, soup_o: 1, soup_m: 1, burger_lt: 2, burger_l: 1, salad2: 1 },
    duration: 210, orderEvery: 24, maxOrders: 5, plates: 4, sink: true, fire: true,
    stars: [120, 220, 310],
  },
];
