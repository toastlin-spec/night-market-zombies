import { hypot } from './calc';
import { Ally } from './ally';
import { CONFIG, type GameConfig, type MonsterKind, type PerkId, type SpecialWeapon, type TargetKind, type WeaponKind } from '../config';
import { RAIL } from '../config/railway';
import type { Route } from '../config/station';
import { createBoss, Gallery, Seer, TeaBoss, Tree, type AnyBoss } from './boss';
import { inCircle, isMonster, pickTarget, weakAt, within } from './geometry';
import { Jackpot } from './jackpot';
import { Combo } from './combo';
import { Ledger } from './ledger';
import { Mission } from './mission';
import { Perks, type Offer } from './perks';
import { createRng, type Rng } from './rng';
import { Launcher } from './rocket';
import { advance, between } from './route';
import { Springs } from './springs';
import { Train } from './train';
import type { Aim, CrateReward, GameEvent, PlayerInput, Spot, Target, TrainStage } from './types';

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
  readonly combo: Combo;
  readonly perks: Perks;
  weapon: WeaponKind;
  /** 這一局每種強力武器拿過幾次，拿到第二次就進化 */
  readonly guns: Map<SpecialWeapon, number>;
  /** 特殊武器剩餘秒數；普通槍為 0 */
  weaponLeft: number;
  /** 拿到特殊武器時可以用幾秒 */
  weaponSeconds: number;
  /** 普通槍打中幾次了，漏電用 */
  static: number;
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
  steam?: true;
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
  readonly springs: Springs | undefined;
  targets: Target[] = [];
  phase: 'playing' | 'over' = 'playing';
  /** 等玩家選強化時，整條街停住 */
  offer: Offer | undefined;
  time = 0;

  /** 出怪用的亂數；以下幾組在一般場景都和它是同一組 */
  private readonly rng: Rng;
  /** 箱子和空投 */
  private readonly loot: Rng;
  private readonly crowd: Rng;
  private readonly looks: Rng;
  private events: GameEvent[] = [];
  private blasts: Blast[] = [];
  private queue: Waiting[] = [];
  private nextId = 1;
  private spawnIn = 0;
  /** 還要再開槍幾秒才有下一個補給 */
  private crateIn: number;
  private airdropIn: number;
  private overIn: number;
  /** 點亮燈籠後排隊等著選強化的玩家 */
  private picks: number[] = [];
  private offerIn: number;
  /** 起過幾陣風，決定往哪一邊吹 */
  private gusts = 0;
  /** 隊友合計打倒幾隻，請客用 */
  private helped = 0;

  /** fair：出怪、任務、箱子、魔王各用一組亂數。同樣的種子，不管怎麼玩，街上和車門各自出怪的順序都一樣，只有兩邊交錯的時間會變 */
  constructor(opts: { seed: number; config?: GameConfig; playerCount?: number; allies?: number; fair?: boolean }) {
    this.config = opts.config ?? CONFIG;
    this.rng = createRng(opts.seed);
    const stream = (salt: number): Rng => (opts.fair ? createRng(opts.seed ^ Math.imul(salt, 0x9e3779b1)) : this.rng);
    [this.loot, this.crowd, this.looks] = [stream(1), stream(2), stream(3)];
    this.boss = createBoss(this.config, stream(4));
    this.jackpot = new Jackpot(this.config, stream(5));
    this.train = this.config.train && new Train(this.config.train, this.config.prefillSeconds);
    this.springs = this.config.springs && new Springs(this.config.springs, this.config.camera);
    this.crateIn = this.rollCrateGap();
    this.airdropIn = this.config.airdrop.every;
    this.overIn = this.config.overDelay;
    this.offerIn = this.config.perks.delay;
    // 發牌另外用一組亂數，出怪的順序才不會跟著變
    const deal = createRng(opts.seed ^ 0x5bd1e995);
    const people = opts.playerCount ?? 1;
    const seats = this.config.ally.seats.slice(0, opts.allies ?? 0);
    for (let index = 0; index < people + seats.length; index++) {
      const seat = seats[index - people];
      const player: Player = {
        index, ally: seat && new Ally(this.config, seat, stream(10 + index)), aim: { u: 0, v: 100 }, ledger: new Ledger(), launcher: new Launcher(this.config), mission: new Mission(this.config, stream(20 + index)), combo: new Combo(this.config), perks: new Perks(this.config, deal),
        weapon: seat ? 'pistol' : this.config.only ?? 'pistol', guns: new Map(!seat && this.config.only ? [[this.config.only, 1]] : []), weaponLeft: 0, weaponSeconds: this.config.special.seconds, static: 0, cooldown: 0, lock: 0, sinceShot: Infinity,
      };
      this.players.push(player);
      if (seat) continue;
      player.ledger.add('coins', 'start', this.config.coins);
      this.insertCoin(player);
      for (let i = 0; i < this.config.perks.opening; i++) this.picks.push(index);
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
    for (const player of this.humans) {
      const input = inputs[player.index];
      if (!input) continue;
      player.aim = { u: input.u, v: input.v };
      if (input.coin) this.insertCoin(player);
    }
    if (this.offer) return this.updateOffer(this.offer, inputs[this.offer.player]?.pick);
    this.time += DT;
    // 魔王或挑戰進行時整條街停住
    if (this.boss.active) return this.updateBoss(inputs);
    if (this.jackpot.active) return this.updateJackpot(inputs);
    this.updateSpawns();
    this.updateTargets();
    for (const player of this.players) {
      const input = player.ally ? player.ally.input(this, player) : inputs[player.index];
      player.mission.tick(DT);
      player.combo.tick(DT);
      if (player.launcher.aiming) this.updateAim(player, input);
      else {
        this.updateWeapon(player);
        this.updateTrigger(player, input);
      }
      this.updateFlight(player);
    }
    this.updateBlasts();
    this.openOffer();
    if (!this.offer) this.startSpecials();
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
    const rng = spec ? this.rng : this.loot;
    const lane = at.x ?? (rng() * 2 - 1) * half;
    const sidle = spec?.sidle;
    const aside = at.from === 'side' || sidle !== undefined;
    const edge = Math.sign(lane || 1) * side.x;
    const aloft = spec?.aloft;
    const size = spec?.grow?.[0] ?? 1;
    const start = air ? airdrop.dist : aside ? side.minDist + rng() * (side.maxDist - side.minDist) : street.far;
    const target: Target = {
      id: this.nextId++,
      kind,
      hp: body.hp,
      x: sidle !== undefined ? at.x ?? edge : aside ? edge : lane,
      lane: sidle !== undefined ? -edge : lane,
      y: at.y ?? (air ? airdrop.fromY : aloft ? aloft[0] + rng() * (aloft[1] - aloft[0]) : 0),
      dist: at.dist ?? start,
      w: body.w * size,
      h: body.h * size,
      speed: 'cross' in body ? (street.far - street.near) / body.cross : 0,
      ...(sidle !== undefined && { pace: sidle }),
      age: 0,
      look: this.looks(),
    };
    this.targets.push(target);
    this.events.push({ type: 'spawn', id: target.id, kind, x: target.x, y: target.y, dist: target.dist });
    return target;
  }

  /** 從路線的起點出場；t 是在兩條邊線之間的位置，0 到 1 */
  enter(kind: TargetKind, route: Route, t: number): Target {
    const path = between(route.rails, t);
    const target = this.spawn(kind, path[0]!);
    target.walk = { path, leg: 1, ...(route.ride !== undefined && { ride: route.ride }) };
    return target;
  }

  giveWeapon(player: Player, weapon: SpecialWeapon): void {
    const times = (player.guns.get(weapon) ?? 0) + 1;
    player.guns.set(weapon, times);
    player.weapon = weapon;
    player.weaponLeft = this.config.only ? 0 : player.weaponSeconds;
    player.cooldown = 0;
    player.ledger.add('ammo', weapon, this.config.special.ammo[weapon]);
    this.events.push({ type: 'weapon', player: player.index, weapon, ...this.mark(player), ...(times === this.config.evolve.at && { now: true as const }) });
  }

  /** 手上的強力武器是不是特別版 */
  evolved({ weapon, guns }: Player): boolean {
    return weapon !== 'pistol' && (guns.get(weapon) ?? 0) >= this.config.evolve.at;
  }

  private mark(player: Player): { evolved?: true } {
    return this.evolved(player) ? { evolved: true } : {};
  }

  /** 弱點在準星平面上的位置；沒有弱點就是 undefined。畫面會傳入補到這一刻的位置 */
  weakOf(t: Target, at: Spot = t): (Aim & { r: number }) | undefined {
    if (!isMonster(t.kind)) return undefined;
    const { weak, w } = this.config.monsters[t.kind];
    return weak && weakAt({ ...t, x: at.x, y: at.y, dist: at.dist }, weak, w, this.leaping(t), this.config.camera);
  }

  private hitsWeak(t: Target, u: number, v: number): boolean {
    const at = this.weakOf(t);
    return !!at && hypot(at.u - u, at.v - v) <= at.r + this.config.weak.slack;
  }

  rollCrate(): CrateReward {
    return this.loot() < this.config.crate.gunChance ? this.rollGun() : 'ammo';
  }

  rollGun(): SpecialWeapon {
    const { guns } = this.config.special;
    return guns[Math.floor(this.loot() * guns.length)]!;
  }

  private insertCoin(player: Player): void {
    if (!player.ledger.spend('coins', 'insert', 1) && !this.borrow(player)) return;
    player.ledger.add('ammo', 'coin', this.config.shotsPerCoin);
    this.events.push({ type: 'coin', player: player.index });
  }

  /** 自己沒代幣、子彈也快用完時，借另一個人的一枚。只有一個人玩就沒得借 */
  private borrow(player: Player): boolean {
    if (player.ledger.ammo > this.config.lowAmmo) return false;
    const lender = this.lender(player);
    if (!lender?.ledger.spend('coins', 'lend', 1)) return false;
    player.ledger.add('coins', 'borrow', 1);
    player.ledger.spend('coins', 'insert', 1);
    this.events.push({ type: 'lend', player: lender.index, to: player.index });
    return true;
  }

  /** 還有代幣可以借出來的另一個人 */
  lender(player: Player): Player | undefined {
    return this.humans.find((p) => p !== player && p.ledger.coins > 0);
  }

  private updateSpawns(): void {
    const { spawn, routes } = this.config;
    const stage = this.train?.tick(DT);
    if (stage) this.events.push({ type: 'train', stage });
    if (stage === 'open') this.gusts++;
    if (routes) this.updateQueue(routes, stage);
    this.springs?.tick(DT).forEach((index) => this.events.push({ type: 'valve', index, stage: 'ready' }));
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
    const rng = kind === 'crate' ? this.loot : this.rng;
    this.line(kind, size, open[Math.floor(rng() * open.length)]!, 0, rng);
    this.spawnIn = spawn.every * size;
  }

  /** 排成一列，前後隔一個身體 */
  private line(kind: MonsterKind | 'crate', size: number, route: Route, delay: number, rng: Rng): void {
    const { w, pace } = kind === 'crate' ? this.config.crate : this.config.monsters[kind];
    const t = rng();
    for (let i = 0; i < size; i++) this.queue.push({ kind, route, t, left: delay + (i * w * 1.1) / pace! });
  }

  /** 列車開門或天燈齊放時，每個門放出幾隻；整體出怪的速度不變 */
  private updateQueue(routes: readonly Route[], stage: TrainStage | undefined): void {
    if (stage === 'open') {
      const { crowd } = this.train!.spec;
      for (const route of routes) {
        if (!route.door) continue;
        for (let i = 0; i < crowd; i++) this.line(route.kinds[Math.floor(this.crowd() * route.kinds.length)]!, 1, route, route.ride ? (i * RAIL.car) / route.ride : 0.4 + i * 0.9, this.crowd);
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
    return this.config.crate.every * (0.5 + this.loot());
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
    const { street, airdrop, side, gust } = this.config;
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
      } else if (t.frozen && !t.walk?.ride) {
        t.frozen = Math.max(0, t.frozen - DT);
      } else if (t.walk) {
        // 站在車上的就算結冰，也跟著車走
        if (t.frozen) t.frozen = Math.max(0, t.frozen - DT);
        const { leg, ...at } = advance(t, t.walk, this.paceOf(t) * DT, street.depthScale);
        Object.assign(t, at);
        t.walk.leg = leg;
        if (leg >= t.walk.path.length) gone.push(t);
      } else {
        if (gust) this.blow(t, gust);
        // 飄在半空中就不往前走
        if (!t.y || t.pace !== undefined) t.dist -= t.speed * DT;
        const off = t.lane - t.x;
        const pace = t.pace !== undefined ? t.pace * (gust && this.wind ? gust.faster : 1) : gust && Math.abs(t.x) <= street.halfWidth ? (this.wind ? 0 : gust.back) : side.speed;
        if (off !== 0) t.x += Math.sign(off) * Math.min(Math.abs(off), pace * DT);
        if (t.dist <= street.near || (t.pace !== undefined && t.x === t.lane)) gone.push(t);
      }
    }
    for (const t of gone) {
      this.remove(t);
      this.events.push({ type: 'escape', id: t.id });
    }
  }

  /** 現在往哪一邊吹：-1 是左、1 是右、0 是沒有風 */
  get wind(): -1 | 0 | 1 {
    return !this.config.gust || this.train?.stage !== 'open' ? 0 : this.gusts % 2 ? 1 : -1;
  }

  /** 預告中的下一陣風往哪一邊吹；沒有在預告是 0 */
  get breeze(): -1 | 0 | 1 {
    return !this.config.gust || this.train?.stage !== 'arrive' ? 0 : this.gusts % 2 ? -1 : 1;
  }

  /** 陣風：地上的怪被吹到同一邊擠成一堆，雨傘人飄起來 */
  private blow(t: Target, { push, lift, drop }: NonNullable<GameConfig['gust']>): void {
    if (t.pace !== undefined || !isMonster(t.kind)) return;
    const { wind } = this;
    if (wind) {
      // 每隻停在離路邊不一樣遠的地方，才不會疊在一起
      const edge = this.config.street.halfWidth - 230 * ((t.id * 0.618) % 1);
      const left = edge - t.x * wind;
      if (left > 0) t.x += wind * Math.min(left, push * DT);
    }
    const { float } = this.config.monsters[t.kind];
    if (float) t.y = wind ? Math.min(float, t.y + lift * DT) : Math.max(0, t.y - drop * DT);
  }

  /** 沿路線走的怪每秒走多遠；橄欖球員血越少越快，舞獅停一下撲一下 */
  paceOf(t: Target): number {
    if (t.walk?.ride) return t.walk.ride;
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

  /** 捕手正舉著手套 */
  guarding(t: Target): boolean {
    const guard = isMonster(t.kind) ? this.config.monsters[t.kind].guard : undefined;
    return !!guard && !t.frozen && t.age % (guard[0] + guard[1]) >= guard[0];
  }

  private updateBoss(inputs: readonly PlayerInput[]): void {
    const { boss } = this;
    if (boss.stage === 'tap') {
      for (const player of this.humans) {
        const input = inputs[player.index];
        if (boss instanceof Gallery) {
          if (!boss.active || !this.freeShot(player, input, boss.rate)) continue;
          const arm = boss.shoot(input);
          if (arm !== undefined) this.hitBoss(player, { arm });
          else if (boss instanceof Tree && boss.wary) this.scold(player, boss);
        } else if (boss instanceof TeaBoss) for (let n = boss.strikes(input, DT, player.index); n > 0 && boss.active; n--) this.hitBoss(player);
      }
    }
    const stage = boss.active ? boss.tick(DT) : 'broken';
    if (!stage) return;
    this.events.push({ type: 'boss', stage });
    if (stage === 'broken') this.lightLamp(this.behindInPerks());
    // 剛才還在連點，先停一下才不會浪費子彈
    if (stage !== 'tap') this.rest(this.config.boss.restSeconds);
  }

  /** 神木瞪著的時候開槍，少算一下、停手一會兒 */
  private scold(player: Player, boss: Tree): void {
    boss.scold();
    player.cooldown = Math.round(TICKS_PER_SECOND * this.config.tree.caught);
    this.events.push({ type: 'caught', player: player.index, hits: boss.hits });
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
        // 一起射破的，獎池平分
        const share = Math.ceil(jackpot.win() / this.humans.length);
        for (const { ledger } of this.humans) ledger.add('tickets', 'jackpot', share);
        this.events.push({ type: 'jackpot', stage: 'won', tickets: share * this.humans.length });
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
    if (!this.jackpot.light()) return;
    this.events.push({ type: 'lamp', player: player.index, lamps: this.jackpot.lamps });
    if (player.perks.open.length > 0) this.picks.push(player.index);
  }

  /** 選過最少強化的真人；一樣多就給前面的 */
  private behindInPerks(): Player {
    const count = ({ perks, index }: Player) => [...perks.taken.values()].reduce((n, level) => n + level, 0) + this.picks.filter((i) => i === index).length;
    return this.humans.reduce((least, p) => (count(p) < count(least) ? p : least));
  }

  /** 燈籠亮了一下子之後才發牌；導彈要先處理完。子彈和代幣都用完就不發，選了也用不到。 */
  private openOffer(): void {
    const index = this.picks[0];
    if (index === undefined || this.humans.some((p) => p.launcher.busy)) return;
    this.offerIn -= DT;
    if (this.offerIn > 1e-9) return;
    this.offerIn = this.config.perks.delay;
    this.picks.shift();
    const cards = this.humans.every((p) => p.ledger.ammo === 0 && p.ledger.coins === 0) ? [] : this.players[index]!.perks.draw();
    if (cards.length === 0) return;
    this.offer = { player: index, cards, age: 0 };
    this.events.push({ type: 'offer', player: index, cards });
  }

  private updateOffer(offer: Offer, pick: number | undefined): void {
    offer.age += DT;
    const perk = pick === undefined ? undefined : offer.cards[pick];
    if (!perk || offer.age < this.config.perks.guard) return;
    this.offer = undefined;
    this.givePerk(this.players[offer.player]!, perk);
  }

  /** 立刻生效的在這裡處理；其他強化用到時才查等級 */
  givePerk(player: Player, perk: PerkId): void {
    const { ammo, long, charge, blast } = this.config.perks;
    const level = player.perks.add(perk);
    if (perk === 'ammo') player.ledger.add('ammo', 'perk', ammo.bullets);
    if (perk === 'long') player.weaponSeconds += long.seconds;
    if (perk === 'charge') player.launcher.boost += charge.faster;
    if (perk === 'blast') player.launcher.radius *= blast.wider;
    if (perk === 'steady') player.combo.guard = 0;
    this.events.push({ type: 'perk', player: player.index, perk, level });
  }

  /** 火箭環滿了就瞄準；其次是大獎挑戰，最後才是魔王。一次只進行一件。 */
  private startSpecials(): void {
    for (const { index, launcher } of this.humans) {
      if (!launcher.ready) continue;
      launcher.begin();
      this.events.push({ type: 'aim', player: index });
    }
    if (this.fighting) this.boss.clock += DT;
    if (this.humans.some((p) => p.launcher.busy) || this.picks.length > 0) return;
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
    const caught = inCircle(this.targets, at.u, at.v, player.launcher.radius, this.config.camera);
    for (const t of caught) this.damage(player, t, this.config.rocket.damage, true);
    if (caught.length >= this.config.jackpot.rocketKills) this.lightLamp(player);
  }

  private updateWeapon(player: Player): void {
    // 沒子彈時倒數暫停，等玩家投幣
    if (player.weapon === 'pistol' || this.config.only || player.ledger.ammo === 0) return;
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
    const mark = this.mark(player);
    const { evolve } = this.config;
    const spec = weapon !== 'pistol' && mark.evolved ? evolve.weapons[weapon] : this.config.weapons[weapon];
    const { chain, ice, firework } = mark.evolved ? evolve : this.config;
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
    this.events.push({ type: 'shot', player: player.index, weapon, bullets, ...mark });
    let [shocked, landed] = [false, false];
    const land = () => {
      if (!landed && !player.ally && player.combo.hit()) this.events.push({ type: 'combo', player: player.index, times: player.combo.times, count: player.combo.count });
      landed = true;
    };
    for (const offset of spec.bullets) {
      const u = input.u + offset;
      let target = pickTarget(this.targets, u, input.v, this.config.aimRadius, this.config.camera);
      const valve = player.ally ? undefined : this.springs?.at(u, input.v, this.config.aimRadius, target?.dist);
      if (valve !== undefined) {
        target = undefined;
        land();
        this.turn(player, valve);
      }
      bullets.push(target ? { u, v: input.v, hit: target.id } : { u, v: input.v });
      const caught = weapon === 'firework' ? this.sparkle(player, { u, v: input.v }, target, firework.radius, mark) : [];
      // 先記連擊再扣血，剛好升級的這一發就算新的倍數
      if (target || caught.length > 0) land();
      for (const t of caught) this.damage(player, t, firework.damage);
      if (!target) continue;
      const near = !isMonster(target.kind) ? [] : weapon === 'lightning' ? this.chainFrom(target, chain) : weapon === 'ice' ? this.freeze(player, target, ice, mark) : [];
      const behind = weapon === 'pistol' ? this.behind(player, target, { u, v: input.v }) : [];
      const weak = !player.ally && !this.guarding(target) && this.hitsWeak(target, u, input.v);
      if (!weak && this.guarding(target)) this.events.push({ type: 'hit', player: player.index, id: target.id, damage: 0, blocked: true });
      else this.damage(player, target, spec.damage * (weak ? this.config.weak.times : 1), false, weak);
      for (const t of near) this.damage(player, t, weapon === 'ice' ? ice.damage : chain.damage);
      for (const t of behind) this.damage(player, t, spec.damage);
      if (weapon === 'pistol') this.leak(player, target);
      if (target.stay === undefined || shocked) continue;
      shocked = true;
      this.shock(player, target);
    }
    // 開關打開的那一刻手通常還按著，不算射空
    if (landed || player.ally || this.springs?.covers(input.u, input.v, this.config.aimRadius)) return;
    const { times } = player.combo;
    const count = player.combo.miss();
    if (count > 0 && times > 1) this.events.push({ type: 'combo', player: player.index, times: 1, count });
  }

  /** 打中溫泉開關；打開後熱水噴出來，附近的怪算這個人打倒的 */
  private turn(player: Player, index: number): void {
    const springs = this.springs!;
    const { spots, delay, radius, damage } = springs.spec;
    const open = springs.hit(index);
    this.events.push({ type: 'valve', index, stage: open ? 'open' : 'hit' });
    if (open) this.blasts.push({ player, byRocket: false, ...spots[index]!.vent, y: 0, left: delay, radius, damage, steam: true });
  }

  /** 竹籤穿透：同一個位置上，後面的幾隻 */
  private behind(player: Player, target: Target, { u, v }: Aim): Target[] {
    const out: Target[] = [];
    for (let i = 0; i < player.perks.level('pierce') * this.config.perks.pierce.extra; i++) {
      const next = pickTarget(this.targets.filter((t) => t !== target && !out.includes(t)), u, v, this.config.aimRadius, this.config.camera);
      if (next) out.push(next);
    }
    return out;
  }

  /** 漏電延長線：普通槍打中幾次就電到附近的怪；旁邊沒有怪就先存著 */
  private leak(player: Player, target: Target): void {
    const { every, radius, count, damage } = this.config.perks.chain;
    const need = every[player.perks.level('chain') - 1];
    if (need === undefined || ++player.static < need) return;
    const near = this.around(target, radius, count);
    if (near.length === 0) return;
    player.static = 0;
    this.events.push({ type: 'chain', from: spot(target), to: near.map(spot) });
    for (const t of near) this.damage(player, t, damage);
  }

  /** 煙火砲：打到哪裡就在哪裡炸開，沒打中怪也一樣；回傳被波及的 */
  private sparkle(player: Player, at: Aim, hit: Target | undefined, radius: number, mark: { evolved?: true }): Target[] {
    this.events.push({ type: 'firework', player: player.index, ...at, ...mark });
    return inCircle(this.targets, at.u, at.v, radius, this.config.camera).filter((t) => t !== hit);
  }

  /** 冰爆槍：打中的怪和附近幾隻一起結冰，回傳被波及的 */
  private freeze(player: Player, target: Target, { radius, count, seconds }: GameConfig['ice'], mark: { evolved?: true }): Target[] {
    const near = this.around(target, radius, count);
    const caught = [target, ...near].filter((t) => t.stay === undefined);
    for (const t of caught) t.frozen = seconds;
    this.events.push({ type: 'freeze', player: player.index, at: spot(target), ids: caught.map((t) => t.id), ...mark });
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

  private chainFrom(target: Target, { radius, count }: GameConfig['chain']): Target[] {
    const near = this.around(target, radius, count);
    if (near.length) this.events.push({ type: 'chain', from: spot(target), to: near.map(spot) });
    return near;
  }

  private damage(player: Player, target: Target, amount: number, byRocket = false, weak = false): void {
    // 隊友引爆的炸彈也不能搶走算命仙
    if (player.ally && target.stay !== undefined) return;
    target.hp -= amount;
    if (!player.ally) target.claimed = this.time;
    this.events.push({ type: 'hit', player: player.index, id: target.id, damage: amount, ...(weak && { weak: true as const }) });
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
    const worth = this.config.monsters[kind].tickets;
    const extra = player.ally ? 0 : worth * (player.combo.times - 1);
    const tip = byRocket ? this.config.perks.blast.tip * player.perks.level('blast') : 0;
    const tickets = worth + extra + tip;
    player.ledger.add('tickets', kind, worth);
    if (extra) player.ledger.add('tickets', 'combo', extra);
    if (tip) player.ledger.add('tickets', 'blast', tip);
    this.events.push({ type: 'kill', player: player.index, id, kind, tickets, x, y, dist, ...(byRocket && { rocket: true as const }) });
    if (!player.ally || this.fighting) this.jackpot.grow();
    if (target.stay !== undefined) {
      this.events.push({ type: 'boss', stage: 'broken' });
      this.lightLamp(this.behindInPerks());
    }
    this.goOff(player, target, kind, byRocket);
    if (player.ally) return this.treat();
    // 充能看原本的張數，連擊不會讓導彈來得更快
    if (!byRocket) player.launcher.add(worth);
    if (!player.mission.count(kind)) return;
    const bonus = player.mission.reward;
    player.ledger.add('tickets', 'mission', bonus);
    this.events.push({ type: 'mission', player: player.index, tickets: bonus });
    this.lightLamp(player);
  }

  /** 隊友請客：隊友打倒幾隻就請一次 */
  private treat(): void {
    const { every, tickets } = this.config.perks.share;
    if (++this.helped % every !== 0) return;
    for (const { index, perks, ledger } of this.humans) {
      const gift = tickets[perks.level('share') - 1];
      if (gift === undefined) continue;
      ledger.add('tickets', 'share', gift);
      this.events.push({ type: 'treat', player: index, tickets: gift });
    }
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
      this.events.push({ type: 'explode', x: b.x, y: b.y, dist: b.dist, ...(b.small && { small: b.radius }), ...(b.steam && { steam: true as const }) });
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
