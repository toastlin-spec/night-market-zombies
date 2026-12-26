import * as Phaser from 'phaser';
import { CONFIG } from '../config';
import { Egg, Pitcher, Storm, Tree, type AnyBoss, type Gallery } from '../core/boss';
import type { Aim } from '../core/types';
import { toScreen, type Layout } from './layout';
import { WEAK_ART } from './textures';

type Image = Phaser.GameObjects.Image;
const LEAVE_SECONDS = 0.5;

/** 用普通槍射的魔王共用的演出：從消失點衝過來、變暗、被打中彈一下、擊破散開或縮回遠方。位置都在準星平面上，畫的和打得到的才會一樣。 */
abstract class GalleryView<B extends Gallery> {
  protected squash = 0;
  protected time = 0;
  /** 離場而且是被擊破的 */
  protected beaten = false;
  private readonly parts: Image[] = [];
  private readonly dim: Phaser.GameObjects.Rectangle;
  private shade = 0;
  private leaving = 0;
  private broken = false;
  private layout!: Layout;
  private near = 1;
  private alpha = 1;

  constructor(private readonly scene: Phaser.Scene, protected readonly depth: number, dim = 0x160a2c) {
    this.dim = scene.add.rectangle(0, 0, 10, 10, dim).setOrigin(0).setDepth(depth).setVisible(false);
  }

  /** 角色貼圖進到這個場景才載入，先用別的圖頂著 */
  protected part(up: number, key = 'glow'): Image {
    const img = this.scene.add.image(0, 0, key).setDepth(this.depth + up).setVisible(false);
    this.parts.push(img);
    return img;
  }

  protected place(img: Image, { u, v }: Aim, scale: number): Image {
    const { x, y } = toScreen(this.layout, u * this.near, v * this.near);
    return img.setVisible(true).setPosition(x, y).setScale(scale * this.layout.k * this.near).setAlpha(this.alpha);
  }

  /** 擊破時的爆炸在哪裡 */
  abstract center(boss: B): Aim;
  protected abstract pose(boss: B, dt: number, active: boolean): void;

  hit(): void {
    this.squash = 1;
  }

  /** boss 是 undefined 代表這個場景沒有這隻魔王 */
  draw(boss: B | undefined, layout: Layout, dt: number, armed: boolean): void {
    const active = armed && !!boss?.active;
    if (active) {
      this.leaving = LEAVE_SECONDS;
      this.broken = false;
    } else if (this.leaving === LEAVE_SECONDS) this.broken = !!boss && boss.hits >= boss.need;
    if (!armed || !boss) this.leaving = 0;
    else if (!active) this.leaving = Math.max(0, this.leaving - dt);
    this.shade = Phaser.Math.Clamp(this.shade + (active ? dt : -dt) * 4, 0, 1);
    this.dim.setVisible(this.shade > 0).setSize(layout.width, layout.height).setAlpha(this.shade * 0.55);
    for (const img of this.parts) img.setVisible(false);
    if (!boss || (!active && this.leaving <= 0)) return;

    this.time += dt;
    this.squash = Math.max(0, this.squash - dt * 6);
    this.layout = layout;
    this.beaten = !active && this.broken;
    const t = boss.stage === 'enter' ? Phaser.Math.Clamp(1 - boss.left / CONFIG.boss.enterSeconds, 0, 1) : 1;
    const out = active ? 0 : 1 - this.leaving / LEAVE_SECONDS;
    this.near = (0.1 + 0.9 * Phaser.Math.Easing.Cubic.In(Math.min(1, t / 0.8))) * (this.beaten ? 1 + out * 0.4 : 1 - out * 0.85);
    this.alpha = 1 - out * out;
    this.pose(boss, dt, active);
  }

  /** 被打中時壓扁彈回 */
  protected bounce(img: Image, power = 0.12): void {
    const b = this.squash * power + Math.sin(this.time * 6) * 0.01;
    img.setScale(img.scaleX * (1 + b), img.scaleY * (1 - b));
  }
  protected get hurt(): boolean {
    return this.squash > 0.3 || this.beaten;
  }
}

/** 棒球貼圖的半徑 */
export const BALL_RADIUS = 56;
/** 投手魔王：站在投手丘上，出手時身體往前甩 */
class PitcherView extends GalleryView<Pitcher> {
  private readonly glow = this.part(1);
  private readonly body = this.part(2).setOrigin(0.44, 0.93).setFlipX(true);
  private readonly balls = [0, 1, 2, 3].map((i) => this.part(4 + i, 'baseball'));

  center(): Aim {
    return { u: -15, v: 90 };
  }

