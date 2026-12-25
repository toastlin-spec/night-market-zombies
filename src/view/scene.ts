import * as Phaser from 'phaser';
import { CONFIG, SCENES, type SceneId, type TargetKind } from '../config';
import { Dragon, Gallery, Octopus, Seer, TeaBoss } from '../core/boss';
import type { Game } from '../core/game';
import { inCircle, isBig, isMonster, project, WAIST } from '../core/geometry';
import { advance } from '../core/route';
import type { Aim, GameEvent, Spot, Target } from '../core/types';
import { BossView } from './boss';
import { DragonView } from './dragon';
import { JackpotView } from './jackpot';
import { OctopusView } from './octopus';
import { drawBar, drawBlastZone, drawBolt, drawGauge, drawReticle, type Point } from './effects';
import { layoutFor, toAim, toScreen, type Layout } from './layout';
import { characterKey, CRATES, framesOf, isProp, skinIndex, type ArtKind } from './sprites';
import { baseArt, turretArt } from './skins';
import { ART, BOSS_ART, label, SEAT_COLORS, WEAK_ART, type Art } from './textures';
import { TrainView } from './train';

type Image = Phaser.GameObjects.Image;
interface Actor {
  kind: TargetKind;
  /** 貼圖的種類；每個場景的箱子長得不一樣 */
  art: ArtKind;
  skin: number;
  shadow: Image;
  body: Image;
  value: Image | undefined;
  /** 弱點上的靶心 */
  weak: Image | undefined;
  /** 被打中後的閃白與震動，1 遞減到 0 */
  hurt: number;
  phase: number;
  /** 出現在畫面上多久，用來淡入 */
  shown: number;
  /** 結冰時包住身體的冰塊 */
  ice: Image | undefined;
  /** 被水晶球電到後變黑，1 遞減到 0 */
  zap: number;
  /** 舞獅往前撲時離地的程度，0 到 1 */
  hop: number;
}
interface Bit {
  img: Image;
  vx: number;
  vy: number;
  gravity: number;
  spin: number;
  age: number;
  life: number;
  from: number;
  to: number;
}
/** 碎片種類：速度、壽命、大小變化。速度與大小都會再乘上遠近比例 */
const BITS = {
  smoke: { speed: 170, life: 0.5, from: 0.5, to: 1.3, gravity: -60, up: 0 },
  spark: { speed: 620, life: 0.36, from: 0.9, to: 0, gravity: 0, up: 0 },
  pearl: { speed: 760, life: 0.8, from: 0.75, to: 0.45, gravity: 1700, up: 420 },
  drop: { speed: 420, life: 0.55, from: 1, to: 0.4, gravity: 1500, up: 460 },
  shard: { speed: 520, life: 0.6, from: 0.9, to: 0.4, gravity: 1500, up: 380 },
  plank: { speed: 480, life: 0.75, from: 1.2, to: 0.6, gravity: 1700, up: 520 },
};
interface Bolt {
  from: Point;
  to: Point;
  left: number;
}
const BOLT_SECONDS = 0.2;
const SEAT_TINTS = SEAT_COLORS.map((c) => parseInt(c.slice(1), 16));

/** 隊友座位在畫面上的位置（像素） */
export interface Seat {
  /** 砲台轉軸；放不下砲台時是子彈射出的位置 */
  x: number;
  y: number;
  turret: boolean;
  /** 彩票飛往的位置 */
  goal: Point;
}

export interface Frame {
  game: Game;
  /** 尚未滿一格的時間，用來讓移動更平順 */
  lead: number;
  aim: Point;
  /** 畫面上的準星、砲台要不要顯示 */
  armed: boolean;
  delta: number;
}

const DEPTH = { train: 0.5, shadow: 1, street: 10, boss: 1900, fx: 2000, tracer: 2100, pop: 2200, turret: 2300, reticle: 2400, banner: 2500 };
const WALK_FPS: Record<TargetKind, number> = { office: 5, rider: 10, gas: 4.5, fat: 3.6, crab: 13, puffer: 5, lady: 6, dog: 12, bomb: 5, taxi: 9, rugby: 5, seer: 3, tourist: 5, lantern: 2, miner: 4, cracker: 6, stilt: 5, lion: 4, crate: 6, airdrop: 0 };
/** 有腳的怪走路時上下起伏、左右搖晃；其他的不會 */
const WADDLE = new Set<TargetKind>(['office', 'rider', 'gas', 'fat', 'puffer', 'lady', 'bomb', 'rugby', 'tourist', 'miner', 'cracker', 'stilt']);
/** 算命仙畫得比原圖大，才有魔王的樣子；大隻的怪頭上標出張數 */
const SEER_SIZE = 1.22;
const valueOf = (kind: TargetKind) => (isMonster(kind) && kind !== 'seer' && CONFIG.monsters[kind].tickets >= 4 ? CONFIG.monsters[kind].tickets : 0);
/** 算命仙兩個姿勢的水晶球位置 */
const BALLS = [{ x: 133, y: 149 }, { x: 128, y: 240 }];
const FIREWORK_TINTS = [0xff6b9a, 0xffd93b, 0x7fe3ff, 0x9dff8a, 0xc79bff];

/** 漁港右側的怪從水裡爬上岸：橫向位置在這段範圍內時，身體有一部分還在岸邊下方 */
const SHORE = { from: 500, to: CONFIG.side.x };
/** 遠處的怪染上的霧光顏色 */
const HAZE: Record<SceneId, [number, number, number]> = { street: [0xdc, 0xc0, 0xe8], harbor: [0xb4, 0xdc, 0xe6], station: [0xe2, 0xd8, 0xf2], hill: [0xe8, 0xc4, 0xc8] };
const ICE_TINT = 0xa8dcff;

/** 只負責把核心的狀態和事件畫出來，不做任何規則判斷。 */
export class StreetScene extends Phaser.Scene {
  layout: Layout = layoutFor(1280, 720);
  onReady: () => void = () => undefined;
  onFrame: (delta: number) => void = () => undefined;
  onShake: (x: number, y: number) => void = () => undefined;
  /** 彩票飛往計分板的位置（像素） */
  ticketGoal: Point = { x: 0, y: 0 };
  seats: Seat[] = [];
  calm = false;
  /** 兌獎所換上的砲台和準星 */
  private worn = { turret: 'turret-classic', reticle: 'reticle-classic' };
  private place: SceneId = 'street';
  private camera = CONFIG.camera;

