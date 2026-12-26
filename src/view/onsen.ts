import { SPA, SPRINGS } from '../config/onsen';
import { createRng } from '../core/rng';
import { INK } from './characters';
import { board, dot, fade, flat, glow, heaven, line, pt, ridge, ring, slab, stars } from './parts';
import { f1, GLOW, mix, poly } from './street';

/** 溫泉鄉的背景（向量圖）：紅拱橋、溫泉旅館、冒煙的池子。橋、門口和噴水口的位置和規則共用 SPA、SPRINGS。 */
const { bridge, inn } = SPA;
const mist = (c: string, dist: number) => mix(c, '#4f6f9a', Math.max(0, Math.min(0.62, (dist - 1.9) * 0.24)));

/** 楓樹：一團一團的紅葉 */
function maple(x: number, y: number, dist: number, r: number, seed: number): string {
  const s = 1 / dist;
  let o = line(pt(x, dist, y), pt(x + 12, dist, y + r * 1.5), INK, r * 0.36 * s) + line(pt(x, dist, y), pt(x + 12, dist, y + r * 1.5), mist('#6a4038', dist), r * 0.24 * s);
  const leaf = ['#d9483f', '#f07a3a', '#b8323f', '#ffa24a'];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + seed;
    const [u, v] = pt(x + 12 + Math.cos(a) * r * (0.35 + (i % 3) * 0.3), dist, y + r * 2 + Math.sin(a) * r * 0.62);
    o += `<circle cx="${f1(u)}" cy="${f1(v)}" r="${f1(r * 0.56 * s)}" fill="${mist(leaf[i % 4]!, dist)}" stroke="${mist(INK, dist)}" stroke-width="${f1(5 * s)}"/>`;
  }
  for (let i = 0; i < 9; i++) { const a = i * 2.4 + seed; o += dot(pt(x + 20 + Math.cos(a) * r * (0.3 + (i % 3) * 0.3), dist, y + r * 2.1 + Math.sin(a) * r * 0.6), r * 0.3 * s, mist(leaf[(i + 1) % 4]!, dist), 'opacity=".9"'); }
  return o;
}

/** 旅館：兩三層木樓，暖黃格子窗，一樓掛暖簾 */
function ryokan(x: number, w: number, dist: number, floors: number, name = '', noren = '#3f5fb0'): string {
  const s = 1 / dist;
  const c = (color: string) => mist(color, dist);
  const [x0, x1] = [x - w / 2, x + w / 2];
  let o = slab(x0, x1, 0, floors * 300, dist, c('#7a4a3c'), `stroke="${c(INK)}" stroke-width="${f1(6 * s)}"`);
  for (let n = 0; n < floors; n++) {
    const y = n * 300;
    const count = Math.max(2, Math.round(w / 170));
    for (let i = 0; i < count; i++) {
      const [a, b] = [x0 + (w * i) / count + 18, x0 + (w * (i + 1)) / count - 18];
      if (n === 0 && i === Math.floor(count / 2)) {
        o += slab(a, b, 0, 236, dist, c('#ffe2a0')) + slab(a - 6, b + 6, 150, 246, dist, c(noren), `stroke="${c(INK)}" stroke-width="${f1(4 * s)}"`);
        for (let k = 1; k < 3; k++) o += line(pt(a + ((b - a) * k) / 3, dist, 150), pt(a + ((b - a) * k) / 3, dist, 216), c(INK), 4 * s);
        const [u, v] = pt((a + b) / 2, dist, 206);
        o += `<g fill="none" stroke="#fff" stroke-width="${f1(7 * s)}" stroke-linecap="round"><path d="M${f1(u - 26 * s)} ${f1(v + 14 * s)}a${f1(26 * s)} ${f1(15 * s)} 0 0 0 ${f1(52 * s)} 0"/>${[-12, 0, 12].map((dx) => `<path d="M${f1(u + dx * s)} ${f1(v + 10 * s)}q${f1(-6 * s)} ${f1(-8 * s)} 0 ${f1(-15 * s)}t0 ${f1(-15 * s)}"/>`).join('')}</g>`;
        continue;
      }
      o += slab(a, b, y + 70, y + 226, dist, c((i * 3 + n * 5) % 4 ? '#ffd07a' : '#ffe9b0'), `stroke="${c('#4a2a2c')}" stroke-width="${f1(8 * s)}"`);
      for (let k = 1; k < 3; k++) o += line(pt(a + ((b - a) * k) / 3, dist, y + 70), pt(a + ((b - a) * k) / 3, dist, y + 226), c('#4a2a2c'), 5 * s);
      o += line(pt(a, dist, y + 148), pt(b, dist, y + 148), c('#4a2a2c'), 5 * s);
    }
    const [e, up] = [52, y + 300];
    o += poly([pt(x0 - e, dist, up - 34), pt(x0 - e - 24, dist, up - 4), pt(x0 + 16, dist, up + 44), pt(x1 - 16, dist, up + 44), pt(x1 + e + 24, dist, up - 4), pt(x1 + e, dist, up - 34)], c('#33405f'), `stroke="${c(INK)}" stroke-width="${f1(5 * s)}" stroke-linejoin="round"`);
    for (let i = 0; i <= count; i++) { const p = pt(x0 + (w * i) / count, dist, up - 66); o += glow(p, 52 * s, 0.4) + `<ellipse cx="${f1(p[0])}" cy="${f1(p[1])}" rx="${f1(19 * s)}" ry="${f1(24 * s)}" fill="#ffefc0" stroke="${c(INK)}" stroke-width="${f1(4 * s)}"/>`; }
  }
  return o + (name ? board(name, x, 330, dist - 0.02, 66, '#8a3a34') : '');
}

