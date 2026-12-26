import { hypot, sin } from './calc';
import type { GameConfig } from '../config';
import type { Rng } from './rng';
import type { Aim } from './types';

export interface Balloon {
  /** 0 是最下排 */
  readonly row: number;
  readonly x: number;
  readonly y: number;
  readonly r: number;
  /** 外觀變化，0 到 1，不影響規則 */
  readonly look: number;
  popped: boolean;
}

/** 大獎：大家一起養獎池 → 點滿燈籠 → 限時射氣球，全破就拿走獎池。 */
export class Jackpot {
  pot: number;
  lamps = 0;
  stage: 'away' | 'enter' | 'shoot' = 'away';
  /** 目前階段剩餘秒數 */
  left = 0;
  balloons: Balloon[] = [];
  /** 已經整面射破幾輪 */
  private cleared = 0;
  private pause: number;

  constructor(private readonly config: GameConfig, private readonly rng: Rng) {
    this.pot = config.jackpot.start;
    this.pause = config.jackpot.pause;
  }

  get active(): boolean { return this.stage !== 'away'; }
  get ready(): boolean { return !this.active && this.lamps >= this.config.jackpot.lamps; }
  /** 一共射破幾顆、總共要射破幾顆 */
  get popped(): number { return this.balloons.reduce((n, b) => n + Number(b.popped), this.cleared * this.balloons.length); }
  get total(): number { return this.balloons.length * this.config.jackpot.boards; }
  get full(): boolean { return this.balloons.length > 0 && this.popped >= this.total; }

  /** 有怪被打倒 */
  grow(): void {
    this.pot = Math.min(this.config.jackpot.max, this.pot + 1);
  }

  /** 點亮一盞，已經全亮時回傳 false。 */
  light(): boolean {
    if (this.lamps >= this.config.jackpot.lamps) return false;
    this.lamps++;
    return true;
  }

  /** 全亮後先停一下，讓玩家看到第三盞燈；開始時回傳 true。 */
  wait(dt: number): boolean {
    this.pause -= dt;
    if (this.pause > 1e-9) return false;
    const { rows, perRow, spacing, enterSeconds, pause } = this.config.jackpot;
    this.pause = pause;
    this.lamps = 0;
    this.cleared = 0;
    this.stage = 'enter';
    this.left = enterSeconds;
    this.balloons = rows.flatMap(({ y, r }, row) =>
      Array.from({ length: perRow }, (_, i) => ({ row, x: (i - (perRow - 1) / 2) * spacing, y, r, look: this.rng(), popped: false })));
    return true;
  }

  /** 前進一格，階段改變時回傳新階段。 */
  tick(dt: number): 'shoot' | 'gone' | undefined {
    this.left -= dt;
    if (this.left > 1e-9) return undefined;
    if (this.stage === 'enter') {
      this.stage = 'shoot';
      this.left = this.config.jackpot.seconds;
      return 'shoot';
    }
    this.stage = 'away';
    return 'gone';
  }

  /** 氣球現在的位置；最上排會左右移動。 */
  spot({ row, x, y }: Balloon): Aim {
    const { rows, seconds } = this.config.jackpot;
    const time = this.stage === 'shoot' ? seconds - this.left : 0;
    return { u: x + sin(time * 1.8) * rows[row]!.sway, v: y };
  }

  /** 射一發，回傳射破第幾顆。 */
  shoot(at: Aim): number | undefined {
    let best: number | undefined;
    let near = Infinity;
    this.balloons.forEach((b, i) => {
      const { u, v } = this.spot(b);
      const gap = hypot(at.u - u, at.v - v) - b.r;
      if (!b.popped && gap <= this.config.aimRadius && gap < near) [best, near] = [i, gap];
    });
    if (best === undefined) return undefined;
    this.balloons[best]!.popped = true;
    if (!this.full && this.balloons.every((b) => b.popped)) {
      this.cleared++;
      for (const b of this.balloons) b.popped = false;
    }
    return best;
  }

  /** 全破：交出獎池並離場。 */
  win(): number {
    const { pot } = this;
    this.pot = this.config.jackpot.start;
    this.stage = 'away';
    return pot;
  }
}
