import * as Phaser from 'phaser';
import { CONFIG } from '../config';
import type { Octopus } from '../core/boss';
import { toScreen, type Layout } from './layout';
import { OCTO_ART, TAKO_ART } from './textures';

/** 身體中心在準星平面上的位置 */
const BODY = { u: 0, v: 130 };
const LEAVE_SECONDS = 0.5;

/** 章魚燒魔王的畫面。觸手末端對準核心的位置，所以整隻跟著準星平面縮放。 */
export class OctopusView {
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly arms: Phaser.GameObjects.Image;
  private readonly body: Phaser.GameObjects.Image;
  private readonly glows: Phaser.GameObjects.Image[];
  private readonly balls: Phaser.GameObjects.Image[];
  /** 每顆章魚燒亮起來的程度，0 到 1 */
  private readonly lit: number[];
  private squash = 0;
  private shade = 0;
  private time = 0;
  /** 離場動畫的剩餘秒數 */
  private leaving = 0;
  private broken = false;

  constructor(scene: Phaser.Scene, depth: number) {
    this.dim = scene.add.rectangle(0, 0, 10, 10, 0x061426).setOrigin(0).setDepth(depth).setVisible(false);
    const image = (key: string, up: number) => scene.add.image(0, 0, key).setDepth(depth + up).setVisible(false);
    this.arms = image('octo-arms', 1).setOrigin(0.5, -OCTO_ART.top / OCTO_ART.height);
    const { spots } = CONFIG.octopus;
    this.glows = spots.map(() => image('glow', 2));
    this.balls = spots.map(() => image('tako-dim', 3));
    this.body = image('octo-body', 4);
    this.lit = spots.map(() => 0);
  }

  hit(): void {
    this.squash = 1;
  }

  /** boss 是 undefined 代表這個場景沒有章魚燒魔王 */
  draw(boss: Octopus | undefined, layout: Layout, dt: number, armed: boolean): void {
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
    for (const img of [this.arms, this.body, ...this.glows, ...this.balls]) img.setVisible(seen);
    if (!seen || !boss) return;

    this.time += dt;
    this.squash = Math.max(0, this.squash - dt * 6);
    // 登場從消失點衝過來；擊破時往外散開，沒擊破就縮回遠方
    const t = boss.stage === 'enter' ? Phaser.Math.Clamp(1 - boss.left / CONFIG.boss.enterSeconds, 0, 1) : 1;
    const out = active ? 0 : 1 - this.leaving / LEAVE_SECONDS;
    const near = (0.1 + 0.9 * Phaser.Math.Easing.Cubic.In(Math.min(1, t / 0.8))) * (this.broken ? 1 + out * 0.4 : 1 - out * 0.85);
    const alpha = 1 - out * out;
    const k = layout.k * near;
    const place = (img: Phaser.GameObjects.Image, u: number, v: number, scale: number) => {
      const { x, y } = toScreen(layout, u * near, v * near);
      return img.setPosition(x, y).setScale(scale * k).setAlpha(alpha);
    };
    place(this.arms, 0, 0, 1 / OCTO_ART.scale);
    const bounce = this.squash * 0.12 + Math.sin(this.time * 6) * 0.012;
    const hurt = this.squash > 0.3 || (!active && this.broken);
    place(this.body, BODY.u, BODY.v + Math.sin(this.time * 3) * 4, 1 / OCTO_ART.scale)
      .setTexture(hurt ? 'octo-body-hurt' : 'octo-body')
      .setRotation(Math.sin(this.time * (boss.stage === 'enter' ? 16 : 4)) * 0.05);
    this.body.setScale(this.body.scaleX * (1 + bounce), this.body.scaleY * (1 - bounce));

    boss.arms.forEach((arm, i) => {
      const on = arm.left > 0;
      this.lit[i] = Phaser.Math.Clamp(this.lit[i]! + (on ? dt * 9 : -dt * 12), 0, 1);
      const lit = this.lit[i]!;
      // 快要縮回去時閃爍
      const fading = on && arm.left < 0.45 && Math.sin(arm.left * 42) > 0.2;
      place(this.balls[i]!, arm.u, arm.v, (0.62 + 0.46 * lit) / TAKO_ART.scale).setTexture(on ? 'tako' : 'tako-dim');
      place(this.glows[i]!, arm.u, arm.v, 0.62 + Math.sin(this.time * 9 + i) * 0.03).setAlpha(alpha * lit * (fading ? 0.35 : 0.95));
    });
  }
}
