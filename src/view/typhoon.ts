import { createRng } from '../core/rng';
import { INK } from './characters';
import { board, dot, fade, flat, glow, heaven, line, pt, side, slab } from './parts';
import { DEPTHS, f1, GLOW, mix, poly, sign, type Palette } from './street';

/** 颱風夜的背景（向量圖）：拉下鐵門的街、騎樓、沙包、積水、歪掉的招牌和電線杆。走法和夜市大街相同。 */
const STORMY: Palette = { fog: '#2f5a6e', stalls: ['#3f8f8a', '#c9803a', '#8a5aa8', '#c04a5e'], signs: ['機車行', '便當', '五金行', '理髮廳', '藥局', '麵店', '洗衣店', '當鋪'] };
const haze = (c: string, dist: number) => mix(c, '#3a6478', Math.max(0, Math.min(0.72, (dist - 1.4) * 0.21)));
const WALL = 700;

/** 旋轉的烏雲 */
function clouds(rng: () => number): string {
  let o = '';
  for (let i = 0; i < 34; i++) {
    const [x, y] = [(rng() * 2 - 1) * 1300, -90 - rng() * 520];
    const [w, h] = [170 + rng() * 260, 34 + rng() * 46];
    o += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(w)}" ry="${f1(h)}" fill="${['#1c3247', '#24425a', '#2f546c', '#17283c'][i % 4]}" opacity=".62" transform="rotate(${f1(-8 + rng() * 10)} ${f1(x)} ${f1(y)})"/>`;
  }
  // 遠方的颱風眼
  for (let i = 5; i > 0; i--) o += `<ellipse cx="0" cy="-168" rx="${i * 74}" ry="${i * 25}" fill="none" stroke="${mix('#7fb4c4', '#24425a', i / 6)}" stroke-width="${f1(17 - i * 1.6)}" stroke-dasharray="${i * 90} ${i * 34}" opacity=".5" transform="rotate(-6 0 -168)"/>`;
  return o + `<ellipse cx="0" cy="-168" rx="42" ry="14" fill="#d9f4ff" opacity=".5"/>`;
}

/** 透天厝：一樓鐵捲門、上面鐵窗貼著米字膠帶，屋頂有水塔 */
function building(t: number, s: number, n: number): string {
  const [near, far] = [1 / (t * 1.4), 1 / t];
  const c = (color: string) => haze(color, far);
  const paint = ['#8a6f72', '#6f7f8a', '#8c7d62', '#6a6f92'][n % 4]!;
  const top = 900 + ((n * 137) % 3) * 150;
  const x = WALL * s;
  const at = (k: number) => near + (far - near) * k;
  let o = side(x, near, far, 0, top, c(paint)) + slab(Math.min(x, x + 900 * s), Math.max(x, x + 900 * s), 0, top, near, c(mix(paint, INK, 0.45)));
  // 鐵捲門：一條一條的橫紋，門口有布條
  o += side(x - 4 * s, at(0.08), at(0.92), 0, 330, c(n % 2 ? '#7f97a6' : '#a68f7c'));
  for (let y = 24; y < 330; y += 27) o += line(pt(x - 4 * s, at(0.08), y), pt(x - 4 * s, at(0.92), y), c('#3b4c5a'), 5 * t, 'opacity=".7"');
  o += side(x - 4 * s, at(0.08), at(0.92), 318, 356, c('#4b5c6c'));
  // 騎樓的遮雨棚，邊緣被吹得翻起來
  for (let k = 0; k < 6; k++) {
    const [a, b] = [at(k / 6), at((k + 1) / 6)];
    const [ya, yb] = [372 + (k % 2 ? 44 : -8), 372 + (k % 2 ? -8 : 44)];
    o += poly([pt(x, a, 470), pt(x, b, 470), pt(x - 130 * s, b, yb), pt(x - 130 * s, a, ya)], c(k % 2 ? '#e8e0cc' : STORMY.stalls[n % 4]!));
  }
  // 樓上的窗：有的還亮著
  for (let y = 540; y < top - 140; y += 210) for (const k of [0.1, 0.55]) {
    const lit = (n * 3 + y + k * 100) % 4 < 1.6;
    const [a, b] = [at(k), at(k + 0.35)];
    o += side(x - 2 * s, a, b, y, y + 130, c(lit ? '#ffd98a' : '#2c4354'), `stroke="${c(INK)}" stroke-width="${f1(7 * t)}"`);
    o += line(pt(x - 3 * s, a, y), pt(x - 3 * s, b, y + 130), c('#e9e2cc'), 6 * t, 'opacity=".75"') + line(pt(x - 3 * s, a, y + 130), pt(x - 3 * s, b, y), c('#e9e2cc'), 6 * t, 'opacity=".75"');
  }
  return o;
}

