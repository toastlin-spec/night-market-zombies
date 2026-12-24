import { Ally } from './ally';
import { CONFIG, type GameConfig, type MonsterKind, type SpecialWeapon, type TargetKind, type WeaponKind } from '../config';
import type { Route } from '../config/station';
import { createBoss, Gallery, Seer, TeaBoss, type AnyBoss } from './boss';
import { inCircle, isMonster, pickTarget, within } from './geometry';
import { Jackpot } from './jackpot';
import { Ledger } from './ledger';
import { Mission } from './mission';
import { createRng, type Rng } from './rng';
import { Launcher } from './rocket';
import { advance, between } from './route';
import { Train } from './train';
import type { Aim, CrateReward, GameEvent, PlayerInput, Spot, Target } from './types';

export const TICKS_PER_SECOND = 60;
const DT = 1 / TICKS_PER_SECOND;

export interface Player {
  readonly index: number;
  /** 只有隊友的座位才有 */
  readonly ally: Ally | undefined;
  aim: Aim;
  readonly ledger: Ledger;
  readonly launcher: Launcher;
  readonly mission: Mission;
  weapon: WeaponKind;
  /** 特殊武器剩餘秒數；普通槍為 0 */
  weaponLeft: number;
  /** 還要幾格才能再射擊 */
  cooldown: number;
  /** 還有幾秒不能開槍（魔王或挑戰剛結束） */
  lock: number;
  /** 距離上次開槍幾秒 */
  sinceShot: number;
}

const spot = ({ x, y, dist }: Spot): Spot => ({ x, y, dist });

interface Blast {
  player: Player;
  /** 由導彈引爆，彩票不再替導彈充能 */
  byRocket: boolean;
  x: number;
  y: number;
  dist: number;
  left: number;
  radius: number;
  damage: number;
  small?: true;
}

/** 一群怪裡還沒出場的，依序從同一個地方走出來 */
interface Waiting { kind: TargetKind; route: Route; t: number; left: number }

/** 遊戲規則。不認得畫面、聲音或瀏覽器，每次 step 前進 1/60 秒。 */
export class Game {
  readonly config: GameConfig;
  readonly players: Player[] = [];
  /** 真人；補給、魔王、結束條件都只看他們 */
  readonly humans: readonly Player[];
  readonly boss: AnyBoss;
  readonly jackpot: Jackpot;
  readonly train: Train | undefined;
  targets: Target[] = [];
  phase: 'playing' | 'over' = 'playing';
  time = 0;

  private readonly rng: Rng;
  private events: GameEvent[] = [];
  private blasts: Blast[] = [];
  private queue: Waiting[] = [];
  private nextId = 1;
  private spawnIn = 0;
  /** 還要再開槍幾秒才有下一個補給 */
  private crateIn: number;
  private airdropIn: number;
  private overIn: number;

  constructor(opts: { seed: number; config?: GameConfig; playerCount?: number; allies?: number }) {
    this.config = opts.config ?? CONFIG;
    this.rng = createRng(opts.seed);
    this.boss = createBoss(this.config, this.rng);
    this.jackpot = new Jackpot(this.config, this.rng);
    this.train = this.config.train && new Train(this.config.train, this.config.prefillSeconds);
    this.crateIn = this.rollCrateGap();
    this.airdropIn = this.config.airdrop.every;
    this.overIn = this.config.overDelay;
    const people = opts.playerCount ?? 1;
    const seats = this.config.ally.seats.slice(0, opts.allies ?? 0);
    for (let index = 0; index < people + seats.length; index++) {
      const seat = seats[index - people];
      const player: Player = {
        index, ally: seat && new Ally(this.config, seat, this.rng), aim: { u: 0, v: 100 }, ledger: new Ledger(), launcher: new Launcher(this.config), mission: new Mission(this.config, this.rng),
        weapon: 'pistol', weaponLeft: 0, cooldown: 0, lock: 0, sinceShot: Infinity,
      };
      this.players.push(player);
      if (seat) continue;
      player.ledger.add('coins', 'start', this.config.coins);
      this.insertCoin(player);
    }
    this.humans = this.players.slice(0, people);
    for (let i = 0; i < this.config.prefillSeconds * TICKS_PER_SECOND; i++) {
      this.crateIn -= DT;
      this.updateSpawns();
      this.updateTargets();
    }
    this.events = [];
  }

