/** 打擊手感：停格和慢動作。只決定這一刻遊戲走多快，規則一格都不會少，所以同樣的操作結果相同 */

/** 兩次停格至少隔幾秒，連續炸倒一排才不會一直卡 */
const GAP = 0.35;
const SLOW = { seconds: 0.9, rate: 0.3, ease: 0.35 };

export class Tempo {
  private held = 0;
  private slow = 0;
  private since = Infinity;

  /** calm：裝置設定減少動態效果時，全部不停也不慢 */
  constructor(private readonly calm = false) {}

  /** 停格幾秒 */
  stop(seconds: number): void {
    if (this.calm || this.slow > 0 || this.since < GAP) return;
    this.held = seconds;
    this.since = 0;
  }

  /** 擊破魔王：放慢，再慢慢回到正常 */
  linger(): void {
    if (this.calm) return;
    this.held = 0;
    this.slow = SLOW.seconds;
  }

  reset(): void {
    this.held = this.slow = 0;
    this.since = Infinity;
  }

  /** 真的過了 delta 毫秒，遊戲該走幾毫秒 */
  advance(delta: number): number {
    const dt = delta / 1000;
    this.since += dt;
    const held = Math.min(this.held, dt);
    this.held -= held;
    this.slow = Math.max(0, this.slow - dt);
    const rate = this.slow > 0 ? SLOW.rate + (1 - SLOW.rate) * Math.max(0, 1 - this.slow / SLOW.ease) : 1;
    return (dt - held) * rate * 1000;
  }
}
