import { FIELD } from '../config/stadium';
import { createRng } from '../core/rng';
import { INK } from './characters';
import { board, dot, fade, flat, glow, heaven, line, pt, ring, side, slab, stars } from './parts';
import { f1, GLOW, mix, poly } from './street';

/** 夜間球場的背景（向量圖）。全壘打牆的缺口、休息區和投手丘的位置和規則共用 FIELD。 */
const { wall, dugout, mound, home } = FIELD;
const FAR = wall.dist;
const SHIRTS = ['#ff6b7f', '#ffd93b', '#6fd8ff', '#b7f27c', '#c79bff', '#ff9d5a', '#fff3d6'];

/** 照明燈塔：一排排的大燈，光柱往場內照 */
function tower(x: number, dist: number, top: number): string {
  const s = 1 / dist;
  let o = line(pt(x - 26, dist, 300), pt(x - 14, dist, top), '#3b4a7a', 13 * s) + line(pt(x + 26, dist, 300), pt(x + 14, dist, top), '#3b4a7a', 13 * s);
  for (let y = 360; y < top; y += 90) o += line(pt(x - 24, dist, y), pt(x + 22, dist, y + 90), '#3b4a7a', 6 * s) + line(pt(x + 24, dist, y), pt(x - 22, dist, y + 90), '#3b4a7a', 6 * s);
  o += slab(x - 175, x + 175, top - 10, top + 220, dist, '#26305c', `stroke="${INK}" stroke-width="3"`);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) o += dot(pt(x - 136 + c * 68, dist, top + 32 + r * 68), 25 * s, '#fffbe0', `stroke="#ffe48a" stroke-width="${f1(6 * s)}"`);
  return o + glow(pt(x, dist, top + 100), 330 * s, 0.55);
}

/** 看台：一階一階往後高，坐滿揮螢光棒的觀眾 */
function stands(rng: () => number): string {
  let o = '';
  for (let row = 8; row >= 0; row--) {
    const [dist, y] = [FAR + 0.25 + row * 0.16, wall.height + 30 + row * 74];
    o += slab(-3400, 3400, y - 90, y, dist, mix('#2f3d78', '#1a2050', row / 9)) + line(pt(-3400, dist, y), pt(3400, dist, y), '#6d80c8', 5 / dist);
    for (let x = -2300 + (row % 2) * 34; x < 2300; x += 68) {
      if (rng() < 0.14 || (Math.abs(x) < 470 && row > 1)) continue;
      const [cx, up] = [x + (rng() - 0.5) * 20, rng() * 16];
      const shirt = SHIRTS[Math.floor(rng() * 7)]!;
      const skin = rng() < 0.6 ? '#7fd8ae' : '#b79ae0';
      o += slab(cx - 21, cx + 21, y, y + 44 + up, dist, mix(shirt, '#1a2050', 0.28)) + dot(pt(cx, dist, y + 62 + up), 21 / dist, mix(skin, '#1a2050', 0.2));
      if (rng() < 0.32) o += line(pt(cx + 20, dist, y + 40 + up), pt(cx + 34 + rng() * 20, dist, y + 104 + up), shirt, 9 / dist, 'stroke-linecap="round"');
    }
  }
  // 屋頂
  return o + poly([pt(-3600, FAR + 1.7, 980), pt(3600, FAR + 1.7, 980), pt(3600, FAR + 0.9, 1090), pt(-3600, FAR + 0.9, 1090)], '#141a40');
}

