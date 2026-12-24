import * as Phaser from 'phaser';
import type { TeaBoss } from '../core/boss';
import { CONFIG } from '../config';
import type { Layout } from './layout';
import { BOSS_ART } from './textures';

/** 魔王貼圖內容的大小（未縮放） */
const SIZE = { width: 540, height: 580 };

/** 珍奶魔王的畫面：登場時從街道盡頭衝到面前，被打時壓扁彈回。 */
export class BossView {
  private readonly dim: Phaser.GameObjects.Rectangle;
  readonly image: Phaser.GameObjects.Image;
  private squash = 0;
  private shade = 0;
  private time = 0;

  constructor(scene: Phaser.Scene, depth: number) {
    this.dim = scene.add.rectangle(0, 0, 10, 10, 0x160a2c).setOrigin(0).setDepth(depth).setVisible(false);
    this.image = scene.add.image(0, 0, 'boss').setOrigin(0.5, BOSS_ART.footY / BOSS_ART.size).setDepth(depth + 1).setVisible(false);
  }

  /** 完全登場後的位置與縮放 */
  place(l: Layout) {
    const scale = Math.min((l.height * 0.6) / SIZE.height, (l.width * 0.92) / SIZE.width);
    return { x: l.width / 2, y: l.height * (l.width > l.height ? 0.82 : 0.76), scale };
  }

  hit(): void {
    this.squash = 1;
  }

  /** boss 是 undefined 代表這個場景沒有珍奶魔王 */
  draw(boss: TeaBoss | undefined, layout: Layout, dt: number, armed: boolean): void {
    const active = armed && !!boss?.active;
    this.shade = Phaser.Math.Clamp(this.shade + (active ? dt : -dt) * 4, 0, 1);
    this.dim.setVisible(this.shade > 0).setSize(layout.width, layout.height).setAlpha(this.shade * 0.55);
    this.image.setVisible(active);
    if (!active || !boss) return;
    this.time += dt;
    this.squash = Math.max(0, this.squash - dt * 7);
    const { x, y, scale } = this.place(layout);
    const t = boss.stage === 'enter' ? Phaser.Math.Clamp(1 - boss.left / CONFIG.boss.enterSeconds, 0, 1) : 1;
    // 前八成時間從消失點衝過來，最後落地
    const near = Phaser.Math.Easing.Cubic.In(Math.min(1, t / 0.8));
    const size = (scale / BOSS_ART.scale) * (0.12 + 0.88 * near);
    const bounce = this.squash * 0.13 + Math.sin(this.time * 7) * 0.012;
    this.image
      .setTexture(this.squash > 0.35 ? 'boss-hurt' : 'boss')
      .setPosition(x, layout.cy + (y - layout.cy) * near)
      .setScale(size * (1 + bounce), size * (1 - bounce))
      .setRotation(Math.sin(this.time * (boss.stage === 'enter' ? 16 : 5)) * 0.03);
  }
}
