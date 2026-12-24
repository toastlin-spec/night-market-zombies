import { floor, ROOM, STATION_CAMERA } from '../config/station';
import { project } from '../core/geometry';
import { INK } from './characters';
import { f1, GLOW, mix, poly, type P } from './street';

/** 地下車站背景，從斜上方看。座標與準星平面相同；a 沿月台往右下，b 往左下，y 往上。 */

export const pt = (a: number, b: number, y = 0): P => {
  const s = floor(a, b, y);
  const { u, v } = project(s.x, s.dist, s.y, STATION_CAMERA);
  return [u, v];
};
const face = (pts: [number, number, number?][], fill: string, extra = '') => poly(pts.map((p) => pt(...p)), fill, extra);
const line = (width: number, color = INK) => `stroke="${color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"`;

/** 地面最遠能畫到哪裡：再近就到鏡頭後面了 */
const EDGE = 3150;
const limit = (a: number) => (EDGE - a * 0.669) / 0.743;
/** 後方樓梯平台和牆 */
const BACK = -ROOM.run - 230;
const [NEAR_STAIR, FAR_STAIR] = [ROOM.stairs[1]!, ROOM.stairs[0]!];

/** 貼在牆上的圖：ux 是圖的右方、uy 是圖的上方，在車站座標中各走一單位 */
function sticker(a: number, b: number, y: number, wall: 'a' | 'b', body: string): string {
  const [ox, oy] = pt(a, b, y);
  const [rx, ry] = wall === 'b' ? pt(a + 100, b, y) : pt(a, b - 100, y);
  const [tx, ty] = pt(a, b, y + 100);
  const m = [(rx - ox) / 100, (ry - oy) / 100, (ox - tx) / 100, (oy - ty) / 100, ox, oy].map((n) => n.toFixed(4));
  return `<g transform="matrix(${m.join(' ')})">${body}</g>`;
}

const lamp = `<circle r="150" fill="url(#glow)" opacity=".5"/><path d="M-20-40H20L28 34H-28Z" fill="#ffe9a0" ${line(8)}/><path d="M-32-40Q0-70 32-40Z" fill="#4a3f63" ${line(8)}/>`;

/** 對面月台的拱門牆 */
function arches(): string {
  const top = 1500;
  let o = face([[0, ROOM.wall], [4200, ROOM.wall], [4200, ROOM.wall, top], [0, ROOM.wall, top]], 'url(#wall)');
  for (let y = 60; y < 900; y += 60) o += poly([pt(0, ROOM.wall, y), pt(4200, ROOM.wall, y), pt(4200, ROOM.wall, y + 5), pt(0, ROOM.wall, y + 5)], '#3a1d3c', 'opacity=".45"');
  const arch = (dark: boolean, poster: string) =>
    `<path d="M-250 0V-330Q-250-590 0-590T250-330V0Z" fill="#d9a066" ${line(8)}/><path d="M-196 0V-320Q-196-530 0-530T196-320V0Z" fill="${dark ? '#2a1645' : '#8a5236'}" ${line(8)}/>` +
    `<path d="M-250-330h54M250-330h-54M-176-452l-38 34M176-452l38 34M0-530v-60" ${line(6)}/>${dark ? `<path d="M-196 0V-320Q-196-530 0-530T196-320V0Z" fill="url(#deep)"/>` : poster}`;
  const poster = (color: string, art: string) => `<rect x="-120" y="-400" width="240" height="300" rx="8" fill="${color}" ${line(8)}/><rect x="-100" y="-380" width="200" height="260" fill="#fff4e0" opacity=".9"/>${art}`;
  const boba = `<path d="M-46-320H46L34-160H-34Z" fill="#e2ad74" ${line(7)}/><path d="M10-322l18-44" ${line(9, '#ff4d6d')}/><g fill="${INK}"><circle cx="-16" cy="-182" r="10"/><circle cx="10" cy="-186" r="10"/><circle cx="-2" cy="-206" r="10"/></g>`;
  const boat = `<path d="M-70-210H70L48-160H-48Z" fill="#27c4c0" ${line(7)}/><path d="M-4-216V-330L56-222Z" fill="#ff8f5a" ${line(7)}/>`;
  const kinds: [boolean, string][] = [[true, ''], [false, poster('#ff4d6d', boba)], [false, poster('#27c4c0', boat)], [true, ''], [false, poster('#ffb52e', boba)], [false, poster('#a45cff', boat)]];
  kinds.forEach(([dark, art], i) => { o += sticker(420 + i * 640, ROOM.wall, 0, 'b', arch(dark, art)); });
  for (let i = 0; i < 6; i++) o += sticker(740 + i * 640, ROOM.wall, 420, 'b', lamp);
  // 站名牌：掛在牆上，寫著開往哪裡
  const board = (text: string) => `<rect x="-210" y="-56" width="420" height="104" rx="14" fill="#1c3f8f" ${line(9)}/><rect x="-196" y="24" width="392" height="12" fill="#ffc53d"/><g class="sign"><text x="0" y="8" font-size="64" stroke-width="9">${text}</text></g>`;
  for (const [i, text] of ['往 夜市大街', '往 漁港碼頭', '往 夜市大街'].entries()) o += sticker(1060 + i * 1280, ROOM.wall, 690, 'b', board(text));
  return o;
}