  private actors = new Map<number, Actor>();
  private idle: Image[] = [];
  private turret!: Image;
  private base!: Image;
  private muzzle!: Image;
  private reticle!: Phaser.GameObjects.Graphics;
  private gauge!: Phaser.GameObjects.Graphics;
  private sparks!: Phaser.GameObjects.Graphics;
  private bars!: Phaser.GameObjects.Graphics;
  private train!: TrainView;
  /** 算命仙最後的位置，離場時的效果用 */
  private seerAt: Spot | undefined;
  private missile!: Image;
  private boss!: BossView;
  private octopus!: OctopusView;
  private dragon!: DragonView;
  private jackpot!: JackpotView;
  private mates: { img: Image; recoil: number }[] = [];
  private bolts: Bolt[] = [];
  private trail = 0;
  private bits: Bit[] = [];
  private recoil = 0;
  private shake = 0;
  private lastBlast = -10;
  /** 上次跳出「弱點！」的時間（毫秒），不要每一槍都跳 */
  private lastWeak = -1000;
  /** 放過幾發煙火，用來輪流換顏色 */
  private fired = 0;

  constructor(private readonly art: Art) {
    super('street');
  }

  create(): void {
    const walkers = new Set([...Object.keys(CONFIG.monsters), ...Object.values(CRATES), 'airdrop']);
    for (const [key, canvas] of this.art) if (!walkers.has(key.split('-')[0]!)) this.textures.addCanvas(key, canvas);
    this.loadWalkers();
    this.turret = this.add.image(0, 0, this.turretKey('pistol')).setOrigin(0.5, 200 / 256).setDepth(DEPTH.turret).setVisible(false);
    this.base = this.add.image(0, 0, this.baseKey()).setDepth(DEPTH.turret + 1).setVisible(false);
    this.muzzle = this.add.image(0, 0, 'bang').setDepth(DEPTH.turret - 1).setVisible(false);
    this.reticle = this.add.graphics().setDepth(DEPTH.reticle);
    this.gauge = this.add.graphics().setDepth(DEPTH.turret + 2);
    this.sparks = this.add.graphics().setDepth(DEPTH.tracer);
    this.bars = this.add.graphics().setDepth(DEPTH.fx - 1);
    this.train = new TrainView(this.add.graphics().setDepth(DEPTH.train));
    this.missile = this.add.image(0, 0, 'rocket').setDepth(DEPTH.tracer + 1).setVisible(false);
    this.boss = new BossView(this, DEPTH.boss);
    this.octopus = new OctopusView(this, DEPTH.boss);
    this.dragon = new DragonView(this, DEPTH.boss);
    this.jackpot = new JackpotView(this, DEPTH.boss);
    this.mates = SEAT_COLORS.map((_, i) => ({ img: this.add.image(0, 0, `turret-ally-${i}`).setOrigin(0.5, 200 / 256).setDepth(DEPTH.turret).setVisible(false), recoil: 0 }));
    this.onReady();
  }

  override update(_time: number, delta: number): void {
    this.onFrame(delta);
  }

  setLayout(layout: Layout): void {
    this.layout = layout;
  }

  /** 換場景：上一個場景的角色淡出，載入這個場景要用的貼圖。 */
  travel(to: SceneId): void {
    this.place = to;
    this.clear();
    this.loadWalkers();
  }

  /** 換上別的外觀；create 之前也可以呼叫 */
  dress({ turret, reticle }: { turret: string; reticle: string }): void {
    this.worn = { turret, reticle };
  }

  /** 每種外觀用到才畫一次 */
  private turretKey(weapon: Parameters<typeof turretArt>[1], evolved = false): string {
    const key = `${this.worn.turret}/${weapon}${evolved ? '+' : ''}`;
    if (!this.textures.exists(key)) this.textures.addCanvas(key, turretArt(this.worn.turret, weapon, evolved));
    return key;
  }

  private baseKey(): string {
    const key = `${this.worn.turret}/base`;
    if (!this.textures.exists(key)) this.textures.addCanvas(key, baseArt(this.worn.turret, this.art.get('rocket')!));
    return key;
  }

  /** 角色貼圖很占顯示記憶體，只載入這個場景會出現的 */
  private loadWalkers(): void {
    const { spawn, boss } = SCENES[this.place];
    const kinds = new Set<string>([...Object.keys(spawn.weights), boss.kind, CRATES[this.place], 'airdrop']);
    for (const [key, canvas] of this.art) if (kinds.has(key.split('-')[0]!) && !this.textures.exists(key)) this.textures.addCanvas(key, canvas);
  }

  /** 換新的一局：場上的角色淡出。 */
  clear(): void {
    this.seerAt = undefined;
    for (const id of [...this.actors.keys()]) this.dismiss(id, 250);
  }

  draw({ game, lead, aim, armed, delta }: Frame): void {
    const dt = Math.min(delta, 100) / 1000;
    this.camera = game.config.camera;
    // 魔王或挑戰進行時街道停住：怪物不走，也不能用補間時間抖動
    const frozen = game.boss.active || game.jackpot.active || !!game.offer;
    const { launcher } = game.players[0]!;
    this.bars.clear();
    this.train.draw(this.place === 'station' ? game.train : undefined, this.layout, frozen ? 0 : lead);
    const zone = armed && (launcher.aiming || launcher.flight) ? this.blastZone(game, aim) : undefined;
    for (const target of game.targets) this.drawTarget(game, target, frozen ? 0 : lead, dt, frozen, zone?.caught.has(target.id) ?? false, armed);
    this.drawTurret(game, aim, armed, dt);
    if (zone) drawBlastZone(this.reticle, zone, zone.radius, this.lineScale(), zone.left, this.time.now * 0.0015);
    this.drawMissile(game, dt);
    this.drawBolts(dt);
    this.boss.draw(game.boss instanceof TeaBoss ? game.boss : undefined, this.layout, dt, armed);
    this.octopus.draw(game.boss instanceof Octopus ? game.boss : undefined, this.layout, dt, armed);
    this.dragon.draw(game.boss instanceof Dragon ? game.boss : undefined, this.layout, dt, armed);
    this.jackpot.draw(game.jackpot, this.layout, dt, armed);
    this.drawMates(game, armed, dt);
    this.updateBits(dt);
    this.updateShake(dt);
  }