/** 記分板：九局下半、兩好三壞 */
function scoreboard(): string {
  const d = FAR + 0.22;
  let o = slab(-430, 430, 330, 860, d, '#1c2450', `stroke="${INK}" stroke-width="4"`) + slab(-404, 404, 356, 834, d, '#0d1230');
  o += board('夜市盃', 0, 950, d, 82, '#ff5a4d');
  const text = (x: number, y: number, size: number, fill: string, s: string) => { const [u, v] = pt(x, d, y); return `<text x="${f1(u)}" y="${f1(v)}" font-size="${f1(size / d)}" fill="${fill}" text-anchor="middle" font-weight="900">${s}</text>`; };
  for (const [i, [name, runs]] of ([['殭屍隊', '001200013'], ['夜市隊', '20010010 ']] as const).entries()) {
    const y = 660 - i * 104;
    o += `<g class="sign small">${text(-300, y, 60, '#fff', name)}</g>`;
    for (const [k, c] of [...runs].entries()) o += slab(-176 + k * 62, -124 + k * 62, y - 22, y + 58, d, '#1f2a5c') + text(-150 + k * 62, y, 66, k === 8 && i === 1 ? '#ff6a5a' : '#ffd93b', c);
  }
  for (let k = 0; k < 9; k++) o += text(-150 + k * 62, 764, 40, '#8fa4e6', String(k + 1));
  for (const [x, lit, count, color] of [[-300, 3, 3, '#5fe08a'], [-60, 2, 2, '#ffd93b'], [150, 2, 2, '#ff5a4d']] as const)
    for (let i = 0; i < count; i++) o += dot(pt(x + i * 58, d, 424), 21 / d, i < lit ? color : '#2a3468') + (i < lit ? dot(pt(x + i * 58 - 5, d, 430), 7 / d, '#fff', 'opacity=".7"') : '');
  return o;
}

function field(rng: () => number): string {
  const base = pt(0, FAR)[1];
  let o = `<rect x="-2800" y="${f1(base)}" width="5600" height="2400" fill="url(#grass)"/>`;
  // 剪草的條紋，往消失點收
  for (let i = -9; i < 9; i += 2) o += flat(i * 190, (i + 1) * 190, 0.3, FAR, '#7fe07a', 'opacity=".13"');
  o += flat(-2800, 2800, FAR - 0.3, FAR, '#a8683c');
  // 內野紅土、草皮和跑壘線
  o += ring(0, 1.7, 640, '#b06f42') + ring(0, 1.72, 610, '#c07d4a');
  const [h, first, second, third] = [pt(0, home.dist), pt(470, 1.72), pt(0, 2.42), pt(-470, 1.72)];
  const inner = [pt(0, 1.3), pt(370, 1.72), pt(0, 2.27), pt(-370, 1.72)];
  o += poly(inner, '#3f9a56') + poly([inner[0]!, inner[1]!, pt(0, 1.72), inner[3]!], '#4aab5f', 'opacity=".6"');
  for (const [a, b] of [[h, pt(1650, 3.1)], [h, pt(-1650, 3.1)]] as const) o += line(a, b, '#fff', 4.5, 'opacity=".85"');
  o += ring(0, mound.dist - 0.42, mound.r * 0.72, '#c98a55') + flat(-34, 34, mound.dist - 0.44, mound.dist - 0.41, '#fff');
  for (const [u, v] of [first, second, third]) o += poly([[u - 17, v], [u, v - 7], [u + 17, v], [u, v + 7]], '#fff', `stroke="${INK}" stroke-width="2"`);
  o += ring(0, home.dist, 220, '#b06f42') + poly([pt(-46, home.dist + 0.05), pt(46, home.dist + 0.05), pt(46, home.dist), pt(0, home.dist - 0.05), pt(-46, home.dist)], '#fff', `stroke="${INK}" stroke-width="3"`);
  for (const s of [-1, 1]) o += poly([pt(90 * s, home.dist + 0.13), pt(230 * s, home.dist + 0.13), pt(230 * s, home.dist - 0.1), pt(90 * s, home.dist - 0.1)], 'none', 'stroke="#fff" stroke-width="5" opacity=".85"');
  for (let i = 0; i < 60; i++) { const d = 0.9 + rng() * 2.2; const [u, v] = pt((rng() * 2 - 1) * 900, d); o += `<path d="M${f1(u)} ${f1(v)}q-3-8-1-13M${f1(u + 4)} ${f1(v)}q3-7 3-11" stroke="#2f7f47" stroke-width="2" fill="none" opacity=".7"/>`; }
  return o;
}

