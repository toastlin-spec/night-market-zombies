import { SLOPE } from '../config/hill';
import { createRng } from '../core/rng';
import { INK } from './characters';
import { at, f1, GLOW, lanterns, mix, poly, sign, stall, type P, type Palette } from './street';

/** 山城燈會的背景（向量圖）。座標與準星平面相同；石階和平台的尺寸和規則共用 SLOPE。 */

const HILL: Palette = {
  fog: '#a8486a',
  stalls: ['#d9383a', '#f0a02e', '#2e8f7c', '#b0522e'],
  signs: ['茶樓', '芋圓', '草仔粿', '花生捲', '紅豆湯', '手工燈籠'],
};
const { foot, ledge, back, top, half, arch, lane, rail } = SLOPE;
const WALL = 760;

/** 用深度指定位置，比縮放比例好讀 */
const pt = (x: number, dist: number, y = 0): P => at(x, 1 / dist, y);
/** 越遠越染上夜霧 */
const dusk = (c: string, dist: number) => mix(c, '#6a3a74', Math.max(0, Math.min(0.55, (dist - 2.2) * 0.26)));
const line = (a: P, b: P, color: string, width: number, extra = '') => `<path d="M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}" stroke="${color}" stroke-width="${f1(width)}" ${extra}/>`;
/** 面向鏡頭的長方形 */
const slab = (x0: number, x1: number, y0: number, y1: number, dist: number, fill: string, extra = '') => poly([pt(x0, dist, y0), pt(x1, dist, y0), pt(x1, dist, y1), pt(x0, dist, y1)], fill, extra);

/** 一盞圓燈籠；r 是半徑（街道座標） */
function lamp(x: number, y: number, dist: number, r: number, color = '#ff3b3e'): string {
  const [u, v] = pt(x, dist, y);
  const s = r / dist;
  return (
    `<circle cx="${f1(u)}" cy="${f1(v)}" r="${f1(s * 2.6)}" fill="url(#glow)" opacity=".4"/>` +
    `<ellipse cx="${f1(u)}" cy="${f1(v)}" rx="${f1(s)}" ry="${f1(s * 0.88)}" fill="${color}"/><ellipse cx="${f1(u)}" cy="${f1(v)}" rx="${f1(s * 0.42)}" ry="${f1(s * 0.84)}" fill="#ff9a4a" opacity=".75"/>` +
    [-1, 0.78].map((d) => `<rect x="${f1(u - s * 0.42)}" y="${f1(v + s * d)}" width="${f1(s * 0.84)}" height="${f1(s * 0.24)}" fill="#ffd76a"/>`).join('')
  );
}

/** 天燈：上寬下窄，底下有火光 */
function skyLantern(u: number, v: number, s: number, color: string): string {
  return (
    `<g transform="translate(${f1(u)} ${f1(v)}) scale(${s.toFixed(2)})"><circle r="26" cy="4" fill="url(#glow)" opacity=".45"/>` +
    `<path d="M-8-13Q0-17 8-13L10 2 6 13H-6L-10 2Z" fill="${color}"/><path d="M-3-15Q0-16 3-15L4 2 2 13H-2L-4 2Z" fill="#fff0b0" opacity=".55"/><path d="M-6 13H6" stroke="#fff6c0" stroke-width="2"/></g>`
  );
}