/** 門口堆的沙包 */
function sandbags(x: number, dist: number, rows: number): string {
  let o = '';
  for (let r = 0; r < rows; r++) for (let i = 0; i < rows + 1 - r; i++) {
    const [u, v] = pt(x + (i - (rows - r) / 2) * 92, dist, 24 + r * 42);
    o += `<ellipse cx="${f1(u)}" cy="${f1(v)}" rx="${f1(52 / dist)}" ry="${f1(26 / dist)}" fill="${haze(['#c9a878', '#b8966a', '#d6b88a'][(i + r) % 3]!, dist)}" stroke="${INK}" stroke-width="${f1(5 / dist)}"/>` + line([u + 30 / dist, v - 8 / dist], [u + 44 / dist, v + 4 / dist], INK, 4 / dist);
  }
  return o;
}

/** 歪掉的電線杆，電線垂下來晃 */
function pole(x: number, dist: number, lean: number): string {
  const s = 1 / dist;
  const c = (color: string) => haze(color, dist);
  const [foot, top] = [pt(x, dist), pt(x + lean, dist, 1080)];
  const arm = (y: number, w: number) => line(pt(x + (lean * y) / 1080 - w, dist, y - 12), pt(x + (lean * y) / 1080 + w, dist, y + 14), c('#3b3f52'), 20 * s);
  return line(foot, top, INK, 44 * s) + line(foot, top, c('#7c7f8c'), 32 * s) + arm(1000, 130) + arm(890, 110) + line(pt(x + lean * 0.62, dist, 660), pt(x + lean * 0.62 - Math.sign(x) * 150, dist, 690), c('#3b3f52'), 16 * s) +
    dot(pt(x + lean * 0.62 - Math.sign(x) * 156, dist, 676), 26 * s, '#fff2b8', `stroke="${INK}" stroke-width="${f1(5 * s)}"`) + glow(pt(x + lean * 0.62 - Math.sign(x) * 156, dist, 676), 150 * s, 0.6);
}

function road(rng: () => number): string {
  let o = `<rect x="-2600" y="0" width="5200" height="2400" fill="#1b2f3e"/>` + flat(-WALL, WALL, 0.25, 20, 'url(#wet)') + flat(-470, 470, 0.25, 20, 'url(#asphalt)');
  for (const s of [-1, 1]) o += flat(470 * s, 492 * s, 0.25, 20, '#d9c26a', 'opacity=".6"');
  for (let a = 0.1; a < 4; a *= 1.36) o += flat(-9, 9, 1 / (a * 1.17), 1 / a, '#e9f2f4', 'opacity=".45"');
  // 積水映著燈光和天色
  for (let i = 0; i < 24; i++) {
    const d = 0.86 + rng() * 2.6;
    const [u, v] = pt((rng() * 2 - 1) * 560, d);
    const [rx, ry] = [(70 + rng() * 130) / d, (15 + rng() * 20) / d];
    o += `<ellipse cx="${f1(u)}" cy="${f1(v)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="#5f93a6" opacity=".34"/><ellipse cx="${f1(u - rx * 0.15)}" cy="${f1(v - ry * 0.2)}" rx="${f1(rx * 0.62)}" ry="${f1(ry * 0.4)}" fill="${i % 3 ? '#a9d8e4' : '#ffd98a'}" opacity=".3"/>`;
  }
  // 吹落的樹葉和紙片
  for (let i = 0; i < 40; i++) { const [u, v] = pt((rng() * 2 - 1) * 640, 0.9 + rng() * 2.4); o += `<path d="M${f1(u)} ${f1(v)}q7-7 14 0q-7 6-14 0" fill="${['#6fae62', '#8fbf5a', '#e9e2cc'][i % 3]}" opacity=".8"/>`; }
  return o;
}