/** 軌道、對面月台和長椅 */
function tracks(): string {
  const { tracks: far, wall } = ROOM;
  const low = -110;
  const end = 4000;
  let o = face([[0, wall], [end, wall], [end, far], [0, far]], 'url(#platform)');
  for (let a = 0; a < end; a += 200) o += poly([pt(a, wall), pt(a + 6, wall), pt(a + 6, far), pt(a, far)], INK, 'opacity=".25"');
  o += face([[0, far - 34], [end, far - 34], [end, far], [0, far]], '#ffc53d');
  o += face([[0, far], [end, far], [end, far, low], [0, far, low]], '#5a4a78') + face([[0, far, low], [end, far, low], [end, 0, low], [0, 0, low]], '#2a1d45');
  for (let a = 30; a < end; a += 90) o += face([[a, far + 50, low], [a + 40, far + 50, low], [a + 40, -50, low], [a, -50, low]], '#5c3b3a');
  for (const b of [far + 80, -84]) o += face([[0, b, low + 14], [end, b, low + 14], [end, b + 16, low + 14], [0, b + 16, low + 14]], '#b9c4dc') + face([[0, b + 16, low + 14], [end, b + 16, low + 14], [end, b + 16, low], [0, b + 16, low]], '#4a4468');
  const bench = `<path d="M-190-74H190V-50H-190ZM-190-140H190V-104H-190Z" fill="#ffc53d" ${line(7)}/><path d="M-160-50V0M160-50V0M-160-140V-74M160-140V-74M0-50V0" ${line(12)}/>`;
  for (const a of [900, 1700, 2500]) o += sticker(a, wall + 130, 0, 'b', bench);
  return o;
}

/** 隧道口：列車從這裡開進來 */
function tunnel(): string {
  const [near, far] = [70, ROOM.wall];
  let o = face([[0, near], [0, far], [0, far, 1500], [0, near, 1500]], 'url(#back)');
  const mouth = [[0, -4, -110], [0, -4, 330]] as [number, number, number][];
  for (let i = 0; i <= 12; i++) {
    const t = (i / 12) * Math.PI;
    mouth.push([0, -154 + Math.cos(t) * 150, 330 + Math.sin(t) * 120]);
  }
  mouth.push([0, -304, -110]);
  o += face(mouth, '#0b0618', line(16, '#d9a066')) + face(mouth, 'none', line(5));
  return o;
}

/** 站在樓梯平台後面的大窗牆 */
function backWall(): string {
  let o = face([[BACK, 70], [BACK, limit(BACK)], [BACK, limit(BACK), 1700], [BACK, 70, 1700]], 'url(#back)');
  const window = `<path d="M-150 0V-260Q-150-420 0-420T150-260V0Z" fill="#2f6fd0" ${line(10)}/><path d="M-120-14V-256Q-120-386 0-386T120-256V-14Z" fill="url(#moonlight)"/><path d="M0-386V-14M-120-190H120" ${line(9)}/>`;
  for (let b = 300; b < 3400; b += 420) o += sticker(BACK, b, ROOM.rise + 110, 'a', window);
  for (let b = 510; b < 3400; b += 420) o += sticker(BACK, b, ROOM.rise + 330, 'a', lamp);
  return o;
}

