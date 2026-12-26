import { HILL_ROUTES } from './hill';
import { ONSEN_ROUTES, SPRINGS } from './onsen';
import { RAIL_ROUTES } from './railway';
import { STADIUM_ROUTES } from './stadium';
import { floor, ROOM, ROUTES, STATION_CAMERA, STATION_DEPTH, type Route } from './station';

/** 所有遊戲數值。調整平衡只改這裡，改完跑 `npm run balance`。 */

export type MonsterKind = 'office' | 'rider' | 'gas' | 'fat' | 'crab' | 'puffer' | 'lady' | 'dog' | 'bomb' | 'taxi' | 'rugby' | 'seer'
  | 'tourist' | 'lantern' | 'miner' | 'cracker' | 'stilt' | 'lion'
  | 'catcher' | 'mascot' | 'umbrella' | 'sign' | 'boar' | 'squirrel' | 'bather' | 'barrel';
export type TargetKind = MonsterKind | 'crate' | 'airdrop';
export type SpecialWeapon = 'gatling' | 'shotgun' | 'lightning' | 'ice' | 'firework';
export type WeaponKind = 'pistol' | SpecialWeapon;
/** 三選一強化，只在這一局有效 */
export type PerkId = 'ammo' | 'pierce' | 'chain' | 'long' | 'charge' | 'blast' | 'steady' | 'share';
export type BossKind = 'tea' | 'octopus' | 'seer' | 'dragon' | 'pitcher' | 'storm' | 'tree' | 'egg';
export type SceneId = 'street' | 'harbor' | 'station' | 'hill' | 'stadium' | 'typhoon' | 'railway' | 'onsen';

interface Body {
  hp: number;
  /** 可被打中的寬與高（街道座標） */
  w: number;
  h: number;
}
/** 弱點：x 是離身體中線多遠（身寬的倍數，臉朝的那一邊是正的），y 是離腳底多高（身高的倍數），r 是半徑。leap 是舞獅撲出去時的高度 */
export interface WeakSpot { x: number; y: number; r: number; leap?: number }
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
  /** 沿路線走的怪：每秒走多遠、一次出幾隻、快倒下時快幾倍 */
  pace?: number;
  group?: number;
  charge?: number;
  /** 走走停停：停幾秒、撲幾秒；平均下來仍是 pace 的速度 */
  pounce?: [rest: number, leap: number];
  /** 打倒後連炸好幾次，一次比一次遠 */
  crackle?: boolean;
  /** 打倒後著火掉到地上，燒到底下的怪 */
  drops?: boolean;
  /** 捕手：放下手套幾秒、舉起來擋幾秒；擋的時候子彈打不痛，爆炸還是會痛 */
  guard?: [open: number, shut: number];
  /** 雨傘人：起風時被吹到多高 */
  float?: number;
  /** 飛在半空中橫越的怪，離地高度的範圍 */
  aloft?: [number, number];
  weak?: WeakSpot;
}
export interface WeaponSpec {
  /** 每秒射擊次數；每次扣 1 發子彈 */
  rate: number;
  /** 每次射擊的各顆子彈相對準星的橫向位移 */
  bullets: number[];
  damage: number;
}

/** 定時發生的事：車站是列車開門，山城是天燈齊放，球場是換局，颱風夜是陣風，高山是小火車經過。單位是秒；first 是開局後多久來，crowd 是每個門放出幾隻 */
export interface TrainSpec { first: number; away: number; arrive: number; open: number; leave: number; crowd: number }

