import { CONFIG, type GameConfig, type MonsterKind, type SpecialWeapon, type TargetKind, type WeaponKind } from '../config';
import { Boss } from './boss';
import { isMonster, pickTarget, within } from './geometry';
import { Ledger } from './ledger';
import { Mission } from './mission';
import { createRng, type Rng } from './rng';
import { Launcher } from './rocket';
import type { CrateReward, GameEvent, PlayerInput, Target } from './types';

export const TICKS_PER_SECOND = 60;
export const SPECIAL_WEAPONS: readonly SpecialWeapon[] = ['gatling', 'shotgun', 'lightning'];
const DT = 1 / TICKS_PER_SECOND;

export interface Player {
  readonly index: number;
  readonly ledger: Ledger;
  readonly launcher: Launcher;
  readonly mission: Mission;
  weapon: WeaponKind;
  /** 特殊武器剩餘秒數；普通槍為 0 */
  weaponLeft: number;
  /** 還要幾格才能再射擊 */
  cooldown: number;
  /** 還有幾秒不能開槍（魔王剛離場） */
  lock: number;
  /** 距離上次開槍幾秒 */
  sinceShot: number;
}

interface Blast {
  player: Player;
  /** 由導彈引爆，彩票不再替導彈充能 */
  byRocket: boolean;
  x: number;
  y: number;
  dist: number;
  left: number;
}