/** 樓梯和隧道之間的側牆，掛著時鐘和出口牌 */
function sideWall(): string {
  const { rise } = ROOM;
  const clock = `<circle r="92" fill="#fff4e0" ${line(14, '#d9a066')}/><circle r="100" fill="none" ${line(6)}/><path d="M0 0V-58M0 0L38 22" ${line(12)}/><circle r="9" fill="${INK}"/>`;
  const exit = `<rect x="-120" y="-50" width="240" height="92" rx="12" fill="#1f8f5c" ${line(9)}/><g class="sign"><text x="0" y="16" font-size="62" stroke-width="9">出口</text></g>`;
  let o = face([[BACK, 70], [0, 70], [0, 70, 1700], [BACK, 70, 1700]], 'url(#side)');
  for (let y = 620; y < 1300; y += 170) o += poly([pt(BACK, 70, y), pt(0, 70, y), pt(0, 70, y + 8), pt(BACK, 70, y + 8)], INK, 'opacity=".3"');
  return o + sticker(-330, 70, rise + 300, 'b', clock) + sticker(-640, 70, rise + 290, 'b', exit);
}

/** 樓梯平台和它下方的牆 */
function landing(): string {
  const { rise, run } = ROOM;
  const far = limit(-run);
  let o = face([[BACK, 70, rise], [BACK, far, rise], [-run, far, rise], [-run, 70, rise]], 'url(#landing)');
  o += face([[-run, 70, rise], [-run, far, rise], [-run, far], [-run, 70]], '#1d2f6b');
  for (let b = 70; b < far; b += 210) o += poly([pt(-run, b), pt(-run, b + 8), pt(-run, b + 8, rise), pt(-run, b, rise)], INK, 'opacity=".4"');
  // 平台邊的欄杆，樓梯口留空
  const gaps: [number, number][] = [[FAR_STAIR[1], NEAR_STAIR[0]], [NEAR_STAIR[1], far]];
  for (const [from, to] of gaps) {
    for (let b = from + 20; b < Math.min(to, 3600); b += 90) o += `<path d="M${pt(-run, b, rise).map(f1).join(' ')}L${pt(-run, b, rise + 110).map(f1).join(' ')}" ${line(5, '#3f7fe0')}/>`;
    o += face([[-run, from, rise + 100], [-run, to, rise + 100], [-run, to, rise + 128], [-run, from, rise + 128]], '#5b9bff', line(3));
  }
  return o;
}

/** 地面：月台邊是米色大磚，中間是紅褐色地磚，兩者間隔著灰色石條 */
function ground(rng: () => number): string {
  const strip = 400;
  let o = face([[-ROOM.run, 0], [EDGE / 0.669, 0], [0, limit(0)], [-ROOM.run, limit(-ROOM.run)]], 'url(#brick)');
  o += face([[0, 0], [EDGE / 0.669, 0], [(EDGE - strip * 0.743) / 0.669, strip], [0, strip]], 'url(#tan)');
  // 磚縫。沿 a、b 兩個方向，間隔不同才有磚塊的樣子
  for (let b = 100; b < strip; b += 100) o += seam([0, b], [(EDGE - b * 0.743) / 0.669, b]);
  for (let a = 200; a < EDGE / 0.669; a += 200) o += seam([a, 0], [a, Math.min(strip, limit(a))]);
  let row = 0;
  for (let b = strip + 60; b < limit(0); b += 130) {
    const end = (EDGE - b * 0.743) / 0.669;
    o += seam([0, b], [end, b]);
    for (let a = row++ % 2 ? 130 : 260; a < end; a += 260) o += seam([a, b], [a, Math.min(b + 130, limit(a))]);
  }
  for (let i = 0; i < 46; i++) {
    const [a, b] = [Math.floor(rng() * 9) * 260 + (i % 2) * 130, strip + 60 + Math.floor(rng() * 14) * 130];
    if (a * 0.669 + b * 0.743 > EDGE - 400) continue;
    o += face([[a, b], [a + 260, b], [a + 260, b + 130], [a, b + 130]], i % 3 ? '#fff' : INK, `opacity="${i % 3 ? '.05' : '.1'}"`);
  }
  // 石條和月台邊的導盲磚
  const stone = (from: [number, number], to: [number, number], along: 'a' | 'b') => {
    let s = '';
    const [n0, n1] = along === 'a' ? [from[0], to[0]] : [from[1], to[1]];
    s += face([[from[0], from[1]], [to[0], from[1]], [to[0], to[1]], [from[0], to[1]]], '#8d8aa8');
    for (let n = n0; n < n1; n += 170) s += along === 'a' ? seam([n, from[1]], [n, to[1]], 0.5) : seam([from[0], n], [to[0], n], 0.5);
    return s;
  };
  o += stone([0, strip], [3900, strip + 56], 'a') + stone([90, strip + 56], [146, 4000], 'b');
  o += face([[0, 0], [EDGE / 0.669, 0], [EDGE / 0.669 - 60, 54], [0, 54]], '#ffc53d');
  for (let a = 0; a < 4400; a += 54) o += face([[a, 8], [a + 27, 8], [a + 27, 46], [a, 46]], '#d98e1f', 'opacity=".55"');
  return o;
}
const seam = (from: [number, number], to: [number, number], opacity = 0.28) => {
  const [[x0, y0], [x1, y1]] = [pt(...from), pt(...to)];
  return `<path d="M${f1(x0)} ${f1(y0)}L${f1(x1)} ${f1(y1)}" stroke="${INK}" stroke-width="2" opacity="${opacity}"/>`;
};

