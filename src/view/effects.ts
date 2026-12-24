import { CONFIG, type WeaponKind } from '../config';

/** 用線條畫的東西：準星、導彈瞄準圈、火箭環、閃電。座標都是畫面像素。 */
type Graphics = Phaser.GameObjects.Graphics;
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

/** left：強力武器剩餘比例；empty：沒子彈 */
export function drawReticle(g: Graphics, { x, y }: Point, k: number, weapon: WeaponKind, left: number, empty: boolean): void {
  const spec = RETICLES[weapon];
  const color = empty ? 0xff6b6b : spec.color;
  const [hw, hh, tick] = [spec.hw * k, spec.hh * k, 9 * k];
  // 先畫深色粗線再畫亮色細線，在任何背景上都看得清楚
  for (const [width, c, alpha] of [[8 * k, INK, 0.75], [4 * k, color, 1]] as const) {
    g.lineStyle(width, c, alpha);
    g.strokeRoundedRect(x - hw, y - hh, hw * 2, hh * 2, hh);
    g.lineBetween(x, y - hh - tick, x, y - hh + tick);
    g.lineBetween(x, y + hh - tick, x, y + hh + tick);
    g.lineBetween(x - hw - tick, y, x - hw + tick, y);
    g.lineBetween(x + hw - tick, y, x + hw + tick, y);
  }
  if (weapon === 'pistol' || weapon === 'lightning' || weapon === 'ice' || weapon === 'firework') g.fillStyle(color, 1).fillCircle(x, y, 3 * k);
  if (weapon === 'pistol') return;
  const [bw, bh, by] = [92 * k, 13 * k, y + hh + 18 * k];
  g.fillStyle(INK, 0.9).fillRoundedRect(x - bw / 2, by, bw, bh, bh / 2);
  const inner = Math.max(0, (bw - 6 * k) * left);
  if (inner > bh) g.fillStyle(left < 0.25 ? 0xff5a3c : spec.color, 1).fillRoundedRect(x - bw / 2 + 3 * k, by + 3 * k, inner, bh - 6 * k, (bh - 6 * k) / 2);
}

/** 導彈的爆炸範圍。left：自動發射前的剩餘比例，畫成外圈倒數 */
export function drawBlastZone(g: Graphics, { x, y }: Point, radius: number, k: number, left: number, turn: number): void {
  g.fillStyle(0xff5a3c, 0.16).fillCircle(x, y, radius);
  g.lineStyle(9 * k, INK, 0.7).strokeCircle(x, y, radius);
  g.lineStyle(5 * k, 0xff7a5c, 1).strokeCircle(x, y, radius);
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
