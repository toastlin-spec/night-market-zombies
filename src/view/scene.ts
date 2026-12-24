import * as Phaser from 'phaser';
import type { TargetKind } from '../config';
import { CONFIG } from '../config';
import type { Game } from '../core/game';
import { project } from '../core/geometry';
import type { GameEvent, Target } from '../core/types';
import { framesOf } from './characters';
import { layoutFor, toScreen, type Layout } from './layout';
import { ART, characterKey, skinIndex, type Art } from './textures';

type Image = Phaser.GameObjects.Image;
interface Actor {
  kind: TargetKind;
  skin: number;
  shadow: Image;
  body: Image;
  value: Image | undefined;
  /** 被打中後的閃白與震動，1 遞減到 0 */
  hurt: number;
  phase: number;
  /** 出現在畫面上多久，用來淡入 */
  shown: number;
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
  plank: { speed: 480, life: 0.75, from: 1.2, to: 0.6, gravity: 1700, up: 520 },
};
export interface Frame {
  game: Game;
  /** 尚未滿一格的時間，用來讓移動更平順 */
  lead: number;
  aim: { x: number; y: number };
  /** 畫面上的準星、砲台要不要顯示 */
  armed: boolean;
  delta: number;
}

const DEPTH = { shadow: 1, street: 10, fx: 2000, tracer: 2100, pop: 2200, turret: 2300, reticle: 2400, banner: 2500 };
const WALK_FPS: Record<TargetKind, number> = { office: 5, rider: 10, gas: 4.5, crate: 0, airdrop: 0 };
const YELLOW = 0xffe14a;
const TEAL = 0x7ff0e4;

/** 只負責把核心的狀態和事件畫出來，不做任何規則判斷。 */
export class StreetScene extends Phaser.Scene {
  layout: Layout = layoutFor(1280, 720);
  onReady: () => void = () => undefined;
  onFrame: (delta: number) => void = () => undefined;
  onShake: (x: number, y: number) => void = () => undefined;
  /** 彩票飛往計分板的位置（像素） */
  ticketGoal = { x: 0, y: 0 };
  calm = false;

  private actors = new Map<number, Actor>();
  private idle: Image[] = [];
  private turret!: Image;
  private base!: Image;
  private muzzle!: Image;
  private reticle!: Phaser.GameObjects.Graphics;
  private bits: Bit[] = [];
  private recoil = 0;
  private shake = 0;
  private lastBlast = -10;

  constructor(private readonly art: Art) {
    super('street');
  }

  create(): void {
    for (const [key, canvas] of this.art) this.textures.addCanvas(key, canvas);
    this.turret = this.add.image(0, 0, 'turret-pistol').setOrigin(0.5, 200 / 256).setDepth(DEPTH.turret).setVisible(false);
    this.base = this.add.image(0, 0, 'base').setDepth(DEPTH.turret + 1).setVisible(false);
    this.muzzle = this.add.image(0, 0, 'bang').setDepth(DEPTH.turret - 1).setVisible(false);
    this.reticle = this.add.graphics().setDepth(DEPTH.reticle);
    this.onReady();
  }

  override update(_time: number, delta: number): void {
    this.onFrame(delta);
  }

  setLayout(layout: Layout): void {
    this.layout = layout;
  }

  /** 換新的一局：場上的角色淡出。 */
  clear(): void {
    for (const id of [...this.actors.keys()]) this.dismiss(id, 250);
  }

  draw({ game, lead, aim, armed, delta }: Frame): void {
    const dt = Math.min(delta, 100) / 1000;
    for (const target of game.targets) this.drawTarget(target, lead, dt);
    this.drawTurret(game, aim, armed, dt);
    this.updateBits(dt);
    this.updateShake(dt);
  }