  step(inputs: readonly PlayerInput[]): void {
    if (this.phase === 'over') return;
    this.time += DT;
    for (const player of this.humans) {
      const input = inputs[player.index];
      if (!input) continue;
      player.aim = { u: input.u, v: input.v };
      if (input.coin) this.insertCoin(player);
    }
    // 魔王或挑戰進行時整條街停住
    if (this.boss.active) return this.updateBoss(inputs);
    if (this.jackpot.active) return this.updateJackpot(inputs);
    this.updateSpawns();
    this.updateTargets();
    for (const player of this.players) {
      const input = player.ally ? player.ally.input(this, player) : inputs[player.index];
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

  /** 真人正在射擊。停火時魔王和獎池都不累積，乾等不會有好處 */
  private get fighting(): boolean {
    return this.humans.some((p) => p.sinceShot < this.config.boss.idleAfter);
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
    const spec = isMonster(kind) ? monsters[kind] : undefined;
    const body = spec ?? (air ? airdrop : crate);
    const half = air ? airdrop.halfWidth : street.halfWidth;
    const lane = at.x ?? (this.rng() * 2 - 1) * half;
    const sidle = spec?.sidle;
    const aside = at.from === 'side' || sidle !== undefined;
    const edge = Math.sign(lane || 1) * side.x;
    const size = spec?.grow?.[0] ?? 1;
    const start = air ? airdrop.dist : aside ? side.minDist + this.rng() * (side.maxDist - side.minDist) : street.far;
    const target: Target = {
      id: this.nextId++,
      kind,
      hp: body.hp,
      x: sidle !== undefined ? at.x ?? edge : aside ? edge : lane,
      lane: sidle !== undefined ? -edge : lane,
      y: at.y ?? (air ? airdrop.fromY : 0),
      dist: at.dist ?? start,
      w: body.w * size,
      h: body.h * size,
      speed: 'cross' in body ? (street.far - street.near) / body.cross : 0,
      ...(sidle !== undefined && { pace: sidle }),
      age: 0,
      look: this.rng(),
    };
    this.targets.push(target);
    this.events.push({ type: 'spawn', id: target.id, kind, x: target.x, y: target.y, dist: target.dist });
    return target;
  }

  /** 從路線的起點出場；t 是在兩條邊線之間的位置，0 到 1 */
  enter(kind: TargetKind, route: Route, t: number): Target {
    const path = between(route.rails, t);
    const target = this.spawn(kind, path[0]!);
    target.walk = { path, leg: 1 };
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
    const { guns } = this.config.special;
    return guns[Math.floor(this.rng() * guns.length)]!;
  }

  private insertCoin(player: Player): void {
    if (!player.ledger.spend('coins', 'insert', 1)) return;
    player.ledger.add('ammo', 'coin', this.config.shotsPerCoin);
    this.events.push({ type: 'coin', player: player.index });
  }

  private updateSpawns(): void {
    const { spawn, routes } = this.config;
    if (routes) this.updateQueue(routes);
    this.spawnIn -= DT;
    if (this.spawnIn <= 0 && this.groundCount() < spawn.cap) {
      this.spawnIn = spawn.every;
      if (routes) this.spawnGroup(routes);
      else if (this.crateIn <= 0) {
        this.crateIn += this.rollCrateGap();
        this.spawn('crate');
      } else this.spawn(this.rollKind(), this.rng() < this.config.side.chance ? { from: 'side' } : {});
    }
    if (this.airdropIn <= 1e-9) {
      this.airdropIn += this.config.airdrop.every;
      this.spawn('airdrop');
    }
  }

  /** 有路線的場景：箱子時間到就出箱子，否則抽一種怪，一次出一群 */
  private spawnGroup(routes: readonly Route[]): void {
    const { spawn, crate, monsters } = this.config;
    const kind = this.crateIn <= 0 ? 'crate' : this.rollKind();
    const size = (kind === 'crate' ? crate.group : monsters[kind].group) ?? 1;
    if (kind === 'crate') for (let i = 0; i < size; i++) this.crateIn += this.rollCrateGap();
    const open = routes.filter((r) => !r.door && r.kinds.includes(kind));
    this.line(kind, size, open[Math.floor(this.rng() * open.length)]!, 0);
    this.spawnIn = spawn.every * size;
  }

  /** 排成一列，前後隔一個身體 */
  private line(kind: MonsterKind | 'crate', size: number, route: Route, delay: number): void {
    const { w, pace } = kind === 'crate' ? this.config.crate : this.config.monsters[kind];
    const t = this.rng();
    for (let i = 0; i < size; i++) this.queue.push({ kind, route, t, left: delay + (i * w * 1.1) / pace! });
  }

  /** 列車開門或天燈齊放時，每個門放出幾隻；整體出怪的速度不變 */
  private updateQueue(routes: readonly Route[]): void {
    const stage = this.train?.tick(DT);
    if (stage) this.events.push({ type: 'train', stage });
    if (stage === 'open') {
      const { crowd } = this.train!.spec;
      for (const route of routes) {
        if (!route.door) continue;
        for (let i = 0; i < crowd; i++) this.line(route.kinds[Math.floor(this.rng() * route.kinds.length)]!, 1, route, 0.4 + i * 0.9);
        this.spawnIn += crowd * this.config.spawn.every;
      }
    }
    if (this.queue.length === 0) return;
    for (const w of this.queue) w.left -= DT;
    const due = this.queue.filter((w) => w.left <= 0);
    if (due.length === 0) return;
    this.queue = this.queue.filter((w) => w.left > 0);
    for (const { kind, route, t } of due) this.enter(kind, route, t);
  }

  private rollCrateGap(): number {
    return this.config.crate.every * (0.5 + this.rng());
  }

  private groundCount(): number {
    let n = this.queue.length;
    for (const t of this.targets) if (t.kind !== 'airdrop') n++;
    return n;
  }

  private rollKind(): MonsterKind {
    const entries = Object.entries(this.config.spawn.weights) as [MonsterKind, number][];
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
      } else if (t.stay !== undefined) {
        t.stay -= DT;
        if (t.stay > 1e-9) continue;
        gone.push(t);
        this.events.push({ type: 'boss', stage: 'gone' });
      } else if (t.frozen) {
        t.frozen = Math.max(0, t.frozen - DT);
      } else if (t.walk) {
        const { leg, ...at } = advance(t, t.walk, this.paceOf(t) * DT, street.depthScale);
        Object.assign(t, at);
        t.walk.leg = leg;
        if (leg >= t.walk.path.length) gone.push(t);
      } else {
        t.dist -= t.speed * DT;
        const off = t.lane - t.x;
        if (off !== 0) t.x += Math.sign(off) * Math.min(Math.abs(off), (t.pace ?? side.speed) * DT);
        if (t.dist <= street.near || (t.pace !== undefined && t.x === t.lane)) gone.push(t);
      }
    }
    for (const t of gone) {
      this.remove(t);
      this.events.push({ type: 'escape', id: t.id });
    }
  }

