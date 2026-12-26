import * as Phaser from 'phaser';
import type { SceneId } from '../config';
import type { Point } from './effects';
import type { Layout } from './layout';

type Graphics = Phaser.GameObjects.Graphics;
/** 音樂給燈光的節奏 */
export interface Beat {
  /** 剛到拍點是 1，很快降到 0；音樂沒在演奏時是 undefined，燈光自己數拍 */
  pulse: number | undefined;
  /** 每秒亮幾次 */
  pace: number;
  /** 連擊倍數，越高越亮 */
  level: number;
}
interface Lamp { img: Phaser.GameObjects.Image; turn: number }
interface Sign { turn: number; x: number; y: number; w: number; h: number; color: number }
interface Spark { x: number; y: number; vx: number; vy: number; age: number; life: number; color: number; size: number }
interface Shell { x: number; y: number; to: number; speed: number; color: number; big: number }
interface Paper { x: number; y: number; speed: number; phase: number; color: number; size: number }

const COLORS = [0xff6b9a, 0xffd93b, 0x7fe3ff, 0x9dff8a, 0xc79bff, 0xff9d5a];
const INK = 0x160a2c;
const OUTDOORS: Record<SceneId, boolean> = { street: true, harbor: true, station: false, hill: true, stadium: true, typhoon: false, railway: true, onsen: true };
/** 會下雨的場景；山城有天燈和煙火，不下雨 */
const RAINY: Partial<Record<SceneId, boolean>> = { street: true, harbor: true };
export const RAIN = { chance: 0.5, from: 12, to: 35, seconds: 25, fade: 2.5 };
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;
const between = (a: number, b: number) => a + Math.random() * (b - a);

/** 夜市的燈光和天氣：招牌燈籠跟著拍子亮、下雨、煙火、燈塔。只是氣氛，不影響規則。 */
export class Lights {
  /** 裝置設定減少動態效果：燈固定亮著，其他都不出現 */
  calm = false;
  /** 雨多大，0 到 1；雨聲跟著變 */
  wet = 0;
  /** 陣風的方向和強度，-1 到 1；雨跟著斜 */
  gale = 0;
  private place: SceneId = 'street';
  private lamps: Lamp[] = [];
  private signs: Sign[] = [];
  private beacon: Point | undefined;
  private readonly beams: Phaser.GameObjects.Image[];
  private readonly sky: Graphics;
  private readonly neon: Graphics;
  private readonly front: Graphics;
  private clock = 0;
  private last = 0;
  private beats = 0;
  /** 接觸不良、正在閃的招牌 */
  private faulty = { index: 0, left: 0, wait: 5 };
  private rainIn = Infinity;
  private rainLeft = 0;
  private drops: { x: number; y: number; speed: number }[] = [];
  private shells: Shell[] = [];
  private sparks: Spark[] = [];
  private papers: Paper[] = [];
  /** 還沒放的慶祝煙火，值是幾秒後放 */
  private queue: number[] = [];
  private nextShow = 3;
  private dip = 0;
  private wasArriving = false;

  constructor(private readonly scene: Phaser.Scene, depth: { back: number; front: number }) {
    this.sky = scene.add.graphics().setDepth(depth.back);
    this.beams = [0, 1].map(() => scene.add.image(0, 0, 'searchlight').setOrigin(0, 0.5).setDepth(depth.back).setVisible(false));
    this.neon = scene.add.graphics().setDepth(depth.back + 0.2);
    this.front = scene.add.graphics().setDepth(depth.front);
  }

