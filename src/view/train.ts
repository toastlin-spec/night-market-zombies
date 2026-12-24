import type * as Phaser from 'phaser';
import { floor, ROOM, STATION_CAMERA } from '../config/station';
import { project } from '../core/geometry';
import type { Train } from '../core/train';
import type { Point } from './effects';
import { toScreen, type Layout } from './layout';

/** 車站的列車。每次移動都重新投影，才會和月台對齊；停著不動時不重畫。 */

const INK = 0x160a2c;
const { train: { near, far, height }, doors, doorHalf } = ROOM;
const EAVE = 250;
/** 每節車廂的起點和終點；停靠時中間那節的三個門對準 ROOM.doors */
const START = doors[0]! - 250;
const LENGTH = 1500;
const CARS = [-1, 0, 1].map((i) => [START + i * LENGTH, START + (i + 1) * LENGTH - 26] as const);
/** 進站前縮回隧道多遠、開走時往前多遠 */
const [HIDE, GO] = [CARS[2]![1], 5200];
/** 畫到月台這麼遠為止；再過去就到鏡頭後面，投影會翻過來蓋住整個畫面 */
const FAR = 4200;
/** 開門、關門各花幾秒 */
const SLIDE = 0.35;

export class TrainView {
  private drawn = '';

  constructor(private readonly g: Phaser.GameObjects.Graphics) {}

  draw(train: Train | undefined, layout: Layout, lead: number): void {
    if (!train || train.stage === 'away') return this.clear();
    const { stage, spec } = train;
    const left = Math.max(0, train.left - lead);
    const t = 1 - left / spec[stage];
    const at = stage === 'arrive' ? -HIDE * (1 - t) ** 2 : stage === 'leave' ? GO * t * t : 0;
    const open = stage === 'open' ? Math.max(0, Math.min(1, (spec.open - left) / SLIDE, left / SLIDE)) : 0;
    const key = [at.toFixed(1), open.toFixed(3), layout.k, layout.cx, layout.cy].join();
    if (key === this.drawn) return;
    this.drawn = key;
    this.g.clear();
    for (const [from, to] of CARS) this.car(layout, from + at, to + at, open);
  }

  private clear(): void {
    if (this.drawn) this.g.clear();
    this.drawn = '';
  }

  private car(layout: Layout, from: number, to: number, open: number): void {
    // 隧道口在 a = 0，還在隧道裡的部分不畫
    if (to <= 0 || from >= FAR) return;
    const { k } = layout;
    const face = (pts: [number, number, number][], fill: number, width = 3) => {
      const out: Point[] = pts.map(([a, b, y]) => {
        const s = floor(Math.min(FAR, Math.max(0, a)), b, y);
        const { u, v } = project(s.x, s.dist, s.y, STATION_CAMERA);
        return toScreen(layout, u, v);
      });
      this.g.fillStyle(fill, 1).fillPoints(out as Phaser.Math.Vector2[], true);
      if (width) this.g.lineStyle(width * k, INK, 1).strokePoints(out as Phaser.Math.Vector2[], true, true);
    };
    const side = (a0: number, a1: number, y0: number, y1: number, fill: number, width = 3) => {
      if (a1 > 0 && a0 < FAR) face([[a0, near, y0], [a1, near, y0], [a1, near, y1], [a0, near, y1]], fill, width);
    };
    side(from, to, -90, 0, 0x2a2140);
    side(from, to, 0, EAVE, 0xd5ddf0);
    side(from, to, 0, 62, 0x4a6fd6, 0);
    side(from, to, 62, 74, 0xffc53d, 0);
    for (let i = 0; i < 3; i++) {
      const mid = from + 250 + i * 500;
      const w = doorHalf;
      side(mid - w - 8, mid + w + 8, 0, 222, 0x8d97b5);
      side(mid - w, mid + w, 0, 214, 0x2a1645);
      if (open > 0) side(mid - w, mid + w, 150, 200, 0x6b4a8c, 0);
      for (const dir of [-1, 1]) {
        // 門板往兩邊滑開
        const [a0, a1] = dir < 0 ? [mid - w - w * open, mid - w * open] : [mid + w * open, mid + w + w * open];
        side(a0, a1, 0, 214, 0xe8415a);
        side(a0 + 20, a1 - 20, 104, 186, 0xffe9a0, 2);
      }
    }
    // 開門時門板會蓋到旁邊，所以窗戶放在離門遠一點的地方
    for (const mid of [from + 500, from + 1000]) side(mid - 78, mid + 78, 108, 196, 0xffe9a0);
    face([[from, near, EAVE], [to, near, EAVE], [to, near - 46, height], [from, near - 46, height]], 0xeef2fc);
    face([[from, near - 46, height], [to, near - 46, height], [to, far, height], [from, far, height]], 0xb3bdd6);
    for (const [a, half] of [[from + 260, 120], [from + 760, 150], [from + 1240, 120]] as const) {
      if (a + half <= 0 || a - half >= FAR) continue;
      const [b0, b1, top] = [near - 96, far + 50, height + 34];
      face([[a - half, b0, height], [a + half, b0, height], [a + half, b0, top], [a - half, b0, top]], 0x7d88a8);
      face([[a + half, b0, height], [a + half, b1, height], [a + half, b1, top], [a + half, b0, top]], 0x6b7596);
      face([[a - half, b0, top], [a + half, b0, top], [a + half, b1, top], [a - half, b1, top]], 0x98a3c2);
    }
    // 車頭或車廂接縫
    face([[to, near, -90], [to, far, -90], [to, far, height], [to, near - 46, height], [to, near, EAVE]], 0x6b7596);
    face([[to, near - 40, 110], [to, far + 40, 110], [to, far + 40, 226], [to, near - 40, 226]], 0xbfe6ff);
    face([[to, near - 30, 30], [to, near - 70, 30], [to, near - 70, 66], [to, near - 30, 66]], 0xfffbe0);
    face([[to, far + 70, 30], [to, far + 30, 30], [to, far + 30, 66], [to, far + 70, 66]], 0xfffbe0);
  }
}
