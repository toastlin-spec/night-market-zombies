import { CONFIG } from '../config';
import { RAIL } from '../config/railway';
import { createRng } from '../core/rng';
import { INK } from './characters';
import { board, dot, fade, flat, glow, heaven, line, pt, ridge, side, slab, stars } from './parts';
import { f1, GLOW, mix, poly } from './street';

/** 高山小站的背景（向量圖）：雲海、神木林、木棧橋和小車站。棧橋和樹的位置和規則共用 RAIL。 */
const { bridge, tree } = RAIL;
const dawn = (c: string, dist: number) => mix(c, '#8a6aa0', Math.max(0, Math.min(0.7, (dist - 1.8) * 0.24)));

/** 雲海：一團團疊起來，上緣被晨光染亮 */
function cloudSea(rng: () => number, y: number, color: string, count: number): string {
  let o = '';
  for (let i = 0; i < count; i++) {
    const [x, w] = [-1400 + (i / count) * 2800 + (rng() - 0.5) * 60, 80 + rng() * 110];
    o += `<ellipse cx="${f1(x)}" cy="${f1(y - rng() * 14)}" rx="${f1(w)}" ry="${f1(22 + rng() * 18)}" fill="${color}"/><ellipse cx="${f1(x + 8)}" cy="${f1(y - 12 - rng() * 12)}" rx="${f1(w * 0.62)}" ry="${f1(10 + rng() * 8)}" fill="#ffe6d2" opacity=".6"/>`;
  }
  return o;
}

/** 神木：粗樹幹、板根，樹冠一層層 */
function cedar(x: number, dist: number, r: number, h: number, seed: number): string {
  const s = 1 / dist;
  const c = (color: string) => dawn(color, dist);
  const edge = `stroke="${INK}" stroke-width="${f1(7 * s)}" stroke-linejoin="round"`;
  let o = poly([pt(x - r * 1.75, dist), pt(x - r * 1.05, dist, 130), pt(x - r * 0.82, dist, h), pt(x + r * 0.82, dist, h), pt(x + r * 1.05, dist, 130), pt(x + r * 1.75, dist)], c('#7a4f3c'), edge);
  o += poly([pt(x - r * 1.5, dist), pt(x - r * 0.95, dist, 130), pt(x - r * 0.75, dist, h), pt(x - r * 0.3, dist, h), pt(x - r * 0.42, dist, 120), pt(x - r * 0.7, dist)], c('#5a3830'));
  for (let i = 0; i < 6; i++) { const a = x + r * (-0.6 + i * 0.25); o += line(pt(a * 1.0 + r * 0.05, dist, 60 + ((i * 37 + seed) % 90)), pt(a, dist, h * (0.5 + ((i * 29 + seed) % 40) / 100)), c('#46292a'), 5 * s, 'opacity=".7"'); }
  // 青苔
  for (let i = 0; i < 4; i++) { const [u, v] = pt(x + r * (-0.7 + ((i * 47 + seed) % 100) / 70), dist, 90 + i * 130); o += `<ellipse cx="${f1(u)}" cy="${f1(v)}" rx="${f1(r * 0.3 * s)}" ry="${f1(34 * s)}" fill="${c('#6fa656')}" opacity=".8"/>`; }
  for (let k = 0; k < 4; k++) {
    const [y, w] = [h - 60 + k * 170, r * (4.1 - k * 0.72)];
    const [u, v] = pt(x, dist, y);
    let d = `M${f1(u - w * s)} ${f1(v)}`;
    for (let i = 0; i < 6; i++) d += `q${f1((w * s) / 6)} ${f1(38 * s)} ${f1((w * s) / 3)} 0`;
    d += `Q${f1(u + w * 0.7 * s)} ${f1(v - 190 * s)} ${f1(u)} ${f1(v - 250 * s)}Q${f1(u - w * 0.7 * s)} ${f1(v - 190 * s)} ${f1(u - w * s)} ${f1(v)}Z`;
    o += `<path d="${d}" fill="${c(k % 2 ? '#2f7a55' : '#276a50')}" ${edge}/><path d="M${f1(u - w * 0.4 * s)} ${f1(v - 60 * s)}Q${f1(u)} ${f1(v - 190 * s)} ${f1(u + w * 0.55 * s)} ${f1(v - 70 * s)}" stroke="${c('#7fc67a')}" stroke-width="${f1(15 * s)}" fill="none" stroke-linecap="round" opacity=".6"/>`;
  }
  return o;
}