/** 池子：一圈石頭，水面冒著亮光 */
function pool(x: number, dist: number, r: number, seed: number): string {
  let o = ring(x, dist, r + 20, '#2a3350') + ring(x, dist, r, '#3fb4c4') + ring(x - 6, dist + 0.02, r * 0.76, '#7fe0dc', 'opacity=".75"') + ring(x + 10, dist - 0.01, r * 0.36, '#d9fff6', 'opacity=".7"');
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2;
    const [u, v] = pt(x + Math.cos(a) * (r + 12), dist + (Math.sin(a) * (r + 12)) / 700, 8);
    const w = (26 + ((i * 37 + seed) % 16)) / dist;
    o += `<ellipse cx="${f1(u)}" cy="${f1(v)}" rx="${f1(w)}" ry="${f1(w * 0.64)}" fill="${['#8a8fa8', '#6f7590', '#a3a6ba'][(i + seed) % 3]}" stroke="${INK}" stroke-width="${f1(5 / dist)}"/><ellipse cx="${f1(u + w * 0.2)}" cy="${f1(v - w * 0.24)}" rx="${f1(w * 0.4)}" ry="${f1(w * 0.16)}" fill="#fff" opacity=".35"/>`;
  }
  return o;
}

/** 石燈籠 */
const stone = (x: number, dist: number): string => {
  const e = `stroke="${INK}" stroke-width="${f1(6 / dist)}" stroke-linejoin="round"`;
  return slab(x - 34, x + 34, 0, 22, dist, '#7c829c', e) + slab(x - 14, x + 14, 22, 116, dist, '#969bb2', e) + slab(x - 36, x + 36, 116, 132, dist, '#7c829c', e) + slab(x - 25, x + 25, 132, 180, dist, '#ffe08a', e) + poly([pt(x - 54, dist, 180), pt(x - 20, dist, 216), pt(x + 20, dist, 216), pt(x + 54, dist, 180)], '#7c829c', e) + dot(pt(x, dist, 224), 9 / dist, '#969bb2', e) + glow(pt(x, dist, 156), 110 / dist, 0.5);
};

/** 紅色拱橋：橋面、兩側的欄杆 */
function arch(): string {
  const n = 14;
  const way = (k: number): [y: number, dist: number] => (k <= 0.5 ? [bridge.top.y * Math.sin(k * Math.PI), bridge.near + (bridge.top.dist - bridge.near) * k * 2] : [bridge.top.y * Math.sin(k * Math.PI), bridge.top.dist + (bridge.far - bridge.top.dist) * (k - 0.5) * 2]);
  let o = '';
  for (let i = n - 1; i >= 0; i--) {
    const [[ya, da], [yb, db]] = [way(i / n), way((i + 1) / n)];
    const w = bridge.half + 20;
    // 過了橋頂就看不到橋面
    if (i < n / 2) o += poly([pt(-w, da, ya), pt(w, da, ya), pt(w, db, yb), pt(-w, db, yb)], mist(i % 2 ? '#b8714a' : '#a3603e', da), `stroke="${mist('#5a3030', da)}" stroke-width="1.6"`);
  }
  for (const s of [-1, 1]) {
    const x = (bridge.half + 26) * s;
    const rail = (h: number) => `M${Array.from({ length: n / 2 + 1 }, (_, i) => { const [y, d] = way(i / n); return pt(x, d, y + h).map(f1).join(' '); }).join('L')}`;
    o += `<path d="${rail(-14)}" stroke="${INK}" stroke-width="13" fill="none"/><path d="${rail(-14)}" stroke="#a02c34" stroke-width="8" fill="none"/>`;
    for (let i = n / 2; i >= 0; i--) { const [y, d] = way(i / n); o += line(pt(x, d, y - 14), pt(x, d, y + 122), INK, 30 / d) + line(pt(x, d, y - 14), pt(x, d, y + 122), '#e0484a', 20 / d) + dot(pt(x, d, y + 130), 17 / d, i % 2 ? '#e0484a' : '#ffd23f', `stroke="${INK}" stroke-width="2"`); }
    for (const h of [50, 100]) o += `<path d="${rail(h)}" stroke="${INK}" stroke-width="9.5" fill="none"/><path d="${rail(h)}" stroke="#e0484a" stroke-width="5.5" fill="none"/>`;
  }
  return o;
}