export function drawTyphoon(): string {
  const rng = createRng(521);
  let o = `<defs>${heaven('sky', [[0, '#0a1626'], [0.5, '#17304a'], [0.82, '#2f5a6e'], [1, '#6a97a0']])}${fade('asphalt', [[0, '#4a7284'], [0.08, '#355468'], [0.35, '#1d3142'], [1, '#101a2a']])}${fade('wet', [[0, '#5a8494'], [0.3, '#2a4557'], [1, '#13202f']])}${GLOW}</defs>`;
  o += `<rect x="-2400" y="-1600" width="4800" height="1800" fill="url(#sky)"/>` + clouds(rng);
  // 遠方的樓
  for (let i = 0; i < 60; i++) { const [w, h, x] = [34 + rng() * 46, 24 + rng() * 74, -1300 + i * 44]; o += `<rect x="${f1(x)}" y="${f1(6 - h)}" width="${f1(w)}" height="${f1(h)}" fill="${mix('#24425a', '#3f6e80', rng() * 0.7)}"/>${rng() < 0.4 ? `<rect x="${f1(x + w * 0.3)}" y="${f1(14 - h)}" width="5" height="6" fill="#ffd98a"/>` : ''}`; }
  o += road(rng);
  // 街底的樓，窗戶亮著
  for (const [x, w, h] of [[-420, 520, 760], [60, 420, 980], [480, 460, 700]] as const) { o += slab(x - w / 2, x + w / 2, 0, h, 6.6, mix('#33586c', '#24425a', Math.abs(x) / 700)); for (let y = 150; y < h - 90; y += 170) for (let k = 0; k < 3; k++) if ((x + y + k * 90) % 4 < 2) o += slab(x - w * 0.34 + k * w * 0.27, x - w * 0.2 + k * w * 0.27, y, y + 80, 6.58, '#ffd98a', 'opacity=".75"'); }
  DEPTHS.forEach((t, n) => { for (const s of [-1, 1]) o += building(t, s, n * 2 + (s > 0 ? 1 : 0)); });
  // 電線
  for (const s of [-1, 1]) for (const y of [1000, 890]) {
    let d = `M${pt(560 * s, 6, y).map(f1).join(' ')}`;
    for (const [a, b] of [[6, 3.3], [3.3, 1.75], [1.75, 0.9]] as const) { const mid = pt(590 * s, (a + b) / 2, y - 210); d += `Q${mid.map(f1).join(' ')} ${pt((b > 3 ? 560 : 580) * s, b, y).map(f1).join(' ')}`; }
    o += `<path d="${d}" stroke="${INK}" stroke-width="2.6" fill="none" opacity=".8"/>`;
  }
  for (const s of [-1, 1]) o += pole(560 * s, 3.3, 60) + sandbags(590 * s, 2.7, 2) + pole(575 * s, 1.75, 95) + sandbags(600 * s, 1.9, 3) + sandbags(610 * s, 1.3, 2);
  let n = 0;
  for (const t of [0.26, 0.4, 0.6, 0.86]) for (const s of [-1, 1]) { const tilt = [7, -5, 11, -8, 6, 9, -6, 12][n % 8]!; const [u, v] = pt(610 * s, 1 / (t * 1.08), 560); o += `<g transform="rotate(${tilt} ${f1(u)} ${f1(v)})">${sign(STORMY, t, s, n++)}</g>`; }
  return o + board('颱風假', -330, 640, 3.6, 86, '#c04a5e', -9);
}
