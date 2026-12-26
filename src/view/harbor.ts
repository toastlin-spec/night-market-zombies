import { createRng } from '../core/rng';
import { INK } from './characters';
import { at, DEPTHS, f1, GLOW, lanterns, mix, poly, sign, stall, type Palette } from './street';

/** 漁港碼頭背景：左邊是海鮮攤，右邊是海和漁船。座標與準星平面相同，原點是消失點。 */

const HARBOR: Palette = {
  fog: '#3a8f9e',
  stalls: ['#ff8f5a', '#27c4c0', '#ffc53d', '#4f8dff'],
  signs: ['魚丸湯', '花枝丸', '蝦捲', '海鮮粥', '烤小卷'],
};
/** 碼頭邊緣的橫向位置；怪從這裡爬上岸 */
const EDGE = 590;
/** 海面比碼頭低多少 */
const TIDE = -70;
const LINE = `stroke="${INK}" stroke-width="7" stroke-linejoin="round"`;

function sky(rng: () => number): string {
  let o = `<rect x="-2400" y="-1600" width="4800" height="1660" fill="url(#sky)"/>`;
  for (let i = 0; i < 150; i++) {
    o += `<circle cx="${f1((rng() * 2 - 1) * 1300)}" cy="${f1(-110 - rng() * 620)}" r="${f1(0.6 + rng() * 1.5)}" fill="#fff" opacity="${f1(0.3 + rng() * 0.6)}"/>`;
  }
  o += `<g transform="translate(-196 -158)"><circle r="78" fill="url(#moon)"/><circle r="42" fill="#fff6d6"/><circle cx="13" cy="-11" r="8" fill="#e6dcae"/><circle cx="-13" cy="12" r="11" fill="#e6dcae"/></g>`;
  // 山城：山坡上層層疊疊的燈火
  o += `<path d="M-2400 10V-60L-1100-90-820-128-600-84-430-118-250-62-120-30-24 0V10Z" fill="#17465e"/><path d="M-2400 10V-20L-900-44-640-66-420-34-210-22-60 4V10Z" fill="#0f3249"/>`;
  for (let i = 0; i < 130; i++) {
    const x = -60 - rng() * 1200;
    const top = Math.min(80, 14 + -x * 0.12);
    o += `<rect x="${f1(x)}" y="${f1(2 - rng() * top)}" width="4" height="4" fill="${i % 4 ? '#ffd77a' : '#ff9d5a'}" opacity=".85"/>`;
  }
  // 防波堤和燈塔
  o += `<path class="beam" d="M330-62L1500-118V-20Z" fill="#fff3b0" opacity=".16"/><path d="M120 8L150-4H1500V8Z" fill="#0f3249"/>`;
  o += `<g><path d="M314-4L320-56H340L346-4Z" fill="#fff4e0"/><path d="M317-34H343L344-20H316ZM319-52H341L342-44H318Z" fill="#ff4d6d"/><rect class="beacon" x="320" y="-68" width="20" height="13" rx="3" fill="#ffe89a"/><path d="M316-68L330-80 344-68Z" fill="#ff4d6d"/><circle cx="330" cy="-62" r="26" fill="url(#glow)" opacity=".7"/></g>`;
  return o;
}

/** 一道道波光，越近越寬 */
function sea(rng: () => number): string {
  let o = `<rect x="-2400" y="6" width="4800" height="2400" fill="url(#sea)"/>`;
  for (let i = 0; i < 120; i++) {
    const t = 0.05 * 1.034 ** i;
    const [x, y] = at(EDGE + 40 + rng() * 1900, t, TIDE);
    o += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1((50 + rng() * 120) * t)}" ry="${f1(Math.max(0.8, 5 * t))}" fill="${i % 3 ? '#8fe3e8' : '#ffd77a'}" opacity="${f1(0.18 + rng() * 0.3)}"/>`;
  }
  return o;
}

function quay(rng: () => number): string {
  const near = 4;
  let o = poly([at(-900, 0.05), at(EDGE, 0.05), at(EDGE, near), at(-900, near)], 'url(#quay)');
  for (let a = 0.07; a < near; a *= 1.42) o += poly([at(-900, a), at(EDGE, a), at(EDGE, a * 1.018), at(-900, a * 1.018)], INK, 'opacity=".28"');
  for (let i = 0; i < 9; i++) {
    const t = 0.3 + rng() * 1.1;
    const [x, y] = at((rng() * 2 - 1) * 400, t);
    o += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1((40 + rng() * 60) * t)}" ry="${f1((9 + rng() * 8) * t)}" fill="#8fd8e8" opacity=".22"/>`;
  }
  // 岸邊的黃黑警示線
  let k = 0;
  for (let a = 0.05; a < near; a *= 1.13) o += poly([at(EDGE - 44, a), at(EDGE, a), at(EDGE, a * 1.13), at(EDGE - 44, a * 1.13)], k++ % 2 ? '#2a2140' : '#ffc53d');
  return o;
}

