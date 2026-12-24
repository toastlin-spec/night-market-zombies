import { CONFIG, type GameConfig, type MonsterKind, type TargetKind, type WeaponKind } from '../config';
import { pickTarget } from './geometry';
import { Ledger } from './ledger';
import { createRng, type Rng } from './rng';
import type { CrateReward, GameEvent, PlayerInput, Target } from './types';

export const TICKS_PER_SECOND = 60;
const DT = 1 / TICKS_PER_SECOND;

export interface Player {
  readonly index: number;
  readonly ledger: Ledger;
  weapon: WeaponKind;
  /** 特殊武器剩餘秒數；普通槍為 0 */
  weaponLeft: number;
  /** 還要幾格才能再射擊 */
  cooldown: number;
}

interface Blast {
  player: Player;
  x: number;
  y: number;
  dist: number;
  left: number;
}

const isMonster = (kind: TargetKind): kind is MonsterKind => kind !== 'crate' && kind !== 'airdrop';

/** 遊戲規則。不認得畫面、聲音或瀏覽器，每次 step 前進 1/60 秒。 */
export class Game {
  readonly config: GameConfig;
  readonly players: Player[] = [];
  targets: Target[] = [];
  phase: 'playing' | 'over' = 'playing';
  time = 0;

  private readonly rng: Rng;
  private events: GameEvent[] = [];
  private blasts: Blast[] = [];
  private nextId = 1;
  private spawnIn = 0;
  private airdropIn: number;
  private overIn: number;

  constructor(opts: { seed: number; config?: GameConfig; playerCount?: number }) {
    this.config = opts.config ?? CONFIG;
    this.rng = createRng(opts.seed);
    this.airdropIn = this.config.airdrop.every;
    this.overIn = this.config.overDelay;
    for (let index = 0; index < (opts.playerCount ?? 1); index++) {
      const player: Player = { index, ledger: new Ledger(), weapon: 'pistol', weaponLeft: 0, cooldown: 0 };
      player.ledger.add('coins', 'start', this.config.coins);
      this.players.push(player);
      this.insertCoin(player);
    }
    for (let i = 0; i < this.config.prefillSeconds * TICKS_PER_SECOND; i++) {
      this.updateSpawns();
      this.updateTargets();
    }
    this.events = [];
  }

  step(inputs: readonly PlayerInput[]): void {
    if (this.phase === 'over') return;
    this.time += DT;
    this.updateSpawns();
    this.updateAirdrop();
    this.updateTargets();
    for (const player of this.players) {
      const input = inputs[player.index];
      if (input?.coin) this.insertCoin(player);
      this.updateWeapon(player);
      this.updateTrigger(player, input);
    }
    this.updateBlasts();
    this.updateOver();
  }

  /** 取走這段期間發生的事，供畫面與音效使用。 */
  drainEvents(): GameEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  spawn(kind: TargetKind, at: Partial<Pick<Target, 'x' | 'y' | 'dist'>> & { from?: 'side' } = {}): Target {
    const { street, airdrop, crate, monsters, side } = this.config;
    const air = kind === 'airdrop';
    const body = air ? airdrop : kind === 'crate' ? crate : monsters[kind];
    const half = air ? airdrop.halfWidth : street.halfWidth;
    const lane = at.x ?? (this.rng() * 2 - 1) * half;
    const aside = at.from === 'side';
    const start = air ? airdrop.dist : aside ? side.minDist + this.rng() * (side.maxDist - side.minDist) : street.far;
    const target: Target = {
      id: this.nextId++,
      kind,
      hp: body.hp,
      x: aside ? Math.sign(lane || 1) * side.x : lane,
      lane,
      y: at.y ?? (air ? airdrop.fromY : 0),
      dist: at.dist ?? start,
      w: body.w,
      h: body.h,
      speed: 'cross' in body ? (street.far - street.near) / body.cross : 0,
      age: 0,
      look: this.rng(),
    };
    this.targets.push(target);
    this.events.push({ type: 'spawn', id: target.id, kind, x: target.x, y: target.y, dist: target.dist });
    return target;
  }

  giveWeapon(player: Player, weapon: 'gatling'): void {
    player.weapon = weapon;
    player.weaponLeft = this.config.gatlingSeconds;
    player.cooldown = 0;
    player.ledger.add('ammo', weapon, this.config.gatlingAmmo);
    this.events.push({ type: 'weapon', player: player.index, weapon });
  }

  rollCrate(): CrateReward {
    return this.rng() < this.config.crate.gunChance ? 'gatling' : 'ammo';
  }

  private insertCoin(player: Player): void {
    if (!player.ledger.spend('coins', 'insert', 1)) return;
    player.ledger.add('ammo', 'coin', this.config.shotsPerCoin);
    this.events.push({ type: 'coin', player: player.index });
  }

  private updateSpawns(): void {
    const { spawn } = this.config;
    this.spawnIn -= DT;
    if (this.spawnIn <= 0 && this.groundCount() < spawn.cap) {
      this.spawnIn = spawn.every;
      const kind = this.rollKind();
      this.spawn(kind, kind !== 'crate' && this.rng() < this.config.side.chance ? { from: 'side' } : {});
    }
  }