function sky(rng: () => number): string {
  let o = `<rect x="-2400" y="-1600" width="4800" height="1800" fill="url(#sky)"/>`;
  for (let i = 0; i < 130; i++) o += `<circle cx="${f1((rng() * 2 - 1) * 1300)}" cy="${f1(-150 - rng() * 620)}" r="${f1(0.6 + rng() * 1.4)}" fill="#fff" opacity="${f1(0.3 + rng() * 0.6)}"/>`;
  o += `<g transform="translate(-330 -238)"><circle r="96" fill="url(#moon)"/><circle r="50" fill="#fff0c2"/><circle cx="-15" cy="-13" r="9" fill="#f2d996"/><circle cx="16" cy="13" r="13" fill="#f2d996"/><circle cx="18" cy="-20" r="6" fill="#f2d996"/></g>`;
  // 山稜：後面一層、前面一層，山腰有零星燈火
  const ridge = (base: number, height: number, color: string, seed: number) => {
    let d = `M-2400 200L-2400 ${base}`;
    for (let x = -2400; x <= 2400; x += 60) d += `L${x} ${f1(base - height * (0.55 + 0.3 * Math.sin(x / 210 + seed) + 0.15 * Math.sin(x / 74 + seed * 3)) - Math.abs(x) * 0.035)}`;
    return `<path d="${d}L2400 200Z" fill="${color}"/>`;
  };
  o += ridge(-70, 170, '#2c2a66', 1.2) + ridge(-20, 130, '#231c4a', 4.1);
  for (let i = 0; i < 90; i++) {
    const x = (rng() * 2 - 1) * 1300;
    o += `<circle cx="${f1(x)}" cy="${f1(-40 - rng() * 60 - Math.abs(x) * 0.03)}" r="${f1(1 + rng() * 1.3)}" fill="#ffcf6a" opacity="${f1(0.5 + rng() * 0.5)}"/>`;
  }
  const colors = ['#ff8a3c', '#ffb347', '#ff6a4a', '#ffa05a'];
  for (let i = 0; i < 46; i++) {
    const [u, v] = [(rng() * 2 - 1) * 900, -135 - rng() * 430];
    if (Math.hypot(u + 330, v + 238) < 80) continue;
    o += skyLantern(u, v, 0.35 + rng() * 0.75, colors[i % 4]!);
  }
  return o;
}

interface House { x0: number; x1: number; y: number; h: number; dist: number; color: string; floors?: number; lamps?: string }
/** 木造茶樓：亮著格子窗，每層一道屋簷，簷下掛燈籠 */
function house({ x0, x1, y, h, dist, color, floors = 1, lamps = '#ff3b3e' }: House): string {
  const wall = dusk(color, dist);
  const [beam, roof] = [mix(wall, INK, 0.5), dusk('#2d2548', dist)];
  const each = h / floors;
  let o = slab(x0, x1, y, y + h, dist, wall);
  for (let n = 0; n < floors; n++) {
    const y0 = y + n * each;
    const count = Math.max(2, Math.round((x1 - x0) / 150));
    const w = (x1 - x0) / count;
    for (let i = 0; i < count; i++) {
      const [a, b, c, d] = [x0 + i * w + w * 0.16, x0 + (i + 1) * w - w * 0.16, y0 + each * 0.24, y0 + each * 0.72];
      const [mx, my] = [(a + b) / 2, (c + d) / 2];
      o += slab(a, b, c, d, dist, dusk((i + n) % 3 ? '#ffc65a' : '#ffdf96', dist * 0.8), `stroke="${beam}" stroke-width="${f1(9 / dist)}"`);
      o += line(pt(mx, dist, c), pt(mx, dist, d), beam, 6 / dist) + line(pt(a, dist, my), pt(b, dist, my), beam, 6 / dist);
    }
    // 屋簷比牆寬，兩端微微翹起
    const [e, up] = [46, y0 + each];
    o += poly([pt(x0 - e, dist, up - 16), pt(x0 - e - 20, dist, up + 16), pt(x0 + 24, dist, up + 58), pt(x1 - 24, dist, up + 58), pt(x1 + e + 20, dist, up + 16), pt(x1 + e, dist, up - 16)], roof);
    o += line(pt(x0 - e, dist, up - 16), pt(x1 + e, dist, up - 16), dusk('#e8a04a', dist), 9 / dist);
    for (let i = 0; i <= count; i++) o += lamp(x0 + i * w, up - 52, dist, 23, lamps);
  }
  return o;
}

