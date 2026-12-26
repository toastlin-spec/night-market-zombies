import type * as Phaser from 'phaser';
import { CONFIG } from '../config';
import { project } from '../core/geometry';
import type { Springs } from '../core/springs';
import { toScreen, type Layout } from './layout';
import { VALVE_ART } from './textures';


/** 溫泉開關：能用時一直發亮，用過變灰，旁邊的圈慢慢補滿。 */
export class SpringsView {
  private readonly valves: Phaser.GameObjects.Image[];
  private readonly glows: Phaser.GameObjects.Image[];
  /** 被打中時轉盤轉動的力道 */
  private readonly spin: number[];
  private clock = 0;
  private wisp = 0;

  constructor(scene: Phaser.Scene, private readonly depthOf: (dist: number) => number, private readonly rings: Phaser.GameObjects.Graphics, private readonly smoke: (x: number, y: number, s: number) => void) {
    const image = (key: string) => scene.add.image(0, 0, key).setVisible(false);
    this.glows = [0, 1, 2].map(() => image('glow'));
    this.valves = [0, 1, 2].map(() => image('valve').setOrigin(0.5, VALVE_ART.center / VALVE_ART.height));
    this.spin = [0, 0, 0];
  }

  hit(index: number): void {
    this.spin[index] = 1;
  }

  draw(springs: Springs | undefined, layout: Layout, dt: number, calm: boolean): void {
    for (const img of [...this.valves, ...this.glows]) img.setVisible(!!springs);
    if (!springs) return;
    this.clock += dt;
    springs.valves.forEach(({ rest }, i) => {
      const { dist, vent } = springs.spec.spots[i]!;
      const { u, v, r } = springs.spot(i);
      const { x, y } = toScreen(layout, u, v);
      const s = (r / springs.spec.r) * layout.k;
      this.spin[i] = Math.max(0, this.spin[i]! - dt * 3);
      const ready = rest <= 0;
      const beat = calm ? 0 : Math.sin(this.clock * 5 + i * 2);
      const depth = this.depthOf(dist);
      this.valves[i]!.setPosition(x, y).setScale((s / VALVE_ART.scale) * (1 + 0.1 * this.spin[i]! + (ready ? beat * 0.03 : 0))).setRotation(Math.sin(this.spin[i]! * 26) * 0.14 * this.spin[i]!).setTint(ready ? 0xffffff : 0x7a7f9a).setDepth(depth);
      this.glows[i]!.setPosition(x, y).setScale((r * layout.k * 2.7) / 256).setTint(0xff8a5a).setAlpha(ready ? 0.5 + beat * 0.25 : 0).setDepth(depth - 0.1);
      if (rest > 0) {
        const full = 1 - rest / springs.spec.rest;
        this.rings.lineStyle(9 * s, 0x160a2c, 0.6).strokeCircle(x, y, 62 * s);
        this.rings.lineStyle(6 * s, 0x7fe3ff, 0.95).beginPath().arc(x, y, 62 * s, -Math.PI / 2, -Math.PI / 2 + full * Math.PI * 2).strokePath();
      }
      if (i !== Math.floor(this.wisp) % 3 || calm) return;
      const p = project(vent.x + Math.sin(this.clock * 7) * 60, vent.dist, 10, CONFIG.camera);
      const at = toScreen(layout, p.u, p.v);
      if (Math.floor(this.wisp + dt * 5) !== Math.floor(this.wisp)) this.smoke(at.x, at.y, p.s * layout.k * 0.9);
    });
    this.wisp += dt * 5;
  }
}
