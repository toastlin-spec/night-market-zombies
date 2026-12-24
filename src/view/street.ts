import { CAMERA_HEIGHT } from '../core/geometry';
import { createRng } from '../core/rng';
import type { Layout } from './layout';
import { INK } from './characters';

/** 夜市街道背景（向量圖）。座標與準星平面相同，原點是消失點。透視和攤位的畫法與漁港共用。 */

export interface Palette {
  /** 遠處染上的顏色 */
  fog: string;
  stalls: string[];
  signs: string[];
}
const NIGHT_MARKET: Palette = {
  fog: '#c2457e',
  stalls: ['#ff4d6d', '#ffb52e', '#27c4c0', '#a45cff'],
  signs: ['鹽酥雞', '珍珠奶茶', '烤魷魚', '射氣球', '蚵仔煎', '雞蛋糕', '臭豆腐', '撈金魚', '地瓜球', '木瓜牛奶'],
};

export type P = [number, number];
/** t 是縮放比例（1 / 深度） */
export const at = (x: number, t: number, y = 0): P => [x * t, (CAMERA_HEIGHT - y) * t];
const pts = (a: P[]) => a.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ');
export const poly = (a: P[], fill: string, extra = '') => `<polygon points="${pts(a)}" fill="${fill}" ${extra}/>`;
export const f1 = (n: number) => n.toFixed(1);

export function mix(a: string, b: string, k: number): string {
  const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const [x, y] = [rgb(a), rgb(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i]! - v) * k).toString(16).padStart(2, '0')).join('');
}
const fog = (p: Palette, c: string, t: number) => mix(c, p.fog, Math.max(0, Math.min(0.72, (0.42 - t) * 1.9)));

function sky(rng: () => number): string {
  let o = `<rect x="-2400" y="-1600" width="4800" height="1760" fill="url(#sky)"/>`;
  for (let i = 0; i < 150; i++) {
    o += `<circle cx="${f1((rng() * 2 - 1) * 1300)}" cy="${f1(-115 - rng() * 620)}" r="${f1(0.6 + rng() * 1.5)}" fill="#fff" opacity="${f1(0.3 + rng() * 0.6)}"/>`;
  }
  o += `<g transform="translate(196 -158)"><circle r="78" fill="url(#moon)"/><circle r="42" fill="#ffeeb8"/><circle cx="-13" cy="-11" r="8" fill="#f0d48e"/><circle cx="13" cy="12" r="11" fill="#f0d48e"/></g>`;
  o += `<path d="M-9 4L-7-92 0-152 7-92 9 4Z" fill="#5a2470"/>`;
  for (let i = 0; i < 88; i++) {
    const [w, h, x] = [30 + rng() * 50, 26 + rng() * 78, -1300 + i * 29.5];
    if (Math.abs(x + w / 2) < 22) continue;
    o += `<rect x="${f1(x)}" y="${f1(4 - h)}" width="${f1(w)}" height="${f1(h)}" fill="${mix('#3a1a5c', '#d2457a', 0.22 + rng() * 0.2)}"/>`;
    for (let k = 0; k < 5; k++) {
      o += `<rect x="${f1(x + 4 + rng() * (w - 10))}" y="${f1(8 - h + rng() * (h - 16))}" width="4" height="5" fill="#ffd77a" opacity=".8"/>`;
    }
  }
  return o;
}

function ground(rng: () => number): string {
  const near = 4;
  const strip = (x: number, fill: string) => poly([at(-x, 0.05), at(x, 0.05), at(x, near), at(-x, near)], fill);
  let o = `<rect x="-2400" y="0" width="4800" height="2400" fill="#4a2058"/>` + strip(760, 'url(#walk)') + strip(540, 'url(#road)');
  for (const s of [-1, 1]) {
    o += poly([at(s * 540, 0.05), at(s * 560, 0.05), at(s * 560, near), at(s * 540, near)], '#a67ba3');
  }
  for (let a = 0.09; a < near; a *= 1.36) {
    o += poly([at(-8, a), at(8, a), at(8, a * 1.17), at(-8, a * 1.17)], '#ffcf5a', 'opacity=".55"');
  }
  for (let i = 0; i < 16; i++) {
    const [x, y] = at((rng() * 2 - 1) * 440, 0.35 + rng() * 1.2);
    o += `<path d="M${f1(x)} ${f1(y)}l${f1(20 + rng() * 30)} 7 ${f1(10 + rng() * 16)}-9 ${f1(12 + rng() * 24)} 10" stroke="${INK}" stroke-width="2.5" fill="none" opacity=".35"/>`;
  }
  return o;
}