/** 一段石階：每一階先畫豎面再畫踏面 */
function stairs(from: { y: number; dist: number }, to: { y: number; dist: number }, count: number): string {
  let o = '';
  const mid = (n: number) => ({ y: from.y + ((to.y - from.y) * n) / count, dist: from.dist + ((to.dist - from.dist) * n) / count });
  for (let n = count - 1; n >= 0; n--) {
    const [a, b] = [mid(n), mid(n + 1)];
    const lit = 0.16 + 0.12 * ((n * 7) % 3);
    o += poly([pt(-half, a.dist, b.y), pt(half, a.dist, b.y), pt(half, b.dist, b.y), pt(-half, b.dist, b.y)], dusk(mix('#a88a92', '#ffc27a', lit), b.dist));
    o += slab(-half, half, a.y, b.y, a.dist, dusk('#5b4660', a.dist));
    o += line(pt(-half, a.dist, b.y), pt(half, a.dist, b.y), dusk('#e8c8a4', a.dist), 5 / a.dist);
  }
  // 兩側的石護欄，上面立著燈
  for (const s of [-1, 1]) {
    const [i, e] = [half * s, (half + 46) * s];
    o += poly([pt(i, from.dist, from.y + 34), pt(e, from.dist, from.y + 34), pt(e, to.dist, to.y + 34), pt(i, to.dist, to.y + 34)], dusk('#8b7080', to.dist));
    o += poly([pt(i, from.dist, from.y), pt(e, from.dist, from.y), pt(e, from.dist, from.y + 34), pt(i, from.dist, from.y + 34)], dusk('#4c3854', from.dist));
    for (const k of [0.04, 0.5, 0.96]) {
      const [y, dist, x] = [from.y + (to.y - from.y) * k + 34, from.dist + (to.dist - from.dist) * k, (half + 23) * s];
      o += line(pt(x, dist, y), pt(x, dist, y + 96), INK, 11 / dist) + lamp(x, y + 116, dist, 30, '#ffb52e');
    }
  }
  return o;
}

/** 擋土牆：錯開的石塊，縫裡長草 */
function retaining(rng: () => number): string {
  let o = '';
  const { y, dist } = ledge;
  for (const s of [-1, 1]) {
    o += slab(half * s, 3200 * s, 0, y, dist, '#4a3856');
    for (let row = 0; row < 5; row++) {
      for (let x = half + 50 - (row % 2) * 70; x < 1900; x += 140) {
        const [a, b] = [Math.max(half + 46, x + 5), x + 135];
        o += slab(a * s, b * s, (row * y) / 5 + 5, ((row + 1) * y) / 5 - 4, dist, mix('#6b5270', '#a0707a', rng() * 0.6), 'stroke-linejoin="round"');
      }
    }
    for (let i = 0; i < 9; i++) {
      const [u, v] = pt((half + 80 + rng() * 1400) * s, dist, y - 6);
      o += `<path d="M${f1(u)} ${f1(v)}q-9 12-3 ${f1(18 + rng() * 26)}M${f1(u)} ${f1(v)}q8 9 5 ${f1(14 + rng() * 22)}M${f1(u)} ${f1(v)}q1 12-1 ${f1(20 + rng() * 30)}" stroke="#3f8a5a" stroke-width="3.4" fill="none" stroke-linecap="round"/>`;
    }
    // 平台邊緣的石條
    o += slab((half + 46) * s, 3200 * s, y - 14, y + 6, dist, '#c7a3a0');
  }
  return o;
}

/** 廣場兩側牆上的開口：巷子和礦坑 */
function opening(s: number, near: number, far: number, h: number, frame: string, inside: string, wood: boolean): string {
  const edge = (pad: number) => {
    const [a, b, y] = [near - pad, far + pad, h + pad * 420];
    const p = [pt(WALL * s, a), pt(WALL * s, a, y * 0.72), pt(WALL * s, a + (b - a) * 0.22, y * 0.95), pt(WALL * s, (a + b) / 2, y), pt(WALL * s, b - (b - a) * 0.22, y * 0.95), pt(WALL * s, b, y * 0.72), pt(WALL * s, b)];
    return p;
  };
  let o = poly(edge(0.07), frame, `stroke="${INK}" stroke-width="4" stroke-linejoin="round"`) + poly(edge(0), inside);
  if (wood) {
    const mid = (near + far) / 2;
    o += lamp((WALL - 14) * s, h + 62, mid, 26, '#ffd23f');
  }
  return o;
}

