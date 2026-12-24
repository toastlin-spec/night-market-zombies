import * as Phaser from 'phaser';
import { CONFIG } from '../config';
import type { Dragon } from '../core/boss';
import type { Aim } from '../core/types';
import { toScreen, type Layout } from './layout';
import { ART } from './textures';

const LEAVE_SECONDS = 0.6;
/** 貼圖縮放：龍頭、燈籠 */
const HEAD = 0.54;
const BODY = 0.62;

/** 花燈龍的畫面：龍頭帶著一節節燈籠游動，位置和核心判定的完全相同。 */
export class DragonView {
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly cloth: Phaser.GameObjects.Graphics;
  private readonly head: Phaser.GameObjects.Image;
  private readonly glows: Phaser.GameObjects.Image[];
  private readonly lamps: Phaser.GameObjects.Image[];
  private shade = 0;
  private time = 0;
  private hurt = 0;
  private leaving = 0;
  private broken = false;

  constructor(scene: Phaser.Scene, depth: number) {
    this.dim = scene.add.rectangle(0, 0, 10, 10, 0x1c0820).setOrigin(0).setDepth(depth).setVisible(false);
    this.cloth = scene.add.graphics().setDepth(depth + 1);
    const image = (key: string, up: number) => scene.add.image(0, 0, key).setDepth(depth + up).setVisible(false);
    const { segments } = CONFIG.dragon;
    // 越靠近頭的疊在越上面
    this.glows = Array.from({ length: segments }, () => image('glow', 2));
    this.lamps = Array.from({ length: segments }, (_, i) => image('dragon-lit', 4 - i / segments));
    this.head = image('dragon', 5);
  }

  hit(): void {
    this.hurt = 1;
  }

  /** boss 是 undefined 代表這個場景沒有花燈龍 */
  draw(boss: Dragon | undefined, layout: Layout, dt: number, armed: boolean): void {
    const active = armed && !!boss?.active;
    if (active) {
      this.leaving = LEAVE_SECONDS;
      this.broken = false;
    } else if (this.leaving === LEAVE_SECONDS) this.broken = !!boss && boss.hits >= boss.need;
    if (!armed || !boss) this.leaving = 0;
    else if (!active) this.leaving = Math.max(0, this.leaving - dt);
    this.shade = Phaser.Math.Clamp(this.shade + (active ? dt : -dt) * 4, 0, 1);
    this.dim.setVisible(this.shade > 0).setSize(layout.width, layout.height).setAlpha(this.shade * 0.55);
    const seen = active || this.leaving > 0;
    this.cloth.clear();
    for (const img of [this.head, ...this.glows, ...this.lamps]) img.setVisible(seen);
    if (!seen || !boss) return;

    this.time += dt;
    this.hurt = Math.max(0, this.hurt - dt * 4);
    const t = boss.stage === 'enter' ? Phaser.Math.Clamp(1 - boss.left / CONFIG.boss.enterSeconds, 0, 1) : 1;
    const out = active ? 0 : 1 - this.leaving / LEAVE_SECONDS;
    // 登場從山頂飛過來；沒擊破就往上飛走，擊破時散開
    const near = 0.15 + 0.85 * Phaser.Math.Easing.Cubic.Out(t);
    const rise = (1 - near) * -260 - (this.broken ? 0 : out * out * 620);
    const alpha = Math.min(1, t * 3) * (1 - out * out);
    const at = (index: number) => {
      const { u, v } = boss.spot(index);
      const spread = this.broken ? 1 + out * 0.5 : 1;
      return { u: u * near * spread, v: v * near * spread + rise };
    };
    const k = layout.k * near;
    const spots = boss.lit.map((_, i) => at(i));
    const head = at(-1);
    this.drawCloth([head, ...spots], layout, k, alpha);

    spots.forEach((spot, i) => {
      const { x, y } = toScreen(layout, spot.u, spot.v);
      const ahead = i === 0 ? head : spots[i - 1]!;
      const lit = boss.lit[i]!;
      const { turn, flip } = facing(spot, ahead);
      this.lamps[i]!.setTexture(lit ? 'dragon-lit' : 'dragon-dim').setPosition(x, y).setRotation(turn).setFlipX(flip).setScale((BODY * k) / ART.scale * (lit ? 1 : 0.88)).setAlpha(alpha);
      this.glows[i]!.setPosition(x, y).setScale((0.72 + Math.sin(this.time * 8 + i) * 0.04) * k).setAlpha(lit ? alpha * 0.9 : 0);
    });
    const { x, y } = toScreen(layout, head.u, head.v);
    const { turn, flip } = facing(spots[0]!, head);
    this.head
      .setTexture(this.hurt > 0.3 || (!active && this.broken) ? 'dragon-hurt' : 'dragon')
      .setPosition(x, y).setFlipX(flip).setRotation(turn * 0.5 + Math.sin(this.time * 5) * 0.04)
      .setScale(((HEAD * k) / ART.scale) * (1 + this.hurt * 0.08)).setAlpha(alpha);
  }

  /** 連起每一節的布身 */
  private drawCloth(spots: Aim[], layout: Layout, k: number, alpha: number): void {
    const points = spots.map(({ u, v }) => toScreen(layout, u, v));
    for (const [width, color] of [[44, 0x160a2c], [34, 0xc8322c], [12, 0xffb52e]] as const) {
      this.cloth.lineStyle(width * k, color, alpha);
      this.cloth.beginPath();
      points.forEach(({ x, y }, i) => (i ? this.cloth.lineTo(x, y) : this.cloth.moveTo(x, y)));
      this.cloth.strokePath();
      this.cloth.fillStyle(color, alpha);
      for (const { x, y } of points) this.cloth.fillCircle(x, y, (width * k) / 2);
    }
  }
}

/** 圖都面向右；往左游時左右翻轉，才不會上下顛倒 */
function facing(from: Aim, to: Aim): { turn: number; flip: boolean } {
  const [du, dv] = [to.u - from.u, to.v - from.v];
  const flip = du < 0;
  return { turn: flip ? Math.atan2(-dv, -du) : Math.atan2(dv, du), flip };
}
