import { CONFIG, type WeaponKind } from '../config';
import { canvas } from './paint';

/** 用線條畫的東西：準星、導彈瞄準圈、火箭環、閃電。座標都是畫面像素。 */
type Graphics = Phaser.GameObjects.Graphics;
/** 準星用到的畫法；兌獎所的預覽畫在一般畫布上，也實作這幾個 */
export type ReticlePen = {
  lineStyle(width: number, color: number, alpha: number): unknown;
  fillStyle(color: number, alpha: number): unknown;
  strokeRoundedRect(x: number, y: number, w: number, h: number, r: number): unknown;
  fillRoundedRect(x: number, y: number, w: number, h: number, r: number): unknown;
  lineBetween(x1: number, y1: number, x2: number, y2: number): unknown;
  fillCircle(x: number, y: number, r: number): unknown;
};
export interface Point { x: number; y: number }

const INK = 0x160a2c;
const RETICLES: Record<WeaponKind, { hw: number; hh: number; color: number }> = {
  pistol: { hw: 23, hh: 23, color: 0x7ff0e4 },
  gatling: { hw: 62, hh: 24, color: 0xffe14a },
  shotgun: { hw: 92, hh: 26, color: 0xff9d5a },
  lightning: { hw: 32, hh: 32, color: 0xc79bff },
  ice: { hw: 40, hh: 40, color: 0x8fe4ff },
  // 圈就是煙火炸開的範圍
  firework: { hw: CONFIG.firework.radius, hh: CONFIG.firework.radius, color: 0xff9fd0 },
};
/** 特別版的子彈範圍比較大，準星跟著變 */
const WIDER: Partial<Record<WeaponKind, { hw: number; hh: number }>> = {
  gatling: { hw: 96, hh: 26 }, shotgun: { hw: 108, hh: 28 }, lightning: { hw: 38, hh: 38 }, ice: { hw: 48, hh: 48 }, firework: { hw: CONFIG.evolve.firework.radius, hh: CONFIG.evolve.firework.radius },
};

const SPARKS = [0xff6b9a, 0xffd93b, 0x7fe3ff, 0x9dff8a];

/** 準星中央和四邊的裝飾；框的大小一律是子彈的範圍，換外觀不影響瞄準。turn 用來慢慢轉動 */
function trimReticle(g: ReticlePen, style: string, { x, y }: Point, k: number, hw: number, hh: number, color: number, turn: number): boolean {
  const lines = (pairs: [number, number, number, number][], colors: number[] = [color]) => {
    for (const [i, [x1, y1, x2, y2]] of pairs.entries()) { g.lineStyle(9 * k, INK, 0.75); g.lineBetween(x1, y1, x2, y2); g.lineStyle(5 * k, colors[i % colors.length]!, 1); g.lineBetween(x1, y1, x2, y2); }
  };
  if (style === 'reticle-star') {
    const tip = (i: number, r: number) => { const a = turn * 0.4 + (i * Math.PI) / 5 - Math.PI / 2; return [x + Math.cos(a) * r * k, y + Math.sin(a) * r * k] as const; };
    lines(Array.from({ length: 10 }, (_, i) => [...tip(i, i % 2 ? 5 : 12), ...tip(i + 1, i % 2 ? 12 : 5)] as [number, number, number, number]), [0xffe14a]);
    return true;
  }
  if (style === 'reticle-paw') {
    const pads: [number, number, number][] = [[0, 4, 7], [-10, -4, 3.6], [-4, -10, 3.8], [4, -10, 3.8], [10, -4, 3.6]];
    g.fillStyle(INK, 0.75);
    for (const [dx, dy, r] of pads) g.fillCircle(x + dx * k, y + dy * k, (r + 2) * k);
    g.fillStyle(0xff9db0, 1);
    for (const [dx, dy, r] of pads) g.fillCircle(x + dx * k, y + dy * k, r * k);
    return true;
  }
  if (style === 'reticle-spark') {
    lines(Array.from({ length: 8 }, (_, i) => {
      const a = turn + (i * Math.PI) / 4;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      return [x + c * (hw + 5 * k), y + s * (hh + 5 * k), x + c * (hw + 15 * k), y + s * (hh + 15 * k)];
    }), SPARKS);
    g.fillStyle(0xfff6b0, 1);
    g.fillCircle(x, y, 4 * k);
    return true;
  }
  return false;
}

/** 準星框的半寬、半高和顏色 */
export const reticleBox = (weapon: WeaponKind, evolved = false) => ({ ...RETICLES[weapon], ...(evolved && WIDER[weapon]) });

/** left：強力武器剩餘比例；empty：沒子彈；own：雙人時改用這個人的顏色 */
export function drawReticle(g: ReticlePen, { x, y }: Point, k: number, weapon: WeaponKind, left: number, empty: boolean, style = '', turn = 0, evolved = false, own?: number): void {
  const spec = reticleBox(weapon, evolved);
  const color = empty ? 0xff6b6b : own ?? spec.color;
  const [hw, hh, tick] = [spec.hw * k, spec.hh * k, 9 * k];
  // 先畫深色粗線再畫亮色細線，在任何背景上都看得清楚
  for (const [width, c, alpha] of [[8 * k, INK, 0.75], [4 * k, color, 1]] as const) {
    g.lineStyle(width, c, alpha);
    g.strokeRoundedRect(x - hw, y - hh, hw * 2, hh * 2, hh);
    if (style === 'reticle-spark') continue;
    g.lineBetween(x, y - hh - tick, x, y - hh + tick);
    g.lineBetween(x, y + hh - tick, x, y + hh + tick);
    g.lineBetween(x - hw - tick, y, x - hw + tick, y);
    g.lineBetween(x + hw - tick, y, x + hw + tick, y);
  }
  if (!trimReticle(g, style, { x, y }, k, hw, hh, color, turn) && weapon !== 'gatling' && weapon !== 'shotgun') {
    g.fillStyle(color, 1);
    g.fillCircle(x, y, 3 * k);
  }
  if (weapon === 'pistol') return;
  const [bw, bh, by] = [92 * k, 13 * k, y + hh + 18 * k];
  g.fillStyle(INK, 0.9);
  g.fillRoundedRect(x - bw / 2, by, bw, bh, bh / 2);
  const inner = Math.max(0, (bw - 6 * k) * left);
  if (inner <= bh) return;
  g.fillStyle(left < 0.25 ? 0xff5a3c : spec.color, 1);
  g.fillRoundedRect(x - bw / 2 + 3 * k, by + 3 * k, inner, bh - 6 * k, (bh - 6 * k) / 2);
}