  /** 換場景或改變大小後，從背景圖找出每盞燈和招牌在畫布上的位置 */
  scan(place: SceneId, density: number): void {
    // 颱風夜從頭到尾都在下雨
    if (place !== this.place) [this.rainIn, this.rainLeft] = [Infinity, place === 'typhoon' ? Infinity : 0];
    this.place = place;
    const seen = (r: DOMRect) => r.width > 0 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight;
    const lamps = [...document.querySelectorAll('#street circle[fill="url(#glow)"]')].map((el) => el.getBoundingClientRect()).filter(seen).sort((a, b) => b.width - a.width).slice(0, 30).sort((a, b) => a.left - b.left);
    for (const { img } of this.lamps.splice(lamps.length)) img.destroy();
    lamps.forEach((r, i) => {
      const lamp = (this.lamps[i] ??= { img: this.scene.add.image(0, 0, 'glow').setDepth(this.neon.depth), turn: i });
      lamp.img.setPosition((r.left + r.width / 2) * density, (r.top + r.height / 2) * density).setDisplaySize(r.width * density * 1.25, r.height * density * 1.25);
    });
    // 沒有底板的字不算招牌
    this.signs = [...document.querySelectorAll<SVGGElement>('#street rect + .sign')].filter((el) => seen(el.getBoundingClientRect())).map((el) => {
      const board = el.parentElement as unknown as SVGGElement;
      const [box, m] = [board.getBBox(), board.getScreenCTM()!];
      const mid = new DOMPoint(box.x + box.width / 2, box.y + box.height / 2).matrixTransform(m);
      const size = Math.hypot(m.a, m.b) * density;
      return { x: mid.x * density, y: mid.y * density, w: box.width * size, h: box.height * size, turn: Math.atan2(m.b, m.a), color: parseInt((el.previousElementSibling!.getAttribute('fill') ?? '').slice(1), 16) || 0xffd93b };
    });
    const beacon = document.querySelector('#street .beacon')?.getBoundingClientRect();
    this.beacon = beacon && { x: (beacon.left + beacon.width / 2) * density, y: (beacon.top + beacon.height / 2) * density };
  }

  /** 新的一局：決定這局會不會下雨。選單不下雨 */
  reset(playing: boolean): void {
    this.queue = [];
    this.papers = [];
    this.rainLeft = this.place === 'typhoon' ? Infinity : 0;
    this.rainIn = playing && RAINY[this.place] && Math.random() < RAIN.chance ? between(RAIN.from, RAIN.to) : Infinity;
  }

  /** 擊破魔王、拿到大獎：放一輪煙火，地下改撒彩紙 */
  celebrate(count: number, { width, height }: Layout): void {
    if (this.calm) return;
    if (OUTDOORS[this.place]) for (let i = 0; i < count; i++) this.queue.push(i * 0.32);
    else for (let i = 0; i < count * 14; i++) this.papers.push({ x: Math.random() * width, y: -Math.random() * height * 0.6, speed: between(0.22, 0.4) * height, phase: Math.random() * 6, color: pick(COLORS), size: between(0.7, 1.2) });
  }

  draw(layout: Layout, density: number, dt: number, beat: Beat, arriving: boolean, frozen: boolean): void {
    this.clock += dt;
    this.neon.clear();
    this.sky.clear();
    this.front.clear();
    this.drawLamps(density, dt, beat, arriving);
    if (this.calm) return;
    if (this.beacon) this.drawBeacon(this.beacon, layout);
    else for (const beam of this.beams) beam.setVisible(false);
    this.drawRain(layout, density, frozen ? 0 : dt, dt);
    this.drawFireworks(layout, density, dt);
    this.drawPapers(layout, density, dt);
  }

