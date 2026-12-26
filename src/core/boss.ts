import { cos, hypot, sin } from './calc';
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
  /** 每位玩家各按住了幾秒 */
  private held: number[] = [];

  override begin(): void {
    super.begin();
    this.held = [];
  }

  /** 這一格打中幾下：點擊每次一下，按住不放另外慢慢累積。 */
  strikes(input: PlayerInput | undefined, dt: number, player = 0): number {
    const taps = input?.taps ?? 0;
    const held = taps > 0 || !input?.trigger ? 0 : (this.held[player] ?? 0) + dt;
    const full = held >= 1 / this.config.boss.holdRate - 1e-9;
    this.held[player] = full ? 0 : held;
    return taps + Number(full);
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

/** 用普通槍射目標的魔王，不耗子彈 */
export abstract class Gallery extends Boss {
  /** 每秒最多射幾發 */
  abstract readonly rate: number;
  /** 現在打得中的目標 */
  abstract get open(): Aim[];
  /** 射一發，回傳射中第幾個目標 */
  abstract shoot(at: Aim): number | undefined;
  /** 第幾個目標現在在哪裡 */
  abstract spot(index: number): Aim;
  /** 現在開槍會倒扣，要停手 */
  get wary(): boolean { return false; }
}

/** 一隻觸手舉著的章魚燒 */
export interface Arm extends Aim {
  /** 還會亮幾秒；0 是暗的，打不中 */
  left: number;
}

/** 章魚燒魔王：比眼明手快，只有亮起來的打得中。 */
export class Octopus extends Gallery {
  readonly rate = this.config.octopus.rate;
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

  get open(): Aim[] {
    return this.arms.filter((a) => a.left > 0);
  }

  spot(index: number): Aim {
    return this.arms[index]!;
  }

  shoot(at: Aim): number | undefined {
    const reach = this.config.octopus.r + this.config.aimRadius;
    const index = this.arms.findIndex((a) => a.left > 0 && hypot(at.u - a.u, at.v - a.v) <= reach);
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

/** 花燈龍：比跟著移動目標，一直在游，只有亮著的那幾節燈籠打得中。 */
export class Dragon extends Gallery {
  readonly rate = this.config.dragon.rate;
  readonly need = this.config.dragon.need;
  protected readonly seconds = this.config.dragon.seconds;
  protected readonly bonus = this.config.dragon.bonus;
  /** 每節燈籠現在亮不亮 */
  readonly lit: boolean[] = Array.from({ length: this.config.dragon.segments }, () => false);
  /** 龍頭游到路線的哪裡，單位是弧度 */
  swum = 0;

  constructor(config: GameConfig, private readonly rng: Rng) {
    super(config);
  }

  override begin(): void {
    super.begin();
    this.lit.fill(false);
    for (let i = 0; i < this.config.dragon.lit; i++) this.light();
    this.swum = 0;
  }

  /** 現在每秒游多少弧度 */
  get pace(): number {
    const { speed, hurry } = this.config.dragon;
    return speed * (1 + hurry * this.hits);
  }

  override tick(dt: number): 'tap' | 'gone' | undefined {
    this.swum += this.pace * dt;
    return super.tick(dt);
  }

  get open(): Aim[] {
    return this.lit.flatMap((on, i) => (on ? [this.spot(i)] : []));
  }

  /** 第幾節燈籠的位置；-1 是龍頭。每一節跟著龍頭游 8 字形，整條龍同時在漂移，才不會一節節經過同一個點 */
  spot(index: number): Aim {
    const { gap, center, sway, drift } = this.config.dragon;
    // 龍頭比燈籠大，和第一節隔遠一點才不會擋住
    const at = index < 0 ? this.swum : this.swum - (index + 1.7) * gap;
    return {
      u: center.u + sway.u * sin(at) + drift.u * sin(this.swum * 2.1 + 1),
      v: center.v + sway.v * sin(at * 2 + 0.6) + drift.v * sin(this.swum * 1.3),
    };
  }

  shoot(at: Aim): number | undefined {
    const reach = this.config.dragon.r + this.config.aimRadius;
    const index = this.lit.findIndex((on, i) => {
      const { u, v } = this.spot(i);
      return on && hypot(at.u - u, at.v - v) <= reach;
    });
    if (index < 0) return undefined;
    this.lit[index] = false;
    this.light(index);
    return index;
  }

  /** 換一節亮。不挑剛熄掉的和它前後兩節，準星停著不動就等不到下一節 */
  private light(from = -9): void {
    const off = this.lit.flatMap((on, i) => (on || Math.abs(i - from) <= 2 ? [] : [i]));
    this.lit[off[Math.floor(this.rng() * off.length)]!] = true;
  }

  protected prize(): number {
    return this.config.dragon.tickets;
  }
}

/** 投手投出來的一顆球 */
export interface Pitch {
  /** 飛了幾秒；負的是還沒出手 */
  age: number;
  /** 飛到面前要幾秒 */
  flight: number;
  to: Aim;
  curve: number;
}

/** 投手魔王：球越飛越大、會彎，要在飛到面前以前打掉。 */
export class Pitcher extends Gallery {
  readonly rate = this.config.pitcher.rate;
  readonly need = this.config.pitcher.need;
  protected readonly seconds = this.config.pitcher.seconds;
  protected readonly bonus = this.config.pitcher.bonus;
  readonly balls: Pitch[] = [];

  constructor(config: GameConfig, private readonly rng: Rng) {
    super(config);
  }

  override begin(): void {
    super.begin();
    const { lit, flight } = this.config.pitcher;
    // 開打時一顆一顆出手，不會同時飛過來
    for (let i = 0; i < lit; i++) this.balls[i] = this.wind(-(i * flight[0]) / lit);
  }

  override tick(dt: number): 'tap' | 'gone' | undefined {
    const stage = super.tick(dt);
    if (this.stage !== 'tap' || stage === 'tap') return stage;
    this.balls.forEach((ball, i) => {
      ball.age += dt;
      if (ball.age >= ball.flight) this.balls[i] = this.wind(-this.config.pitcher.wait);
    });
    return stage;
  }

  /** 準備投下一顆；打掉越多，球越快 */
  private wind(age: number): Pitch {
    const { flight: [slow, fast], to, reach, curve } = this.config.pitcher;
    const wide = () => this.rng() * 2 - 1;
    return { age, flight: slow + (fast - slow) * Math.min(1, this.hits / this.need), to: { u: to.u + reach.u * wide(), v: to.v + reach.v * wide() }, curve: curve * wide() };
  }

  /** 飛到面前時才最靠近，前半段在遠處 */
  private near({ age, flight }: Pitch): number {
    const t = Math.max(0, Math.min(1, age / flight));
    return t * (0.35 + 0.65 * t);
  }

  size(index: number): number {
    const { r: [far, close] } = this.config.pitcher;
    return far + (close - far) * this.near(this.balls[index]!);
  }

  spot(index: number): Aim {
    const { hand } = this.config.pitcher;
    const ball = this.balls[index]!;
    const near = this.near(ball);
    return { u: hand.u + (ball.to.u - hand.u) * near + ball.curve * 4 * near * (1 - near), v: hand.v + (ball.to.v - hand.v) * near };
  }

  /** 還在飛的，最靠近的排前面 */
  private get flying(): number[] {
    return this.balls.flatMap((b, i) => (b.age > 0 ? [i] : [])).sort((a, b) => this.near(this.balls[b]!) - this.near(this.balls[a]!));
  }

  get open(): Aim[] {
    return this.flying.map((i) => this.spot(i));
  }

  shoot(at: Aim): number | undefined {
    const index = this.flying.find((i) => {
      const { u, v } = this.spot(i);
      return hypot(at.u - u, at.v - v) <= this.size(i) + this.config.aimRadius;
    });
    if (index !== undefined) this.balls[index] = this.wind(-this.config.pitcher.wait);
    return index;
  }

  protected prize(): number {
    return this.config.pitcher.tickets;
  }
}

/** 颱風眼：雲繞著眼睛轉，只能從空隙射進去。 */
export class Storm extends Gallery {
  readonly rate = this.config.storm.rate;
  readonly need = this.config.storm.need;
  protected readonly seconds = this.config.storm.seconds;
  protected readonly bonus = this.config.storm.bonus;
  /** 每個空隙還要關幾秒；0 是開著 */
  readonly shut: number[] = Array.from({ length: this.config.storm.holes }, () => 0);
  /** 轉到哪裡，單位是弧度 */
  angle = 0;
  private drifted = 0;

  override begin(): void {
    super.begin();
    this.shut.fill(0);
    this.angle = 0;
    this.drifted = 0;
  }

  /** 現在每秒轉多少弧度；正的是順時針 */
  get pace(): number {
    const { speed, hurry, turn } = this.config.storm;
    return speed * (1 + hurry * this.hits) * (Math.floor(this.hits / turn) % 2 ? -1 : 1);
  }

  override tick(dt: number): 'tap' | 'gone' | undefined {
    this.angle += this.pace * dt;
    this.drifted += dt;
    this.shut.forEach((left, i) => { this.shut[i] = Math.max(0, left - dt); });
    return super.tick(dt);
  }

  /** 眼睛的中心 */
  get eye(): Aim {
    const { center, drift } = this.config.storm;
    return { u: center.u + drift.u * sin(this.drifted * 0.9), v: center.v + drift.v * sin(this.drifted * 1.7 + 1) };
  }

  spot(index: number): Aim {
    const { orbit, holes } = this.config.storm;
    const at = this.angle + (index * 2 * Math.PI) / holes;
    const { u, v } = this.eye;
    return { u: u + orbit * cos(at), v: v + orbit * sin(at) };
  }

  get open(): Aim[] {
    return this.shut.flatMap((left, i) => (left > 0 ? [] : [this.spot(i)]));
  }

  shoot(at: Aim): number | undefined {
    const reach = this.config.storm.r + this.config.aimRadius;
    const index = this.shut.findIndex((left, i) => {
      const { u, v } = this.spot(i);
      return left <= 0 && hypot(at.u - u, at.v - v) <= reach;
    });
    if (index < 0) return undefined;
    this.shut[index] = this.config.storm.shut;
    return index;
  }

  protected prize(): number {
    return this.config.storm.tickets;
  }
}

/** 神木魔王：一二三木頭人。背對的時候打，瞪過來要停手。 */
export class Tree extends Gallery {
  readonly rate = this.config.tree.rate;
  readonly need = this.config.tree.need;
  protected readonly seconds = this.config.tree.seconds;
  protected readonly bonus = this.config.tree.bonus;
  /** back：背對；turn：正在轉過來，還打得到；watch：瞪著看 */
  pose: 'back' | 'turn' | 'watch' = 'back';
  private poseLeft = 0;
  /** 打到過最多幾下；被扣掉再打回來的不重複給彩票 */
  private peak = 0;

  constructor(config: GameConfig, private readonly rng: Rng) {
    super(config);
  }

  override begin(): void {
    super.begin();
    this.peak = 0;
    this.strike('back');
  }

  override get wary(): boolean {
    return this.stage === 'tap' && this.pose === 'watch';
  }

  override tick(dt: number): 'tap' | 'gone' | undefined {
    const stage = super.tick(dt);
    if (this.stage !== 'tap' || stage === 'tap') return stage;
    this.poseLeft -= dt;
    if (this.poseLeft <= 1e-9) this.strike(({ back: 'turn', turn: 'watch', watch: 'back' } as const)[this.pose]);
    return stage;
  }

  private strike(pose: Tree['pose']): void {
    const { back, turn, watch } = this.config.tree;
    this.pose = pose;
    const between = ([from, to]: [number, number]) => from + this.rng() * (to - from);
    this.poseLeft = pose === 'turn' ? turn : between(pose === 'back' ? back : watch);
  }

  spot(): Aim {
    return this.config.tree.at;
  }

  get open(): Aim[] {
    return this.pose === 'watch' ? [] : [this.spot()];
  }

  shoot(at: Aim): number | undefined {
    const { r, at: { u, v } } = this.config.tree;
    return this.pose !== 'watch' && hypot(at.u - u, at.v - v) <= r + this.config.aimRadius ? 0 : undefined;
  }

  /** 瞪著的時候開槍：少算一下 */
  scold(): void {
    this.hits = Math.max(0, this.hits - 1);
  }

  protected prize(): number {
    if (this.hits <= this.peak) return 0;
    this.peak = this.hits;
    return this.config.tree.tickets;
  }
}

/** 溫泉蛋魔王：把轉動的蛋殼一片片打掉，只打得到正面的。 */
export class Egg extends Gallery {
  readonly rate = this.config.egg.rate;
  readonly need = this.config.egg.need;
  protected readonly seconds = this.config.egg.seconds;
  protected readonly bonus = this.config.egg.bonus;
  /** 每一片還在不在，一排一排往下數 */
  readonly shell: boolean[] = Array.from({ length: this.config.egg.rows.length * this.config.egg.columns }, () => true);
  /** 轉到哪裡，單位是弧度 */
  angle = 0;

  override begin(): void {
    super.begin();
    this.shell.fill(true);
    this.angle = 0;
  }

  override tick(dt: number): 'tap' | 'gone' | undefined {
    this.angle += this.config.egg.speed * dt;
    return super.tick(dt);
  }

  /** 這一片朝向哪裡，單位是弧度；0 是正對著你。上下兩排錯開半片 */
  turned(index: number): number {
    const { columns } = this.config.egg;
    return this.angle + ((index % columns) + (Math.floor(index / columns) % 2) / 2) * ((2 * Math.PI) / columns);
  }

  /** 轉到正面，看得到也打得到 */
  facing(index: number): boolean {
    return cos(this.turned(index)) > this.config.egg.front;
  }

  spot(index: number): Aim {
    const { center, rows, columns } = this.config.egg;
    const row = rows[Math.floor(index / columns)]!;
    return { u: center.u + row.r * sin(this.turned(index)), v: center.v + row.v };
  }

  get open(): Aim[] {
    return this.shell.flatMap((on, i) => (on && this.facing(i) ? [this.spot(i)] : []));
  }

  shoot(at: Aim): number | undefined {
    const reach = this.config.egg.r + this.config.aimRadius;
    let best: number | undefined;
    let least = reach;
    // 蛋殼排得很密，算最靠近準星的那一片
    this.shell.forEach((on, i) => {
      if (!on || !this.facing(i)) return;
      const { u, v } = this.spot(i);
      const gap = hypot(at.u - u, at.v - v);
      if (gap <= least) [best, least] = [i, gap];
    });
    if (best !== undefined) this.shell[best] = false;
    return best;
  }

  protected prize(): number {
    return this.config.egg.tickets;
  }
}

export type AnyBoss = TeaBoss | Octopus | Seer | Dragon | Pitcher | Storm | Tree | Egg;
export function createBoss(config: GameConfig, rng: Rng): AnyBoss {
  switch (config.boss.kind) {
    case 'tea': return new TeaBoss(config);
    case 'octopus': return new Octopus(config, rng);
    case 'seer': return new Seer(config);
    case 'dragon': return new Dragon(config, rng);
    case 'pitcher': return new Pitcher(config, rng);
    case 'storm': return new Storm(config);
    case 'tree': return new Tree(config, rng);
    case 'egg': return new Egg(config);
  }
}