/** 導彈的爆炸範圍。left：自動發射前的剩餘比例，畫成外圈倒數 */
export function drawBlastZone(g: Graphics, { x, y }: Point, radius: number, k: number, left: number, turn: number, own = 0xff7a5c): void {
  g.fillStyle(0xff5a3c, 0.16).fillCircle(x, y, radius);
  g.lineStyle(9 * k, INK, 0.7).strokeCircle(x, y, radius);
  g.lineStyle(5 * k, own, 1).strokeCircle(x, y, radius);
  if (left > 0) {
    g.lineStyle(9 * k, 0xffe14a, 1).beginPath();
    g.arc(x, y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
    g.strokePath();
  }
  g.lineStyle(5 * k, 0xfff8e0, 1);
  for (let i = 0; i < 4; i++) {
    const a = turn + (i * Math.PI) / 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    g.lineBetween(x + c * radius * 0.72, y + s * radius * 0.72, x + c * radius * 0.9, y + s * radius * 0.9);
  }
  g.lineBetween(x - 14 * k, y, x + 14 * k, y);
  g.lineBetween(x, y - 14 * k, x, y + 14 * k);
}

/** 雙人：準星右上角一到兩個點，標出是 1P 還是 2P */
export function drawOwner(g: Graphics, { x, y }: Point, k: number, color: number, index: number): void {
  for (let i = 0; i <= index; i++) {
    g.fillStyle(INK, 0.85).fillCircle(x + i * 14 * k, y, 7.5 * k);
    g.fillStyle(color, 1).fillCircle(x + i * 14 * k, y, 5 * k);
  }
}

/** 砲台中央的火箭環 */
export function drawGauge(g: Graphics, { x, y }: Point, scale: number, filled: number, pulse: number): void {
  const full = filled >= 1;
  g.lineStyle(7 * scale, 0x4a3f63, 1).strokeCircle(x, y, 44 * scale);
  if (filled <= 0) return;
  g.lineStyle((full ? 8 + pulse * 3 : 7) * scale, full ? 0xffe14a : 0x3fe0ff, 1).beginPath();
  g.arc(x, y, 44 * scale, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, filled));
  g.strokePath();
}

export function drawBolt(g: Graphics, from: Point, to: Point, k: number, alpha: number): void {
  const steps = Math.max(3, Math.round(Math.hypot(to.x - from.x, to.y - from.y) / (38 * k)));
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const wild = i === 0 || i === steps ? 0 : 15 * k;
    return {
      x: from.x + ((to.x - from.x) * i) / steps + (Math.random() - 0.5) * 2 * wild,
      y: from.y + ((to.y - from.y) * i) / steps + (Math.random() - 0.5) * 2 * wild,
    };
  });
  for (const [width, color] of [[13, 0x7a3cff], [6, 0xd9c2ff], [2.5, 0xffffff]] as const) {
    g.lineStyle(width * k, color, alpha * (width > 10 ? 0.55 : 1)).beginPath();
    g.moveTo(points[0]!.x, points[0]!.y);
    for (const p of points.slice(1)) g.lineTo(p.x, p.y);
    g.strokePath();
  }
}

/** 算命仙頭上的血條 */
export function drawBar(g: Graphics, { x, y }: Point, width: number, left: number): void {
  const h = width * 0.13;
  g.fillStyle(INK, 1).fillRoundedRect(x - width / 2, y - h / 2, width, h, h / 2);
  const inner = (width - h * 0.5) * Math.max(0, left);
  if (inner > h * 0.5) g.fillStyle(left < 0.35 ? 0xff5a3c : 0xc79bff, 1).fillRoundedRect(x - width / 2 + h * 0.25, y - h * 0.25, inner, h * 0.5, h * 0.25);
}

/** 準星的預覽圖 */
export function reticlePreview(style: string): HTMLCanvasElement {
  return canvas(200, 200, (g) => {
    const css = (color: number, alpha: number) => `rgba(${color >> 16},${(color >> 8) & 255},${color & 255},${alpha})`;
    const round = (x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
    g.lineCap = 'round';
    drawReticle({
      lineStyle: (width, color, alpha) => { g.lineWidth = width; g.strokeStyle = css(color, alpha); },
      fillStyle: (color, alpha) => { g.fillStyle = css(color, alpha); },
      strokeRoundedRect: (...at) => { round(...at); g.stroke(); },
      fillRoundedRect: (...at) => { round(...at); g.fill(); },
      lineBetween: (x1, y1, x2, y2) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); },
      fillCircle: (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); },
    }, { x: 100, y: 100 }, 2.4, 'pistol', 0, false, style);
  });
}
