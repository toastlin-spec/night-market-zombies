import type * as Phaser from 'phaser';
import { CONFIG } from '../config';
import { RAIL } from '../config/railway';
import { project } from '../core/geometry';
import type { Train } from '../core/train';
import { toScreen, type Layout } from './layout';
import { EAVES } from './railway';
import { RAIL_ART } from './textures';

const { bridge, car, speed } = RAIL;
/** 殭屍上車的地方 */
const START = -bridge.x;

/** 高山小火車：車頭拉著一節節平台車。殭屍站的位置由規則決定，車子照同一個時刻表畫，腳下才會有車。 */
export class RailView {
  private readonly engine: Phaser.GameObjects.Image;
  private readonly cars: Phaser.GameObjects.Image[];
  /** 兩邊的站房，蓋在火車和上面的殭屍前面 */
  private readonly eaves: Phaser.GameObjects.Image[];
  private puff = 0;
  private wasOn = false;
  private train: Train | undefined;
  /** 這一班車開出來了沒；開局前的等待也是 away，那時還沒有車 */
  private running = false;

  constructor(scene: Phaser.Scene, depth: number, private readonly smoke: (x: number, y: number, s: number) => void) {
    const image = (key: string) => scene.add.image(0, 0, key).setOrigin((165 - RAIL_ART.left) / RAIL_ART.width, RAIL_ART.foot / RAIL_ART.height).setDepth(depth).setVisible(false);
    this.engine = image('rail-engine');
    this.cars = Array.from({ length: 8 }, () => image('rail-car'));
    this.eaves = [1, -1].map((s) => scene.add.image(0, 0, 'rail-eaves').setOrigin(s > 0 ? 0 : 1, 0).setFlipX(s < 0).setDepth(depth + 1).setVisible(false));
  }

  /** 第一節車現在開到哪裡；沒有車是 undefined */
  static head({ stage, left, spec }: Train): number {
    const past = stage === 'arrive' ? -left : stage === 'open' ? spec.open - left : stage === 'leave' ? spec.open + spec.leave - left : spec.open + spec.leave + spec.away - left;
    return START + past * speed;
  }

  draw(train: Train | undefined, layout: Layout, lead: number, dt: number): void {
    if (train !== this.train) [this.train, this.running] = [train, false];
    if (train && train.stage !== 'away') this.running = true;
    const count = train?.spec.crowd ?? 0;
    const head = train ? RailView.head(train) + lead * speed : 0;
    const on = !!train && this.running && head - count * car < bridge.x + 500 && head + car > START - 500;
    if (!on && !this.wasOn) return;
    this.wasOn = on;
    const put = (img: Phaser.GameObjects.Image, x: number) => {
      const { u, v, s } = project(x, bridge.dist, bridge.y + 20, CONFIG.camera);
      const { x: px, y } = toScreen(layout, u, v);
      const size = s * layout.k;
      return img.setVisible(on && Math.abs(x) < bridge.x + 520).setPosition(px, y).setScale(size / RAIL_ART.scale);
    };
    put(this.engine, head + car);
    this.cars.forEach((img, i) => (i < count ? put(img, head - i * car) : img.setVisible(false)));
    for (const [i, img] of this.eaves.entries()) {
      const { x, y } = toScreen(layout, EAVES.u * (i ? -1 : 1), EAVES.v);
      img.setVisible(on).setPosition(x, y).setScale(layout.k / 2);
    }
    this.puff -= lead > 0 || dt > 0 ? dt : 0;
    if (!this.engine.visible || this.puff > 0) return;
    this.puff = 0.16;
    const { x, y, scaleX } = this.engine;
    const s = scaleX * RAIL_ART.scale;
    this.smoke(x + 92 * s, y - 300 * s, s);
  }
}