export const CONFIG = {
  coins: 7,
  shotsPerCoin: 20,
  /** 子彈剩這麼多以下時，投幣鈕閃爍 */
  lowAmmo: 5,

  /** 鏡頭：eye 是離地高度，tilt 是地平線往上移多少。正面看的場景 tilt 是 0 */
  camera: { eye: 470, tilt: 0 },
  /** depthScale：深度 1 相當於多少橫向單位，計算爆炸和閃電的範圍時使用。rise：高度差算進範圍的比例，有怪在天上飄的場景才是 1 */
  street: { far: 3.6, near: 0.9, halfWidth: 430, depthScale: 700, rise: 0 },

  spawn: {
    every: 0.33,
    cap: 24,
    weights: { office: 60, rider: 20, gas: 10, fat: 4 } as Partial<Record<MonsterKind, number>>,
  },

  /** 一部分的怪從兩側攤位間鑽出來，街道中段才熱鬧。speed 是每秒橫移距離 */
  side: { chance: 0.4, x: 640, minDist: 1.7, maxDist: 2.9, speed: 380 },
  /** 有路線的場景，怪和箱子都沿路線走，不從街道盡頭走來 */
  routes: undefined as Route[] | undefined,
  train: undefined as TrainSpec | undefined,
  /** 陣風，時刻照 train：每秒往一邊吹多遠、停了以後每秒走回來多遠、雨傘人每秒升降多高、飛天招牌快幾倍。一次往左一次往右 */
  gust: undefined as { push: number; back: number; lift: number; drop: number; faster: number } | undefined,
  /** 溫泉開關：射中 need 下就噴水，炸到附近的怪；之後要等 rest 秒。spots 是開關的位置，vent 是噴水的地方 */
  springs: undefined as { spots: { x: number; y: number; dist: number; vent: { x: number; dist: number } }[]; r: number; need: number; rest: number; delay: number; radius: number; damage: number } | undefined,
  /** 開局前先讓街道運轉幾秒，一開始就有怪可打 */
  prefillSeconds: 6,

  monsters: {
    office: { hp: 2, tickets: 1, cross: 13, w: 130, h: 268 },
    rider: { hp: 1, tickets: 1, cross: 7, w: 140, h: 266 },
    gas: { hp: 9, tickets: 4, cross: 13, w: 150, h: 282, burst: true, weak: { x: 0.02, y: 0.92, r: 27 } },
    fat: { hp: 18, tickets: 8, cross: 16, w: 200, h: 300, weak: { x: -0.05, y: 0.92, r: 34 } },
    crab: { hp: 2, tickets: 2, cross: Infinity, sidle: 280, w: 190, h: 140 },
    puffer: { hp: 9, tickets: 4, cross: 13, w: 190, h: 220, grow: [0.6, 1.25], burst: true, weak: { x: 0, y: 0.22, r: 30 } },
    lady: { hp: 1, tickets: 1, cross: Infinity, pace: 165, group: 3, w: 130, h: 262 },
    dog: { hp: 1, tickets: 1, cross: Infinity, pace: 330, group: 4, w: 170, h: 120 },
    bomb: { hp: 9, tickets: 4, cross: Infinity, pace: 135, w: 170, h: 290, burst: true, weak: { x: 0.04, y: 0.95, r: 27 } },
    taxi: { hp: 9, tickets: 4, cross: Infinity, pace: 280, w: 280, h: 260, weak: { x: 0.06, y: 0.82, r: 34 } },
    rugby: { hp: 12, tickets: 5, cross: Infinity, pace: 95, charge: 3.5, w: 200, h: 310, weak: { x: 0.13, y: 0.7, r: 30 } },
    seer: { hp: 24, tickets: 12, cross: Infinity, w: 220, h: 400 },
    tourist: { hp: 2, tickets: 1, cross: Infinity, pace: 150, w: 130, h: 264 },
    lantern: { hp: 4, tickets: 2, cross: Infinity, pace: 125, w: 140, h: 190, drops: true },
    miner: { hp: 7, tickets: 3, cross: Infinity, pace: 115, w: 150, h: 268, weak: { x: 0.2, y: 0.95, r: 24 } },
    cracker: { hp: 9, tickets: 4, cross: Infinity, pace: 140, w: 140, h: 282, crackle: true, weak: { x: 0, y: 0.92, r: 27 } },
    stilt: { hp: 9, tickets: 4, cross: Infinity, pace: 165, w: 130, h: 325, weak: { x: 0.02, y: 0.28, r: 30 } },
    catcher: { hp: 8, tickets: 4, cross: Infinity, pace: 120, guard: [1.5, 1.1], w: 180, h: 262, weak: { x: 0.04, y: 0.78, r: 31 } },
    mascot: { hp: 16, tickets: 7, cross: Infinity, pace: 110, w: 220, h: 300, weak: { x: 0.03, y: 0.68, r: 31 } },
    umbrella: { hp: 2, tickets: 2, cross: 12, w: 170, h: 290, float: 250 },
    sign: { hp: 5, tickets: 4, cross: Infinity, sidle: 330, aloft: [230, 420], w: 230, h: 130 },
    boar: { hp: 9, tickets: 4, cross: Infinity, pace: 190, pounce: [0.8, 0.8], w: 240, h: 170, weak: { x: 0.36, y: 0.42, r: 30 } },
    squirrel: { hp: 1, tickets: 2, cross: Infinity, pace: 330, group: 2, w: 190, h: 120 },
    bather: { hp: 2, tickets: 1, cross: Infinity, pace: 150, w: 130, h: 260 },
    barrel: { hp: 12, tickets: 5, cross: Infinity, pace: 105, w: 180, h: 270, weak: { x: 0, y: 0.9, r: 30 } },
    lion: { hp: 14, tickets: 6, cross: Infinity, pace: 150, pounce: [0.7, 0.6], w: 260, h: 230, weak: { x: 0.21, y: 0.71, r: 32, leap: 0.95 } },
  } as Record<MonsterKind, MonsterSpec>,

  /** 箱子和空投的 every 是開槍秒數（每一槍的冷卻時間加總）。停火不會有補給，才不能靠等補給一直玩 */
  crate: { hp: 2, w: 124, h: 104, cross: 14, every: 3.5, ammo: 5, gunChance: 0.05, pace: 0, group: 1 },
  airdrop: { hp: 3, w: 160, h: 290, every: 18, life: 8, dist: 1.7, fromY: 520, toY: 40, halfWidth: 380 },

  weapons: {
    pistol: { rate: 5, bullets: [0], damage: 1 },
    gatling: { rate: 6, bullets: [-34, 0, 34], damage: 1 },
    shotgun: { rate: 2.5, bullets: [-75, -45, -15, 0, 15, 45, 75], damage: 1 },
    lightning: { rate: 3, bullets: [0], damage: 2 },
    ice: { rate: 3, bullets: [0], damage: 2 },
    firework: { rate: 3, bullets: [0], damage: 2 },
  } as Record<WeaponKind, WeaponSpec>,
  /** 整局固定用這一種武器，每日挑戰才有；空投和箱子只補子彈 */
  only: undefined as SpecialWeapon | undefined,
  /** 強力武器的持續秒數與附贈子彈；guns 是抽獎箱，放兩份就有兩倍機會 */
  special: {
    seconds: 8, ammo: { gatling: 15, shotgun: 10, lightning: 10, ice: 10, firework: 10 } as Record<SpecialWeapon, number>,
    guns: ['gatling', 'shotgun', 'lightning'] as SpecialWeapon[],
  },
  /** 大怪的弱點：打中時傷害變 times 倍；slack 是準星平面上的容許誤差。隊友、導彈和爆炸不算 */
  weak: { times: 2, slack: 6 },
  /** 武器進化：同一局第 at 次拿到同一種強力武器，之後拿到的都是特別版 */
  evolve: {
    at: 2,
    weapons: {
      gatling: { rate: 6, bullets: [-68, -34, 0, 34, 68], damage: 1 },
      shotgun: { rate: 3, bullets: [-90, -60, -30, -10, 0, 10, 30, 60, 90], damage: 1 },
      lightning: { rate: 3, bullets: [0], damage: 3 },
      ice: { rate: 3, bullets: [0], damage: 3 },
      firework: { rate: 3, bullets: [0], damage: 3 },
    } as Record<SpecialWeapon, WeaponSpec>,
    chain: { radius: 460, count: 7, damage: 1 },
    ice: { radius: 340, count: 8, damage: 1, seconds: 3.5 },
    firework: { radius: 78, damage: 1 },
  },
  /** 閃電槍打中怪之後，再電到附近幾隻 */
  chain: { radius: 380, count: 4, damage: 1 },
  /** 冰爆槍打中怪之後，附近幾隻一起扣血、結冰 */
  ice: { radius: 260, count: 5, damage: 1, seconds: 2.5 },

  /** 煙火砲：打到哪裡就在哪裡炸開。radius 是準星平面上的圈（畫面高 720 時的像素），圈內的怪都扣 damage */
  firework: { radius: 58, damage: 1 },

  explosion: { damage: 4, radius: 320, delay: 0.15 },
  /** 鞭炮人：每隔 gap 秒炸一次，範圍依序是 radius */
  crackle: { damage: 2, gap: 0.22, radius: [150, 240, 330] },
  /** 天燈怪：著火後每秒掉多遠，落地時燒到多大範圍 */
  drop: { damage: 2, speed: 900, radius: 195 },

  /** 狂熱導彈：need 是充滿所需彩票，guard 是剛切換時放開不算的秒數，radius 是準星平面上的圈（畫面高 720 時的像素） */
  rocket: { need: 50, aimSeconds: 5, guard: 0.5, flight: 0.9, radius: 80, damage: 18 },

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

  /** 花燈龍：七節燈籠跟著龍頭在準星平面上游動，gap 是前後兩節差幾弧度；sway 是游的幅度，drift 是整條龍漂移的幅度。同時亮 lit 節，射中就熄掉、換別節亮；每射中一節就游快 hurry 倍，射中 need 節擊破。直式手機只看得到左右各 320 */
  dragon: { seconds: 8, rate: 4, need: 10, tickets: 2, bonus: 5, r: 36, segments: 7, gap: 0.38, lit: 2, hurry: 0.05, speed: 0.95, center: { u: 0, v: 105 }, sway: { u: 180, v: 95 }, drift: { u: 100, v: 65 } },

  /** 投手魔王：同時最多 lit 顆球在飛，從 hand 飛到本壘附近，flight 秒到；r 是剛出手和到面前時的半徑，curve 是球路最多彎多少，wait 是兩球之間隔幾秒。打掉 need 顆擊破。落點左右各 reach.u */
  pitcher: { seconds: 10, rate: 4, need: 10, tickets: 2, bonus: 5, lit: 2, flight: [1.9, 1.35] as [number, number], wait: 0.35, r: [9, 46] as [number, number], hand: { u: 62, v: -8 }, to: { u: 0, v: 190 }, reach: { u: 245, v: 95 }, curve: 90 },

  /** 颱風眼：holes 個空隙繞著眼睛轉，離中心 orbit 遠；射中的空隙會關上 shut 秒，每射中 turn 下就反方向轉。射中 need 下擊破 */
  storm: { seconds: 9, rate: 4, need: 12, tickets: 2, bonus: 3, r: 34, holes: 3, orbit: 98, speed: 1.35, hurry: 0.045, turn: 4, shut: 0.7, center: { u: 0, v: 105 }, drift: { u: 85, v: 40 } },

  /** 神木魔王：一二三木頭人。背對 back 秒時打得到，turn 秒慢慢轉過來，瞪著看 watch 秒；瞪著的時候開槍會被抓到，扣一下、停手 caught 秒 */
  tree: { seconds: 10, rate: 4, need: 11, tickets: 2, bonus: 3, r: 118, at: { u: 0, v: 95 }, back: [1.2, 2.2] as [number, number], turn: 0.4, watch: [0.9, 1.4] as [number, number], caught: 0.8 },

  /** 溫泉蛋魔王：蛋殼有 rows 排、每排 columns 片，整顆蛋一直轉，只打得到正面的；打掉 need 片擊破。rows 是每排的高度和半徑 */
  egg: { seconds: 10, rate: 4, need: 12, tickets: 2, bonus: 1, r: 35, columns: 7, front: 0.35, speed: 0.95, center: { u: 0, v: 100 }, rows: [{ v: -78, r: 92 }, { v: 4, r: 124 }, { v: 86, r: 108 }] },

  /** 算命仙：不停街，站在 at 停留 stay 秒；每一槍打中他，水晶球電附近 count 隻 */
  seer: { stay: 12, at: { x: 0, y: 0, dist: 2 }, radius: 480, count: 3, damage: 1 },

  /** 收集任務：每題兩種怪，pause 是完成後隔多久換題；兩種都屬於 big 時給 bigTickets 張 */
  mission: { tickets: 10, bigTickets: 20, big: [] as MonsterKind[], pause: 2, need: { office: 12, rider: 6, gas: 3, fat: 1 } as Partial<Record<MonsterKind, number>> },

  /** 電腦隊友。gap 是平均幾秒開一槍；near 是離你的準星多近就不碰；claim 是你打中過的怪保留幾秒；side 是偏好的街道左右側 */
  ally: {
    gap: 0.7, near: 40, claim: 1.5,
    seats: [{ accuracy: 0.4, side: -0.9 }, { accuracy: 0.55, side: -0.35 }, { accuracy: 0.7, side: 0.8 }],
  },

  /** 大獎挑戰。pause 是三盞全亮後隔多久開始；氣球座標在準星平面上（畫面高 720 時的像素），sway 是左右移動的幅度 */
  jackpot: {
    start: 100, max: 300, lamps: 3, rocketKills: 6,
    /** 整面氣球要射破幾輪；還有下一輪時，全破就馬上補滿 */
    boards: 1,
    pause: 1, enterSeconds: 1.5, seconds: 10, restSeconds: 0.5, rate: 4,
    perRow: 8, spacing: 74,
    rows: [{ y: 204, r: 33, sway: 0 }, { y: 98, r: 27, sway: 0 }, { y: 2, r: 20, sway: 28 }],
  },

  /** 連擊：連中 steps 發，打倒怪的彩票就變 2 倍、3 倍；打空一次歸零 */
  combo: { steps: [5, 15] },

  /**
   * 三選一強化：每點亮一盞燈籠選一次。cards 是牌組，max 是同一張最多選幾次；delay 是燈籠亮後隔多久出現，guard 是剛出現時不能選的秒數。
   * 有陣列的欄位依序是選一次、選兩次時的數值。
   */
  perks: {
    cards: ['ammo', 'pierce', 'chain', 'long', 'charge', 'blast', 'steady', 'share'] as PerkId[],
    choices: 3, delay: 0.7, guard: 0.6,
    /** 一開局先選幾張，每日挑戰才有 */
    opening: 0,
    /** 立刻多幾發子彈 */
    ammo: { max: 2, bullets: 12 },
    /** 普通槍打中後，再打中後面幾隻 */
    pierce: { max: 1, extra: 1 },
    /** 普通槍每打中 every 次，電到附近 count 隻 */
    chain: { max: 2, every: [4, 2], radius: 300, count: 2, damage: 1 },
    /** 之後拿到的強力武器多用幾秒；不多送子彈，否則一局會打不完 */
    long: { max: 2, seconds: 2 },
    /** 導彈充能快多少 */
    charge: { max: 2, faster: 0.4 },
    /** 導彈的爆炸圈放大幾倍，炸倒的每一隻再多給 tip 張 */
    blast: { max: 1, wider: 1.5, tip: 1 },
    /** 打空不斷連擊，每 every 秒一次 */
    steady: { max: 1, every: 3 },
    /** 隊友合計每打倒 every 隻，請你幾張 */
    share: { max: 2, every: 5, tickets: [2, 4] },
  },

  /** 準星的容許誤差 */
  aimRadius: 12,
  /** 全部用完後，隔多久進入結算 */
  overDelay: 1,
};