function plaza(rng: () => number): string {
  let o = `<rect x="-2600" y="${f1(pt(0, ledge.dist)[1])}" width="5200" height="2400" fill="url(#plaza)"/>`;
  // 石板：橫縫越近越疏，直縫往消失點收
  for (let d = 2.4, n = 0; d > 0.3; d *= 0.87, n++) {
    o += line(pt(-1500, d), pt(1500, d), '#1d1030', 3 / d, 'opacity=".4"');
    for (let x = -1320 + (n % 2) * 110; x < 1400; x += 220) o += line(pt(x, d), pt(x, d * 0.87), '#1d1030', 3 / d, 'opacity=".34"');
  }
  for (let i = 0; i < 26; i++) {
    const d = 0.9 + rng() * 1.3;
    const [u, v] = pt((rng() * 2 - 1) * 620, d);
    o += `<ellipse cx="${f1(u)}" cy="${f1(v)}" rx="${f1((30 + rng() * 60) / d)}" ry="${f1((8 + rng() * 12) / d)}" fill="#ffb46a" opacity="${(0.05 + rng() * 0.1).toFixed(2)}"/>`;
  }
  // 礦車軌道
  for (let x = -WALL; x <= WALL; x += 76) o += poly([pt(x - 13, rail.dist + 0.1), pt(x + 13, rail.dist + 0.1), pt(x + 13, rail.dist - 0.1), pt(x - 13, rail.dist - 0.1)], '#5a3a34');
  for (const d of [rail.dist + 0.06, rail.dist - 0.06]) o += line(pt(-WALL, d), pt(WALL, d), INK, 13 / d) + line(pt(-WALL, d), pt(WALL, d), '#b9b4cc', 6 / d);
  return o;
}