export function stall(p: Palette, t: number, side: number, row: number): string {
  const end = t * 1.36;
  const color = p.stalls[(row * 2 + (side > 0 ? 1 : 0)) % 4]!;
  const wall = 730 * side;
  const step = (n: number, k: number) => t + ((end - t) * k) / n;
  const face = (y0: number, y1: number, fill: string) => poly([at(wall, t, y0), at(wall, end, y0), at(wall, end, y1), at(wall, t, y1)], fill);
  let o =
    poly([at(wall, t), at(wall + side * 430, t), at(wall + side * 430, t, 360), at(wall, t, 360)], fog(p, mix(INK, color, 0.18), t)) +
    face(0, 360, fog(p, '#ffac55', t)) +
    face(150, 330, fog(p, '#ffd58a', t)) +
    poly([at(700 * side, t), at(700 * side, end), at(700 * side, end, 120), at(700 * side, t, 120)], fog(p, mix(color, INK, 0.45), t));
  for (let k = 0; k < 5; k++) {
    const u = step(5, k + 0.5);
    const [x, y] = at(708 * side, u, 140);
    o += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(15 * u)}" fill="${fog(p, p.stalls[(k + row) % 4]!, t)}"/>`;
  }
  for (let k = 0; k < 6; k++) {
    const [a, b] = [step(6, k), step(6, k + 1)];
    const fill = fog(p, k % 2 ? '#fff4e0' : color, t);
    const [back, front] = [740 * side, 630 * side];
    o += poly([at(back, a, 390), at(back, b, 390), at(front, b, 280), at(front, a, 280)], fill);
    const [x, y] = at(front, (a + b) / 2, 280);
    const rx = Math.abs(at(front, b)[0] - at(front, a)[0]) / 2;
    o += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(rx)}" ry="${f1(rx * 0.75)}" fill="${fill}"/>`;
  }
  return o;
}

export function lanterns(t: number, height: number, [odd, even] = ['#ff3b4e', '#ff7a2e']): string {
  const [x0, y0] = at(-620, t, height);
  const sag = 140 * t;
  let o = `<path d="M${f1(x0)} ${f1(y0)}Q0 ${f1(y0 + sag * 2)} ${f1(-x0)} ${f1(y0)}" stroke="${INK}" stroke-width="${f1(3 * t + 1)}" fill="none"/>`;
  const r = 30 * t;
  for (let k = 1; k < 10; k++) {
    const u = k / 10;
    const [x, y] = [x0 * (1 - 2 * u), y0 + 4 * sag * u * (1 - u) + r];
    o +=
      `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r * 2.4)}" fill="url(#glow)" opacity=".35"/>` +
      `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(r)}" ry="${f1(r * 0.86)}" fill="${k % 2 ? odd : even}"/>` +
      [-0.95, 0.75].map((d) => `<rect x="${f1(x - r * 0.4)}" y="${f1(y + r * d)}" width="${f1(r * 0.8)}" height="${f1(r * 0.22)}" fill="#ffd76a"/>`).join('');
  }
  return o;
}

export function sign(p: Palette, t: number, side: number, n: number): string {
  const u = t * 1.24;
  const name = p.signs[n % p.signs.length]!;
  const [x, y] = at(610 * side, t * 1.08, 560);
  const [w, h] = [74 * u, (name.length * 62 + 22) * u];
  const chars = [...name].map(
    (c, k) => `<text x="${f1(w / 2)}" y="${f1((k + 1) * 62 * u)}" font-size="${f1(56 * u)}" stroke-width="${f1(7 * u)}">${c}</text>`,
  );
  return (
    `<g transform="translate(${f1(x - w / 2)} ${f1(y)})"><rect x="${f1(-6 * u)}" y="${f1(-6 * u)}" width="${f1(w + 12 * u)}" height="${f1(h + 12 * u)}" rx="${f1(10 * u)}" fill="${INK}"/>` +
    `<rect width="${f1(w)}" height="${f1(h)}" rx="${f1(7 * u)}" fill="${fog(p, p.stalls[(n + 1) % 4]!, t)}"/><g class="sign">${chars.join('')}</g></g>`
  );
}

/** 攤位的遠近，由遠到近 */
export const DEPTHS: number[] = [];
for (let t = 0.13; t < 1.7; t *= 1.42) DEPTHS.push(t);

export const GLOW =
  `<radialGradient id="glow"><stop offset="0" stop-color="#fff6c0"/><stop offset=".35" stop-color="#ffd23f" stop-opacity=".9"/><stop offset="1" stop-color="#ff8a00" stop-opacity="0"/></radialGradient>` +
  `<radialGradient id="moon"><stop offset=".5" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>`;

export function drawStreet(): string {
  const rng = createRng(77);
  let o =
    `<defs><linearGradient id="sky" gradientUnits="userSpaceOnUse" x1="0" y1="-560" x2="0" y2="150"><stop offset="0" stop-color="#0c0730"/><stop offset=".45" stop-color="#1b0f49"/><stop offset=".72" stop-color="#4a1a6b"/><stop offset="1" stop-color="#d2457a"/></linearGradient>` +
    `<linearGradient id="road" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8e4076"/><stop offset=".06" stop-color="#5a3b6e"/><stop offset=".3" stop-color="#2b1942"/><stop offset="1" stop-color="#160a2c"/></linearGradient>` +
    `<linearGradient id="walk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a65082"/><stop offset=".3" stop-color="#43275a"/><stop offset="1" stop-color="#1d0f33"/></linearGradient>` +
    `${GLOW}</defs>` +
    sky(rng) + ground(rng);
  DEPTHS.forEach((t, row) => { for (const side of [-1, 1]) o += stall(NIGHT_MARKET, t, side, row); });
  o += lanterns(0.2, 470) + lanterns(0.34, 520) + lanterns(0.56, 520);
  let n = 0;
  for (const t of DEPTHS.slice(1, 6)) for (const side of [-1, 1]) o += sign(NIGHT_MARKET, t, side, n++);
  return o;
}

/** 視窗大小改變時只需換 viewBox，不必重畫。 */
export const streetViewBox = (l: Layout) =>
  [-l.cx / l.k, -l.cy / l.k, l.width / l.k, l.height / l.k].map((n) => n.toFixed(2)).join(' ');