  play(events: readonly GameEvent[], game: Game, aim: Point): void {
    this.camera = game.config.camera;
    for (const e of events) {
      switch (e.type) {
        case 'shot': {
          if (e.player > 0) {
            this.playMateShot(e.player - 1, e.bullets[0]!);
            break;
          }
          const muzzle = this.muzzlePoint();
          for (const b of e.bullets) {
            const end = toScreen(this.layout, b.u, b.v);
            if (e.weapon === 'lightning') this.bolts.push({ from: muzzle, to: end, left: BOLT_SECONDS });
            else this.tracer(muzzle, end, e.weapon === 'pistol' ? 0.6 : e.evolved ? 0.95 : 0.75, e.weapon === 'ice' ? 0x8fe4ff : e.weapon === 'firework' ? 0xff9fd0 : e.evolved ? 0xffd93b : undefined);
            if (b.hit !== undefined) this.flash('bang', end.x, end.y, 0.5, 110);
          }
          this.recoil = 1;
          break;
        }
        case 'hit': {
          const actor = this.actors.get(e.id);
          if (actor) actor.hurt = 1;
          if (e.weak && actor?.weak?.visible) this.playWeak(actor.weak);
          break;
        }
        case 'kill': {
          const p = this.pointOf(e, 150);
          const mate = e.player - 1;
          const by = game.players[e.player]!.aim;
          this.launch(e.id, mate < 0 ? aim.x : toScreen(this.layout, by.u, by.v).x);
          this.burst('smoke', mate < 0 ? 6 : 3, p.x, p.y, p.s);
          if (mate < 0 && isBig(e.kind)) {
            this.flash('ring', p.x, p.y, 1.5 * p.s, 300, 0.25);
            this.burst('spark', 12, p.x, p.y, p.s * 1.2);
            this.shake = Math.max(this.shake, 0.55);
          }
          if (mate < 0) this.popTickets(e.tickets, p.x, p.y - 110 * p.s, p.s);
          else this.popMate(e.tickets, p.x, p.y - 110 * p.s, mate);
          break;
        }
        case 'explode': {
          const p = this.pointOf(e, 110);
          if (e.small) {
            // 光圈的大小就是燒到的範圍
            this.flash('glow', p.x, p.y, (e.small * p.s) / 90, 300, 0.6);
            this.flash('ring', p.x, p.y, (e.small * p.s) / 116, 320, 0.2, 0xffb46a);
            this.burst('smoke', 5, p.x, p.y, p.s * 1.4);
            this.burst('spark', 12, p.x, p.y, p.s * (0.8 + e.small / 500));
            this.shake = Math.min(1, this.shake + 0.16);
            break;
          }
          this.flash('glow', p.x, p.y, 3.4 * p.s, 420, 0.6);
          this.flash('ring', p.x, p.y, 3 * p.s, 380, 0.1);
          this.burst('smoke', 14, p.x, p.y, p.s * 2);
          this.burst('spark', 18, p.x, p.y, p.s * 1.5);
          this.shake = Math.min(1, this.shake + 0.35 + p.s * 0.4);
          if (game.time - this.lastBlast < 0.5) this.pop('pop-chain', p.x, p.y - 190 * p.s, 0.75, 800);
          this.lastBlast = game.time;
          break;
        }
        case 'open': {
          const p = this.pointOf(e, 50);
          this.dismiss(e.id, e.kind === 'airdrop' ? 420 : 60, true);
          this.burst('plank', 9, p.x, p.y, p.s);
          this.burst('spark', 10, p.x, p.y, p.s);
          if (e.reward === 'ammo') this.pop('pop-ammo', p.x, p.y - 150 * p.s, 0.66, 700);
          break;
        }
        case 'weapon':
          if (e.weapon === 'pistol') break;
          if (e.now) {
            // 兩行字比較高，縮小放在提示那行字的下方
            const wide = this.layout.width > this.layout.height;
            this.banner(`evolve-${e.weapon}`, wide ? 0.47 : this.clearLine() + 0.07, wide ? 0.34 : 0.7, 1300);
            this.powerUp();
          } else this.banner(`pop-${e.weapon}${e.evolved ? '+' : ''}`);
          break;
        case 'chain': {
          const from = this.pointOf(e.from, WAIST);
          for (const t of e.to) {
            const to = this.pointOf(t, WAIST);
            this.bolts.push({ from, to, left: BOLT_SECONDS });
            this.flash('bang', to.x, to.y, 0.35, 110);
          }
          break;
        }
        case 'freeze': {
          const p = this.pointOf(e.at, WAIST);
          const size = ((e.evolved ? game.config.evolve : game.config).ice.radius * p.s) / 128;
          this.flash('ring', p.x, p.y, size, 360, 0.15, 0x8fe4ff);
          this.flash('glow', p.x, p.y, size * 0.9, 260, 0.5, 0x8fe4ff);
          this.burst('shard', 8, p.x, p.y, p.s);
          break;
        }
        case 'firework': {
          const p = toScreen(this.layout, e.u, e.v);
          const size = ((e.evolved ? game.config.evolve : game.config).firework.radius * this.layout.k) / 116;
          const [a, b] = [0, 2].map((i) => FIREWORK_TINTS[(this.fired + i) % FIREWORK_TINTS.length]!);
          this.fired++;
          this.flash('ring', p.x, p.y, size, 380, 0.25, a);
          this.flash('glow', p.x, p.y, size * 0.9, 240, 0.5, b);
          this.burst('spark', 12, p.x, p.y, this.layout.k * 0.62, a);
          this.burst('spark', 8, p.x, p.y, this.layout.k * 0.4, b);
          break;
        }
        case 'fall':
          this.fall(e, e.ground, e.seconds);
          break;
        case 'shock': {
          const ball = this.ballOf(e.id);
          if (!ball) break;
          this.flash('glow', ball.x, ball.y, 0.9 * ball.s, 200, 0.5, 0xb48cff);
          for (const t of e.to) {
            const to = this.pointOf(t, WAIST);
            this.bolts.push({ from: ball, to, left: BOLT_SECONDS });
            this.flash('bang', to.x, to.y, 0.35, 110);
            const actor = this.actors.get(t.id);
            if (actor) actor.zap = 1;
          }
          break;
        }
        case 'aim':
          this.banner('pop-rocket', this.clearLine(), this.layout.width > this.layout.height ? 0.34 : 0.7);
          break;
        case 'launch':
          this.recoil = 1;
          break;
        case 'impact': {
          const p = toScreen(this.layout, e.u, e.v);
          // 貼圖直徑 256，換算成剛好蓋住爆炸圈
          const size = (game.players[e.player]!.launcher.radius * this.layout.k) / 128;
          this.flash('glow', p.x, p.y, 2.3 * size, 620, 0.5);
          this.flash('ring', p.x, p.y, 1.3 * size, 420, 0.15);
          this.flash('ring', p.x, p.y, 1.7 * size, 620, 0.1);
          this.burst('smoke', 24, p.x, p.y, size * 1.5);
          this.burst('spark', 30, p.x, p.y, size * 1.2);
          this.shake = 1;
          break;
        }
        case 'boss':
          if (game.boss instanceof Seer) this.playSeer(e.stage);
          else this.playBoss(e.stage, game.boss instanceof Octopus ? { u: 0, v: 130 } : game.boss instanceof Dragon ? game.boss.spot(-1) : undefined);
          break;
        case 'bossHit': {
          if (e.arm !== undefined && game.boss instanceof Gallery) {
            const { u, v } = game.boss.spot(e.arm);
            const p = toScreen(this.layout, u, v);
            const { k } = this.layout;
            (game.boss instanceof Dragon ? this.dragon : this.octopus).hit();
            this.flash('bang', p.x, p.y, 1.1, 170);
            this.flash('ring', p.x, p.y, 0.7 * k, 260, 0.3);
            this.burst('spark', 9, p.x, p.y, k * 0.7);
            this.popTickets(e.tickets, p.x, p.y - 40 * k, 1);
            break;
          }
          const { x, y, scale } = this.boss.place(this.layout);
          const at = { x: Phaser.Math.Clamp(aim.x, x - 150 * scale, x + 150 * scale), y: Phaser.Math.Clamp(aim.y, y - 440 * scale, y - 60 * scale) };
          this.boss.hit();
          this.flash('bang', at.x, at.y, 0.8, 130);
          this.burst('pearl', 3, x + 80 * scale, y - 520 * scale, scale);
          if (e.tickets) this.popTickets(e.tickets, x + (Math.random() - 0.5) * 240 * scale, y - 500 * scale, scale);
          break;
        }
        case 'mission':
          this.pop(`pop-mission-${e.tickets}`, this.layout.width / 2, this.layout.height * (this.clearLine() + 0.01), 0.8, 1200);
          break;
        case 'combo': {
          // 準星上方；手指在準星下方，不會擋到
          const y = Math.max(60 * this.density, aim.y - 96 * this.layout.k);
          if (e.times > 1) {
            this.pop(`combo-${e.times}`, aim.x, y, 0.9, 900);
            this.flash('ring', aim.x, aim.y, 0.8 * this.layout.k, 360, 0.3, 0xffd93b);
          } else this.pop('combo-lost', aim.x, y, 0.6, 600);
          break;
        }
        case 'perk':
          this.powerUp();
          break;
        case 'treat':
          for (const seat of this.seats) this.flyTicket(seat.goal.x, seat.goal.y, this.ticketGoal, 0, 0.9);
          this.pop(`pop-${e.tickets}`, this.ticketGoal.x, this.ticketGoal.y - 54 * this.density, 0.7, 900, 0xff9fd0);
          break;
        case 'jackpot':
          this.playJackpot(e.stage, e.tickets);
          break;
        case 'pop': {
          const p = toScreen(this.layout, e.u, e.v);
          this.flash('bang', p.x, p.y, 0.8, 140);
          this.burst('spark', 6, p.x, p.y, this.layout.k * 0.5);
          this.popTickets(1, p.x, p.y - 30 * this.layout.k, 0.4);
          break;
        }
        case 'spawn':
          if (this.place === 'harbor' && e.x >= SHORE.to) this.splash(e);
          if (e.kind === 'seer') this.pillar(e);
          break;
        case 'escape':
          this.leave(e.id);
          break;
      }
    }
  }