  protected pose(boss: Pitcher): void {
    const flying = boss.stage === 'tap' || this.beaten ? boss.balls : [];
    // 最近一次出手前後：先往後仰，再往前甩
    const swing = flying.reduce((sum, { age }) => sum + (age > -0.3 && age <= 0 ? -0.16 * (1 + age / 0.3) : age > 0 && age < 0.25 ? 0.22 * (1 - age / 0.25) : 0), 0);
    this.place(this.glow, { u: -15, v: 196 }, 1).setTint(0xc98a55);
    this.glow.setScale(this.glow.scaleX * 1.7, this.glow.scaleY * 0.42);
    this.place(this.body, { u: -15, v: 202 }, 330 / 1024).setTexture(this.hurt ? 'pitcher-hurt' : 'pitcher').setRotation(swing + Math.sin(this.time * 4) * 0.02);
    this.bounce(this.body);
    flying.forEach((ball, i) => {
      const img = this.balls[i];
      if (!img || ball.age <= 0) return;
      // 越近的畫在越上面
      this.place(img, boss.spot(i), boss.size(i) / BALL_RADIUS).setRotation(ball.age * 9).setDepth(this.depth + 4 + boss.size(i) / 100);
    });
  }
}

/** 颱風眼：雲繞著眼睛轉，空隙露出閃電 */
class StormView extends GalleryView<Storm> {
  private readonly outer = Array.from({ length: 9 }, () => this.part(1));
  private readonly eye = this.part(2);
  private readonly inner = Array.from({ length: 6 }, () => this.part(3));
  private readonly glows = [0, 1, 2].map(() => this.part(4));
  private readonly gaps = [0, 1, 2].map(() => this.part(5));
  private readonly lids = [0, 1, 2].map(() => this.part(6));
  /** 每個空隙被雲遮住的程度 */
  private readonly shut = [0, 0, 0];

  center(boss: Storm): Aim {
    return boss.eye;
  }

  protected pose(boss: Storm, dt: number, active: boolean): void {
    const { eye, angle } = boss;
    const { orbit, r } = CONFIG.storm;
    const around = (a: number, far: number): Aim => ({ u: eye.u + far * Math.cos(a), v: eye.v + far * Math.sin(a) * (far > orbit ? 0.86 : 1) });
    this.outer.forEach((img, i) => {
      const a = angle * 0.6 + (i / this.outer.length) * Math.PI * 2;
      this.place(img, around(a, orbit * 1.72), 0.36 + (i % 3) * 0.05).setTexture('storm-cloud').setTint(0x7f93c4).setAlpha(img.alpha * 0.82);
    });
    this.place(this.eye, { u: eye.u, v: eye.v + Math.sin(this.time * 3) * 2 }, 0.37).setTexture(this.hurt ? 'storm-eye-hurt' : 'storm-eye');
    this.bounce(this.eye, 0.18);
    this.inner.forEach((img, i) => this.place(img, around(angle + ((i + 1 + Math.floor(i / 2)) * Math.PI * 2) / 9, orbit), 0.27).setTexture('storm-cloud').setTint(0xd8e2ff));
    this.gaps.forEach((img, i) => {
      const left = boss.shut[i]!;
      this.shut[i] = Phaser.Math.Clamp(this.shut[i]! + (left > 0.12 ? dt * 10 : -dt * 7), 0, 1);
      const at = boss.spot(i);
      const beat = 1 + Math.sin(this.time * 9 + i) * 0.06;
      // 圖裡的圓直徑占 232 / 512
      this.place(img, at, ((r * 2) / 232) * beat).setTexture('storm-gap');
      this.place(this.glows[i]!, at, 0.55 * beat).setAlpha((active ? 0.9 : 0) * (1 - this.shut[i]!));
      const lid = this.shut[i]!;
      this.place(this.lids[i]!, at, 0.24 * lid).setTexture('storm-cloud').setVisible(lid > 0.02);
    });
  }
}

/** 神木魔王：背對時身上有靶，瞪過來時眼睛發紅 */
class TreeView extends GalleryView<Tree> {
  private readonly aura = this.part(1);
  private readonly body = this.part(2);
  private readonly mark = this.part(3, 'weak');
  private readonly eyes = [-1, 1].map(() => this.part(4));
  /** 轉過來的程度：0 背對、1 正面 */
  private turned = 0;

  center(): Aim {
    return CONFIG.tree.at;
  }