/** 木棧橋：交叉的木架撐起鐵軌 */
function trestle(): string {
  const { y, dist } = bridge;
  const wood = (k: number) => dawn(mix('#a8703f', '#6b3f2c', k), dist);
  let o = '';
  for (let x = -1840; x <= 1840; x += 368) {
    for (const [dx, k] of [[-58, 0.5], [58, 0.2]] as const) o += line(pt(x + dx * 1.5, dist), pt(x + dx * 0.7, dist, y), INK, 44 / dist) + line(pt(x + dx * 1.5, dist), pt(x + dx * 0.7, dist, y), wood(k), 32 / dist);
    for (const h of [110, 220]) o += line(pt(x - 88, dist, h), pt(x + 88, dist, h), INK, 26 / dist) + line(pt(x - 88, dist, h), pt(x + 88, dist, h), wood(0.4), 16 / dist);
    o += line(pt(x - 76, dist, 110), pt(x + 66, dist, 220), wood(0.7), 14 / dist) + line(pt(x + 76, dist, 110), pt(x - 66, dist, 220), wood(0.7), 14 / dist);
  }
  // 橋面：橫梁、枕木的頭、兩條鐵軌
  o += slab(-3400, 3400, y - 46, y - 4, dist, wood(0.35), `stroke="${INK}" stroke-width="2.5"`);
  for (let x = -2100; x < 2100; x += 74) o += slab(x, x + 44, y - 18, y + 10, dist - 0.02, wood(0.75), `stroke="${INK}" stroke-width="1.5"`);
  return o + line(pt(-3400, dist, y + 18), pt(3400, dist, y + 18), INK, 20 / dist) + line(pt(-3400, dist, y + 20), pt(3400, dist, y + 20), '#cfc6d8', 9 / dist);
}

/** 站房會擋住火車的那一塊，另外畫一張蓋在火車上面。準星平面的座標，左右對稱 */
export const EAVES = { u: 380, v: -90, width: 600, height: 170 };
/** 小車站：木造站房和月台 */
export function station(s: number): string {
  const x = 690 * s;
  const [near, far] = [0.98, 1.72];
  const wood = '#9a6240';
  let o = side(x, near, far, 0, 86, '#7c7488') + poly([pt(x, near, 86), pt(x, far, 86), pt(x + 460 * s, far, 86), pt(x + 460 * s, near, 86)], '#a79fb2') + side(x, near, far, 74, 90, '#ffd23f');
  const wall = x + 170 * s;
  o += side(wall, near, far, 86, 440, wood);
  for (let y = 126; y < 440; y += 40) o += line(pt(wall, near, y), pt(wall, far, y), '#6a3f2e', 3.5, 'opacity=".7"');
  for (const [a, b] of [[1.06, 1.26], [1.38, 1.6]] as const) o += side(wall - 2 * s, a, b, 210, 380, '#ffd98a', `stroke="${INK}" stroke-width="5"`) + line(pt(wall - 3 * s, (a + b) / 2, 210), pt(wall - 3 * s, (a + b) / 2, 380), INK, 4);
  o += poly([pt(wall + 60 * s, near - 0.03, 540), pt(wall + 60 * s, far + 0.05, 540), pt(x - 10 * s, far + 0.05, 420), pt(x - 10 * s, near - 0.03, 420)], '#3f5a74', `stroke="${INK}" stroke-width="5" stroke-linejoin="round"`);
  for (let k = 0; k <= 5; k++) { const d = near + ((far - near) * k) / 5; o += line(pt(wall + 60 * s, d, 540), pt(x - 10 * s, d, 420), '#2b4058', 4); }
  for (const d of [1.12, 1.55]) o += dot(pt(x + 20 * s, d, 384), 20 / d, '#fff2b8', `stroke="${INK}" stroke-width="3"`) + glow(pt(x + 20 * s, d, 384), 120 / d, 0.6);
  return o;
}