  /** 砲台變強：光圈和火花 */
  private powerUp(): void {
    const { x, y, scale } = this.turretBase();
    this.flash('ring', x, y, 1.5 * scale, 480, 0.2, 0xffd93b);
    this.burst('spark', 22, x, y - 40 * scale, scale);
  }

  private playWeak({ x, y, displayWidth }: Image): void {
    const size = displayWidth / WEAK_ART.size;
    this.flash('bang', x, y, 0.55, 150, 0.7, 0xffe14a);
    this.flash('ring', x, y, size * 0.9, 240, 0.4, 0xffe14a);
    this.burst('spark', 4, x, y, size * 1.4, 0xffe14a);
    if (this.time.now - this.lastWeak < 700) return;
    this.lastWeak = this.time.now;
    this.pop('pop-weak', x, y - 34 * this.layout.k, 0.55, 520);
  }

  private playBoss(stage: 'enter' | 'tap' | 'broken' | 'gone', center: Aim | undefined): void {
    if (stage === 'tap') this.shake = 0.7;
    if (stage === 'enter' || stage === 'tap') return;
    // 章魚燒魔王和花燈龍自己會演離場，這裡只加爆炸效果
    if (center) {
      if (stage === 'broken') {
        const { k } = this.layout;
        const at = toScreen(this.layout, center.u, center.v);
        this.breakBoss(at.x, at.y, k, 'spark');
      }
      return;
    }
    const { x, y, scale } = this.boss.place(this.layout);
    // 離場：換成一次性的圖片，擊破時飛走，沒擊破就往上跳開
    const broken = stage === 'broken';
    const img = this.take(broken ? 'boss-hurt' : 'boss').setOrigin(0.5, 0.94).setDepth(DEPTH.boss + 1).setPosition(x, y).setScale(scale / BOSS_ART.scale);
    this.tweens.add({
      targets: img, y: y - (broken ? 60 : 420) * scale, rotation: broken ? 0.5 : 0, scale: (scale / BOSS_ART.scale) * (broken ? 1.25 : 0.5), alpha: 0,
      ease: 'Quad.In', duration: broken ? 420 : 520, onComplete: () => this.give(img),
    });
    if (broken) this.breakBoss(x, y - 280 * scale, scale, 'pearl');
  }

  /** 算命仙：登場的光柱在他出現時才打，這裡處理擊破和時間到 */
  private playSeer(stage: 'enter' | 'tap' | 'broken' | 'gone'): void {
    if (stage === 'enter') this.banner('pop-seer', this.clearLine(), this.layout.width > this.layout.height ? 0.38 : 0.8);
    const at = this.seerAt;
    if (!at || (stage !== 'broken' && stage !== 'gone')) return;
    if (stage === 'gone') return this.pillar(at);
    const p = this.pointOf(at, 190);
    this.breakBoss(p.x, p.y, p.s, 'spark');
  }

  /** 從天而降的光柱 */
  private pillar(at: Spot): void {
    const p = this.pointOf(at, 0);
    const wide = 1.5 * p.s;
    const img = this.take('beam').setOrigin(0.5, 1).setDepth(DEPTH.fx).setPosition(p.x, p.y + 12 * p.s).setScale(0, p.y / 64 + 1);
    this.tweens.add({ targets: img, scaleX: wide, duration: 170, ease: 'Back.Out' });
    this.tweens.add({ targets: img, scaleX: 0, alpha: 0.2, delay: 620, duration: 260, onComplete: () => this.give(img) });
    // 地上的光圈，蓋住光柱平平的底邊
    const pool = this.take('glow').setDepth(DEPTH.fx + 1).setPosition(p.x, p.y).setScale(wide * 1.6, wide * 0.62).setAlpha(0);
    this.tweens.add({ targets: pool, alpha: 1, duration: 120 });
    this.tweens.add({ targets: pool, alpha: 0, delay: 640, duration: 420, onComplete: () => this.give(pool) });
    this.burst('spark', 22, p.x, p.y - 20 * p.s, p.s * 1.4);
    this.shake = Math.max(this.shake, 0.7);
  }

