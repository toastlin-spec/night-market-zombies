import type { GameConfig, PerkId } from '../config';
import type { Rng } from './rng';

/** 正在等玩家選的三張強化 */
export interface Offer {
  readonly player: number;
  readonly cards: readonly PerkId[];
  /** 出現了幾秒；剛出現時不能選，才不會誤按 */
  age: number;
}

/** 一位玩家這局選過的強化。 */
export class Perks {
  /** 依選到的順序，重複選就是升級 */
  readonly taken = new Map<PerkId, number>();

  constructor(private readonly config: GameConfig, private readonly rng: Rng) {}

  level(id: PerkId): number {
    return this.taken.get(id) ?? 0;
  }

  /** 還沒選滿的 */
  get open(): PerkId[] {
    return this.config.perks.cards.filter((id) => this.level(id) < this.config.perks[id].max);
  }

  /** 還沒選滿的抽三張，不重複；都選滿了就是空的 */
  draw(): PerkId[] {
    const { choices } = this.config.perks;
    const { open } = this;
    const out: PerkId[] = [];
    while (out.length < choices && open.length > 0) out.push(...open.splice(Math.floor(this.rng() * open.length), 1));
    return out;
  }

  add(id: PerkId): number {
    const level = this.level(id) + 1;
    this.taken.set(id, level);
    return level;
  }
}
