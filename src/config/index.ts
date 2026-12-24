/** 所有遊戲數值。調整平衡只改這裡，改完跑 `npm run balance`。 */

export type MonsterKind = 'office' | 'rider' | 'gas' | 'fat' | 'crab' | 'puffer';
export type TargetKind = MonsterKind | 'crate' | 'airdrop';
export type SpecialWeapon = 'gatling' | 'shotgun' | 'lightning';
export type WeaponKind = 'pistol' | SpecialWeapon;
export type BossKind = 'tea' | 'octopus';
export type SceneId = 'street' | 'harbor';

interface Body {
  hp: number;
  /** 可被打中的寬與高（街道座標） */
  w: number;
  h: number;
}
export interface MonsterSpec extends Body {
  tickets: number;
  /** 走完全程的秒數 */
  cross: number;
  /** 橫著走的怪：每秒橫移距離。不往前走，從一側穿越到另一側 */
  sidle?: number;
  /** 越打越大：滿血和快倒下時的大小倍數 */
  grow?: [number, number];
  /** 打倒時爆炸 */
  burst?: boolean;
}
export interface WeaponSpec {
  /** 每秒射擊次數；每次扣 1 發子彈 */
  rate: number;
  /** 每次射擊的各顆子彈相對準星的橫向位移 */
  bullets: number[];
  damage: number;
}

export const CONFIG = {
  coins: 8,
  shotsPerCoin: 20,
  /** 子彈剩這麼多以下時，投幣鈕閃爍 */
  lowAmmo: 5,

  /** depthScale：深度 1 相當於多少橫向單位，計算爆炸和閃電的範圍時使用 */
  street: { far: 3.6, near: 0.9, halfWidth: 430, depthScale: 700 },

  spawn: {
    every: 0.33,
    cap: 24,
    weights: { office: 60, rider: 20, gas: 10, fat: 4 } as Partial<Record<MonsterKind, number>>,
  },

  /** 一部分的怪從兩側攤位間鑽出來，街道中段才熱鬧。speed 是每秒橫移距離 */
  side: { chance: 0.4, x: 640, minDist: 1.7, maxDist: 2.9, speed: 380 },
  /** 開局前先讓街道運轉幾秒，一開始就有怪可打 */
  prefillSeconds: 6,

  monsters: {
    office: { hp: 2, tickets: 1, cross: 13, w: 130, h: 268 },
    rider: { hp: 1, tickets: 1, cross: 7, w: 140, h: 266 },
    gas: { hp: 8, tickets: 4, cross: 13, w: 150, h: 282, burst: true },
    fat: { hp: 16, tickets: 8, cross: 16, w: 200, h: 300 },
    crab: { hp: 2, tickets: 2, cross: Infinity, sidle: 280, w: 190, h: 140 },
    puffer: { hp: 8, tickets: 4, cross: 13, w: 190, h: 220, grow: [0.6, 1.25], burst: true },
  } as Record<MonsterKind, MonsterSpec>,

  /** 箱子和空投的 every 是開槍秒數（每一槍的冷卻時間加總）。停火不會有補給，才不能靠等補給一直玩 */
  crate: { hp: 2, w: 124, h: 104, cross: 14, every: 3.5, ammo: 5, gunChance: 0.05 },
  airdrop: { hp: 3, w: 160, h: 290, every: 18, life: 8, dist: 1.7, fromY: 520, toY: 40, halfWidth: 380 },

  weapons: {
    pistol: { rate: 5, bullets: [0], damage: 1 },
    gatling: { rate: 6, bullets: [-34, 0, 34], damage: 1 },
    shotgun: { rate: 2.5, bullets: [-75, -45, -15, 0, 15, 45, 75], damage: 1 },
    lightning: { rate: 3, bullets: [0], damage: 2 },
  } as Record<WeaponKind, WeaponSpec>,
  /** 強力武器的持續秒數與附贈子彈 */
  special: { seconds: 8, ammo: { gatling: 15, shotgun: 10, lightning: 10 } as Record<SpecialWeapon, number> },
  /** 閃電槍打中怪之後，再電到附近幾隻 */
  chain: { radius: 380, count: 4, damage: 1 },

  explosion: { damage: 4, radius: 320, delay: 0.15 },

  /** 狂熱導彈：need 是充滿所需彩票，guard 是剛切換時放開不算的秒數，radius 是準星平面上的圈（畫面高 720 時的像素） */
  rocket: { need: 50, aimSeconds: 5, guard: 0.5, flight: 0.9, radius: 80, damage: 16 },

  /** 魔王。every 是射擊秒數，停火超過 idleAfter 秒就不累積。tapSeconds 和之後的只給珍奶魔王用，holdRate 是按住不放時每秒算幾下 */
  boss: {
    kind: 'tea' as BossKind,
    every: 45, idleAfter: 1, enterSeconds: 1.5, tapSeconds: 5, restSeconds: 0.5,
    hitsPerTicket: 2, maxTickets: 15, breakHits: 30, breakBonus: 5, holdRate: 3,
  },

  /** 章魚燒魔王：同時亮 lit 顆，亮 up 秒就換位置，射中 need 顆擊破。座標在準星平面上（畫面高 720 時的像素），直式手機只看得到左右各 320 */
  octopus: {
    seconds: 8, rate: 4, lit: 3, up: 1.6, need: 10, tickets: 2, bonus: 5, r: 42,
    spots: [
      { u: -230, v: 250 }, { u: -265, v: 130 }, { u: -215, v: 20 }, { u: -100, v: -40 },
      { u: 100, v: -40 }, { u: 215, v: 20 }, { u: 265, v: 130 }, { u: 230, v: 250 },
    ],
  },

  /** 收集任務：每題兩種怪，pause 是完成後隔多久換題 */
  mission: { tickets: 10, pause: 2, need: { office: 12, rider: 6, gas: 3, fat: 1 } as Partial<Record<MonsterKind, number>> },

  /** 電腦隊友。gap 是平均幾秒開一槍；near 是離你的準星多近就不碰；claim 是你打中過的怪保留幾秒；side 是偏好的街道左右側 */
  ally: {
    gap: 0.7, near: 40, claim: 1.5,
    seats: [{ accuracy: 0.4, side: -0.9 }, { accuracy: 0.55, side: -0.35 }, { accuracy: 0.7, side: 0.8 }],
  },

  /** 大獎挑戰。pause 是三盞全亮後隔多久開始；氣球座標在準星平面上（畫面高 720 時的像素），sway 是左右移動的幅度 */
  jackpot: {
    start: 100, max: 300, lamps: 3, rocketKills: 6,
    pause: 1, enterSeconds: 1.5, seconds: 10, restSeconds: 0.5, rate: 4,
    perRow: 8, spacing: 74,
    rows: [{ y: 204, r: 33, sway: 0 }, { y: 98, r: 27, sway: 0 }, { y: 2, r: 20, sway: 28 }],
  },

  /** 準星的容許誤差 */
  aimRadius: 12,
  /** 全部用完後，隔多久進入結算 */
  overDelay: 1,
};

export type GameConfig = typeof CONFIG;

/** 每個場景就是一份設定；漁港只換怪、任務和魔王 */
export const SCENES: Record<SceneId, GameConfig> = {
  street: CONFIG,
  harbor: {
    ...CONFIG,
    spawn: { ...CONFIG.spawn, weights: { office: 60, crab: 20, puffer: 10, fat: 4 } },
    mission: { ...CONFIG.mission, need: { office: 12, crab: 4, puffer: 3, fat: 1 } },
    boss: { ...CONFIG.boss, kind: 'octopus' },
  },
};