function grate(): string {
  const { a, b, half } = ROOM.grate;
  const box = (h: number, fill: string, extra = '') => face([[a - h, b - h], [a + h, b - h], [a + h, b + h], [a - h, b + h]], fill, extra);
  let o = box(half + 34, '#a9a7c2', line(4)) + box(half, '#120a22', line(3));
  for (let n = -half; n <= half; n += 54) {
    o += face([[a + n - 8, b - half], [a + n + 8, b - half], [a + n + 8, b + half], [a + n - 8, b + half]], '#4f4a6e');
    o += face([[a - half, b + n - 8], [a + half, b + n - 8], [a + half, b + n + 8], [a - half, b + n + 8]], '#5f5a80');
  }
  return o;
}

/** 一座樓梯：藍白相間的踏階，兩側有斜斜的扶手牆 */
function stairs([from, to]: [number, number]): string {
  const { rise, run } = ROOM;
  const steps = 12;
  let o = '';
  for (let i = 0; i < steps; i++) {
    const [a0, a1] = [-run + (run * i) / steps, -run + (run * (i + 1)) / steps];
    const y = rise * (1 - i / steps);
    const next = rise * (1 - (i + 1) / steps);
    o += face([[a0, from, y], [a0, to, y], [a1, to, y], [a1, from, y]], mix('#f2ecff', '#7f8fd8', 0.25 * (1 - i / steps)));
    o += face([[a1, from, y], [a1, to, y], [a1, to, next], [a1, from, next]], i % 2 ? '#3a57b8' : '#4a6fd6');
  }
  const rail = (b: number, w: number) =>
    face([[-run, b + w, rise], [-run, b + w, rise + 96], [30, b + w, 96], [30, b + w, 0], [0, b + w, 0]], '#2b59b8', line(3)) +
    face([[-run, b, rise + 96], [-run, b + w, rise + 96], [30, b + w, 96], [30, b, 96]], '#63a2ff', line(3)) +
    face([[30, b, 96], [30, b + w, 96], [30, b + w], [30, b]], '#3f7fe0', line(3));
  // 靠鏡頭那側的扶手牆一路實心到地面，看得到側面
  return rail(from - 40, 40) + o + face([[-run, to + 40, rise], [0, to + 40, 0], [-run, to + 40, 0]], '#1d3f8f', line(3)) + rail(to, 40);
}