/** 遊戲規則。不認得畫面、聲音或瀏覽器，每次 step 前進 1/60 秒。 */
export class Game {
  readonly config: GameConfig;
  readonly players: Player[] = [];
  readonly boss: Boss;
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
    this.boss = new Boss(this.config);
    this.airdropIn = this.config.airdrop.every;
    this.overIn = this.config.overDelay;
    for (let index = 0; index < (opts.playerCount ?? 1); index++) {
      const player: Player = {
        index, ledger: new Ledger(), launcher: new Launcher(this.config), mission: new Mission(this.config, this.rng),
        weapon: 'pistol', weaponLeft: 0, cooldown: 0, lock: 0, sinceShot: Infinity,
      };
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
    for (const player of this.players) if (inputs[player.index]?.coin) this.insertCoin(player);
    // 魔王在場時整條街停住
    if (this.boss.active) {
      this.updateBoss(inputs);
      return;
    }
    this.updateSpawns();
    this.updateAirdrop();
    this.updateTargets();
    for (const player of this.players) {
      const input = inputs[player.index];
      player.mission.tick(DT);
      if (player.launcher.aiming) this.updateAim(player, input);
      else {
        this.updateWeapon(player);
        this.updateTrigger(player, input);
      }
      this.updateFlight(player);
    }
    this.updateBlasts();
    this.startSpecials();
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

  giveWeapon(player: Player, weapon: SpecialWeapon): void {
    player.weapon = weapon;
    player.weaponLeft = this.config.special.seconds;
    player.cooldown = 0;
    player.ledger.add('ammo', weapon, this.config.special.ammo[weapon]);
    this.events.push({ type: 'weapon', player: player.index, weapon });
  }

  rollCrate(): CrateReward {
    return this.rng() < this.config.crate.gunChance ? this.rollGun() : 'ammo';
  }

  rollGun(): SpecialWeapon {
    return SPECIAL_WEAPONS[Math.floor(this.rng() * SPECIAL_WEAPONS.length)]!;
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

  private updateBoss(inputs: readonly PlayerInput[]): void {
    const { boss } = this;
    if (boss.stage === 'tap') {
      for (const player of this.players) {
        for (let n = boss.strikes(inputs[player.index], DT); n > 0 && boss.active; n--) {
          const tickets = boss.hit();
          if (tickets) player.ledger.add('tickets', 'boss', tickets);
          this.events.push({ type: 'bossHit', player: player.index, hits: boss.hits, tickets });
        }
      }
    }
    const stage = boss.active ? boss.tick(DT) : 'broken';
    if (!stage) return;
    this.events.push({ type: 'boss', stage });
    // 剛才還在連點，先停一下才不會浪費子彈
    if (stage !== 'tap') for (const player of this.players) player.lock = this.config.boss.restSeconds;
  }

  /** 火箭環滿了就瞄準；魔王要等所有導彈處理完。 */
  private startSpecials(): void {
    for (const { index, launcher } of this.players) {
      if (!launcher.ready) continue;
      launcher.begin();
      this.events.push({ type: 'aim', player: index });
    }
    if (this.players.some((p) => p.sinceShot < this.config.boss.idleAfter)) this.boss.clock += DT;
    if (!this.boss.due || this.players.some((p) => p.launcher.busy)) return;
    this.boss.begin();
    this.events.push({ type: 'boss', stage: 'enter' });
  }

  private updateAim(player: Player, input: PlayerInput | undefined): void {
    player.sinceShot += DT;
    const spot = player.launcher.aim(input, DT);
    if (spot) this.events.push({ type: 'launch', player: player.index, ...spot });
  }

  private updateFlight(player: Player): void {
    const spot = player.launcher.fly(DT);
    if (!spot) return;
    this.events.push({ type: 'impact', player: player.index, ...spot });
    const { radius, damage } = this.config.rocket;
    for (const t of within(this.targets, spot, radius, this.config.street.depthScale)) this.damage(player, t, damage, true);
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
    player.sinceShot += DT;
    if (player.lock > 0) player.lock -= DT;
    if (player.cooldown > 0) player.cooldown--;
    if (!input?.trigger || player.cooldown > 0 || player.lock > 1e-9) return;
    // 這一發可能打開箱子換了武器，剩下的子彈仍算原本的武器
    const { weapon } = player;
    const spec = this.config.weapons[weapon];
    player.cooldown = Math.round(TICKS_PER_SECOND / spec.rate);
    if (!player.ledger.spend('ammo', 'shot', 1)) {
      this.events.push({ type: 'empty', player: player.index });
      return;
    }
    player.sinceShot = 0;
    // 先發出射擊事件，畫面才會先看到子彈、再看到擊中
    const bullets: { u: number; v: number; hit?: number }[] = [];
    this.events.push({ type: 'shot', player: player.index, weapon, bullets });
    for (const offset of spec.bullets) {
      const u = input.u + offset;
      const target = pickTarget(this.targets, u, input.v, this.config.aimRadius);
      bullets.push(target ? { u, v: input.v, hit: target.id } : { u, v: input.v });
      if (!target) continue;
      const near = weapon === 'lightning' && isMonster(target.kind) ? this.chainFrom(target) : [];
      this.damage(player, target, spec.damage);
      for (const t of near) this.damage(player, t, this.config.chain.damage);
    }
  }

  private chainFrom(target: Target): Target[] {
    const { radius, count } = this.config.chain;
    const near = within(this.targets, target, radius, this.config.street.depthScale).filter((t) => t !== target).slice(0, count);
    const spot = ({ x, y, dist }: Target) => ({ x, y, dist });
    if (near.length) this.events.push({ type: 'chain', from: spot(target), to: near.map(spot) });
    return near;
  }

  private damage(player: Player, target: Target, amount: number, byRocket = false): void {
    target.hp -= amount;
    this.events.push({ type: 'hit', id: target.id, damage: amount });
    if (target.hp > 0) return;
    this.remove(target);
    const { id, kind, x, y, dist } = target;
    if (!isMonster(kind)) {
      const reward = kind === 'airdrop' ? this.rollGun() : this.rollCrate();
      const ammo = reward === 'ammo' ? this.config.crate.ammo : this.config.special.ammo[reward];
      this.events.push({ type: 'open', player: player.index, id, kind, reward, ammo, x, y, dist });
      if (reward === 'ammo') player.ledger.add('ammo', 'crate', ammo);
      else this.giveWeapon(player, reward);
      return;
    }
    const { tickets } = this.config.monsters[kind];
    player.ledger.add('tickets', kind, tickets);
    this.events.push({ type: 'kill', player: player.index, id, kind, tickets, x, y, dist });
    if (!byRocket) player.launcher.add(tickets);
    if (player.mission.count(kind)) {
      const bonus = this.config.mission.tickets;
      player.ledger.add('tickets', 'mission', bonus);
      this.events.push({ type: 'mission', player: player.index, tickets: bonus });
    }
    if (kind === 'gas') this.blasts.push({ player, byRocket, x, y, dist, left: this.config.explosion.delay });
  }

  private updateBlasts(): void {
    if (this.blasts.length === 0) return;
    const { damage, radius } = this.config.explosion;
    const due: Blast[] = [];
    for (const b of this.blasts) {
      b.left -= DT;
      if (b.left <= 0) due.push(b);
    }
    if (due.length === 0) return;
    this.blasts = this.blasts.filter((b) => b.left > 0);
    for (const b of due) {
      this.events.push({ type: 'explode', x: b.x, y: b.y, dist: b.dist });
      for (const t of within(this.targets, b, radius, this.config.street.depthScale)) this.damage(b.player, t, damage, b.byRocket);
    }
  }

  private updateOver(): void {
    const spent =
      this.blasts.length === 0 && !this.boss.active &&
      this.players.every((p) => p.ledger.ammo === 0 && p.ledger.coins === 0 && !p.launcher.busy);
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