function ground(rng: () => number): string {
  let o = `<rect x="-2600" y="${f1(pt(0, 4.4)[1])}" width="5200" height="2400" fill="url(#moss)"/>`;
  // 中間踩出來的山路
  o += poly([pt(-150, 4.4), pt(150, 4.4), pt(420, 2.4), pt(640, 1.2), pt(760, 0.5), pt(-760, 0.5), pt(-640, 1.2), pt(-420, 2.4)], '#8a6248') + poly([pt(-90, 4.4), pt(90, 4.4), pt(300, 2.4), pt(480, 1.2), pt(600, 0.5), pt(-600, 0.5), pt(-480, 1.2), pt(-300, 2.4)], '#a57a58', 'opacity=".7"');
  // 橫木做的台階
  for (let d = 3.4, n = 0; d > 0.7; d *= 0.83, n++) { const w = 330 + (3.4 - d) * 90; o += flat(-w, w, d - 0.035, d + 0.02, '#5a3a30') + line(pt(-w, d + 0.02), pt(w, d + 0.02), '#c79a6e', 5 / d); }
  for (let i = 0; i < 90; i++) {
    const [d, s] = [0.8 + rng() * 2.8, rng() < 0.5 ? -1 : 1];
    const [u, v] = pt((430 + (3.4 - d) * 90 + rng() * 620) * s, d);
    const h = (30 + rng() * 34) / d;
    o += `<path d="M${f1(u)} ${f1(v)}q${f1(-h * 0.5)} ${f1(-h * 0.5)} ${f1(-h * 0.7)} ${f1(-h)}M${f1(u)} ${f1(v)}q${f1(-h * 0.1)} ${f1(-h * 0.7)} 0 ${f1(-h * 1.2)}M${f1(u)} ${f1(v)}q${f1(h * 0.5)} ${f1(-h * 0.5)} ${f1(h * 0.7)} ${f1(-h)}" stroke="${['#5aa05e', '#3f8a5a', '#86bf62'][i % 3]}" stroke-width="${f1(7 / d)}" fill="none" stroke-linecap="round"/>`;
  }
  return o;
}

export function drawRailway(): string {
  const rng = createRng(733);
  let o = `<defs>${heaven('sky', [[0, '#141a4a'], [0.42, '#3b3278'], [0.7, '#a2508a'], [0.88, '#f08a6a'], [1, '#ffd08a']], 110)}${fade('moss', [[0, '#6a6a5a'], [0.08, '#3f6a4c'], [0.4, '#22463c'], [1, '#10222a']])}${GLOW}</defs>`;
  o += `<rect x="-2400" y="-1600" width="4800" height="1900" fill="url(#sky)"/>` + stars(rng, 90, -230);
  // 剛要升起的太陽
  o += glow([-20, -78], 260, 0.6) + dot([-20, -78], 46, '#fff0b8');
  o += ridge(18, 104, '#6a4a8a', 0.6) + cloudSea(rng, 24, '#d9a4b4', 24) + ridge(66, 74, '#4a3a74', 2.7) + cloudSea(rng, 66, '#b88aa8', 22) + ridge(108, 60, '#33305e', 5.2);
  o += ground(rng);
  // 橋後面的樹林
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) o += cedar((430 + i * 330 + (i % 2) * 60) * s, 4 - (i % 3) * 0.25, 62 + ((i * 31) % 30), 620 + ((i * 83) % 260), i * 13);
  // 兩側的神木在橋後面，火車才不會開進樹裡；大小照距離放大，看起來的位置不變
  for (const [out, r, h, more] of [[1.62, 150, 760, 20], [1.12, 92, 700, 40]] as const) for (const s of [-1, 1]) {
    const dist = bridge.dist + (out > 1.5 ? 0.24 : 0.12);
    const k = dist / tree.dist;
    o += cedar(tree.x * out * s * k, dist, r * k, CONFIG.camera.eye - (CONFIG.camera.eye - h) * k, s * 7 + more);
  }
  o += trestle() + station(1) + station(-1);
  // 站名牌
  for (const [x, d, name, color] of [[-500, 1.98, '神木站', '#2f7a55'], [505, 1.98, '海拔兩千', '#8a5a3a']] as const) {
    for (const dx of [-70, 70]) o += line(pt(x + dx, d), pt(x + dx, d, 250), INK, 22 / d) + line(pt(x + dx, d), pt(x + dx, d, 250), '#c98d4e', 12 / d);
    o += board(name, x, 330, d, name.length > 3 ? 60 : 74, color);
  }
  return o;
}
