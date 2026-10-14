// ============================================================
//  config.js — 所有數值：食材、料理、時間、計分。純資料，不碰 DOM / Three.js。
//  關卡（地圖、菜單、星等）在 levels.js。
// ============================================================

/** 食材：chop = 切所需秒數（0 = 不用切），soup = 能不能煮湯，grill = 切完要煎。 */
export const INGREDIENTS = {
  tomato:   { name: '番茄', icon: '🍅', chop: 1.0, soup: true },
  lettuce:  { name: '生菜', icon: '🥬', chop: 1.0 },
  onion:    { name: '洋蔥', icon: '🧅', chop: 1.2, soup: true },
  mushroom: { name: '蘑菇', icon: '🍄', chop: 0.9, soup: true },
  bread:    { name: '麵包', icon: '🍞', chop: 0 },
  meat:     { name: '生肉', icon: '🥩', chop: 1.3, grill: true },
};

/**
 * 盤子上能放的「成品零件」（key）。食材狀態 → key 見 sim.js ingKey()：
 *   切好的番茄 tomato_c、切好的生菜 lettuce_c、麵包 bread、煎好的肉排 patty、
 *   湯 soup_tomato / soup_onion / soup_mushroom（一鍋 3 份同種食材煮成）。
 */
export const PART_ICON = {
  tomato_c: '🍅', lettuce_c: '🥬', bread: '🍞', patty: '🥩',
  soup_tomato: '🍅', soup_onion: '🧅', soup_mushroom: '🍄',
};

/** 料理：parts = 盤子上要剛好有的零件；value = 基本分；patience = 客人等幾秒。 */
export const RECIPES = {
  salad:     { name: '生菜沙拉', icon: '🥗', parts: ['lettuce_c'], value: 14, patience: 65 },
  salad2:    { name: '番茄沙拉', icon: '🥗', parts: ['lettuce_c', 'tomato_c'], value: 22, patience: 72 },
  soup_t:    { name: '番茄湯', icon: '🍲', parts: ['soup_tomato'], value: 28, patience: 98 },
  soup_o:    { name: '洋蔥湯', icon: '🍲', parts: ['soup_onion'], value: 28, patience: 98 },
  soup_m:    { name: '蘑菇湯', icon: '🍲', parts: ['soup_mushroom'], value: 28, patience: 98 },
  burger:    { name: '漢堡', icon: '🍔', parts: ['bread', 'patty'], value: 26, patience: 91 },
  burger_l:  { name: '生菜漢堡', icon: '🍔', parts: ['bread', 'patty', 'lettuce_c'], value: 36, patience: 104 },
  burger_lt: { name: '豪華漢堡', icon: '🍔', parts: ['bread', 'patty', 'lettuce_c', 'tomato_c'], value: 46, patience: 117 },
};

/** 時間（秒）。被動（鍋、煎台）會自己進行；主動（切、洗、滅火）要按住。 */
export const TIME = {
  potCook: 10,     // 3 份食材下鍋後煮多久
  potBurn: 13,     // 煮好後再放多久會燒焦
  panCook: 6,      // 肉排煎熟
  panBurn: 10,     // 煎熟後再放多久會焦
  ignite: 6,       // 燒焦後再放多久起火（只有開放「火災」的關卡）
  fireSpread: 7,   // 火多久蔓延到旁邊的檯面
  extinguish: 0.9, // 對著一格火按住多久會滅
  wash: 1.4,       // 洗一個盤子
  plateReturn: 5,  // 出餐後多久盤子回來（有水槽的關卡回來是髒的）
};

/** 廚師移動。單位：格/秒。 */
export const CHEF = {
  speed: 4.6,
  radius: 0.32,
  dashSpeed: 11,
  dashTime: 0.15,
  dashCooldown: 0.6,
  reach: 1.25,      // 能操作多遠的檯面（中心到中心）
};

/** 計分。小費 = round(tipMax × 剩餘耐心比例) × 連擊倍率；過期扣分並中斷連擊。 */
export const SCORE = { tipMax: 8, streakMax: 4, expire: -6 };
