import type { MonsterKind, PerkId, SpecialWeapon, TargetKind, WeaponKind } from '../config';

export interface Target {
  readonly id: number;
  readonly kind: TargetKind;
  hp: number;
  /** 橫向位置、離地高度、深度（1 = 最前方，越大越遠） */
  x: number;
  y: number;
  dist: number;
  /** 要走進的橫向位置；從正面走來的怪一開始就在上面 */
  readonly lane: number;
  /** 河豚會越打越大 */
  w: number;
  h: number;
  /** 每秒前進的深度 */
  readonly speed: number;
  /** 只有橫著走的怪才有：每秒橫移的距離，走到 lane 就離場 */
  readonly pace?: number;
  age: number;
  /** 外觀變化，0 到 1，不影響規則 */
  readonly look: number;
  /** 真人上次打中的時間，隊友會避開 */
  claimed?: number;
  /** 沿路線走的怪才有 */
  walk?: Walk;
  /** 還要結冰幾秒 */
  frozen?: number;
  /** 算命仙才有：還會停留幾秒 */
  stay?: number;
}

/** 正在走的路線；leg 是下一個要走到的點 */
export interface Walk {
  readonly path: readonly Spot[];
  leg: number;
  /** 站在小火車上：跟著車走，每秒走多遠 */
  readonly ride?: number;
}

/** 準星平面上的一點 */
export interface Aim {
  u: number;
  v: number;
}

/** u、v 是準星位置，以消失點為原點 */
export interface PlayerInput extends Aim {
  trigger: boolean;
  /** 這一格是否按下投幣 */
  coin: boolean;
  /** 這一格是否正常放開板機；被系統中斷的不算 */
  released?: boolean;
  /** 這一格點了幾下，打魔王用 */
  taps?: number;
  /** 這一格選了第幾張強化，從 0 算起 */
  pick?: number;
}

/** 天燈齊放、換局、陣風和小火車也用同一套時刻：arrive 是預告，open 是發生 */
export type TrainStage = 'away' | 'arrive' | 'open' | 'leave';
export type CrateReward = 'ammo' | SpecialWeapon;

/** 街道上的一點 */
export interface Spot {
  x: number;
  y: number;
  dist: number;
}

export type GameEvent =
  | ({ type: 'spawn'; id: number; kind: TargetKind } & Spot)
  | { type: 'shot'; player: number; weapon: WeaponKind; bullets: { u: number; v: number; hit?: number }[]; evolved?: true }
  | { type: 'empty'; player: number }
  /** weak：打中弱點；blocked：被捕手的手套擋下 */
  | { type: 'hit'; player: number; id: number; damage: number; weak?: true; blocked?: true }
  | { type: 'chain'; from: Spot; to: Spot[] }
  | { type: 'freeze'; player: number; at: Spot; ids: number[]; evolved?: true }
  | { type: 'shock'; player: number; id: number; to: (Spot & { id: number })[] }
  | { type: 'train'; stage: TrainStage }
  /** rocket：被導彈，或導彈引爆的爆炸打倒 */
  | ({ type: 'kill'; player: number; id: number; kind: MonsterKind; tickets: number; rocket?: true } & Spot)
  /** small：天燈和鞭炮的爆炸比瓦斯桶小，值是半徑；steam：溫泉噴出來的水柱 */
  | ({ type: 'explode'; small?: number; steam?: true } & Spot)
  /** 溫泉開關：打中一下、打開了、又能用了 */
  | { type: 'valve'; index: number; stage: 'hit' | 'open' | 'ready' }
  | ({ type: 'fall'; seconds: number; ground: number } & Spot)
  | ({ type: 'firework'; player: number; evolved?: true } & Aim)
  | ({ type: 'open'; player: number; id: number; kind: 'crate' | 'airdrop'; reward: CrateReward; ammo: number } & Spot)
  /** evolved：特別版；now 是這一次才進化的 */
  | { type: 'weapon'; player: number; weapon: WeaponKind; evolved?: true; now?: true }
  | { type: 'coin'; player: number }
  /** 雙人：把一枚代幣借給 to */
  | { type: 'lend'; player: number; to: number }
  | { type: 'escape'; id: number }
  | { type: 'aim'; player: number }
  | ({ type: 'launch'; player: number } & Aim)
  | ({ type: 'impact'; player: number } & Aim)
  | { type: 'boss'; stage: 'enter' | 'tap' | 'broken' | 'gone' }
  | { type: 'bossHit'; player: number; hits: number; tickets: number; arm?: number }
  /** 神木轉過來了還開槍，被抓到 */
  | { type: 'caught'; player: number; hits: number }
  | { type: 'mission'; player: number; tickets: number }
  | { type: 'lamp'; player: number; lamps: number }
  /** 倍數升級，或斷了（times 是 1）；count 是目前或剛斷掉的連擊數 */
  | { type: 'combo'; player: number; times: number; count: number }
  | { type: 'offer'; player: number; cards: readonly PerkId[] }
  | { type: 'perk'; player: number; perk: PerkId; level: number }
  /** 隊友請客 */
  | { type: 'treat'; player: number; tickets: number }
  | { type: 'jackpot'; stage: 'enter' | 'shoot' | 'won' | 'gone'; tickets: number }
  | ({ type: 'pop'; player: number; index: number } & Aim)
  | { type: 'over' };