  /** 沿路線走的怪每秒走多遠；橄欖球員血越少越快，舞獅停一下撲一下 */
  paceOf(t: Target): number {
    if (!isMonster(t.kind)) return this.config.crate.pace;
    const { pace = 0, charge = 0, hp, pounce } = this.config.monsters[t.kind];
    if (pounce) return this.leaping(t) ? (pace * (pounce[0] + pounce[1])) / pounce[1] : 0;
    return pace * (1 + charge * (1 - t.hp / hp));
  }

  /** 舞獅正在往前撲 */
  leaping(t: Target): boolean {
    const pounce = isMonster(t.kind) ? this.config.monsters[t.kind].pounce : undefined;
    return !!pounce && t.age % (pounce[0] + pounce[1]) >= pounce[0];
  }

  private updateBoss(inputs: readonly PlayerInput[]): void {
    const { boss } = this;
    if (boss.stage === 'tap') {
      for (const player of this.humans) {
        const input = inputs[player.index];
        if (boss instanceof Gallery) {
          const arm = boss.active && this.freeShot(player, input, boss.rate) ? boss.shoot(input) : undefined;
          if (arm !== undefined) this.hitBoss(player, { arm });
        } else if (boss instanceof TeaBoss) for (let n = boss.strikes(input, DT); n > 0 && boss.active; n--) this.hitBoss(player);
      }
    }
    const stage = boss.active ? boss.tick(DT) : 'broken';
    if (!stage) return;
    this.events.push({ type: 'boss', stage });
    if (stage === 'broken') this.lightLamp(this.humans[0]!);
    // 剛才還在連點，先停一下才不會浪費子彈
    if (stage !== 'tap') this.rest(this.config.boss.restSeconds);
  }

