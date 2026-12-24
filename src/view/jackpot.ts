import * as Phaser from 'phaser';
import { CONFIG } from '../config';
import type { Jackpot } from '../core/jackpot';
import { toScreen, type Layout } from './layout';
import { BALLOON_ART, BALLOON_COLORS, STALL_ART } from './textures';

/** 射氣球攤的畫面：從上方降下來，結束後收回去。 */
export class JackpotView {
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly stall: Phaser.GameObjects.Image;
  private readonly balloons: Phaser.GameObjects.Image[];
  /** 各氣球最後的位置，收攤時最上排才不會跳動 */
  private spots: { u: number; v: number }[] = [];
  /** 0 是完全收起，1 是定位 */
  private down = 0;
  private time = 0;

  constructor(scene: Phaser.Scene, depth: number) {
    this.dim = scene.add.rectangle(0, 0, 10, 10, 0x160a2c).setOrigin(0).setDepth(depth).setVisible(false);
    this.stall = scene.add.image(0, 0, 'stall').setOrigin(0.5, 0).setDepth(depth + 1).setVisible(false);
    const { rows, perRow } = CONFIG.jackpot;
    this.balloons = Array.from({ length: rows.length * perRow }, () => scene.add.image(0, 0, 'balloon-0').setOrigin(0.5, BALLOON_ART.center).setDepth(depth + 2).setVisible(false));
  }

  draw(jackpot: Jackpot, layout: Layout, dt: number, armed: boolean): void {
    const active = jackpot.active && armed;
    if (active) this.spots = jackpot.balloons.map((b) => jackpot.spot(b));
    this.down = Phaser.Math.Clamp(this.down + dt * (active ? 1.1 : -3), 0, 1);
    const seen = this.down > 0;
    this.dim.setVisible(seen).setSize(layout.width, layout.height).setAlpha(this.down * 0.5);
    this.stall.setVisible(seen);
    this.time += dt;
    const drop = active ? Phaser.Math.Easing.Bounce.Out(this.down) : this.down;
    const { k } = layout;
    const top = toScreen(layout, 0, STALL_ART.top);
    const lift = (1 - drop) * (top.y + STALL_ART.height * k);
    this.stall.setPosition(top.x, top.y - lift).setScale(k / STALL_ART.scale);
    this.balloons.forEach((img, i) => {
      const b = jackpot.balloons[i];
      const spot = this.spots[i];
      img.setVisible(seen && !!b && !!spot && !b.popped);
      if (!img.visible) return;
      const { x, y } = toScreen(layout, spot!.u, spot!.v);
      img
        .setTexture(`balloon-${Math.floor(b!.look * BALLOON_COLORS.length)}`)
        .setPosition(x, y - lift)
        .setScale((b!.r * k) / BALLOON_ART.radius)
        .setRotation(Math.sin(this.time * 2 + i * 1.7) * 0.06);
    });
  }
}