export function drawHill(): string {
  const rng = createRng(913);
  let o =
    `<defs><linearGradient id="sky" gradientUnits="userSpaceOnUse" x1="0" y1="-560" x2="0" y2="60"><stop offset="0" stop-color="#070a2c"/><stop offset=".5" stop-color="#1a1c5c"/><stop offset=".8" stop-color="#5c2f74"/><stop offset="1" stop-color="#e0704a"/></linearGradient>` +
    `<linearGradient id="plaza" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a5a6a"/><stop offset=".08" stop-color="#63435f"/><stop offset=".2" stop-color="#3a2648"/><stop offset="1" stop-color="#160a2c"/></linearGradient>${GLOW}</defs>` +
    sky(rng);
  const wood = ['#a5482f', '#8c3a3a', '#b8623a', '#7a4a3a', '#94503a'];
  // 山坡上層層疊疊的房子，由遠到近
  o += `<path d="M-2600 200V-60L-600-92 600-92 2600-60V200Z" fill="#2e2144"/>`;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const x = 520 + i * 430;
      o += house({ x0: Math.min(x * s, (x + 330) * s), x1: Math.max(x * s, (x + 330) * s), y: 760 + ((i * 53) % 90) - i * 16, h: 230 + ((i * 71) % 90), dist: 4.5, color: wood[(i + 1) % 5]!, lamps: '#ff7a3e' });
    }
  }
  o += house({ x0: -330, x1: 330, y: top.y, h: 540, dist: 3.98, color: '#b0452e', floors: 3 });
  for (const s of [-1, 1]) {
    const row = (dist: number, y: number, h: number, start: number, widths: number[], tint: number) => {
      let x = start;
      return widths.map((w, i) => {
        const part = house({ x0: Math.min(x * s, (x + w) * s), x1: Math.max(x * s, (x + w) * s), y, h: h + ((i * 67 + tint * 31) % 80), dist, color: wood[(i + tint) % 5]! });
        x += w + 60;
        return part;
      }).reverse().join('');
    };
    o += slab(half * s, 3200 * s, 300, 640, 3.5, '#33244a') + row(3.5, 640, 300, half + 80, [420, 520, 460, 500, 480], s > 0 ? 0 : 2);
    o += slab(half * s, 3200 * s, 300, 470, 3.2, '#2c1f42') + row(3.2, 470, 220, half + 80, [460, 400, 540, 460], s > 0 ? 3 : 1);
  }
  o += stairs(back, top, 13) + lanterns(1 / 3.5, 1040);
  // 平台：地面、後排店面和拱門
  o += poly([pt(-3200, back.dist, ledge.y), pt(3200, back.dist, ledge.y), pt(3200, ledge.dist, ledge.y), pt(-3200, ledge.dist, ledge.y)], '#6d4c66');
  o += poly([pt(-700, back.dist, ledge.y), pt(700, back.dist, ledge.y), pt(600, ledge.dist, ledge.y), pt(-600, ledge.dist, ledge.y)], '#b07a78', 'opacity=".55"');
  for (const s of [-1, 1]) {
    const at0 = (a: number, b: number) => ({ x0: Math.min(a * s, b * s), x1: Math.max(a * s, b * s) });
    for (const [i, [a, b]] of ([[330, 450], [670, 1180], [1240, 1760], [1820, 2400]] as [number, number][]).entries()) o += house({ ...at0(a, b), y: ledge.y, h: 220 + i * 18, dist: back.dist, color: wood[(i + (s > 0 ? 2 : 0)) % 5]!, lamps: i % 2 ? '#ffb52e' : '#ff3b3e' });
    // 拱門：殭屍從這裡走出來
    const [x, w, y] = [arch.x * s, arch.half + 24, ledge.y];
    const hole = (r: number, h: number) => [pt(x - r, back.dist, y), pt(x - r, back.dist, y + h * 0.7), pt(x - r * 0.68, back.dist, y + h * 0.92), pt(x, back.dist, y + h), pt(x + r * 0.68, back.dist, y + h * 0.92), pt(x + r, back.dist, y + h * 0.7), pt(x + r, back.dist, y)];
    o += poly(hole(w + 34, 356), '#8a6a7c', `stroke="${INK}" stroke-width="3"`) + poly(hole(w, 304), '#1a0c26') + poly(hole(w * 0.6, 200), '#4a2238') + lamp(x, y + 330, back.dist, 28, '#ffb52e');
  }
  o += retaining(rng) + plaza(rng) + stairs(foot, ledge, 9) + lanterns(1 / 2.6, 800, ['#ff3b3e', '#ffb52e']);
  // 兩側的牆：由遠到近，巷口、礦坑口，再來是攤位
  for (const s of [-1, 1]) {
    const face = (near: number, far: number, y0: number, y1: number, fill: string) => poly([pt(WALL * s, near, y0), pt(WALL * s, far, y0), pt(WALL * s, far, y1), pt(WALL * s, near, y1)], fill);
    o += face(1.36, ledge.dist, 0, 420, '#5a4260') + face(1.36, ledge.dist, 330, 420, '#6f4a3c');
    for (let y = 66; y < 330; y += 66) o += line(pt(WALL * s, 1.36, y), pt(WALL * s, ledge.dist, y), INK, 2.4, 'opacity=".35"');
    o += opening(s, lane.dist - 0.15, lane.dist + 0.17, 300, '#8a6a7c', '#1a0c26', false);
    o += opening(s, rail.dist - 0.17, rail.dist + 0.17, 250, '#8a5a38', '#0e0618', true);
    o += poly([pt(WALL * s, 1.36, 420), pt(WALL * s, ledge.dist, 420), pt((WALL - 90) * s, ledge.dist, 380), pt((WALL - 90) * s, 1.36, 380)], '#352a52');
    for (let i = 0; i < 6; i++) o += lamp((WALL - 84) * s, 346, 2.42 - i * 0.2, 24, i % 2 ? '#ffb52e' : '#ff3b3e');
    o += stall(HILL, 0.74, s, s > 0 ? 0 : 1) + stall(HILL, 1.03, s, s > 0 ? 1 : 0);
  }
  o += lanterns(1 / 1.7, 640, ['#ff3b3e', '#ffb52e']);
  let n = 0;
  for (const t of [0.44, 0.6, 0.8]) for (const s of [-1, 1]) o += sign(HILL, t, s, n++);
  return o;
}