  private hitBoss(player: Player, extra: { arm?: number } = {}): void {
    const { boss } = this;
    const tickets = boss.hit();
    if (tickets) player.ledger.add('tickets', 'boss', tickets);
    this.events.push({ type: 'bossHit', player: player.index, hits: boss.hits, tickets, ...extra });
  }

  /** 章魚燒、花燈龍和射氣球共用：不耗子彈的普通槍。按著而且冷卻到了才開一槍。 */
  private freeShot(player: Player, input: PlayerInput | undefined, rate: number): input is PlayerInput {
    if (player.cooldown > 0) player.cooldown--;
    if (!input?.trigger || player.cooldown > 0) return false;
    player.cooldown = Math.round(TICKS_PER_SECOND / rate);
    this.events.push({ type: 'shot', player: player.index, weapon: 'pistol', bullets: [{ u: input.u, v: input.v }] });
    return true;
  }

  private updateJackpot(inputs: readonly PlayerInput[]): void {
    const { jackpot } = this;
    const stage = jackpot.tick(DT);
    if (jackpot.stage === 'shoot') {
      for (const player of this.humans) {
        const input = inputs[player.index];
        if (!this.freeShot(player, input, this.config.jackpot.rate)) continue;
        const { u, v } = input;
        const index = jackpot.shoot(input);
        if (index === undefined) continue;
        player.ledger.add('tickets', 'balloon', 1);
        this.events.push({ type: 'pop', player: player.index, index, u, v });
        if (!jackpot.full) continue;
        const tickets = jackpot.win();
        player.ledger.add('tickets', 'jackpot', tickets);
        this.events.push({ type: 'jackpot', stage: 'won', tickets });
        this.rest(this.config.jackpot.restSeconds);
        return;
      }
    }
    if (!stage) return;
    this.events.push({ type: 'jackpot', stage, tickets: 0 });
    if (stage === 'gone') this.rest(this.config.jackpot.restSeconds);
  }

  /** 暫時不能開槍 */
  private rest(seconds: number): void {
    for (const player of this.players) player.lock = seconds;
  }

  private lightLamp(player: Player): void {
    if (this.jackpot.light()) this.events.push({ type: 'lamp', player: player.index, lamps: this.jackpot.lamps });
  }

