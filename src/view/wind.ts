import type * as Phaser from 'phaser';
import type { Layout } from './layout';

const INK = 0x160a2c;
const LEAVES = [0x8fbf5a, 0x6fae62, 0xd9c26a, 0xf5ecd0];
interface Leaf { x: number; y: number; speed: number; phase: number; color: number; size: number }

/** 颱風夜的陣風：預告時畫箭頭，吹起來時是一條條風和滿天的葉子。 */
export class WindView {
  /** 現在的風，-1 到 1，慢慢增強和減弱；雨也照著斜 */
  power = 0;
  private clock = 0;
  private leaves: Leaf[] = [];
  private lines: { x: number; y: number; speed: number; long: number }[] = [];

  constructor(private readonly g: Phaser.GameObjects.Graphics) {}

  clear(): void {
    this.g.clear();
    this.power = 0;
  }

  /** wind：正在吹的方向；next：預告中的方向，0 是沒有 */
  draw(wind: number, next: number, { width, height, k }: Layout, density: number, dt: number, calm: boolean): void {
    this.g.clear();
    this.clock += dt;
    this.power += (wind - this.power) * Math.min(1, dt * 5);
    const size = Math.max(k, 0.75 * density);
    if (next) this.arrows(next, width, height, size, calm);
    const force = Math.abs(this.power);
    if (force < 0.03 || calm) return;
    const way = Math.sign(this.power);
    const wrap = (x: number, room: number) => (x > width + room ? -room : x < -room ? width + room : x);
    while (this.lines.length < 16) this.lines.push({ x: Math.random() * width, y: Math.random(), speed: 1.3 + Math.random(), long: 0.12 + Math.random() * 0.16 });
    for (const l of this.lines) {
      l.x = wrap(l.x + way * l.speed * width * dt, l.long * width);
      const y = height * (0.12 + 0.8 * l.y) + Math.sin(this.clock * 3 + l.y * 20) * 8 * size;
      this.g.lineStyle(3.4 * size, 0xe6f6ff, 0.34 * force).lineBetween(l.x, y, l.x - way * l.long * width, y - 5 * size);
    }
    while (this.leaves.length < 26) this.leaves.push({ x: Math.random() * width, y: Math.random(), speed: 0.7 + Math.random() * 0.8, phase: Math.random() * 6, color: LEAVES[this.leaves.length % 4]!, size: 0.7 + Math.random() * 0.7 });
    for (const l of this.leaves) {
      l.phase += dt * 9;
      l.x = wrap(l.x + way * l.speed * width * dt, 30 * size);
      const y = height * (0.15 + 0.78 * l.y) + Math.sin(l.phase * 0.6) * 26 * size;
      const [w, h] = [15 * size * l.size, 9 * size * l.size * Math.abs(Math.sin(l.phase))];
      this.g.fillStyle(INK, force).fillEllipse(l.x, y, w + 4 * size, h + 4 * size).fillStyle(l.color, force).fillEllipse(l.x, y, w, h);
    }
  }

  /** 一排箭頭往風要吹的方向跑 */
  private arrows(way: number, width: number, height: number, size: number, calm: boolean): void {
    const step = 58 * size;
    const y = height * (width > height ? 0.4 : 0.42);
    for (let i = 0; i < 5; i++) {
      const at = way > 0 ? i : 4 - i;
      const lit = calm ? 1 : 0.35 + 0.65 * Math.max(0, Math.sin(this.clock * 12 - i * 0.9));
      const x = width / 2 + (at - 2) * step;
      const [a, b] = [16 * size * way, 24 * size];
      for (const [line, color] of [[17, INK], [9, 0xffe14a]] as const) this.g.lineStyle(line * size, color, lit).beginPath().moveTo(x - a, y - b).lineTo(x + a, y).lineTo(x - a, y + b).strokePath();
    }
  }
}