  private drawLamps(density: number, dt: number, { pulse, pace, level }: Beat, arriving: boolean): void {
    // 沒有音樂時照同樣的速度自己數拍
    const since = (this.clock * pace) % 1;
    const now = this.calm ? 0.3 : pulse ?? Math.exp((-since / pace) * 4.5);
    if (now > this.last + 0.25) this.beats++;
    this.last = now;
    if (arriving && !this.wasArriving && this.place === 'station') this.dip = 1.4;
    this.wasArriving = arriving;
    this.dip = this.calm ? 0 : Math.max(0, this.dip - dt);
    // 列車進站：燈暗下去又亮起來，一秒兩次
    const dark = this.dip > 0 ? (0.5 + 0.5 * Math.sin(this.dip * Math.PI * 4)) * Math.min(1, this.dip * 2) : 0;
    if (dark > 0) this.front.fillStyle(INK, dark * 0.2).fillRect(0, 0, 8000, 8000);

    const amp = 0.2 + 0.11 * Math.min(3, level);
    for (const { img, turn } of this.lamps) {
      const mine = this.calm || (this.beats + turn) % 2 === 0;
      img.setAlpha((0.08 + now * amp * (mine ? 1 : 0.35)) * (1 - dark));
    }

    const { faulty } = this;
    faulty.wait -= dt;
    if (faulty.wait <= 0 && this.signs.length > 0) [faulty.index, faulty.left, faulty.wait] = [Math.floor(Math.random() * this.signs.length), 0.8, between(5, 10)];
    faulty.left = this.calm ? 0 : Math.max(0, faulty.left - dt);
    this.signs.forEach((s, i) => {
      const line = Math.max(1.5 * density, s.w * 0.035);
      const box = [line - s.w / 2, line - s.h / 2, s.w - line * 2, s.h - line * 2, Math.min(s.w, s.h) * 0.12] as const;
      // 歪掉的招牌，外框跟著歪
      const at = (draw: () => void) => { this.neon.save(); this.neon.translateCanvas(s.x, s.y); this.neon.rotateCanvas(s.turn); draw(); this.neon.restore(); };
      // 接觸不良：暗兩下
      if (faulty.left > 0 && faulty.index === i && Math.sin(faulty.left * Math.PI * 5) > 0.2) {
        at(() => this.neon.fillStyle(INK, 0.45).fillRoundedRect(...box));
        return;
      }
      const lit = this.calm ? 0.5 : now * ((this.beats + i) % 3 === 0 ? 1 : 0.3) * (0.55 + 0.15 * Math.min(3, level));
      if (lit < 0.04) return;
      at(() => {
        this.neon.lineStyle(line * 3.2, s.color, lit * 0.45).strokeRoundedRect(...box);
        this.neon.lineStyle(line, 0xfff8e0, lit).strokeRoundedRect(...box);
      });
    });
  }

  /** 燈塔的光左右掃過，轉到正面時最亮 */
  private drawBeacon({ x, y }: Point, { width, k }: Layout): void {
    const turn = this.clock * 0.7;
    this.beams.forEach((beam, i) => {
      const [across, toward] = [Math.cos(turn + i * Math.PI), Math.sin(turn + i * Math.PI)];
      const wide = Math.abs(across);
      beam.setVisible(wide > 0.05).setPosition(x, y).setScale((across * Math.max(width * 0.6, 700 * k)) / 256, ((60 + 130 * wide) * k) / 128).setAlpha(0.35 + 0.4 * wide);
      if (toward > 0.8) this.sky.fillStyle(0xfff6d0, (toward - 0.8) * 2.4).fillCircle(x, y, 26 * k * toward);
    });
  }