  /** 火箭環滿了就瞄準；其次是大獎挑戰，最後才是魔王。一次只進行一件。 */
  private startSpecials(): void {
    for (const { index, launcher } of this.humans) {
      if (!launcher.ready) continue;
      launcher.begin();
      this.events.push({ type: 'aim', player: index });
    }
    if (this.fighting) this.boss.clock += DT;
    if (this.humans.some((p) => p.launcher.busy)) return;
    if (this.jackpot.ready) {
      if (this.jackpot.wait(DT)) this.events.push({ type: 'jackpot', stage: 'enter', tickets: 0 });
      return;
    }
    if (!this.boss.due) return;
    this.boss.begin();
    this.events.push({ type: 'boss', stage: 'enter' });
    if (this.boss instanceof Seer) this.spawn('seer', this.config.seer.at).stay = this.config.seer.stay;
  }

  private updateAim(player: Player, input: PlayerInput | undefined): void {
    player.sinceShot += DT;
    const at = player.launcher.aim(input, DT);
    if (at) this.events.push({ type: 'launch', player: player.index, ...at });
  }

  private updateFlight(player: Player): void {
    const at = player.launcher.fly(DT);
    if (!at) return;
    this.events.push({ type: 'impact', player: player.index, ...at });
    const { radius, damage } = this.config.rocket;
    const caught = inCircle(this.targets, at.u, at.v, radius, this.config.camera);
    for (const t of caught) this.damage(player, t, damage, true);
    if (caught.length >= this.config.jackpot.rocketKills) this.lightLamp(player);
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
    if (!player.ally) {
      if (!player.ledger.spend('ammo', 'shot', 1)) {
        this.events.push({ type: 'empty', player: player.index });
        return;
      }
      this.crateIn -= 1 / spec.rate;
      this.airdropIn -= 1 / spec.rate;
    }
    player.sinceShot = 0;
    // 先發出射擊事件，畫面才會先看到子彈、再看到擊中
    const bullets: { u: number; v: number; hit?: number }[] = [];
    this.events.push({ type: 'shot', player: player.index, weapon, bullets });
    let shocked = false;
    for (const offset of spec.bullets) {
      const u = input.u + offset;
      const target = pickTarget(this.targets, u, input.v, this.config.aimRadius, this.config.camera);
      bullets.push(target ? { u, v: input.v, hit: target.id } : { u, v: input.v });
      if (weapon === 'firework') this.sparkle(player, { u, v: input.v }, target);
      if (!target) continue;
      const near = !isMonster(target.kind) ? [] : weapon === 'lightning' ? this.chainFrom(target) : weapon === 'ice' ? this.freeze(player, target) : [];
      this.damage(player, target, spec.damage);
      for (const t of near) this.damage(player, t, weapon === 'ice' ? this.config.ice.damage : this.config.chain.damage);
      if (target.stay === undefined || shocked) continue;
      shocked = true;
      this.shock(player, target);
    }
  }

  /** 煙火砲：打到哪裡就在哪裡炸開，沒打中怪也一樣 */
  private sparkle(player: Player, at: Aim, hit: Target | undefined): void {
    const { radius, damage } = this.config.firework;
    this.events.push({ type: 'firework', player: player.index, ...at });
    for (const t of inCircle(this.targets, at.u, at.v, radius, this.config.camera)) if (t !== hit) this.damage(player, t, damage);
  }

  /** 冰爆槍：打中的怪和附近幾隻一起結冰，回傳被波及的 */
  private freeze(player: Player, target: Target): Target[] {
    const { radius, count, seconds } = this.config.ice;
    const near = this.around(target, radius, count);
    const caught = [target, ...near].filter((t) => t.stay === undefined);
    for (const t of caught) t.frozen = seconds;
    this.events.push({ type: 'freeze', player: player.index, at: spot(target), ids: caught.map((t) => t.id) });
    return near;
  }

  /** 算命仙被打中，水晶球放電 */
  private shock(player: Player, seer: Target): void {
    const { radius, count, damage } = this.config.seer;
    const near = this.around(seer, radius, count);
    if (near.length === 0) return;
    this.events.push({ type: 'shock', player: player.index, id: seer.id, to: near.map((t) => ({ id: t.id, ...spot(t) })) });
    for (const t of near) this.damage(player, t, damage);
  }

