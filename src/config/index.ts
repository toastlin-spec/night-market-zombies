/** 所有遊戲數值。調整平衡只改這裡，改完跑 `npm run balance`。 */

export type MonsterKind = 'office' | 'rider' | 'gas' | 'fat';
export type TargetKind = MonsterKind | 'crate' | 'airdrop';
export type SpecialWeapon = 'gatling' | 'shotgun' | 'lightning';
export type WeaponKind = 'pistol' | SpecialWeapon;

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
}
export interface WeaponSpec {
  /** 每秒射擊次數；每次扣 1 發子彈 */
  rate: number;
  /** 每次射擊的各顆子彈相對準星的橫向位移 */
  bullets: number[];
  damage: number;
}

export const CONFIG = {
  coins: 10,
  shotsPerCoin: 20,
  /** 子彈剩這麼多以下時，投幣鈕閃爍 */
  lowAmmo: 5,

  /** depthScale：深度 1 相當於多少橫向單位，計算爆炸和閃電的範圍時使用 */
  street: { far: 3.6, near: 0.9, halfWidth: 430, depthScale: 700 },

  spawn: {
    every: 0.33,
    cap: 24,
    weights: { office: 60, rider: 20, gas: 10, fat: 4, crate: 12 } as Record<MonsterKind | 'crate', number>,
  },

  /** 一部分的怪從兩側攤位間鑽出來，街道中段才熱鬧。speed 是每秒橫移距離 */
  side: { chance: 0.4, x: 640, minDist: 1.7, maxDist: 2.9, speed: 380 },
  /** 開局前先讓街道運轉幾秒，一開始就有怪可打 */
  prefillSeconds: 6,

  monsters: {
    office: { hp: 2, tickets: 1, cross: 13, w: 130, h: 268 },
    rider: { hp: 1, tickets: 1, cross: 7, w: 140, h: 266 },
    gas: { hp: 8, tickets: 4, cross: 13, w: 150, h: 282 },
    fat: { hp: 16, tickets: 8, cross: 16, w: 200, h: 300 },
  } as Record<MonsterKind, MonsterSpec>,

  crate: { hp: 2, w: 124, h: 104, cross: 14, ammo: 5, gunChance: 0.05 },
  airdrop: { hp: 3, w: 160, h: 290, every: 25, life: 8, dist: 1.7, fromY: 520, toY: 40, halfWidth: 380 },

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

  /** 珍奶魔王。every 是射擊秒數，停火超過 idleAfter 秒就不累積；holdRate 是按住不放時每秒算幾下 */
  boss: {
    every: 45, idleAfter: 1, enterSeconds: 1.5, tapSeconds: 5, restSeconds: 0.5,
    hitsPerTicket: 2, maxTickets: 15, breakHits: 30, breakBonus: 5, holdRate: 3,
  },

  /** 收集任務：每題兩種怪，pause 是完成後隔多久換題 */
  mission: { tickets: 10, pause: 2, need: { office: 12, rider: 6, gas: 3, fat: 1 } as Record<MonsterKind, number> },

  /** 準星的容許誤差 */
  aimRadius: 12,
  /** 全部用完後，隔多久進入結算 */
  overDelay: 1,
};

export type GameConfig = typeof CONFIG;