  private updateAirdrop(): void {
    this.airdropIn -= DT;
    if (this.airdropIn <= 1e-9) {
      this.airdropIn += this.config.airdrop.every;
      this.spawn('airdrop');
    }
  }

  private groundCount(): number {
    let n = 0;
    for (const t of this.targets) if (t.kind !== 'airdrop') n++;
    return n;
  }

  private rollKind(): MonsterKind | 'crate' {
    const entries = Object.entries(this.config.spawn.weights) as [MonsterKind | 'crate', number][];
    let roll = this.rng() * entries.reduce((sum, [, w]) => sum + w, 0);
    for (const [kind, weight] of entries) {
      roll -= weight;
      if (roll < 0) return kind;
    }
    return 'office';
  }

  private updateTargets(): void {
    const { street, airdrop, side } = this.config;
    const gone: Target[] = [];
    for (const t of this.targets) {
      t.age += DT;
      if (t.kind === 'airdrop') {
        t.y -= ((airdrop.fromY - airdrop.toY) / airdrop.life) * DT;
        if (t.age >= airdrop.life) gone.push(t);
      } else {
        t.dist -= t.speed * DT;
        const off = t.lane - t.x;
        if (off !== 0) t.x += Math.sign(off) * Math.min(Math.abs(off), side.speed * DT);
        if (t.dist <= street.near) gone.push(t);
      }
    }
    for (const t of gone) {
      this.remove(t);
      this.events.push({ type: 'escape', id: t.id });
    }
  }

  private updateWeapon(player: Player): void {
    // 沒子彈時倒數暫停，等玩家投幣
    if (player.weapon === 'pistol' || player.ledger.ammo === 0) return;
    player.weaponLeft -= DT;
    if (player.weaponLeft > 0) return;
    player.weapon = 'pistol';
    player.weaponLeft = 0;
    this.events.push({ type: 'weapon', player: player.index, weapon: 'pistol' });
  }

  private updateTrigger(player: Player, input: PlayerInput | undefined): void {
    if (player.cooldown > 0) player.cooldown--;
    if (!input?.trigger || player.cooldown > 0) return;
    const spec = this.config.weapons[player.weapon];
    player.cooldown = Math.round(TICKS_PER_SECOND / spec.rate);
    if (!player.ledger.spend('ammo', 'shot', 1)) {
      this.events.push({ type: 'empty', player: player.index });
      return;
    }
    // 先發出射擊事件，畫面才會先看到子彈、再看到擊中
    const bullets: { u: number; v: number; hit?: number }[] = [];
    this.events.push({ type: 'shot', player: player.index, weapon: player.weapon, bullets });
    for (const offset of spec.bullets) {
      const u = input.u + offset;
      const target = pickTarget(this.targets, u, input.v, this.config.aimRadius);
      bullets.push(target ? { u, v: input.v, hit: target.id } : { u, v: input.v });
      if (target) this.damage(player, target, spec.damage);
    }
  }

  private damage(player: Player, target: Target, amount: number): void {
    target.hp -= amount;
    this.events.push({ type: 'hit', id: target.id, damage: amount });
    if (target.hp > 0) return;
    this.remove(target);
    const { id, kind, x, y, dist } = target;
    if (!isMonster(kind)) {
      const reward = kind === 'airdrop' ? 'gatling' : this.rollCrate();
      const ammo = reward === 'gatling' ? this.config.gatlingAmmo : this.config.crate.ammo;
      this.events.push({ type: 'open', player: player.index, id, kind, reward, ammo, x, y, dist });
      if (reward === 'gatling') this.giveWeapon(player, 'gatling');
      else player.ledger.add('ammo', 'crate', ammo);
      return;
    }
    const { tickets } = this.config.monsters[kind];
    player.ledger.add('tickets', kind, tickets);
    this.events.push({ type: 'kill', player: player.index, id, kind, tickets, x, y, dist });
    if (kind === 'gas') this.blasts.push({ player, x, y, dist, left: this.config.explosion.delay });
  }

  private updateBlasts(): void {
    if (this.blasts.length === 0) return;
    const { damage, radius, depthScale } = this.config.explosion;
    const due: Blast[] = [];
    for (const b of this.blasts) {
      b.left -= DT;
      if (b.left <= 0) due.push(b);
    }
    if (due.length === 0) return;
    this.blasts = this.blasts.filter((b) => b.left > 0);
    for (const b of due) {
      this.events.push({ type: 'explode', x: b.x, y: b.y, dist: b.dist });
      const near = this.targets.filter(
        (t) => isMonster(t.kind) && Math.hypot(t.x - b.x, (t.dist - b.dist) * depthScale) <= radius,
      );
      for (const t of near) this.damage(b.player, t, damage);
    }
  }

  private updateOver(): void {
    const spent = this.blasts.length === 0 && this.players.every((p) => p.ledger.ammo === 0 && p.ledger.coins === 0);
    if (!spent) {
      this.overIn = this.config.overDelay;
      return;
    }
    this.overIn -= DT;
    if (this.overIn > 0) return;
    this.phase = 'over';
    this.events.push({ type: 'over' });
  }

  private remove(target: Target): void {
    this.targets = this.targets.filter((t) => t !== target);
  }
}