  protected pose(boss: Tree, dt: number, active: boolean): void {
    const { at, r } = CONFIG.tree;
    const [turning, watching] = [boss.pose === 'turn', boss.pose === 'watch'];
    // 登場時先露臉，開打才背過去
    const face = boss.stage === 'enter' || watching;
    this.turned = Phaser.Math.Clamp(this.turned + (face ? dt * 9 : turning ? dt * 1.2 : -dt * 7), 0, turning ? 0.45 : 1);
    const front = this.turned > 0.5 || (boss.stage === 'enter' && this.turned > 0);
    const tremble = turning ? Math.sin(this.time * 46) * 5 : 0;
    this.place(this.aura, at, 3.1).setTint(watching ? 0xff4a3a : 0x9dff8a).setAlpha(active ? (watching ? 0.75 : 0.28) : 0);
    this.place(this.body, { u: at.u + tremble, v: at.v }, 620 / 1024).setOrigin(0.5, 0.56).setTexture(this.hurt && !watching ? 'tree-hurt' : front ? 'tree-face' : 'tree-back');
    this.bounce(this.body, 0.07);
    this.body.setScale(this.body.scaleX * (0.25 + 0.75 * Math.abs(Math.cos(this.turned * Math.PI))), this.body.scaleY);
    const beat = 1 + Math.sin(this.time * 8) * 0.05;
    const aim = active && boss.stage === 'tap' && !watching;
    this.place(this.mark, at, ((r * 0.62) / WEAK_ART.radius) * beat).setRotation(this.time * 0.8).setAlpha(turning ? 0.35 + 0.3 * Math.sin(this.time * 30) : 0.85).setVisible(aim && !this.hurt);
    this.eyes.forEach((img, i) => this.place(img, { u: at.u + (i ? 48 : -44), v: at.v - 32 }, 0.42 + Math.sin(this.time * 16) * 0.06).setTint(0xff3a2a).setVisible(active && boss.stage === 'tap' && watching));
  }
}

/** 溫泉蛋魔王：蛋殼繞著身體轉，正面的比較亮 */
class EggView extends GalleryView<Egg> {
  private readonly aura = this.part(1);
  private readonly body = this.part(2);
  private readonly pieces = Array.from({ length: CONFIG.egg.rows.length * CONFIG.egg.columns }, () => this.part(3));

  center(): Aim {
    return CONFIG.egg.center;
  }

  protected pose(boss: Egg, _dt: number, active: boolean): void {
    const { center, columns } = CONFIG.egg;
    this.place(this.aura, center, 2.2).setTint(0x8fe9ff).setAlpha(active ? 0.4 : 0);
    this.place(this.body, { u: center.u, v: center.v + 6 }, 0.47).setTexture(this.hurt ? 'egg-hurt' : 'egg').setRotation(Math.sin(this.time * (boss.stage === 'enter' ? 14 : 3)) * 0.03);
    this.body.setScale(this.body.scaleX, this.body.scaleY * 0.8);
    this.bounce(this.body, 0.06);
    this.pieces.forEach((img, i) => {
      const face = Math.cos(boss.turned(i));
      if (!boss.shell[i] || face < 0.02) return;
      const on = boss.facing(i);
      const row = Math.floor(i / columns);
      this.place(img, boss.spot(i), 0.43).setTexture((i * 7) % 3 ? 'egg-piece' : 'egg-crack').setDepth(this.depth + 3 + face);
      // 轉到側面時變窄、變暗
      img.setScale(img.scaleX * Math.max(0.12, face), img.scaleY * (row === 1 ? 1 : 0.95)).setTint(on ? 0xffffff : 0x9a86a8);
    });
  }
}

/** 依魔王種類挑畫法；珍奶、章魚燒、花燈龍和算命仙另外有自己的 */
export class Galleries {
  private readonly pitcher: PitcherView;
  private readonly storm: StormView;
  private readonly tree: TreeView;
  private readonly egg: EggView;

  constructor(scene: Phaser.Scene, depth: number) {
    this.pitcher = new PitcherView(scene, depth);
    this.storm = new StormView(scene, depth, 0x0a1830);
    this.tree = new TreeView(scene, depth);
    this.egg = new EggView(scene, depth, 0x0a1430);
  }

  draw(boss: AnyBoss, layout: Layout, dt: number, armed: boolean): void {
    this.pitcher.draw(boss instanceof Pitcher ? boss : undefined, layout, dt, armed);
    this.storm.draw(boss instanceof Storm ? boss : undefined, layout, dt, armed);
    this.tree.draw(boss instanceof Tree ? boss : undefined, layout, dt, armed);
    this.egg.draw(boss instanceof Egg ? boss : undefined, layout, dt, armed);
  }

  /** 這隻魔王打中時的反應，回傳是不是由這裡畫的 */
  hit(boss: AnyBoss): boolean {
    const view = boss instanceof Pitcher ? this.pitcher : boss instanceof Storm ? this.storm : boss instanceof Tree ? this.tree : boss instanceof Egg ? this.egg : undefined;
    view?.hit();
    return !!view;
  }

  center(boss: AnyBoss): Aim | undefined {
    if (boss instanceof Pitcher) return this.pitcher.center();
    if (boss instanceof Storm) return this.storm.center(boss);
    if (boss instanceof Tree) return this.tree.center();
    return boss instanceof Egg ? this.egg.center() : undefined;
  }
}
