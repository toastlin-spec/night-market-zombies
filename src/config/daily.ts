import { CONFIG, SCENES, type GameConfig, type MonsterKind, type PerkId, type SceneId } from './index';

/** 每日挑戰：星期決定規則，場景每天輪流，56 天才會重複；同一天每個人遇到的是同一批怪。 */
export type RuleId = 'lonely' | 'shotgun' | 'rocket' | 'giants' | 'feast' | 'combo' | 'crowd';

interface Rule {
  name: string;
  text: string;
  tweak: (scene: GameConfig) => GameConfig;
  /** 幾個隊友；沒寫就是三個 */
  allies?: number;
  /** 各場景要拿幾張才算達標，約三成的新手、九成的一般玩家做得到；改了規則要重跑 `npm run daily` */
  goal: Record<SceneId, number>;
}

/** 8 滴血以上的算大怪 */
const giant = (config: GameConfig, kind: MonsterKind) => config.monsters[kind].hp >= 8;
const without = (config: GameConfig, ...gone: PerkId[]) => ({ ...config.perks, cards: config.perks.cards.filter((id) => !gone.includes(id)) });
const reweigh = (config: GameConfig, times: (kind: MonsterKind) => number) =>
  Object.fromEntries((Object.entries(config.spawn.weights) as [MonsterKind, number][]).map(([kind, n]) => [kind, n * times(kind)]));

export const RULES: Record<RuleId, Rule> = {
  lonely: {
    name: '隊友放假', text: '三個隊友都不在，每隻殭屍多給 1 張', allies: 0,
    tweak: (c) => ({
      ...c,
      monsters: Object.fromEntries(Object.entries(c.monsters).map(([kind, m]) => [kind, { ...m, tickets: m.tickets + 1 }])) as GameConfig['monsters'],
      perks: without(c, 'share'),
    }),
    goal: { street: 340, harbor: 290, station: 290, hill: 230, stadium: 250, typhoon: 250, railway: 250, onsen: 250 },
  },
  shotgun: {
    name: '散彈槍之夜', text: '一路都拿散彈槍，空投和箱子都送子彈',
    // 散彈槍開得慢，子彈照原本的給會打不完
    tweak: (c) => ({ ...c, only: 'shotgun', coins: 4, crate: { ...c.crate, ammo: 2 }, special: { ...c.special, guns: ['shotgun'], ammo: { ...c.special.ammo, shotgun: 6 } }, perks: without(c, 'pierce', 'chain', 'long') }),
    goal: { street: 310, harbor: 330, station: 250, hill: 360, stadium: 250, typhoon: 250, railway: 250, onsen: 250 },
  },
  rocket: {
    name: '導彈特賣', text: '導彈充能快兩倍',
    tweak: (c) => ({ ...c, rocket: { ...c.rocket, need: c.rocket.need / 2 } }),
    goal: { street: 320, harbor: 330, station: 330, hill: 290, stadium: 250, typhoon: 250, railway: 250, onsen: 250 },
  },
  giants: {
    name: '大怪出巡', text: '大隻的殭屍多三倍',
    tweak: (c) => ({ ...c, spawn: { ...c.spawn, weights: reweigh(c, (kind) => (giant(c, kind) ? 3 : 1)) } }),
    goal: { street: 270, harbor: 230, station: 190, hill: 180, stadium: 250, typhoon: 250, railway: 250, onsen: 250 },
  },
  feast: {
    name: '加菜日', text: '一開局先選兩張強化',
    tweak: (c) => ({ ...c, perks: { ...c.perks, opening: 2 } }),
    goal: { street: 290, harbor: 290, station: 250, hill: 250, stadium: 250, typhoon: 250, railway: 250, onsen: 250 },
  },
  combo: {
    name: '連擊派對', text: '連中 3 發就 2 倍，8 發 3 倍，15 發 4 倍',
    tweak: (c) => ({ ...c, combo: { steps: [3, 8, 15] } }),
    goal: { street: 250, harbor: 220, station: 250, hill: 230, stadium: 250, typhoon: 250, railway: 250, onsen: 250 },
  },
  crowd: {
    name: '夜市大塞車', text: '殭屍來得更快、更多',
    tweak: (c) => ({ ...c, spawn: { ...c.spawn, every: c.spawn.every * 0.65, cap: 32 } }),
    goal: { street: 260, harbor: 240, station: 210, hill: 190, stadium: 250, typhoon: 250, railway: 250, onsen: 250 },
  },
};

/** 星期日到星期六 */
const WEEK: RuleId[] = ['lonely', 'shotgun', 'rocket', 'giants', 'feast', 'combo', 'crowd'];
const PLACES = Object.keys(SCENES) as SceneId[];
/** 達標送幾張；集滿 stamps 格再送 bonus 張 */
export const DAILY = { reward: 100, stamps: 7, bonus: 300 };

export interface Daily {
  /** YYYY-MM-DD */
  day: string;
  rule: RuleId;
  place: SceneId;
  config: GameConfig;
  allies: number;
  seed: number;
  goal: number;
}

/** day 是玩家當地的日期 YYYY-MM-DD */
export function dailyOf(day: string): Daily {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  // 1970-01-01 是星期四
  const n = Math.floor(Date.UTC(y, m - 1, d) / 864e5);
  const rule = WEEK[(((n + 4) % 7) + 7) % 7]!;
  const place = PLACES[((n % PLACES.length) + PLACES.length) % PLACES.length]!;
  const { tweak, allies = CONFIG.ally.seats.length, goal } = RULES[rule];
  return { day, rule, place, allies, config: tweak(SCENES[place]), seed: Math.imul(n, 0x9e3779b1) >>> 0, goal: goal[place] };
}
