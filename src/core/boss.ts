import type { GameConfig } from '../config';
import type { PlayerInput } from './types';

/** 珍奶魔王：登場 → 連打 → 擊破或時間到。期間整條街停住。 */
export class Boss {
  stage: 'away' | 'enter' | 'tap' = 'away';
  /** 目前階段剩餘秒數 */
  left = 0;
  hits = 0;
  /** 累積的射擊秒數 */
  clock = 0;
  private held = 0;

  constructor(private readonly config: GameConfig) {}

  get active(): boolean { return this.stage !== 'away'; }
  get due(): boolean { return !this.active && this.clock >= this.config.boss.every - 1e-9; }

  begin(): void {
    this.stage = 'enter';
    this.left = this.config.boss.enterSeconds;
    this.hits = 0;
    this.held = 0;
    this.clock = 0;
  }

  /** 前進一格，階段改變時回傳新階段。 */
  tick(dt: number): 'tap' | 'gone' | undefined {
    this.left -= dt;
    if (this.left > 1e-9) return undefined;
    if (this.stage === 'enter') {
      this.stage = 'tap';
      this.left = this.config.boss.tapSeconds;
      return 'tap';
    }
    this.stage = 'away';
    return 'gone';
  }

  /** 這一格打中幾下：點擊每次一下，按住不放另外慢慢累積。 */
  strikes(input: PlayerInput | undefined, dt: number): number {
    const taps = input?.taps ?? 0;
    if (taps > 0 || !input?.trigger) this.held = 0;
    else this.held += dt;
    if (this.held < 1 / this.config.boss.holdRate - 1e-9) return taps;
    this.held = 0;
    return taps + 1;
  }

  /** 打一下，回傳得到的彩票；打滿就擊破離場。 */
  hit(): number {
    const { hitsPerTicket, maxTickets, breakHits, breakBonus } = this.config.boss;
    this.hits++;
    let tickets = this.hits % hitsPerTicket === 0 && this.hits / hitsPerTicket <= maxTickets ? 1 : 0;
    if (this.hits >= breakHits) {
      this.stage = 'away';
      tickets += breakBonus;
    }
    return tickets;
  }
}