  /** 天燈著火後掉到地上 */
  private fall(from: Spot, ground: number, seconds: number): void {
    const [a, b] = [this.pointOf(from, 60), this.pointOf({ ...from, y: ground }, 30)];
    const img = this.take('flame').setDepth(DEPTH.fx).setPosition(a.x, a.y).setScale(1.3 * a.s);
    let trail = 0;
    this.tweens.add({
      targets: img, y: b.y, duration: seconds * 1000, ease: 'Quad.In', onComplete: () => this.give(img),
      onUpdate: () => { if (++trail % 4 === 0) this.burst('smoke', 1, img.x, img.y - 60 * a.s, a.s * 0.8); },
    });
  }

  /** 算命仙手上的水晶球；面向左時在另一側 */
  private ballOf(id: number): (Point & { s: number }) | undefined {
    const actor = this.actors.get(id);
    if (!actor || !this.seerAt) return undefined;
    const ball = BALLS[Math.floor(actor.phase / 2) % BALLS.length]!;
    const p = this.pointOf(this.seerAt, ball.y * SEER_SIZE);
    return { x: p.x + ball.x * SEER_SIZE * p.s * (actor.body.flipX ? -1 : 1), y: p.y, s: p.s };
  }

  private breakBoss(x: number, y: number, scale: number, bits: 'pearl' | 'spark'): void {
    this.shake = 1;
    this.flash('glow', x, y, 4 * scale, 520, 0.4);
    this.burst(bits, 34, x, y, scale * 1.3);
    this.burst('spark', 24, x, y, scale * 1.6);
    // 擊破會同時點亮燈籠，字樣放在那行提示下方
    const wide = this.layout.width > this.layout.height;
    this.banner('pop-broken', wide ? 0.52 : this.clearLine() + 0.04, wide ? 0.4 : 0.7);
  }

  /** 從岸邊躍出或跳回水裡的水花 */
  private splash(at: { x: number; dist: number }): void {
    const p = this.pointOf({ x: at.x, y: 0, dist: at.dist }, 10);
    this.burst('drop', 9, p.x, p.y, p.s);
  }

  private playJackpot(stage: 'enter' | 'shoot' | 'won' | 'gone', tickets: number): void {
    const { width, height, k } = this.layout;
    // 開始後不能有字擋住氣球，所以在攤子降下來時就先喊
    if (stage === 'enter') this.banner('pop-stall', 0.42, 0.5, 700);
    if (stage === 'gone') this.banner('pop-gone', 0.42, 0.5);
    if (stage !== 'won') return;
    // 獎池金額每次不同，字樣當場畫
    if (this.textures.exists('pop-won')) this.textures.remove('pop-won');
    this.textures.addCanvas('pop-won', label(`大獎 +${tickets}`, 128, '#ffd93b'));
    this.banner('pop-won', 0.4, width > height ? 0.45 : 0.86, 1500);
    this.shake = 1;
    const [x, y] = [width / 2, height * 0.42];
    this.flash('glow', x, y, 5 * k, 700, 0.4);
    this.flash('ring', x, y, 4 * k, 700, 0.1);
    this.burst('spark', 40, x, y, 1.8 * k);
    for (let i = 0; i < (this.calm ? 6 : 26); i++) this.flyTicket(x + (Math.random() - 0.5) * 460 * k, y + (Math.random() - 0.5) * 200 * k, this.ticketGoal, 260 + i * 55);
  }

  private playMateShot(mate: number, b: { u: number; v: number; hit?: number }): void {
    const seat = this.seats[mate];
    if (!seat) return;
    this.mates[mate]!.recoil = 1;
    const end = toScreen(this.layout, b.u, b.v);
    const angle = Math.atan2(end.x - seat.x, seat.y - end.y);
    const reach = seat.turret ? 100 * this.mateScale() : 0;
    this.tracer({ x: seat.x + Math.sin(angle) * reach, y: seat.y - Math.cos(angle) * reach }, end, 0.42, SEAT_TINTS[mate]);
    if (b.hit !== undefined) this.flash('bang', end.x, end.y, 0.3, 100);
  }

  /** 隊友的彩票：小一點、用座位的顏色，不搶主角的畫面 */
  private popMate(tickets: number, x: number, y: number, mate: number): void {
    this.pop(`pop-${Math.min(9, tickets)}`, x, y, 0.4, 420, SEAT_TINTS[mate]);
    const seat = this.seats[mate];
    if (seat) this.flyTicket(x, y, seat.goal, 80, 0.7);
  }

  private mateScale(): number {
    return this.turretScale() * 0.6;
  }

  private drawMates(game: Game, armed: boolean, dt: number): void {
    this.mates.forEach((mate, i) => {
      const [seat, player] = [this.seats[i], game.players[i + 1]];
      mate.recoil = Math.max(0, mate.recoil - dt * 9);
      mate.img.setVisible(armed && !!player && seat?.turret === true);
      if (!mate.img.visible) return;
      const scale = this.mateScale();
      const to = toScreen(this.layout, player!.aim.u, player!.aim.v);
      const want = Phaser.Math.Clamp(Math.atan2(to.x - seat!.x, seat!.y - to.y), -1.45, 1.45);
      const angle = Phaser.Math.Linear(mate.img.rotation, want, Math.min(1, dt * 14));
      const back = mate.recoil * 9 * scale;
      mate.img.setPosition(seat!.x - Math.sin(angle) * back, seat!.y + Math.cos(angle) * back).setRotation(angle).setScale(0.62 * scale);
    });
  }

  /** 瞄準或飛行中的爆炸圈，以及會被炸到的怪 */
  private blastZone(game: Game, aim: Point) {
    const { launcher } = game.players[0]!;
    const { aimSeconds } = game.config.rocket;
    const { radius } = launcher;
    const { u, v } = launcher.flight ?? toAim(this.layout, aim.x, aim.y);
    return {
      ...toScreen(this.layout, u, v), radius: radius * this.layout.k, left: launcher.aimLeft / aimSeconds,
      caught: new Set(inCircle(game.targets, u, v, radius, this.camera).map((t) => t.id)),
    };
  }

  private drawMissile(game: Game, dt: number): void {
    const { flight } = game.players[0]!.launcher;
    this.missile.setVisible(flight !== undefined);
    if (!flight) return;
    const t = Phaser.Math.Clamp(1 - flight.left / game.config.rocket.flight, 0, 1);
    const from = this.turretBase();
    const to = toScreen(this.layout, flight.u, flight.v);
    const lift = this.layout.height * 0.34;
    const at = (n: number) => ({ x: from.x + (to.x - from.x) * n, y: from.y + (to.y - from.y) * n - Math.sin(n * Math.PI) * lift });
    const [p, next] = [at(t), at(t + 0.02)];
    const size = Phaser.Math.Linear(0.62 * from.scale, 0.34 * this.lineScale(), t);
    this.missile.setPosition(p.x, p.y).setRotation(Math.atan2(next.y - p.y, next.x - p.x) + Math.PI / 2).setScale(size);
    this.trail += dt;
    if (this.trail < 0.03) return;
    this.trail = 0;
    this.burst('smoke', 1, p.x, p.y, size * 0.9);
  }

