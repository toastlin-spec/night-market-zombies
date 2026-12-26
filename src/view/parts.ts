import { INK } from './characters';
import { at, f1, poly, type P } from './street';

/** 新關卡背景共用的零件。座標與準星平面相同，位置用街道座標指定。 */

export const pt = (x: number, dist: number, y = 0): P => at(x, 1 / dist, y);
export const line = (a: P, b: P, color: string, width: number, extra = '') => `<path d="M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}" stroke="${color}" stroke-width="${f1(width)}" ${extra}/>`;
/** 面向鏡頭的長方形 */
export const slab = (x0: number, x1: number, y0: number, y1: number, dist: number, fill: string, extra = '') => poly([pt(x0, dist, y0), pt(x1, dist, y0), pt(x1, dist, y1), pt(x0, dist, y1)], fill, extra);
/** 沿著街道兩側的牆面：x 固定，從 near 到 far */
export const side = (x: number, near: number, far: number, y0: number, y1: number, fill: string, extra = '') => poly([pt(x, near, y0), pt(x, far, y0), pt(x, far, y1), pt(x, near, y1)], fill, extra);
/** 平放在地上的四邊形 */
export const flat = (x0: number, x1: number, near: number, far: number, fill: string, extra = '', y = 0) => poly([pt(x0, near, y), pt(x1, near, y), pt(x1, far, y), pt(x0, far, y)], fill, extra);
/** 畫在地上的圓；r 是橫向單位，深度 1 相當於 700 */
export const ring = (x: number, dist: number, r: number, fill: string, extra = '', y = 0) =>
  poly(Array.from({ length: 36 }, (_, i) => { const a = (i / 36) * Math.PI * 2; return pt(x + Math.cos(a) * r, dist + (Math.sin(a) * r) / 700, y); }), fill, extra);
/** 會跟著音樂亮的光暈 */
export const glow = ([x, y]: P, r: number, opacity = 0.4) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="url(#glow)" opacity="${opacity}"/>`;
export const dot = ([x, y]: P, r: number, fill: string, extra = '') => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${fill}" ${extra}/>`;
/** 招牌：橫的，字排成一列。class="sign" 的字會載入字型，外框跟著音樂亮 */
export function board(text: string, x: number, y: number, dist: number, size: number, fill: string, turn = 0): string {
  const s = 1 / dist;
  const [u, v] = pt(x, dist, y);
  const [w, h] = [(text.length * size * 1.08 + size * 0.5) * s, size * 1.5 * s];
  return (
    `<g transform="translate(${f1(u - w / 2)} ${f1(v)}) rotate(${turn})"><rect x="${f1(-5 * s)}" y="${f1(-5 * s)}" width="${f1(w + 10 * s)}" height="${f1(h + 10 * s)}" rx="${f1(9 * s)}" fill="${INK}"/><rect width="${f1(w)}" height="${f1(h)}" rx="${f1(6 * s)}" fill="${fill}"/>` +
    `<g class="sign">${[...text].map((c, i) => `<text x="${f1((size * 0.79 + i * size * 1.08) * s)}" y="${f1(size * 1.12 * s)}" font-size="${f1(size * s)}" stroke-width="${f1(size * 0.13 * s)}">${c}</text>`).join('')}</g></g>`
  );
}
/** 天空的漸層和星星 */
export function heaven(id: string, stops: [number, string][], bottom = 150): string {
  return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="-560" x2="0" y2="${bottom}">${stops.map(([at, c]) => `<stop offset="${at}" stop-color="${c}"/>`).join('')}</linearGradient>`;
}
export const fade = (id: string, stops: [number, string][]) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([at, c]) => `<stop offset="${at}" stop-color="${c}"/>`).join('')}</linearGradient>`;
export const stars = (rng: () => number, count: number, top: number) =>
  Array.from({ length: count }, () => dot([(rng() * 2 - 1) * 1300, top - rng() * 620], 0.6 + rng() * 1.4, '#fff', `opacity="${f1(0.3 + rng() * 0.6)}"`)).join('');
/** 連綿的山稜 */
export function ridge(base: number, height: number, color: string, seed: number, rough = 1): string {
  let d = `M-2400 260L-2400 ${base}`;
  for (let x = -2400; x <= 2400; x += 40) d += `L${x} ${f1(base - height * (0.55 + 0.3 * Math.sin(x / 230 + seed) + 0.15 * rough * Math.sin(x / 61 + seed * 3)) - Math.abs(x) * 0.03)}`;
  return `<path d="${d}L2400 260Z" fill="${color}"/>`;
}