/** 繫船柱 */
function bollard(t: number): string {
  const [x, y] = at(EDGE - 22, t);
  return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${t.toFixed(3)})"><path d="M-20 0V-46H20V0Z" fill="#e8415a" ${LINE}/><path d="M-32-46Q-34-72 0-74 34-72 32-46Z" fill="#ff6f80" ${LINE}/><path d="M20-20Q90 10 150-30" fill="none" stroke="#e8c48a" stroke-width="9"/></g>`;
}

/** 掛滿集魚燈的漁船，船頭畫著眼睛 */
function boat(t: number, x: number, color: string): string {
  const tint = (c: string) => mix(c, HARBOR.fog, Math.max(0, Math.min(0.55, (0.42 - t) * 1.6)));
  const [cx, cy] = at(x, t, TIDE);
  const bulbs = (y: number, half: number, n: number) =>
    Array.from({ length: n }, (_, i) => -half + (i * 2 * half) / (n - 1))
      .map((bx) => `<circle cx="${f1(bx)}" cy="${y + 20}" r="46" fill="url(#glow)" opacity=".5"/><circle cx="${f1(bx)}" cy="${y + 20}" r="15" fill="#fffbe0"/>`)
      .join('');
  return (
    `<g transform="translate(${f1(cx)} ${f1(cy)}) scale(${t.toFixed(3)})">` +
    `<ellipse cx="0" cy="14" rx="230" ry="26" fill="#ffd77a" opacity=".35"/>` +
    `<path d="M-8-300V-470M-190-404H190M-150-300L-8-452 150-300" fill="none" stroke="${INK}" stroke-width="10"/>` +
    `<path d="M-104-150V-292Q-104-306-90-306H90Q104-306 104-292V-150Z" fill="${tint('#fff4e0')}" ${LINE}/><path d="M-122-306H122L108-334H-108Z" fill="${tint(color)}" ${LINE}/>` +
    `<path d="M-84-280H-10V-222H-84ZM10-280H84V-222H10Z" fill="${tint('#ffe28a')}" ${LINE}/>` +
    `<path d="M-250-186Q0-120 250-186L186 0Q0 34-186 0Z" fill="${tint('#f4f7ff')}" ${LINE}/>` +
    `<path d="M-250-186Q0-120 250-186L236-146Q0-82-236-146Z" fill="${tint(color)}" ${LINE}/><path d="M-200-38Q0 0 200-38L186 0Q0 34-186 0Z" fill="${tint('#c43a4a')}"/>` +
    [-96, 96].map((ex) => `<circle cx="${ex}" cy="-74" r="26" fill="#fff" ${LINE}/><circle cx="${ex + 6}" cy="-70" r="11" fill="${INK}"/>`).join('') +
    bulbs(-404, 176, 7) + `</g>`
  );
}

/** 岸邊掛燈串的燈柱，站在警示線內側，上方伸出一小段橫桿 */
function pole(t: number, height: number): string {
  const [x, y] = at(EDGE - 66, t);
  return `<path d="M${f1(x)} ${f1(y)}V${f1(y - height * t)}H${f1(620 * t)}" fill="none" stroke="${mix('#2a2140', HARBOR.fog, 0.25)}" stroke-width="${f1(14 * t)}" stroke-linejoin="round" stroke-linecap="round"/>`;
}

export function drawHarbor(): string {
  const rng = createRng(41);
  let o =
    `<defs><linearGradient id="sky" gradientUnits="userSpaceOnUse" x1="0" y1="-560" x2="0" y2="40"><stop offset="0" stop-color="#050f2b"/><stop offset=".45" stop-color="#0a2a52"/><stop offset=".78" stop-color="#1f6d88"/><stop offset="1" stop-color="#ffb07a"/></linearGradient>` +
    `<linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f9aa6"/><stop offset=".05" stop-color="#1d6480"/><stop offset=".25" stop-color="#0d3a5c"/><stop offset="1" stop-color="#061c38"/></linearGradient>` +
    `<linearGradient id="quay" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5f98a3"/><stop offset=".07" stop-color="#4a6680"/><stop offset=".3" stop-color="#26334f"/><stop offset="1" stop-color="#121a33"/></linearGradient>` +
    `${GLOW}</defs>` + sky(rng) + sea(rng);
  const boats: [number, number, string][] = [[0.13, 900, '#ff4d6d'], [0.19, 940, '#27c4c0'], [0.28, 900, '#ffb52e'], [0.42, 930, '#4f8dff'], [0.64, 900, '#ff4d6d'], [1.05, 920, '#27c4c0']];
  for (const b of boats) o += boat(...b);
  o += quay(rng);
  for (let t = 0.16; t < 1.6; t *= 1.62) o += bollard(t);
  DEPTHS.forEach((t, row) => { o += stall(HARBOR, t, -1, row); });
  for (const [t, height] of [[0.2, 470], [0.34, 520], [0.56, 520]] as const) o += pole(t, height) + lanterns(t, height, ['#fff3b0', '#ffc86a']);
  DEPTHS.slice(1, 6).forEach((t, n) => { o += sign(HARBOR, t, -1, n); });
  return o;
}