  private drawRain({ width, height }: Layout, density: number, passed: number, dt: number): void {
    // 魔王和選牌時街道停住，雨照下，但時間不往前算
    if (this.rainLeft > 0) this.rainLeft -= passed;
    else if ((this.rainIn -= passed) <= 0) [this.rainIn, this.rainLeft] = [Infinity, RAIN.seconds];
    this.wet = Phaser.Math.Clamp(this.wet + (this.rainLeft > 0 ? dt : -dt) / RAIN.fade, 0, 1);
    if (this.wet <= 0) return;
    const storm = this.place === 'typhoon';
    const want = Math.round(Math.min(130, (width * height) / (density * density) / (storm ? 5000 : 6500)));
    // 雨往左斜；颱風夜斜得多，陣風往右吹時反過來
    const lean = storm ? 0.3 - this.gale * 0.55 : 0.1;
    while (this.drops.length < want) this.drops.push({ x: Math.random() * width * 1.1, y: Math.random() * height, speed: between(1.5, 2.3) });
    this.drops.length = want;
    this.front.fillStyle(0x203a6a, this.wet * 0.1).fillRect(0, 0, width, height);
    this.front.lineStyle(1.7 * density, 0xcfe6ff, 0.4 * this.wet);
    for (const d of this.drops) {
      d.y += d.speed * height * dt;
      d.x -= d.speed * height * lean * dt;
      const tall = d.speed * height * 0.022;
      this.front.lineBetween(d.x, d.y, d.x + tall * lean, d.y - tall);
      if (d.y > height) [d.x, d.y] = [Math.random() * width + (lean * height) / 2 + (Math.random() - 0.5) * Math.abs(lean) * height, -tall];
    }
    // 地上的水花
    this.front.lineStyle(1.4 * density, 0xcfe6ff, 0.35 * this.wet);
    for (let i = 0; i < want / 9; i++) {
      const y = height * between(0.62, 0.98);
      const r = (y / height) * between(3, 8) * density;
      this.front.strokeEllipse(Math.random() * width, y, r * 2, r * 0.7);
    }
  }

  private drawFireworks({ width, height, k }: Layout, density: number, dt: number): void {
    const size = Math.max(k, 0.7 * density);
    this.queue = this.queue.map((t) => t - dt).filter((t) => {
      if (t > 0) return true;
      this.shoot(width, height, 1.25);
      return false;
    });
    if (this.place === 'hill' && (this.nextShow -= dt) <= 0) {
      this.nextShow = between(2.6, 6);
      this.shoot(width, height, between(0.7, 1.1));
    }
    this.shells = this.shells.filter((s) => {
      s.y -= s.speed * dt;
      this.sky.lineStyle(3 * size, 0xffe9a0, 0.8).lineBetween(s.x, s.y, s.x, s.y + 26 * size);
      if (s.y > s.to) return true;
      this.burst(s, size);
      return false;
    });
    this.sparks = this.sparks.filter((p) => {
      p.age += dt;
      if (p.age >= p.life) return false;
      // 空氣阻力讓火花很快停下來，再慢慢往下掉
      const drag = Math.exp(-dt * 2.6);
      p.vx *= drag;
      p.vy = p.vy * drag + 90 * size * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const left = 1 - p.age / p.life;
      this.sky.lineStyle(p.size * size, p.color, Math.min(1, left * 1.6)).lineBetween(p.x, p.y, p.x - p.vx * 0.05, p.y - p.vy * 0.05);
      return true;
    });
  }

  private shoot(width: number, height: number, big: number): void {
    const to = height * between(0.07, 0.24);
    this.shells.push({ x: width * between(0.1, 0.9), y: height * 0.46, to, speed: height * 0.62, color: pick(COLORS), big });
  }

  private burst({ x, y, color, big }: Shell, size: number): void {
    const other = pick(COLORS);
    for (const [count, speed, tint] of [[22, 330, color], [12, 190, other]] as const) {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + between(-0.06, 0.06);
        const v = speed * size * big * between(0.88, 1.06);
        this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: between(0.9, 1.4), color: tint, size: 3.4 });
      }
    }
  }

  private drawPapers({ height }: Layout, density: number, dt: number): void {
    this.papers = this.papers.filter((p) => {
      p.y += p.speed * dt;
      p.phase += dt * 7;
      p.x += Math.sin(p.phase * 0.5) * 40 * density * dt;
      // 翻面時變窄，看起來像在打轉
      const w = 11 * density * p.size * Math.abs(Math.sin(p.phase));
      if (p.y > 0) this.front.fillStyle(p.color, 0.95).fillRect(p.x - w / 2, p.y, w, 15 * density * p.size);
      return p.y < height;
    });
  }
}
