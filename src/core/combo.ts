import type { GameConfig } from '../config';

/** 連擊：每次開槍有打中就加一，打空就歸零。連得越久，打倒怪的彩票倍數越高。 */
export class Combo {
  count = 0;
  /** 這一局最長連了幾發 */
  best = 0;
  /** 有「老手感」時，還要幾秒才能再擋一次打空；沒有就是 undefined */
  guard: number | undefined;

  constructor(private readonly config: GameConfig) {}

  /** 彩票倍數 */
  get times(): number {
    return 1 + this.config.combo.steps.filter((n) => this.count >= n).length;
  }

  /** 連到幾發才會再升一級；已經最高時是 undefined */
  get next(): number | undefined {
    return this.config.combo.steps.find((n) => this.count < n);
  }

  tick(dt: number): void {
    if (this.guard) this.guard = Math.max(0, this.guard - dt);
  }

  /** 打中一次，倍數剛好升級時回傳 true。 */
  hit(): boolean {
    const { times } = this;
    this.count++;
    this.best = Math.max(this.best, this.count);
    return this.times > times;
  }

  /** 打空一次，回傳斷掉的連擊數；被擋下來時不斷，回傳 0。 */
  miss(): number {
    const { count } = this;
    if (count > 0 && this.guard === 0) {
      this.guard = this.config.perks.steady.every;
      return 0;
    }
    this.count = 0;
    return count;
  }
}