  play(events: readonly GameEvent[], game: Game, aim: { x: number; y: number }): void {
    for (const e of events) {
      switch (e.type) {
        case 'shot': {
          const muzzle = this.muzzlePoint();
          for (const b of e.bullets) {
            const end = toScreen(this.layout, b.u, b.v);
            this.tracer(muzzle, end, e.weapon === 'gatling');
            if (b.hit !== undefined) this.flash('bang', end.x, end.y, 0.5, 110);
          }
          this.recoil = 1;
          break;
        }
        case 'hit': {
          const actor = this.actors.get(e.id);
          if (actor) actor.hurt = 1;
          break;
        }
        case 'kill': {
          const p = this.pointOf(e, 150);
          this.launch(e.id, aim.x);
          this.burst('smoke', 6, p.x, p.y, p.s);
          this.popTickets(e.tickets, p.x, p.y - 110 * p.s, p.s);
          break;
        }
        case 'explode': {
          const p = this.pointOf(e, 110);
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
          if (e.weapon === 'gatling') this.banner('pop-gatling');
          break;
        case 'escape':
          this.leave(e.id);
          break;
      }
    }
  }

  private pointOf(at: { x: number; y: number; dist: number }, height: number) {
    const { u, v, s } = project(at.x, at.dist, at.y + height);
    return { ...toScreen(this.layout, u, v), s: s * this.layout.k };
  }

  private drawTarget(t: Target, lead: number, dt: number): void {
    const actor = this.actors.get(t.id) ?? this.enter(t);
    const { u, v, s } = project(t.x, t.dist - t.speed * lead, t.y);
    const p = toScreen(this.layout, u, v);
    const size = s * this.layout.k;
    actor.hurt = Math.max(0, actor.hurt - dt * 7);
    actor.phase += dt * WALK_FPS[t.kind];
    const frames = framesOf(t.kind);
    if (frames > 1) actor.body.setTexture(characterKey(t.kind, actor.skin, Math.floor(actor.phase) % frames));

    actor.shown += dt;
    const show = Math.min(1, actor.shown / 0.35);
    const kick = actor.hurt * 0.1;
    const sway = t.kind === 'airdrop' ? Math.sin(t.age * 2.2) * 0.07 : 0;
    actor.body
      .setPosition(p.x, p.y)
      .setScale((size / ART.scale) * (1 + kick), (size / ART.scale) * (1 - kick))
      .setRotation(sway)
      .setAlpha(show)
      .setDepth(DEPTH.street + 1000 - t.dist * 100);
    if (actor.hurt > 0.45) actor.body.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    else actor.body.setTint(haze(s)).setTintMode(Phaser.TintModes.MULTIPLY);

    const ground = toScreen(this.layout, u, project(t.x, t.dist, 0).v);
    actor.shadow.setPosition(ground.x, ground.y).setScale(size * (t.w / 110), size * 0.3).setAlpha(show * (t.y > 0 ? 0.5 : 1));
    actor.value?.setPosition(p.x, p.y - 350 * size).setScale(Math.max(0.36 * this.layout.k, size * 0.72)).setAlpha(show).setDepth(actor.body.depth + 0.5);
  }

  private enter(t: Target): Actor {
    const skin = skinIndex(t.kind, t.look);
    const actor: Actor = {
      kind: t.kind,
      skin,
      shadow: this.take('shadow').setDepth(DEPTH.shadow),
      body: this.take(characterKey(t.kind, skin, 0)).setOrigin(0.5, ART.footY / ART.size),
      value: t.kind === 'gas' ? this.take('value-gas') : undefined,
      hurt: 0,
      phase: t.look * 4,
      shown: 0,
    };
    this.actors.set(t.id, actor);
    return actor;
  }

  /** 從場上移除，留下 body 給退場動畫使用。 */
  private detach(id: number): Image | undefined {
    const actor = this.actors.get(id);
    if (!actor) return undefined;
    this.actors.delete(id);
    this.give(actor.shadow);
    if (actor.value) this.give(actor.value);
    return actor.body;
  }

  private dismiss(id: number, duration: number, rise = false): void {
    const body = this.detach(id);
    if (!body) return;
    this.tweens.add({ targets: body, alpha: 0, y: body.y - (rise ? 90 * this.layout.k : 0), duration, onComplete: () => this.give(body) });
  }

  private launch(id: number, fromX: number): void {
    const body = this.detach(id);
    if (!body) return;
    const { k } = this.layout;
    const away = Math.sign(body.x - fromX) || (id % 2 ? 1 : -1);
    const lift = 150 * k * Math.min(1, body.scaleY * 1.6);
    body.setTint(0xffffff).setTintMode(Phaser.TintModes.MULTIPLY);
    this.tweens.add({ targets: body, y: body.y - lift, ease: 'Quad.Out', duration: 340 });
    this.tweens.add({
      targets: body, x: body.x + away * lift * 0.7, rotation: away * 2.4, scale: body.scaleY * 0.7, alpha: { from: 1, to: 0 },
      ease: 'Quad.In', duration: 340, onComplete: () => this.give(body),
    });
  }

  private leave(id: number): void {
    const body = this.detach(id);
    if (!body) return;
    const down = this.actorIsAir(body) ? 0 : 190 * this.layout.k;
    this.tweens.add({ targets: body, y: body.y + down, scale: body.scaleY * 1.25, alpha: 0, duration: 380, onComplete: () => this.give(body) });
  }

  private actorIsAir(body: Image): boolean {
    return body.texture.key.startsWith('airdrop');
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

  private drawTurret(game: Game, aim: { x: number; y: number }, armed: boolean, dt: number): void {
    const player = game.players[0]!;
    const gatling = player.weapon === 'gatling';
    this.turret.setVisible(armed);
    this.base.setVisible(armed);
    this.muzzle.setVisible(armed && this.recoil > 0.35);
    this.reticle.clear();
    if (!armed) return;
    const { x, y, scale } = this.turretBase();
    const angle = Phaser.Math.Clamp(Math.atan2(aim.x - x, y - aim.y), -1.45, 1.45);
    this.recoil = Math.max(0, this.recoil - dt * 9);
    const back = this.recoil * 9 * scale;
    this.turret
      .setTexture(gatling ? 'turret-gatling' : 'turret-pistol')
      .setRotation(angle)
      .setPosition(x - Math.sin(angle) * back, y + Math.cos(angle) * back)
      .setScale(0.62 * scale);
    this.base.setPosition(x, y).setScale(0.5 * scale);
    const tip = this.muzzlePoint();
    this.muzzle.setPosition(tip.x, tip.y).setScale(0.42 * scale * (0.6 + this.recoil)).setRotation(this.recoil * 3);
    this.drawReticle(aim, gatling, player.weaponLeft / CONFIG.gatlingSeconds, player.ledger.ammo === 0);
  }

  private drawReticle({ x, y }: { x: number; y: number }, gatling: boolean, left: number, empty: boolean): void {
    const g = this.reticle;
    const k = Math.max(this.layout.k, 0.7 * this.density);
    const color = empty ? 0xff6b6b : gatling ? YELLOW : TEAL;
    const [hw, hh] = gatling ? [62 * k, 24 * k] : [23 * k, 23 * k];
    const tick = 9 * k;
    // 先畫深色粗線再畫亮色細線，在任何背景上都看得清楚
    for (const [width, c, alpha] of [[8 * k, 0x160a2c, 0.75], [4 * k, color, 1]] as const) {
      g.lineStyle(width, c, alpha);
      g.strokeRoundedRect(x - hw, y - hh, hw * 2, hh * 2, hh);
      g.lineBetween(x, y - hh - tick, x, y - hh + tick);
      g.lineBetween(x, y + hh - tick, x, y + hh + tick);
      g.lineBetween(x - hw - tick, y, x - hw + tick, y);
      g.lineBetween(x + hw - tick, y, x + hw + tick, y);
    }
    if (!gatling) {
      g.fillStyle(color, 1).fillCircle(x, y, 3 * k);
      return;
    }
    const [bw, bh, by] = [92 * k, 13 * k, y + hh + 18 * k];
    g.fillStyle(0x160a2c, 0.9).fillRoundedRect(x - bw / 2, by, bw, bh, bh / 2);
    const inner = Math.max(0, (bw - 6 * k) * left);
    if (inner > bh) g.fillStyle(left < 0.25 ? 0xff5a3c : YELLOW, 1).fillRoundedRect(x - bw / 2 + 3 * k, by + 3 * k, inner, bh - 6 * k, (bh - 6 * k) / 2);
  }

  private updateShake(dt: number): void {
    if (this.shake <= 0) return;
    this.shake = Math.max(0, this.shake - dt * 2.8);
    const power = this.calm ? 0 : this.shake * this.shake * 13;
    this.onShake(Math.sin(this.time.now * 0.09) * power, Math.cos(this.time.now * 0.117) * power);
  }

  private tracer(from: { x: number; y: number }, to: { x: number; y: number }, gatling: boolean): void {
    const { k } = this.layout;
    const img = this.take('tracer').setDepth(DEPTH.tracer).setScale(k * (gatling ? 0.75 : 0.6)).setPosition(from.x, from.y);
    img.setRotation(Math.atan2(to.y - from.y, to.x - from.x) + Math.PI / 2);
    this.tweens.add({ targets: img, x: to.x, y: to.y, scaleX: k * 0.25, scaleY: k * 0.35, duration: 85, onComplete: () => this.give(img) });
  }

  private flash(key: string, x: number, y: number, scale: number, duration: number, from = 0.7): void {
    const size = key === 'bang' ? scale * this.layout.k : scale;
    const img = this.take(key).setDepth(DEPTH.fx + 2).setPosition(x, y).setScale(size * from).setRotation(Math.random() * 6);
    this.tweens.add({ targets: img, scale: size, alpha: 0, ease: 'Quad.Out', duration, onComplete: () => this.give(img) });
  }

  private pop(key: string, x: number, y: number, scale: number, duration: number): void {
    const size = Math.max(this.layout.k * 0.85, 0.5 * this.density) * scale;
    const img = this.take(key).setDepth(DEPTH.pop);
    const half = (img.width * size) / 2;
    img.setPosition(Phaser.Math.Clamp(x, half, this.layout.width - half), y).setScale(0);
    this.tweens.add({ targets: img, scale: size, ease: 'Back.Out', duration: 140 });
    this.tweens.add({ targets: img, y: y - 46 * size, duration, ease: 'Quad.Out' });
    this.tweens.add({ targets: img, alpha: 0, delay: duration - 180, duration: 180, onComplete: () => this.give(img) });
  }

  private popTickets(tickets: number, x: number, y: number, s: number): void {
    this.pop(tickets >= 4 ? 'pop-4' : 'pop-1', x, y, tickets >= 4 ? 0.9 : 0.62 + 0.2 * Math.min(1, s), tickets >= 4 ? 850 : 520);
    const size = 0.42 * Math.max(this.layout.k, 0.7 * this.density);
    for (let i = 0; i < Math.min(tickets, 4); i++) {
      const img = this.take('ticket').setDepth(DEPTH.pop + 1).setPosition(x + (i - (tickets - 1) / 2) * 40 * size, y + 40 * size).setScale(size);
      this.tweens.add({
        targets: img, x: this.ticketGoal.x, y: this.ticketGoal.y, scale: size * 0.7, rotation: 5, delay: 120 + i * 60, duration: 430, ease: 'Cubic.In',
        onComplete: () => this.give(img),
      });
    }
  }

  private burst(key: keyof typeof BITS, count: number, x: number, y: number, s: number): void {
    const spec = BITS[key];
    for (let i = 0; i < (this.calm ? Math.ceil(count / 3) : count); i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = spec.speed * s * (0.35 + Math.random() * 0.65);
      const img = this.take(key).setDepth(DEPTH.fx + (key === 'smoke' ? 0 : 1)).setPosition(x, y).setRotation(angle);
      this.bits.push({
        img, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - spec.up * s, gravity: spec.gravity * s,
        spin: key === 'plank' ? (Math.random() - 0.5) * 18 : 0, age: 0, life: spec.life * (0.7 + Math.random() * 0.5), from: spec.from * s, to: spec.to * s,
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

  private banner(key: string): void {
    const { width, height } = this.layout;
    const img = this.take(key).setDepth(DEPTH.banner).setPosition(width / 2, height * 0.3);
    const size = Math.min((width * 0.7) / img.width, 1.1 * this.layout.k + 0.2 * this.density);
    img.setScale(size * 2.2).setAlpha(0);
    this.tweens.add({ targets: img, scale: size, alpha: 1, ease: 'Back.Out', duration: 260 });
    this.tweens.add({ targets: img, alpha: 0, y: height * 0.25, delay: 900, duration: 260, onComplete: () => this.give(img) });
  }

  /** 重複利用圖片物件，避免一直建立和回收 */
  private take(key: string): Image {
    const img = this.idle.pop() ?? this.add.image(0, 0, key);
    return img.setTexture(key).setOrigin(0.5).setAlpha(1).setRotation(0).setScale(1).clearTint().setTintMode(Phaser.TintModes.MULTIPLY).setVisible(true);
  }

  private give(img: Image): void {
    this.tweens.killTweensOf(img);
    this.idle.push(img.setVisible(false));
  }
}

/** 越遠越染上夜市的紫紅色霧光 */
function haze(s: number): number {
  const k = Phaser.Math.Clamp((s - 0.27) / 0.3, 0, 1);
  const mix = (a: number) => Math.round(a + (255 - a) * k);
  return (mix(0xdc) << 16) | (mix(0xc0) << 8) | mix(0xe8);
}