/** 全壘打牆：軟墊、廣告，三個缺口有殭屍走出來 */
function fence(): string {
  const { height, gates, half } = wall;
  let o = slab(-3400, 3400, 0, height, FAR, '#1f7a5a') + slab(-3400, 3400, height - 24, height, FAR, '#ffd93b');
  for (let x = -3300; x < 3400; x += 150) o += line(pt(x, FAR, 0), pt(x, FAR, height - 24), '#145540', 2);
  const ads = ['雞排加大', '珍奶第二杯半價', '全壘打送烤魷魚', '地瓜球'];
  for (const [i, x] of [-1330, -385, 385, 1330].entries()) o += board(ads[i]!, x, 136, FAR, i === 0 || i === 3 ? 74 : 62, ['#ff5a4d', '#3f6fd8', '#8a4fd0', '#e8862e'][i]!);
  for (const x of gates) {
    o += slab(x - half - 22, x + half + 22, 0, height + 46, FAR, '#0f3f30', `stroke="${INK}" stroke-width="3"`) + slab(x - half, x + half, 0, height + 20, FAR, '#0b0a22') + slab(x - half * 0.55, x + half * 0.55, 0, height - 40, FAR, '#1d2148');
    o += glow(pt(x, FAR, height + 60), 60 / FAR, 0.5) + dot(pt(x, FAR, height + 60), 12 / FAR, '#ff5a4d');
  }
  return o;
}

/** 兩側休息區：矮屋頂、長椅、護網 */
function bench(s: number): string {
  const x = (dugout.x - 60) * s;
  const [near, far] = [dugout.dist - 0.36, dugout.dist + 0.36];
  let o = side(x, 0.7, FAR, 0, 120, '#1f7a5a') + side(x, 0.7, FAR, 108, 124, '#ffd93b');
  // 內野看台的側面
  for (let k = 0; k < 6; k++) o += poly([pt((dugout.x + 40 + k * 110) * s, 0.7, 150 + k * 92), pt((dugout.x + 40 + k * 110) * s, FAR, 150 + k * 92), pt((dugout.x + 150 + k * 110) * s, FAR, 242 + k * 92), pt((dugout.x + 150 + k * 110) * s, 0.7, 242 + k * 92)], mix('#2f3d78', '#1a2050', k / 7), `stroke="#5c6fb8" stroke-width="2"`);
  o += side(x, near, far, 0, 300, '#0b0a22') + side(x, near + 0.05, far - 0.05, 40, 78, '#7a4a30');
  o += poly([pt(x, near - 0.06, 300), pt(x, far + 0.06, 300), pt(x - 120 * s, far + 0.06, 262), pt(x - 120 * s, near - 0.06, 262)], s > 0 ? '#3f6fd8' : '#ff5a4d', `stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"`);
  for (let k = 0; k <= 4; k++) { const d = near + ((far - near) * k) / 4; o += line(pt(x - 112 * s, d, 0), pt(x - 112 * s, d, 262), '#cfd6e6', 7 / d); }
  return o + glow(pt(x - 40 * s, dugout.dist, 250), 90 / dugout.dist, 0.5);
}

export function drawStadium(): string {
  const rng = createRng(409);
  let o = `<defs>${heaven('sky', [[0, '#050a2a'], [0.5, '#101c58'], [0.85, '#2b3f95'], [1, '#5a74d8']])}${fade('grass', [[0, '#3f9a56'], [0.12, '#2f8049'], [0.45, '#1c5538'], [1, '#0f2a28']])}${GLOW}</defs>`;
  o += `<rect x="-2400" y="-1600" width="4800" height="1800" fill="url(#sky)"/>` + stars(rng, 110, -170);
  for (const x of [-2050, -900, 900, 2050]) o += tower(x, FAR + 1.75, Math.abs(x) > 1500 ? 1240 : 1330);
  o += stands(rng) + scoreboard() + field(rng) + fence();
  // 照明燈照進場內的光
  for (const s of [-1, 1]) o += poly([[s * 175, -190], [s * 215, -190], [s * 560, 420], [-s * 60, 420]], '#fff8d0', 'opacity=".055"') + bench(s);
  return o;
}