  /** 附近最近的幾隻怪，不含自己 */
  private around(target: Target, radius: number, count: number): Target[] {
    return within(this.targets, target, radius, this.config.street).filter((t) => t !== target).slice(0, count);
  }

  private chainFrom(target: Target): Target[] {
    const { radius, count } = this.config.chain;
    const near = this.around(target, radius, count);
    if (near.length) this.events.push({ type: 'chain', from: spot(target), to: near.map(spot) });
    return near;
  }

  private damage(player: Player, target: Target, amount: number, byRocket = false): void {
    // 隊友引爆的炸彈也不能搶走算命仙
    if (player.ally && target.stay !== undefined) return;
    target.hp -= amount;
    if (!player.ally) target.claimed = this.time;
    this.events.push({ type: 'hit', player: player.index, id: target.id, damage: amount });
    if (target.hp > 0) return this.swell(target);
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
    if (!player.ally || this.fighting) this.jackpot.grow();
    if (target.stay !== undefined) {
      this.events.push({ type: 'boss', stage: 'broken' });
      this.lightLamp(this.humans[0]!);
    }
    this.goOff(player, target, kind, byRocket);
    if (player.ally) return;
    if (!byRocket) player.launcher.add(tickets);
    if (!player.mission.count(kind)) return;
    const bonus = player.mission.reward;
    player.ledger.add('tickets', 'mission', bonus);
    this.events.push({ type: 'mission', player: player.index, tickets: bonus });
    this.lightLamp(player);
  }

  /** 有些怪打倒後還會爆炸，或著火掉下來 */
  private goOff(player: Player, { x, y, dist, walk }: Target, kind: MonsterKind, byRocket: boolean): void {
    const { burst, crackle, drops } = this.config.monsters[kind];
    const { explosion, crackle: string, drop } = this.config;
    const at = { player, byRocket, x, y, dist };
    if (burst) this.blasts.push({ ...at, left: explosion.delay, radius: explosion.radius, damage: explosion.damage });
    if (crackle) string.radius.forEach((radius, i) => this.blasts.push({ ...at, left: explosion.delay + i * string.gap, radius, damage: string.damage, small: true }));
    if (!drops) return;
    // 天燈從哪裡升空，底下的地面就是那個高度
    const ground = walk?.path[0]?.y ?? 0;
    const left = Math.max(0.1, (y - ground) / drop.speed);
    this.blasts.push({ ...at, y: ground, left, radius: drop.radius, damage: drop.damage, small: true });
    this.events.push({ type: 'fall', x, y, dist, ground, seconds: left });
  }

  /** 河豚越打越大 */
  private swell(target: Target): void {
    const spec = isMonster(target.kind) ? this.config.monsters[target.kind] : undefined;
    if (!spec?.grow) return;
    const [from, to] = spec.grow;
    const size = from + (to - from) * (1 - target.hp / spec.hp);
    target.w = spec.w * size;
    target.h = spec.h * size;
  }

  private updateBlasts(): void {
    if (this.blasts.length === 0) return;
    const due: Blast[] = [];
    for (const b of this.blasts) {
      b.left -= DT;
      if (b.left <= 0) due.push(b);
    }
    if (due.length === 0) return;
    this.blasts = this.blasts.filter((b) => b.left > 0);
    for (const b of due) {
      this.events.push({ type: 'explode', x: b.x, y: b.y, dist: b.dist, ...(b.small && { small: b.radius }) });
      for (const t of within(this.targets, b, b.radius, this.config.street)) this.damage(b.player, t, b.damage, b.byRocket);
    }
  }

  private updateOver(): void {
    const spent =
      this.blasts.length === 0 && !this.boss.active && !this.jackpot.active && !this.jackpot.ready &&
      this.humans.every((p) => p.ledger.ammo === 0 && p.ledger.coins === 0 && !p.launcher.busy);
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