/** 圓頂售票亭 */
function booth(): string {
  const { a, b, r } = ROOM.booth;
  const ring = (y: number, k = 1, n = 28) => Array.from({ length: n }, (_, i) => pt(a + Math.cos((i / n) * 2 * Math.PI) * r * k, b + Math.sin((i / n) * 2 * Math.PI) * r * k, y));
  const flat = (y: number, k: number, fill: string, extra = '') => poly(ring(y, k), fill, extra);
  const span = (y0: number, y1: number, k: number, fill: string, extra = '') => {
    const [low, high] = [ring(y0, k), ring(y1, k)];
    const [l, right] = [low.reduce((m, p, i) => (p[0] < low[m]![0] ? i : m), 0), low.reduce((m, p, i) => (p[0] > low[m]![0] ? i : m), 0)];
    // 只看得到靠鏡頭的半圈：從最左邊經過下方到最右邊
    const front: number[] = [];
    for (let i = right; ; i = (i + 1) % low.length) { front.push(i); if (i === l) break; }
    return poly([...front.map((i) => low[i]!), ...front.reverse().map((i) => high[i]!)], fill, extra);
  };
  const [x, y] = pt(a, b, 150);
  const [, top] = pt(a, b, 330);
  return (
    flat(0, 1.25, INK, 'opacity=".35"') + span(0, 34, 1.12, '#3d3560', line(4)) + flat(34, 1.12, '#5b5185', line(3)) +
    span(34, 100, 1, '#27c4c0', line(4)) + span(100, 222, 1, '#ffe9a0', line(4)) + span(204, 222, 1, '#1f8f9c') +
    `<g transform="translate(${f1(x)} ${f1(y)})"><path d="M-22-24V28M14-22V30" ${line(5)}/><g transform="translate(-4 4) scale(.2)"><circle cx="0" cy="-20" r="66" fill="#8fb8ef" ${line(16)}/><circle cx="-24" cy="-30" r="16" fill="#fffde8" ${line(9)}/><circle cx="24" cy="-34" r="13" fill="#fffde8" ${line(9)}/><path d="M-26 8Q0-8 28 6" fill="none" ${line(10)}/><path d="M-72-50Q0-128 72-50Z" fill="#1c3f8f" ${line(14)}/></g></g>` +
    flat(222, 1.22, '#ff4d6d', line(4)) + span(222, 252, 1.22, '#ff7a90', line(4)) + flat(252, 1.22, '#ff4d6d', line(3)) + flat(272, 0.7, '#ffb52e', line(3)) +
    `<g transform="translate(${f1(x)} ${f1(top - 6)})"><rect x="-46" y="-26" width="92" height="36" rx="9" fill="#1c3f8f" ${line(4)}/><g class="sign"><text x="0" y="1" font-size="26" stroke-width="4">售票亭</text></g></g>`
  );
}

/** 從右上方斜照下來的光 */
const beams = () =>
  [[-330, 0.13], [-60, 0.09]].map(([x, o]) => `<path d="M${x! - 40}-620H${x! + 60}L${x! + 330} 470H${x! - 60}Z" fill="url(#beam)" opacity="${o}"/>`).join('');

export function drawStation(): string {
  let seed = 9;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const vertical = (id: string, y1: number, y2: number, stops: [number, string][]) =>
    `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${y1}" x2="0" y2="${y2}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  return (
    `<defs>${vertical('wall', -420, 220, [[0, '#2a1645'], [0.45, '#6b3a52'], [1, '#b06a4a']])}${vertical('back', -460, 60, [[0, '#120b38'], [0.6, '#22357e'], [1, '#3a56b0']])}` +
    vertical('side', -460, 90, [[0, '#0f0930'], [0.6, '#1b2a68'], [1, '#2b459a']]) + vertical('landing', -140, 60, [[0, '#7f8fd8'], [1, '#b9c0f0']]) + vertical('platform', 0, 260, [[0, '#8d6a62'], [1, '#b08a72']]) +
    vertical('brick', 60, 820, [[0, '#a4627a'], [0.35, '#8a4b66'], [1, '#3a1c3c']]) + vertical('tan', 60, 620, [[0, '#d0aa84'], [0.5, '#b08a72'], [1, '#6a4a58']]) +
    `<linearGradient id="moonlight" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe6ff"/><stop offset="1" stop-color="#5b9bff"/></linearGradient>` +
    `<linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dff2ff"/><stop offset="1" stop-color="#dff2ff" stop-opacity="0"/></linearGradient>` +
    `<radialGradient id="deep"><stop offset="0" stop-color="#ffb060" stop-opacity=".55"/><stop offset="1" stop-color="#ffb060" stop-opacity="0"/></radialGradient>${GLOW}</defs>` +
    `<rect x="-2600" y="-1800" width="5200" height="4200" fill="#120b38"/>` +
    backWall() + arches() + tracks() + tunnel() + sideWall() + landing() + ground(rng) + grate() + stairs(FAR_STAIR) + booth() + stairs(NEAR_STAIR) + beams()
  );
}