  private drawBolts(dt: number): void {
    this.sparks.clear();
    this.bolts = this.bolts.filter((b) => (b.left -= dt) > 0);
    for (const b of this.bolts) drawBolt(this.sparks, b.from, b.to, this.lineScale(), Math.min(1, (b.left / BOLT_SECONDS) * 1.6));
  }

  /** 線條粗細：小螢幕也不能太細 */
  private lineScale(): number {
    return Math.max(this.layout.k, 0.7 * this.density);
  }

  private pointOf(at: { x: number; y: number; dist: number }, height: number) {
    const { u, v, s } = project(at.x, at.dist, at.y + height, this.camera);
    return { ...toScreen(this.layout, u, v), s: s * this.layout.k };
  }

  private drawTarget(game: Game, t: Target, lead: number, dt: number, frozen: boolean, marked: boolean, armed: boolean): void {
    const actor = this.actors.get(t.id) ?? this.enter(t);
    const still = frozen || !!t.frozen;
    const drift = t.pace ? Math.sign(t.lane - t.x) * t.pace * lead : 0;
    const now = t.walk ? advance(t, t.walk, still ? 0 : game.paceOf(t) * lead, game.config.street.depthScale) : { x: t.x + drift, y: t.y, dist: t.dist - t.speed * lead };
    const { u, v, s } = project(now.x, now.dist, now.y, this.camera);
    const p = toScreen(this.layout, u, v);
    const size = s * this.layout.k;
    actor.hurt = Math.max(0, actor.hurt - dt * 7);
    // 停住時只有腳步不動；閃白和淡入要照常播完
    if (!still) actor.phase += dt * WALK_FPS[t.kind] * (t.kind === 'rugby' ? game.paceOf(t) / game.config.monsters.rugby.pace! : 1);
    // 一個姿勢撐兩拍；舞獅撲出去時才換姿勢
    const leaping = game.leaping(t);
    const frame = t.kind === 'lion' ? Number(leaping) : Math.floor(actor.phase / 2) % framesOf(actor.art);
    if (!isProp(actor.art)) actor.body.setTexture(characterKey(actor.art, actor.skin, frame));
    const step = WADDLE.has(t.kind) ? Math.sin((actor.phase / 2) * Math.PI) : 0;
    actor.hop = Math.max(0, actor.hop + (leaping && !still ? dt : -dt) * 5);
    actor.hop = Math.min(1, actor.hop);
    const up = (Math.abs(step) * 7 + actor.hop * 34) * size;

    actor.shown += dt;
    const show = Math.min(1, actor.shown / 0.35);
    const kick = actor.hurt * 0.1;
    const sway = t.kind === 'airdrop' ? Math.sin(t.age * 2.2) * 0.07 : t.kind === 'lantern' ? Math.sin(t.age * 2 + t.look * 9) * 0.09 : step * 0.045;
    // 河豚會變大，其他怪永遠是 1
    const spec = isMonster(t.kind) ? game.config.monsters[t.kind] : undefined;
    const fit = t.kind === 'seer' ? SEER_SIZE : spec ? t.w / spec.w : 1;
    // 沿路線走的怪面向前進的方向；畫的時候都面向右
    if (t.walk) {
      const to = t.walk.path[t.walk.leg];
      if (to) actor.body.setFlipX(to.x / to.dist < now.x / now.dist);
    }
    const full = (size * fit) / ART.scale;
    const sunk = this.place === 'harbor' && t.kind !== 'airdrop' ? Phaser.Math.Clamp((t.x + drift - SHORE.from) / (SHORE.to - SHORE.from), 0, 1) * 0.8 : 0;
    // 還沒上岸的部分裁掉，圖往下移，看起來就像從岸邊爬上來
    const under = sunk * (spec?.h ?? t.h) * ART.scale;
    if (under > 0) actor.body.setCrop(0, 0, ART.size, ART.footY - under);
    else if (actor.body.isCropped) actor.body.setCrop();
    actor.body
      .setPosition(p.x, p.y + under * full - up)
      .setScale(full * (1 + kick), full * (1 - kick))
      .setRotation(sway)
      .setAlpha(show)
      .setDepth(DEPTH.street + 1000 - t.dist * 100);
    actor.zap = Math.max(0, actor.zap - dt * 5);
    if (actor.zap > 0) actor.body.setTint(0x160a2c).setTintMode(Phaser.TintModes.FILL);
    else if (actor.hurt > 0.7) actor.body.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    else actor.body.setTint(marked ? 0xff9a7a : t.frozen ? ICE_TINT : haze(s, HAZE[this.place])).setTintMode(Phaser.TintModes.MULTIPLY);
    this.drawIce(actor, t, p, size, show);
    // 還沒爬上岸時看不到身體下半，也不標弱點
    if (actor.weak) this.drawWeak(actor, armed && !frozen && sunk < 0.15 ? game.weakOf(t, now) : undefined, show);
    if (t.stay !== undefined) {
      this.seerAt = { x: t.x, y: t.y, dist: t.dist };
      drawBar(this.bars, { x: p.x, y: p.y - (t.h + 34) * size }, 190 * size, t.hp / game.config.monsters.seer.hp);
    }

    // 走在樓梯上的影子落在腳下，空投和天燈的影子落在地面
    const lift = t.kind === 'airdrop' ? now.y : t.kind === 'lantern' ? now.y - (t.walk?.path[0]?.y ?? 0) : 0;
    const ground = toScreen(this.layout, u, project(now.x, now.dist, now.y - lift, this.camera).v);
    actor.shadow.setPosition(ground.x, ground.y).setScale(size * (t.w / 110), size * 0.3).setAlpha(show * (lift > 0 ? 0.5 : 1) * Math.max(0, 1 - sunk * 4));
    actor.value?.setPosition(p.x, p.y - (t.kind === 'puffer' || t.walk ? t.h + 60 : 350) * size).setScale(Math.max(0.36 * this.layout.k, size * 0.72)).setAlpha(show).setDepth(actor.body.depth + 0.5);
  }

  /** 靶心就是弱點真正的位置和大小；太遠時畫到看得見為止 */
  private drawWeak({ weak, body }: Actor, at: (Aim & { r: number }) | undefined, show: number): void {
    weak!.setVisible(!!at);
    if (!at) return;
    const p = toScreen(this.layout, at.u, at.v);
    const beat = this.calm ? 0 : this.time.now * 0.006;
    const r = Math.max(at.r * this.layout.k, 6 * this.density) * (1 + Math.sin(beat) * 0.07);
    weak!.setPosition(p.x, p.y).setScale(r / WEAK_ART.radius).setRotation(beat * 0.12).setAlpha(show * 0.95).setDepth(body.depth + 0.4);
  }