export type GameConfig = typeof CONFIG;

/** 車站裡和街道共用的怪，改成照步速沿路線走 */
const { office, gas, fat } = CONFIG.monsters;

/** 每個場景就是一份設定；漁港只換怪、任務和魔王，車站連鏡頭和走法都換 */
export const SCENES: Record<SceneId, GameConfig> = {
  street: CONFIG,
  harbor: {
    ...CONFIG,
    spawn: { ...CONFIG.spawn, weights: { office: 60, crab: 20, puffer: 10, fat: 4 } },
    mission: { ...CONFIG.mission, need: { office: 12, crab: 4, puffer: 3, fat: 1 } },
    boss: { ...CONFIG.boss, kind: 'octopus' },
  },
  station: {
    ...CONFIG,
    camera: STATION_CAMERA,
    street: { far: 3.6, near: 0, halfWidth: 900, depthScale: STATION_DEPTH, rise: 0 },
    routes: ROUTES,
    train: { first: 2, away: 9, arrive: 1.6, open: 4, leave: 1.8, crowd: 3 },
    prefillSeconds: 11,
    spawn: { ...CONFIG.spawn, weights: { office: 40, lady: 11, dog: 10, bomb: 11, taxi: 9, rugby: 5, fat: 6 } },
    monsters: { ...CONFIG.monsters, office: { ...office, pace: 150 }, fat: { ...fat, pace: 115 } },
    crate: { ...CONFIG.crate, every: 3.6, pace: 125, group: 3 },
    airdrop: { ...CONFIG.airdrop, dist: 2.1, fromY: 900, halfWidth: 480 },
    special: { ...CONFIG.special, guns: ['ice', 'ice', 'ice', 'gatling', 'shotgun', 'lightning'] },
    mission: { ...CONFIG.mission, big: ['bomb', 'taxi', 'fat'], need: { office: 6, lady: 6, dog: 6, bomb: 2, taxi: 1, fat: 1 } },
    boss: { ...CONFIG.boss, kind: 'seer' },
    seer: { ...CONFIG.seer, at: floor(ROOM.grate.a, ROOM.grate.b) },
  },
  hill: {
    ...CONFIG,
    street: { ...CONFIG.street, near: 0, rise: 1 },
    routes: HILL_ROUTES,
    train: { first: 5, away: 13, arrive: 1.2, open: 2.4, leave: 0.4, crowd: 2 },
    prefillSeconds: 11,
    spawn: { ...CONFIG.spawn, weights: { tourist: 52, lantern: 13, miner: 12, cracker: 8, stilt: 7, lion: 4, fat: 4 } },
    monsters: { ...CONFIG.monsters, fat: { ...fat, pace: 115 } },
    crate: { ...CONFIG.crate, w: 150, h: 130, every: 4.5, pace: 190, group: 3 },
    special: { ...CONFIG.special, guns: ['firework', 'firework', 'firework', 'gatling', 'shotgun', 'lightning'] },
    mission: { ...CONFIG.mission, big: ['fat', 'cracker', 'stilt', 'miner'], need: { tourist: 10, lantern: 5, miner: 3, cracker: 2, stilt: 2, fat: 1 } },
    boss: { ...CONFIG.boss, kind: 'dragon' },
  },
  stadium: {
    ...CONFIG,
    street: { ...CONFIG.street, near: 0 },
    routes: STADIUM_ROUTES,
    train: { first: 4, away: 11, arrive: 1.4, open: 3, leave: 0.6, crowd: 3 },
    prefillSeconds: 11,
    spawn: { ...CONFIG.spawn, weights: { office: 46, lady: 10, dog: 8, catcher: 12, gas: 9, mascot: 5, fat: 4 } },
    monsters: { ...CONFIG.monsters, office: { ...office, pace: 150 }, gas: { ...gas, pace: 135 }, fat: { ...fat, pace: 115 } },
    crate: { ...CONFIG.crate, every: 4, pace: 150, group: 3 },
    mission: { ...CONFIG.mission, big: ['catcher', 'mascot', 'gas', 'fat'], need: { office: 8, lady: 6, dog: 6, catcher: 2, gas: 2, mascot: 1, fat: 1 } },
    boss: { ...CONFIG.boss, kind: 'pitcher' },
  },
  typhoon: {
    ...CONFIG,
    street: { ...CONFIG.street, rise: 1 },
    train: { first: 5, away: 6.5, arrive: 1, open: 2.4, leave: 0.6, crowd: 0 },
    crate: { ...CONFIG.crate, every: 3.8 },
    gust: { push: 340, back: 110, lift: 330, drop: 150, faster: 1.8 },
    spawn: { ...CONFIG.spawn, weights: { office: 46, umbrella: 22, rider: 10, gas: 9, sign: 8, fat: 4 } },
    special: { ...CONFIG.special, guns: ['lightning', 'lightning', 'lightning', 'gatling', 'shotgun', 'firework'] },
    mission: { ...CONFIG.mission, big: ['gas', 'sign', 'fat'], need: { office: 10, umbrella: 5, rider: 4, gas: 2, sign: 2, fat: 1 } },
    boss: { ...CONFIG.boss, kind: 'storm' },
  },
  railway: {
    ...CONFIG,
    street: { ...CONFIG.street, near: 0, rise: 1 },
    routes: RAIL_ROUTES,
    train: { first: 5, away: 9, arrive: 1.2, open: 6.5, leave: 0.5, crowd: 6 },
    prefillSeconds: 11,
    spawn: { ...CONFIG.spawn, weights: { tourist: 44, squirrel: 12, boar: 9, miner: 11, cracker: 8, fat: 4 } },
    monsters: { ...CONFIG.monsters, fat: { ...fat, pace: 115 } },
    crate: { ...CONFIG.crate, every: 4.2, pace: 150, group: 3 },
    special: { ...CONFIG.special, guns: ['gatling', 'gatling', 'gatling', 'shotgun', 'ice', 'firework'] },
    mission: { ...CONFIG.mission, big: ['boar', 'miner', 'cracker', 'fat'], need: { tourist: 10, squirrel: 5, boar: 2, miner: 2, cracker: 2, fat: 1 } },
    boss: { ...CONFIG.boss, kind: 'tree' },
  },
  onsen: {
    ...CONFIG,
    street: { ...CONFIG.street, near: 0 },
    routes: ONSEN_ROUTES,
    springs: SPRINGS,
    prefillSeconds: 11,
    spawn: { ...CONFIG.spawn, weights: { bather: 50, lady: 9, tourist: 12, barrel: 11, stilt: 6, fat: 5 } },
    monsters: { ...CONFIG.monsters, fat: { ...fat, pace: 115 } },
    crate: { ...CONFIG.crate, every: 4.4, pace: 150, group: 3 },
    special: { ...CONFIG.special, guns: ['shotgun', 'shotgun', 'shotgun', 'gatling', 'lightning', 'ice'] },
    mission: { ...CONFIG.mission, big: ['barrel', 'stilt', 'fat'], need: { bather: 10, lady: 6, tourist: 4, barrel: 2, stilt: 1, fat: 1 } },
    boss: { ...CONFIG.boss, kind: 'egg' },
  },
};