function garden(rng: () => number): string {
  let o = `<rect x="-2600" y="${f1(pt(0, 3.9)[1])}" width="5200" height="2400" fill="url(#deck)"/>`;
  // 橋下的溪
  o += flat(-3200, 3200, 2.72, 3.7, '#2f7f9a') + flat(-3200, 3200, 2.8, 3.1, '#58b4c0', 'opacity=".5"');
  for (let i = 0; i < 40; i++) { const p = pt((rng() * 2 - 1) * 1900, 2.78 + rng() * 0.85); o += line(p, [p[0] + 14 + rng() * 26, p[1]], '#c9fff4', 2, 'opacity=".55" stroke-linecap="round"'); }
  o += flat(-3200, 3200, 2.62, 2.74, '#6f7590');
  // 木棧板
  for (let d = 2.62, n = 0; d > 0.35; d *= 0.9, n++) {
    o += line(pt(-1700, d), pt(1700, d), '#2a1c30', 4.5 / d, 'opacity=".55"');
    for (let x = -1600 + (n % 2) * 160; x < 1700; x += 320) o += line(pt(x, d), pt(x, d * 0.9), '#2a1c30', 4 / d, 'opacity=".5"');
  }
  for (let i = 0; i < 24; i++) { const d = 0.9 + rng() * 1.5; const [u, v] = pt((rng() * 2 - 1) * 700, d); o += `<ellipse cx="${f1(u)}" cy="${f1(v)}" rx="${f1((50 + rng() * 80) / d)}" ry="${f1((9 + rng() * 12) / d)}" fill="#9adcf0" opacity=".1"/>`; }
  for (let i = 0; i < 30; i++) { const [u, v] = pt((rng() * 2 - 1) * 800, 0.9 + rng() * 1.6); o += `<path d="M${f1(u)} ${f1(v)}l4-7 4 5 6-3-2 7 5 4-8 1-3 6-3-6-7-1Z" fill="${['#e0503f', '#f58a3a', '#c23a44'][i % 3]}" opacity=".9"/>`; }
  return o;
}

export function drawOnsen(): string {
  const rng = createRng(617);
  let o = `<defs>${heaven('sky', [[0, '#081030'], [0.5, '#182a5e'], [0.85, '#40599a'], [1, '#8a86b8']])}${fade('deck', [[0, '#8f6a5c'], [0.12, '#7a5348'], [0.4, '#4b3140'], [1, '#1d1428']])}${GLOW}</defs>`;
  o += `<rect x="-2400" y="-1600" width="4800" height="1900" fill="url(#sky)"/>` + stars(rng, 130, -150);
  o += `<g transform="translate(250 -178)"><circle r="92" fill="url(#moon)"/><circle r="46" fill="#fff4d2"/><circle cx="-13" cy="-12" r="8" fill="#ecdcae"/><circle cx="14" cy="13" r="12" fill="#ecdcae"/></g>`;
  o += ridge(20, 190, '#2c3f7a', 3.4) + ridge(70, 150, '#22305f', 0.4);
  for (let i = 0; i < 26; i++) o += maple(-2300 + i * 184, 120 + ((i * 53) % 130), 4.4, 92 + ((i * 17) % 40), i);
  o += garden(rng);
  for (const s of [-1, 1]) {
    for (const [i, [x, w, floors]] of ([[560, 520, 2], [1180, 600, 3], [1850, 560, 2]] as const).entries()) o += ryokan(x * s, w, 3.95, floors, '', i % 2 ? '#8a3a6a' : '#3f5fb0');
    o += maple(420 * s, 0, 3.8, 88, s);
  }
  o += arch();
  // 前排：旅館門口，殭屍從旁邊走出來
  for (const s of [-1, 1]) {
    o += maple(690 * s, 0, 2.62, 118, s * 3 + 1) + ryokan((inn.x + 330) * s, 620, inn.dist + 0.12, 2, s > 0 ? '美人湯' : '泡腳處', s > 0 ? '#b0393f' : '#3f5fb0');
    o += stone(560 * s, 2.55) + stone(640 * s, 1.72);
  }
  for (const [i, { vent, x, dist }] of SPRINGS.spots.entries()) {
    // 開關底下的水管通到池子
    o += line(pt(x, dist, 26), pt(vent.x, vent.dist, 20), INK, 34 / dist, 'stroke-linecap="round"') + line(pt(x, dist, 26), pt(vent.x, vent.dist, 20), '#8b93ad', 22 / dist, 'stroke-linecap="round"') + pool(vent.x, vent.dist, 118, i * 7);
  }
  return o;
}
