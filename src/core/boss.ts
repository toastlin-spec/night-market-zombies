import type { GameConfig } from '../config';
import type { Rng } from './rng';
import type { Aim, PlayerInput } from './types';

/** 魔王共同的流程：登場 → 開打（tap）→ 擊破或時間到。期間整條街停住。 */
abstract class Boss {
  stage: 'away' | 'enter' | 'tap' = 'away';
  /** 目前階段剩餘秒數 */
  left = 0;
  hits = 0;
  /** 累積的射擊秒數 */
  clock = 0;

  /** 打中幾下擊破 */
  abstract readonly need: number;
  /** 開打後限時幾秒 */
  protected abstract readonly seconds: number;

  constructor(protected readonly config: GameConfig) {}

  get active(): boolean { return this.stage !== 'away'; }
  get due(): boolean { return !this.active && this.clock >= this.config.boss.every - 1e-9; }

  begin(): void {
    this.stage = 'enter';
    this.left = this.config.boss.enterSeconds;
    this.hits = 0;
    this.clock = 0;
  }

  /** 前進一格，階段改變時回傳新階段。 */
  tick(dt: number): 'tap' | 'gone' | undefined {
    this.left -= dt;
    if (this.left > 1e-9) return undefined;
    if (this.stage === 'enter') {
      this.stage = 'tap';
      this.left = this.seconds;
      return 'tap';
    }
    this.stage = 'away';
    return 'gone';
  }

  /** 打中一下，回傳得到的彩票；打滿就擊破離場。 */
  hit(): number {
    this.hits++;
    if (this.hits < this.need) return this.prize();
    this.stage = 'away';
    return this.prize() + this.bonus;
  }

  protected abstract readonly bonus: number;
  protected abstract prize(): number;
}

/** 珍奶魔王：比連點。 */
export class TeaBoss extends Boss {
  readonly need = this.config.boss.breakHits;
  protected readonly seconds = this.config.boss.tapSeconds;
  protected readonly bonus = this.config.boss.breakBonus;
  private held = 0;

  override begin(): void {
    super.begin();
    this.held = 0;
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

  protected prize(): number {
    const { hitsPerTicket, maxTickets } = this.config.boss;
    return this.hits % hitsPerTicket === 0 && this.hits / hitsPerTicket <= maxTickets ? 1 : 0;
  }
}

/** 算命仙：只管多久來一次。他走進街道裡和其他怪一起打，街道不停，所以從來不算「進行中」。 */
export class Seer extends Boss {
  readonly need = 0;
  protected readonly seconds = 0;
  protected readonly bonus = 0;

  override begin(): void {
    this.clock = 0;
  }

  protected prize(): number {
    return 0;
  }
}

/** 一隻觸手舉著的章魚燒 */
export interface Arm extends Aim {
  /** 還會亮幾秒；0 是暗的，打不中 */
  left: number;
}

/** 章魚燒魔王：比眼明手快，只有亮起來的打得中。 */
export class Octopus extends Boss {
  readonly need = this.config.octopus.need;
  protected readonly seconds = this.config.octopus.seconds;
  protected readonly bonus = this.config.octopus.bonus;
  readonly arms: Arm[] = this.config.octopus.spots.map((s) => ({ ...s, left: 0 }));

  constructor(config: GameConfig, private readonly rng: Rng) {
    super(config);
  }

  override tick(dt: number): 'tap' | 'gone' | undefined {
    const stage = super.tick(dt);
    if (stage === 'gone') this.darken();
    if (this.stage !== 'tap') return stage;
    this.arms.forEach((arm, i) => {
      if (arm.left <= 0) return;
      arm.left -= dt;
      if (arm.left <= 1e-9) this.swap(i);
    });
    while (stage === 'tap' && this.count() < this.config.octopus.lit) this.light();
    return stage;
  }

  /** 射一發，回傳射中第幾隻觸手。 */
  shoot(at: Aim): number | undefined {
    const reach = this.config.octopus.r + this.config.aimRadius;
    const index = this.arms.findIndex((a) => a.left > 0 && Math.hypot(at.u - a.u, at.v - a.v) <= reach);
    if (index < 0) return undefined;
    this.swap(index);
    return index;
  }

  override hit(): number {
    const tickets = super.hit();
    if (!this.active) this.darken();
    return tickets;
  }

  protected prize(): number {
    return this.config.octopus.tickets;
  }

  private darken(): void {
    for (const arm of this.arms) arm.left = 0;
  }

  private count(): number {
    return this.arms.reduce((n, a) => n + Number(a.left > 0), 0);
  }

  /** 熄掉一顆，換別的位置亮；剛熄掉的不會馬上再亮 */
  private swap(index: number): void {
    this.arms[index]!.left = 0;
    this.light(index);
  }

  private light(except = -1): void {
    const dark = this.arms.filter((a, i) => a.left <= 0 && i !== except);
    dark[Math.floor(this.rng() * dark.length)]!.left = this.config.octopus.up;
  }
}

export const createBoss = (config: GameConfig, rng: Rng): TeaBoss | Octopus | Seer =>
  config.boss.kind === 'octopus' ? new Octopus(config, rng) : config.boss.kind === 'seer' ? new Seer(config) : new TeaBoss(config);