  /** 結冰時包一塊冰，化開時碎掉 */
  private drawIce(actor: Actor, t: Target, p: Point, size: number, show: number): void {
    if (!t.frozen) return this.thaw(actor);
    actor.ice ??= this.take('ice').setOrigin(0.5, 250 / 256);
    actor.ice.setPosition(p.x, p.y + 8 * size).setScale((t.w * 1.45 * size) / 256, (t.h * 1.02 * size) / 256).setAlpha(0.85 * show).setDepth(actor.body.depth + 0.3);
  }

  private thaw(actor: Actor): void {
    const { ice } = actor;
    if (!ice) return;
    actor.ice = undefined;
    this.burst('shard', 7, ice.x, ice.y - ice.displayHeight / 2, (ice.displayWidth / 190) * 0.8);
    this.give(ice);
  }

  private enter(t: Target): Actor {
    const art = t.kind === 'crate' ? CRATES[this.place] : t.kind;
    const value = valueOf(t.kind);
    const actor: Actor = {
      kind: t.kind,
      art,
      skin: skinIndex(art, t.look),
      shadow: this.take('shadow').setDepth(DEPTH.shadow),
      body: this.take(characterKey(art, skinIndex(art, t.look), 0)).setOrigin(0.5, ART.footY / ART.size),
      value: value ? this.take(`value-${value}`) : undefined,
      weak: isMonster(t.kind) && CONFIG.monsters[t.kind].weak ? this.take('weak').setVisible(false) : undefined,
      hurt: 0,
      phase: t.look * 4,
      shown: 0,
      ice: undefined,
      zap: 0,
      hop: 0,
    };
    this.actors.set(t.id, actor);
    return actor;
  }

  /** 從場上移除，留下 body 給退場動畫使用。 */
  private detach(id: number): Image | undefined {
    const actor = this.actors.get(id);
    if (!actor) return undefined;
    this.actors.delete(id);
    this.thaw(actor);
    this.give(actor.shadow);
    if (actor.value) this.give(actor.value);
    if (actor.weak) this.give(actor.weak);
    return actor.body;
  }

  private dismiss(id: number, duration: number, rise = false): void {
    const body = this.detach(id);
    if (!body) return;
    this.tweens.add({ targets: body, alpha: 0, y: body.y - (rise ? 90 * this.layout.k : 0), duration, onComplete: () => this.give(body) });
  }

  private launch(id: number, fromX: number): void {
    const zapped = (this.actors.get(id)?.zap ?? 0) > 0;
    const body = this.detach(id);
    if (!body) return;
    const { k } = this.layout;
    const away = Math.sign(body.x - fromX) || (id % 2 ? 1 : -1);
    const lift = 150 * k * Math.min(1, body.scaleY * 1.6);
    if (!zapped) body.setTint(0xffffff).setTintMode(Phaser.TintModes.MULTIPLY);
    this.tweens.add({ targets: body, y: body.y - lift, ease: 'Quad.Out', duration: 340 });
    this.tweens.add({
      targets: body, x: body.x + away * lift * 0.7, rotation: away * 2.4, scale: body.scaleY * 0.7, alpha: { from: 1, to: 0 },
      ease: 'Quad.In', duration: 340, onComplete: () => this.give(body),
    });
  }

  private leave(id: number): void {
    const kind = this.actors.get(id)?.kind;
    // 礦車開進坑道、天燈飄出畫面
    if (this.place === 'hill' && (kind === 'crate' || kind === 'lantern')) return this.dismiss(id, 240);
    if (this.place === 'station' && kind !== 'airdrop') return this.dismiss(id, kind === 'seer' ? 500 : 260, kind === 'seer');
    const body = this.detach(id);
    if (!body) return;
    // 螃蟹走到對面就離場，不是從眼前走過
    if (kind === 'crab') {
      if (this.place === 'harbor' && body.x > this.layout.cx) this.burst('drop', 9, body.x, body.y, body.scaleY * ART.scale);
      this.tweens.add({ targets: body, alpha: 0, duration: 140, onComplete: () => this.give(body) });
      return;
    }
    const down = kind === 'airdrop' ? 0 : 190 * this.layout.k;
    this.tweens.add({ targets: body, y: body.y + down, scale: body.scaleY * 1.25, alpha: 0, duration: 380, onComplete: () => this.give(body) });
  }

  private turretBase() {
    const scale = this.turretScale();
    return { x: this.layout.width / 2, y: this.layout.height - 46 * scale * 1.2, scale };
  }

  private turretScale(): number {
    return Phaser.Math.Clamp(Math.min(this.layout.width / 900, this.layout.height / 620), 0.62 * this.density, 1.25 * this.density);
  }
  /** 每個 CSS 像素對應幾個實際像素 */
  density = 1;

  private muzzlePoint() {
    const { x, y, scale } = this.turretBase();
    const reach = 100 * scale;
    return { x: x + Math.sin(this.turret.rotation) * reach, y: y - Math.cos(this.turret.rotation) * reach };
  }

  private drawTurret(game: Game, aim: Point, armed: boolean, dt: number): void {
    const player = game.players[0]!;
    const { launcher } = player;
    // 射氣球、打章魚燒和花燈龍一律用普通槍，不耗子彈
    const free = game.jackpot.active || (game.boss.active && game.boss instanceof Gallery);
    const weapon = free ? 'pistol' : player.weapon;
    const evolved = !free && game.evolved(player);
    this.turret.setVisible(armed);
    this.base.setVisible(armed);
    this.muzzle.setVisible(armed && this.recoil > 0.35);
    this.reticle.clear();
    this.gauge.clear();
    if (!armed) return;
    const { x, y, scale } = this.turretBase();
    const angle = Phaser.Math.Clamp(Math.atan2(aim.x - x, y - aim.y), -1.45, 1.45);
    this.recoil = Math.max(0, this.recoil - dt * 9);
    const back = this.recoil * 9 * scale;
    this.turret
      .setTexture(launcher.aiming || launcher.flight ? this.turretKey('rocket') : this.turretKey(weapon, evolved))
      .setRotation(angle)
      .setPosition(x - Math.sin(angle) * back, y + Math.cos(angle) * back)
      .setScale(0.62 * scale);
    this.base.setTexture(this.baseKey()).setPosition(x, y).setScale(0.5 * scale);
    const tip = this.muzzlePoint();
    this.muzzle.setPosition(tip.x, tip.y).setScale(0.42 * scale * (0.6 + this.recoil)).setRotation(this.recoil * 3);
    drawGauge(this.gauge, { x, y }, scale, launcher.charge / game.config.rocket.need, 0.5 + Math.sin(this.time.now * 0.012) / 2);
    if (launcher.aiming || launcher.flight || (game.boss.active && !free)) return;
    drawReticle(this.reticle, aim, this.lineScale(), weapon, player.weaponLeft / player.weaponSeconds, player.ledger.ammo === 0 && !free, this.worn.reticle, this.time.now * 0.0015, evolved);
  }

  private updateShake(dt: number): void {
    if (this.shake <= 0) return;
    this.shake = Math.max(0, this.shake - dt * 2.8);
    const power = this.calm ? 0 : this.shake * this.shake * 13;
    this.onShake(Math.sin(this.time.now * 0.09) * power, Math.cos(this.time.now * 0.117) * power);
  }

  private tracer(from: Point, to: Point, width: number, tint = 0xffffff): void {
    const { k } = this.layout;
    const img = this.take('tracer').setTint(tint).setDepth(DEPTH.tracer).setScale(k * width).setPosition(from.x, from.y);
    img.setRotation(Math.atan2(to.y - from.y, to.x - from.x) + Math.PI / 2);
    this.tweens.add({ targets: img, x: to.x, y: to.y, scaleX: k * 0.25, scaleY: k * 0.35, duration: 85, onComplete: () => this.give(img) });
  }

  private flash(key: string, x: number, y: number, scale: number, duration: number, from = 0.7, tint = 0xffffff): void {
    const size = key === 'bang' ? scale * this.layout.k : scale;
    const img = this.take(key).setDepth(DEPTH.fx + 2).setPosition(x, y).setTint(tint).setScale(size * from).setRotation(Math.random() * 6);
    this.tweens.add({ targets: img, scale: size, alpha: 0, ease: 'Quad.Out', duration, onComplete: () => this.give(img) });
  }

  private pop(key: string, x: number, y: number, scale: number, duration: number, tint = 0xffffff): void {
    const size = Math.max(this.layout.k * 0.85, 0.5 * this.density) * scale;
    const img = this.take(key).setTint(tint).setDepth(DEPTH.pop);
    const half = (img.width * size) / 2;
    img.setPosition(Phaser.Math.Clamp(x, half, this.layout.width - half), y).setScale(0);
    this.tweens.add({ targets: img, scale: size, ease: 'Back.Out', duration: 140 });
    this.tweens.add({ targets: img, y: y - 46 * size, duration, ease: 'Quad.Out' });
    this.tweens.add({ targets: img, alpha: 0, delay: duration - 180, duration: 180, onComplete: () => this.give(img) });
  }

  /** 「+張數」的字樣；連擊加倍後超過 9 張的，用到才畫 */
  private sumKey(tickets: number): string {
    const key = `pop-${tickets}`;
    if (!this.textures.exists(key)) this.textures.addCanvas(key, label(`+${tickets}`, 116, '#ffb52e'));
    return key;
  }

  private popTickets(tickets: number, x: number, y: number, s: number): void {
    this.pop(this.sumKey(tickets), x, y, tickets >= 4 ? 0.9 : 0.62 + 0.2 * Math.min(1, s), tickets >= 4 ? 850 : 520);
    const size = 0.42 * Math.max(this.layout.k, 0.7 * this.density);
    const count = Math.min(tickets, 4);
    for (let i = 0; i < count; i++) this.flyTicket(x + (i - (count - 1) / 2) * 40 * size, y + 40 * size, this.ticketGoal, 120 + i * 60);
  }

  private flyTicket(x: number, y: number, goal: Point, delay: number, scale = 1): void {
    const size = 0.42 * scale * Math.max(this.layout.k, 0.7 * this.density);
    const img = this.take('ticket').setDepth(DEPTH.pop + 1).setPosition(x, y).setScale(size);
    this.tweens.add({
      targets: img, x: goal.x, y: goal.y, scale: size * 0.7, rotation: 5, delay, duration: 430, ease: 'Cubic.In',
      onComplete: () => this.give(img),
    });
  }

  private burst(key: keyof typeof BITS, count: number, x: number, y: number, s: number, tint = 0xffffff): void {
    const spec = BITS[key];
    for (let i = 0; i < (this.calm ? Math.ceil(count / 3) : count); i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = spec.speed * s * (0.35 + Math.random() * 0.65);
      const img = this.take(key).setTint(tint).setDepth(DEPTH.fx + (key === 'smoke' ? 0 : 1)).setPosition(x, y).setRotation(angle);
      this.bits.push({
        img, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - spec.up * s, gravity: spec.gravity * s,
        spin: key === 'plank' || key === 'pearl' || key === 'shard' ? (Math.random() - 0.5) * 18 : 0, age: 0, life: spec.life * (0.7 + Math.random() * 0.5), from: spec.from * s, to: spec.to * s,
      });
    }
  }

  private updateBits(dt: number): void {
    this.bits = this.bits.filter((b) => {
      b.age += dt;
      const t = b.age / b.life;
      if (t >= 1) {
        this.give(b.img);
        return false;
      }
      b.vy += b.gravity * dt;
      b.img.setPosition(b.img.x + b.vx * dt, b.img.y + b.vy * dt).setScale(b.from + (b.to - b.from) * t).setAlpha(1 - t * t);
      b.img.rotation += b.spin * dt;
      return true;
    });
  }

  /** 字樣避開看板和操作提示的高度比例：大螢幕橫式在兩者之間，其他放在提示下方 */
  private clearLine(): number {
    const { width, height } = this.layout;
    if (width < height) return Math.max(0.35, (212 * this.density) / height);
    return height / this.density > 480 ? 0.17 : 0.45;
  }

  /** at：高度比例；room：最多占畫面多寬 */
  private banner(key: string, at = 0.3, room = 0.7, hold = 900): void {
    const { width, height } = this.layout;
    const img = this.take(key).setDepth(DEPTH.banner).setPosition(width / 2, height * at);
    const size = Math.min((width * room) / img.width, 1.1 * this.layout.k + 0.2 * this.density);
    img.setScale(size * 2.2).setAlpha(0);
    this.tweens.add({ targets: img, scale: size, alpha: 1, ease: 'Back.Out', duration: 260 });
    this.tweens.add({ targets: img, alpha: 0, y: height * (at - 0.05), delay: hold, duration: 260, onComplete: () => this.give(img) });
  }

  /** 重複利用圖片物件，避免一直建立和回收 */
  private take(key: string): Image {
    const img = this.idle.pop() ?? this.add.image(0, 0, key);
    return img.setTexture(key).setOrigin(0.5).setAlpha(1).setRotation(0).setScale(1).setFlipX(false).setCrop().clearTint().setTintMode(Phaser.TintModes.MULTIPLY).setVisible(true);
  }

  private give(img: Image): void {
    this.tweens.killTweensOf(img);
    this.idle.push(img.setVisible(false));
  }
}

/** 越遠越染上場景的霧光 */
function haze(s: number, [r, g, b]: [number, number, number]): number {
  const k = Phaser.Math.Clamp((s - 0.27) / 0.3, 0, 1);
  const mix = (a: number) => Math.round(a + (255 - a) * k);
  return (mix(r) << 16) | (mix(g) << 8) | mix(b);
}
