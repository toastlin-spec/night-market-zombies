// 用程式畫第十二階段的角色：node scripts/art/draw.mjs [編號...]
// 畫成向量圖，用瀏覽器轉成和 Nano Banana 那批同樣格式的貼圖，寫進 public/art/ 和 src/view/sprites.json。
// 腳底在 512 見方貼圖的 y=470、中線 x=256，1 單位是 1.38 像素。
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire('/')('playwright');

const INK = '#1a0f33';
let serial = 0;
const n = (v) => Math.round(v * 10) / 10;

/* ---------- 共用的畫法：粗邊、兩階陰影 ---------- */

/** 一塊有陰影的形狀：先鋪暗色，再把亮色往右上移，左下就留一道陰影 */
const shape = (d, base, shade, { dx = 9, dy = -7, line = 5.5, inside = '', shine = '' } = {}) => {
  const id = `k${serial++}`;
  return `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})"><path d="${d}" fill="${shade}"/><path d="${d}" fill="${base}" transform="translate(${dx} ${dy})"/>${inside}${shine && `<path d="${shine}" fill="#fff" opacity=".35"/>`}</g>` +
    (line ? `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${line}" stroke-linejoin="round" stroke-linecap="round"/>` : '');
};
/** 手腳：有粗細的線 */
const limb = (d, w, base, shade) =>
  `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w + 11}" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<path d="${d}" fill="none" stroke="${shade}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<path d="${d}" fill="none" stroke="${base}" stroke-width="${w * 0.62}" stroke-linecap="round" stroke-linejoin="round" transform="translate(${n(w * 0.16)} ${n(-w * 0.12)})"/>`;
const line = (d, w = 4, color = INK, extra = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const oval = (x, y, rx, ry = rx) => `M${n(x - rx)} ${y}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`;
const box = (x, y, w, h, r = 8) => `M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`;
const stitch = (x, y, r = 9, turn = 20) => `<g transform="translate(${x} ${y}) rotate(${turn})">${line(`M${-r} ${-r}L${r} ${r}M${r} ${-r}L${-r} ${r}`, 3)}</g>`;

/** 一大一小的圓眼睛 */
const eyes = (x, y, { big = 27, small = 21, gap = 60, look = 4, tint = '#fffbe6', ring = '' } = {}) =>
  [[x - gap / 2, y, big], [x + gap / 2, y - 4, small]].map(([ex, ey, r]) =>
    `${ring && `<ellipse cx="${ex}" cy="${ey}" rx="${r + 7}" ry="${r + 7}" fill="${ring}"/>`}<ellipse cx="${ex}" cy="${ey}" rx="${r}" ry="${r * 1.04}" fill="${tint}" stroke="${INK}" stroke-width="5"/>` +
    `<path d="M${ex - r * 0.72} ${ey + r * 0.35}A${r * 0.8} ${r * 0.8} 0 0 0 ${ex + r * 0.6} ${ey + r * 0.52}" fill="none" stroke="#d8cdb4" stroke-width="${n(r * 0.18)}" stroke-linecap="round" opacity=".7"/>` +
    `<circle cx="${ex + look}" cy="${ey + 2}" r="${n(r * 0.27)}" fill="${INK}"/><circle cx="${ex + look - r * 0.1}" cy="${ey + 2 - r * 0.1}" r="${n(r * 0.08)}" fill="#fff"/>`).join('');

/** 張開的嘴，上面兩顆、下面一顆尖牙 */
const mouth = (x, y, w = 80, h = 40, { tilt = -4 } = {}) => {
  const d = `M${-w / 2} ${-h * 0.32}Q0 ${-h * 0.62} ${w / 2} ${-h * 0.42}Q${w * 0.42} ${h * 0.62} 0 ${h * 0.64}Q${-w * 0.4} ${h * 0.6} ${-w / 2} ${-h * 0.32}Z`;
  const id = `k${serial++}`;
  return `<g transform="translate(${x} ${y}) rotate(${tilt})"><clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" fill="#6d0f2c"/><g clip-path="url(#${id})"><ellipse cx="${w * 0.06}" cy="${h * 0.66}" rx="${w * 0.3}" ry="${h * 0.34}" fill="#c93a56"/>` +
    [[-0.3, -0.5, 1], [0.26, -0.56, 1], [0.02, 0.66, -1]].map(([tx, ty, s]) => `<path d="M${n(w * tx - 9)} ${n(h * ty)}L${n(w * tx)} ${n(h * ty + s * 19)}L${n(w * tx + 9)} ${n(h * ty)}Z" fill="#fffbe6" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`).join('') +
    `</g><path d="${d}" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linejoin="round"/></g>`;
};

/** 三根手指的手 */
const hand = (x, y, turn, base, shade, s = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})">${shape('M-15 -6Q-17 -17 -4 -18Q11 -19 16 -8Q24 -5 21 4Q23 12 14 14Q10 23 1 18Q-9 22 -13 12Q-21 6 -15 -6Z', base, shade, { dx: 4, dy: -4, line: 5 })}${line('M2 17L5 7M14 13L13 4', 3.2)}</g>`;
/** 鞋子，腳尖朝右 */
const shoe = (x, y, turn, base, shade, s = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})">${shape('M-19 -17H8Q12 -8 26 -6Q38 -3 37 9Q36 13 30 13H-17Q-24 12 -23 2Z', base, shade, { dx: 5, dy: -6, line: 5 })}${line('M-21 6H36', 3)}</g>`;

/** 站著走路的人：大頭、小身體。step 是哪一格；各部位可以換掉 */
function person(o, step) {
  const { skin, dark, top, topDark, legs = skin, legsDark = dark, foot = '#3b3350', footDark = '#231c3a', head = {}, sleeve = true, face = {}, arms = {} } = o;
  const { x = 262, y = 206, rx = 84, ry = 88 } = head;
  const bob = step ? 3 : 0;
  // 兩格的手腳互換
  const [far, near] = step ? [[286, 372, 306, 424, 316, 452], [232, 374, 220, 420, 196, 446]] : [[232, 374, 214, 418, 188, 440], [284, 374, 304, 420, 322, 454]];
  const leg = ([a, b, c, d, e, f], tilt) => limb(`M${a} ${b}Q${c} ${d - 14} ${e} ${f - 16}`, 25, legs, legsDark) + shoe(e + 2, f + 4, tilt, foot, footDark);
  const [back, front] = step ? [arms.back ?? 'M208 306Q176 330 186 376', arms.front ?? 'M306 306Q346 328 366 352'] : [arms.back2 ?? arms.back ?? 'M208 306Q168 326 158 370', arms.front2 ?? arms.front ?? 'M306 306Q344 336 352 376'];
  const end = (d) => d.match(/(-?[\d.]+) (-?[\d.]+)$/).slice(1).map(Number);
  const arm = (d, turn) => { const [hx, hy] = end(d); return limb(d, 23, skin, dark) + hand(hx, hy + 6, turn, skin, dark); };
  const cuff = (d) => { const [mx, my] = d.slice(1).split('Q')[0].split(' ').map(Number); const [cx, cy] = d.split('Q')[1].split(' ').map(Number); const p = (t) => [mx + (cx - mx) * t, my + (cy - my) * t]; return limb(`M${mx} ${my}L${p(0.62).map(n).join(' ')}`, 36, top, topDark); };
  const c = (u, v) => `${n(x + rx * u)} ${n(y + ry * v)}`;
  const skull = `M${c(-1, -0.05)}C${c(-1, -0.68)} ${c(-0.68, -1)} ${c(0, -1)}C${c(0.68, -1)} ${c(1, -0.68)} ${c(1, -0.05)}C${c(1, 0.62)} ${c(0.6, 1)} ${c(0.02, 1)}C${c(-0.58, 1)} ${c(-1, 0.6)} ${c(-1, -0.05)}Z`;
  return `<g transform="translate(0 ${bob})">${o.behind?.(step) ?? ''}${arms.hideBack ? '' : arm(back, 60) + (sleeve ? cuff(back) : '')}</g>` +
    leg(step ? near : far, step ? 24 : 26) + leg(step ? far : near, step ? -4 : -6) + `<g transform="translate(0 ${bob})">` +
    (o.torso?.(step) ?? shape('M206 296Q256 280 308 296Q318 340 312 386Q258 396 204 386Q196 340 206 296Z', top, topDark)) + (o.over?.(step) ?? '') +
    (arms.hideFront ? '' : arm(front, -20) + (sleeve ? cuff(front) : '')) + (o.held?.(step) ?? '') +
    `<g transform="rotate(${step ? 3 : -2} ${x} ${y + ry})">${o.nape?.(step) ?? ''}${shape(skull, skin, dark, { dx: 12, dy: -9, inside: `<ellipse cx="${x + rx * 0.62}" cy="${y - ry * 0.62}" rx="15" ry="9" fill="#fff" opacity=".28" transform="rotate(38 ${x + rx * 0.62} ${y - ry * 0.62})"/>` })}` +
    (o.mask ? '' : eyes(x + (face.dx ?? 6), y + (face.dy ?? 4), face) + mouth(x + 10 + (face.dx ?? 0) * 0.4, y + 58, face.w ?? 82, face.h ?? 42) + stitch(x - 62, y + 40, 6)) + (o.hat?.(step) ?? '') + '</g>' + (o.front?.(step) ?? '') + '</g>';
}

/* ---------- 角色 ---------- */
const TEAL = ['#74d8b0', '#4bb091'], PURPLE = ['#b99ae4', '#9172c4'], GREY = ['#b3a9c6', '#8d82a6'], LIME = ['#a5d86e', '#7bb04c'], PINK = ['#f2a7a0', '#d17e80'];
const WOOD = ['#c98d4e', '#9a6130'];

/** 捕手：面罩、護胸、大手套。第三格是舉起手套 */
const catcher = (step) => {
  const guard = step === 2;
  const mitt = (x, y, s, turn) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})">` +
    shape('M-52 20Q-64 -18 -42 -44Q-30 -62 -14 -52Q0 -66 16 -56Q34 -62 42 -42Q62 -32 56 -4Q56 30 34 48Q0 64 -30 50Q-46 44 -52 20Z', '#c8763a', '#8f4a22', { dx: 8, dy: -8 }) +
    shape('M-30 14Q-38 -16 -20 -30Q4 -40 26 -24Q36 0 22 24Q0 38 -20 30Z', '#a85a2a', '#7a3c1a', { dx: 6, dy: -6, line: 4 }) +
    line('M-40 -42L-24 -22M-12 -52L-8 -30M16 -56L12 -30M42 -40L24 -18', 4) + line('M-46 -30Q-30 -40 -14 -36M-10 -40Q4 -46 16 -40M20 -40Q34 -42 46 -26', 3, '#ffd9a0') + '</g>';
  return person({
    skin: PURPLE[0], dark: PURPLE[1], top: '#f3ecd9', topDark: '#cfc3b4', legs: '#e9e2d2', legsDark: '#bfb3ad', foot: '#2c3a68', footDark: '#1b2347', mask: false,
    head: { x: 262, y: 212, rx: 80, ry: 82 },
    arms: guard ? { front: 'M304 306Q330 318 324 300', hideFront: true } : { front: 'M306 306Q350 316 372 340', front2: 'M306 306Q350 330 366 362' },
    over: () => shape('M210 300Q256 284 304 300Q314 340 304 392Q256 408 208 392Q200 340 210 300Z', '#3c5fae', '#27407c', { inside: line('M256 288V404M206 330Q256 344 308 330M206 362Q256 376 308 362', 4) }) +
      [[226, 316], [286, 316], [226, 347], [286, 347]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.5" fill="#ffd93b" stroke="${INK}" stroke-width="2.5"/>`).join(''),
    held: () => (guard ? '' : mitt(step ? 384 : 376, step ? 352 : 378, 0.86, 16)),
    face: { big: 25, small: 20, gap: 56, dy: 0, w: 74, h: 36 },
    hat: () => shape('M180 196Q172 118 262 116Q352 118 344 196Q332 170 262 168Q194 170 180 196Z', '#2f4a92', '#1e3068', { inside: '<path d="M282 122Q330 132 336 176" stroke="#7fa0ea" stroke-width="9" fill="none" stroke-linecap="round" opacity=".7"/>' }) +
      // 面罩的鐵條：外框、兩道橫的、一道直的，眼睛從縫裡露出來
      line('M184 190Q176 268 214 294Q262 314 310 294Q350 268 340 190', 13) + line('M184 190Q176 268 214 294Q262 314 310 294Q350 268 340 190', 6, '#d6dbe8') +
      ['M183 238Q262 256 341 238', 'M264 168V304'].map((d) => line(d, 12) + line(d, 5.5, '#d6dbe8')).join('') +
      shape('M176 178h16v34h-16ZM332 178h16v34h-16Z', '#ffd93b', '#c9992a', { line: 4 }),
    front: () => (guard ? limb('M306 312Q360 330 330 268', 23, ...PURPLE) + mitt(282, 236, 1.5, -6) : ''),
    behind: () => '',
  }, guard ? 0 : step);
};

/** 吉祥物：台灣黑熊布偶裝，胸前有白色 V 字，縫線裂開 */
const mascot = (step) => {
  const fur = ['#3a3552', '#231f38'];
  const bob = step ? 4 : 0;
  const legs = step ? [[214, 392, 196, 446], [298, 392, 320, 452]] : [[216, 392, 208, 452], [298, 392, 326, 442]];
  const paw = (x, y) => shape(oval(x, y, 26, 24), ...fur, { dx: 5, dy: -5 }) + `<ellipse cx="${x + 3}" cy="${y + 4}" rx="11" ry="9" fill="#ff9db0"/>`;
  const [l, r] = step ? [[128, 300], [394, 356]] : [[130, 350], [396, 298]];
  return legs.map(([a, b, c, d]) => limb(`M${a} ${b}L${c} ${d - 18}`, 54, ...fur) + shape(`M${c - 34} ${d + 14}Q${c - 38} ${d - 16} ${c} ${d - 18}Q${c + 44} ${d - 16} ${c + 44} ${d + 14}Z`, ...fur, { dx: 5, dy: -5 })).join('') +
    `<g transform="translate(0 ${bob})">` + limb(`M182 300Q148 ${(300 + l[1]) / 2 + 10} ${l[0]} ${l[1]}`, 46, ...fur) + paw(...l) +
    shape('M168 292Q256 262 346 292Q372 352 344 410Q256 440 170 410Q142 352 168 292Z', ...fur, { dx: 12, dy: -9 }) +
    // 球衣背心，胸前露出 V 字
    shape('M172 300Q214 284 230 288L256 336L284 288Q302 284 342 300Q352 350 340 392Q256 416 174 392Q160 350 172 300Z', '#ff6a4d', '#c9403a', { dx: 10, dy: -8, inside: '<path d="M206 280V420M308 280V420" stroke="#fff3d6" stroke-width="5" opacity=".8"/>' }) +
    shape('M216 280Q236 286 256 318Q276 286 298 280L306 292Q280 312 258 354Q234 312 208 292Z', '#fffbe6', '#d9ceb6', { line: 4.5, dx: 4, dy: -4 }) + stitch(204, 372, 9, 10) +
    limb(`M332 300Q374 ${(300 + r[1]) / 2 + 16} ${r[0]} ${r[1]}`, 46, ...fur) + paw(...r) +
    `<g transform="rotate(${step ? 4 : -3} 256 280)">` +
    [[172, 108], [346, 104]].map(([x, y]) => shape(oval(x, y, 33, 32), ...fur) + `<circle cx="${x + 2}" cy="${y + 3}" r="16" fill="#ff9db0" stroke="${INK}" stroke-width="4"/>`).join('') +
    shape('M144 190Q140 88 258 84Q376 88 374 190Q372 288 258 290Q148 288 144 190Z', ...fur, { dx: 14, dy: -10, inside: '<ellipse cx="330" cy="118" rx="22" ry="11" fill="#fff" opacity=".2" transform="rotate(34 330 118)"/>' }) +
    eyes(258, 168, { big: 33, small: 26, gap: 92, look: 5 }) +
    shape('M200 232Q202 196 262 194Q322 196 324 230Q322 276 262 278Q204 276 200 232Z', '#e9d9bd', '#c4ae90', { dx: 7, dy: -6 }) + mouth(263, 252, 78, 38) + shape('M238 206Q262 194 288 206Q286 226 263 228Q240 226 238 206Z', '#e8476a', '#a92c4c', { line: 4.5, dx: 4, dy: -4 }) + '<ellipse cx="272" cy="208" rx="7" ry="4" fill="#fff" opacity=".7"/>' +
    // 棒球帽
    shape('M170 122Q172 54 258 52Q344 54 346 116Q258 96 170 122Z', '#ffd93b', '#cf9f24', { dx: 10, dy: -8, inside: line('M258 52V104', 4) }) + shape('M250 104Q330 92 388 120Q392 134 374 134Q316 118 252 122Z', '#ff6a4d', '#c9403a', { line: 5 }) + shape(oval(258, 54, 9, 6), '#ff6a4d', '#c9403a', { line: 4 }) +
    line('M160 220Q170 226 176 236M154 232L168 226M160 242L174 234', 3) + '</g></g>';
};

/** 雨傘人：黃色雨衣，傘被吹成開花 */
const umbrella = (step) => person({
  skin: TEAL[0], dark: TEAL[1], top: '#ffd23f', topDark: '#d29a22', legs: TEAL[0], legsDark: TEAL[1], foot: '#e8476a', footDark: '#a92c4c',
  head: { x: 256, y: 232, rx: 74, ry: 74 }, face: { big: 24, small: 19, gap: 54, w: 72, h: 36, dy: 0 },
  arms: { front: 'M302 310Q348 316 344 268', front2: 'M302 310Q348 316 346 274', back: 'M210 310Q170 316 150 340', back2: 'M210 310Q172 330 152 356' },
  torso: () => shape('M208 300Q256 284 304 300Q322 352 334 404Q256 424 180 404Q192 352 208 300Z', '#ffd23f', '#d29a22', { inside: line('M256 292V414', 4) + [320, 350, 380].map((y) => `<circle cx="266" cy="${y}" r="4.5" fill="${INK}"/>`).join('') }),
  hat: () => shape('M176 244Q160 142 256 138Q352 142 336 244Q344 268 326 274Q338 172 256 168Q174 172 186 274Q168 268 176 244Z', '#ffe06b', '#d29a22', { dx: 8, dy: -8 }),
  front: () => {
    const [x, y] = step ? [350, 262] : [352, 268];
    // 傘面往上翻，露出傘骨
    const tilt = step ? 10 : -4;
    return `<g transform="rotate(${tilt} ${x} ${y})">` + line(`M${x} ${y + 34}Q${x} ${y + 54} ${x - 16} ${y + 50}`, 11) + line(`M${x} ${y + 34}Q${x} ${y + 54} ${x - 16} ${y + 50}`, 5, '#ff8c5a') + line(`M${x} ${y + 32}V96`, 11) + line(`M${x} ${y + 32}V96`, 5, '#cfd6e6') +
      shape(`M${x - 118} 40Q${x - 96} 22 ${x - 78} 48Q${x - 52} 20 ${x - 26} 46Q${x} 18 ${x + 26} 46Q${x + 50} 20 ${x + 76} 46Q${x + 92} 24 ${x + 112} 40Q${x + 76} 128 ${x} 134Q${x - 80} 128 ${x - 118} 40Z`, '#e8476a', '#a92c4c', { dx: 8, dy: -8,
        inside: `<path d="M${x - 78} 48Q${x - 52} 20 ${x - 26} 46L${x} 134Z" fill="#fff3d6"/><path d="M${x + 26} 46Q${x + 50} 20 ${x + 76} 46L${x} 134Z" fill="#fff3d6"/>${line(`M${x - 118} 40L${x} 134M${x - 78} 48L${x} 134M${x - 26} 46L${x} 134M${x + 26} 46L${x} 134M${x + 76} 46L${x} 134M${x + 112} 40L${x} 134`, 3.5)}` }) + '</g>' + hand(x - 2, y + 8, -70, ...TEAL, 0.95);
  },
}, step);

/** 飛天招牌：整塊燈箱長了眼睛，斷掉的電線在後面飄 */
const sign = (step) => {
  const flap = step ? 14 : -10;
  return line(`M96 300Q52 ${300 + flap} 30 ${318 - flap}Q44 ${336} 18 ${344 + flap}`, 9) + line(`M96 300Q52 ${300 + flap} 30 ${318 - flap}Q44 ${336} 18 ${344 + flap}`, 3.5, '#5b5478') +
    line(`M100 420Q60 ${430 - flap} 38 ${412 + flap}`, 9) + line(`M100 420Q60 ${430 - flap} 38 ${412 + flap}`, 3.5, '#5b5478') +
    // 斷掉的鐵架
    shape('M392 292L436 276L446 292L404 316ZM392 436L432 452L440 438L402 414Z', '#9aa2bd', '#666e8e', { line: 5 }) +
    `<g transform="rotate(${step ? -4 : 4} 250 366)">` + shape(box(88, 272, 322, 190, 22), '#ff5d7a', '#b92f56', { dx: 10, dy: -9 }) +
    shape(box(108, 292, 282, 150, 12), '#fff6d2', '#e3cd92', { dx: 8, dy: -6 }) +
    [...Array(9)].map((_, i) => [118 + i * 33, 282]).concat([...Array(9)].map((_, i) => [118 + i * 33, 452])).map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="5" fill="${(i + step) % 2 ? '#ffe98a' : '#fff'}" stroke="${INK}" stroke-width="2.5"/>`).join('') +
    `<text x="249" y="332" text-anchor="middle" font-family="WenQuanYi Zen Hei" font-weight="bold" font-size="38" letter-spacing="6" fill="#e0365a" stroke="#e0365a" stroke-width="1.6">營業中</text>` +
    eyes(252, 372, { big: 27, small: 21, gap: 110, look: 6 }) + mouth(252, 398, 84, 46) + stitch(134, 424, 8, 14) + line('M366 300L352 322L366 330L350 350', 3.5) + '</g>';
};

/** 山豬：側面，跑的時候四腳離地 */
const boar = (step) => {
  const fur = ['#8d6248', '#5f3e33'];
  const legs = step
    ? ['M158 400Q118 414 92 440', 'M192 408Q162 436 128 448', 'M308 404Q350 420 376 440', 'M280 412Q312 440 344 452']
    : ['M160 396V446', 'M206 404V452', 'M292 404V450', 'M330 396V444'];
  const hoof = (d) => { const [x, y] = d.match(/([\d.]+)( ([\d.]+))?$/)[0].split(' ').map(Number); return d.includes('V') ? [Number(d.slice(1).split(' ')[0]), Number(d.split('V')[1])] : [x, y]; };
  const lift = step ? -18 : 0;
  return `<g transform="translate(0 ${lift})">` + legs.map((d) => { const [x, y] = hoof(d); return limb(d, 28, ...fur) + shape(`M${x - 17} ${y - 2}H${x + 17}L${x + 20} ${y + 18}H${x - 18}Z`, '#3b2f45', '#241b30', { line: 5 }); }).join('') +
    line(step ? 'M96 330Q66 322 62 296Q76 292 78 306' : 'M98 336Q70 344 60 324Q70 312 80 322', 9) +
    shape('M92 352Q88 268 190 258Q300 240 352 300Q380 352 340 398Q230 440 130 412Q96 396 92 352Z', ...fur, { dx: 12, dy: -10, inside: '<path d="M120 420Q230 392 330 410L330 440H120Z" fill="#c9a183" opacity=".55"/>' }) +
    // 背上的鬃毛
    shape('M118 290Q112 262 132 262Q136 238 160 246Q168 222 194 234Q208 212 232 230Q252 210 270 232Q292 220 300 244L292 268Q200 246 118 290Z', '#4a3040', '#2d1c2b', { dx: 5, dy: -5 }) +
    `<g transform="rotate(${step ? 8 : -2} 330 330)">` + shape('M296 262Q292 226 322 224Q334 240 332 262Z', ...fur, { dx: 5, dy: -5 }) + shape('M352 256Q360 224 386 232Q388 252 374 270Z', ...fur, { dx: 5, dy: -5 }) +
    shape('M270 330Q264 250 340 246Q412 250 420 322Q462 326 466 356Q466 392 420 394Q392 424 336 418Q274 408 270 330Z', ...fur, { dx: 12, dy: -9 }) +
    eyes(350, 306, { big: 25, small: 20, gap: 56, look: 5 }) + shape('M412 328Q462 322 470 354Q470 388 424 390Q404 382 402 356Q402 336 412 328Z', '#f0a08e', '#c46d68', { dx: 6, dy: -5 }) + `<ellipse cx="432" cy="354" rx="6" ry="10" fill="${INK}"/><ellipse cx="454" cy="352" rx="5" ry="9" fill="${INK}"/>` +
    line('M318 380Q360 402 408 386', 5) + shape('M352 392Q346 362 362 350Q376 366 374 392Z', '#fffbe6', '#d2c4a6', { line: 4.5, dx: 4, dy: -3 }) + shape('M392 386Q392 362 406 352Q416 366 410 386Z', '#fffbe6', '#d2c4a6', { line: 4.5, dx: 4, dy: -3 }) + stitch(292, 352, 8, 12) + '</g>' +
    (step ? line('M70 420H34M84 446H40M60 392H36', 6, '#e9dcc8', 'opacity=".85"') : '') + '</g>';
};

/** 飛鼠：張開皮膜滑翔 */
const squirrel = (step) => {
  const fur = ['#b98a5e', '#80563c'];
  const up = step ? 14 : 0;
  return line('', 1) + shape(`M150 ${372 + up}Q86 ${350 - up} 62 ${392 - up * 2}Q58 ${430} 104 ${424 + up}Q134 424 160 404Z`, '#d9b083', '#a87d55', { dx: 6, dy: -6, inside: line(`M84 ${396}Q110 ${392} 140 396`, 4, '#8a5f40') }) +
    shape(`M146 ${340 - up}Q104 ${330 - up} 100 ${316 - up}Q110 ${302 - up} 134 ${312 - up}Q230 ${296 - up} 330 ${312 - up}Q352 ${298 - up} 366 ${314 - up}Q360 ${336} 338 350Q352 ${404 + up} 372 ${428 + up}Q366 ${446 + up} 346 ${440 + up}Q300 ${414} 240 420Q186 ${420} 140 ${446 + up}Q118 ${446 + up} 120 ${428 + up}Q150 ${400} 146 ${340 - up}Z`, '#f2dcb8', '#c8a37c', { dx: 8, dy: -7 }) +
    shape(`M170 382Q166 330 246 322Q318 326 322 376Q310 418 244 418Q178 414 170 382Z`, ...fur, { dx: 8, dy: -7 }) +
    [[124, 314 - up], [350, 314 - up], [134, 438 + up], [354, 432 + up]].map(([x, y]) => shape(oval(x, y, 13, 11), '#ff9db0', '#c96a80', { line: 4.5, dx: 3, dy: -3 })).join('') +
    `<g transform="rotate(${step ? 6 : -4} 330 340)">` + shape('M282 282Q276 254 298 250Q316 262 314 286Z', ...fur, { dx: 4, dy: -4 }) + shape('M364 278Q370 250 390 258Q396 276 382 294Z', ...fur, { dx: 4, dy: -4 }) +
    shape('M264 340Q262 272 336 268Q410 272 410 338Q406 394 336 396Q268 394 264 340Z', ...fur, { dx: 10, dy: -8, inside: '<path d="M286 372Q336 350 392 370Q380 398 336 400Q296 398 286 372Z" fill="#f2dcb8"/>' }) +
    eyes(344, 322, { big: 25, small: 21, gap: 56, look: 5 }) + shape('M334 344Q346 338 358 344Q354 354 346 355Q338 354 334 344Z', '#e8476a', '#a92c4c', { line: 3.5, dx: 2, dy: -2 }) + mouth(346, 370, 46, 24) + stitch(284, 350, 6, 12) + '</g>';
};

/** 泡湯客：頭上摺好的毛巾、圍著浴巾、手上小木盆 */
const bather = (skin, towel, cap) => (step) => person({
  skin: skin[0], dark: skin[1], sleeve: false, top: skin[0], topDark: skin[1], foot: WOOD[0], footDark: WOOD[1],
  torso: () => shape('M212 298Q256 284 302 298Q310 330 306 366H208Q202 330 212 298Z', ...skin) + line('M238 326Q246 332 254 326M266 326Q274 332 282 326', 3) +
    shape('M196 338Q256 354 318 336Q328 376 332 412Q256 428 188 412Q190 372 196 338Z', ...towel, { inside: `<path d="M190 392Q258 410 334 390L334 402Q258 422 190 404Z" fill="#fff" opacity=".75"/>${line('M286 346Q280 382 290 416', 4)}` }) + shape('M272 332Q292 324 304 338Q300 352 282 352Q270 346 272 332Z', ...towel, { line: 4.5, dx: 4, dy: -3 }),
  head: { x: 260, y: 212, rx: 80, ry: 84 }, face: { big: 26, small: 20, gap: 58, w: 78, h: 38 },
  hat: () => '<g transform="translate(0 20)">' + shape('M194 134Q192 104 218 104H308Q330 106 328 136Q262 116 194 134Z', ...cap, { dx: 6, dy: -5, inside: '<path d="M198 122Q262 108 326 124" stroke="#fff" stroke-width="6" fill="none" opacity=".7"/>' }) + shape('M210 106Q212 86 234 86H294Q312 88 310 108Q262 98 210 106Z', ...cap, { dx: 6, dy: -5 }) + '</g>' +
    `<ellipse cx="206" cy="246" rx="15" ry="9" fill="#ff7d86" opacity=".5"/><ellipse cx="322" cy="240" rx="13" ry="8" fill="#ff7d86" opacity=".5"/>`,
  held: () => { const [x, y] = step ? [372, 356] : [358, 384]; return `<g transform="translate(${x} ${y + 12}) rotate(8)">${shape('M-34 -16H34L27 26H-27Z', ...WOOD, { inside: line('M-12 -16L-9 26M12 -16L9 26', 3) + '<path d="M-34 2H34" stroke="#ffd98a" stroke-width="5"/>' })}${shape(oval(0, -16, 34, 9), '#7fd6e8', '#4aa4c4', { line: 4.5, dx: 4, dy: -3 })}</g>`; },
}, step);

/** 木桶人：躲在桶子裡，只露出頭頂的毛巾和眼睛 */
const barrel = (step) => {
  const skin = LIME, bob = step ? 4 : 0, tilt = step ? 4 : -4;
  const legs = step ? [[222, 410, 196, 450, 20], [292, 410, 320, 456, -6]] : [[222, 410, 212, 456, -4], [292, 410, 326, 446, -18]];
  return legs.map(([a, b, c, d, t]) => limb(`M${a} ${b}L${c} ${d - 12}`, 26, ...skin) + shoe(c + 2, d + 2, t, ...WOOD)).join('') + `<g transform="translate(0 ${bob}) rotate(${tilt} 256 420)">` +
    limb('M168 306Q128 320 118 356', 24, ...skin) + hand(116, 362, 70, ...skin) +
    // 頭
    shape('M182 214Q182 128 258 126Q336 128 336 214V260H182Z', ...skin, { dx: 10, dy: -8 }) + eyes(262, 196, { big: 28, small: 22, gap: 64, look: 4 }) +
    shape('M190 140Q188 108 222 106H300Q332 108 328 142Q258 122 190 140Z', '#ff9db0', '#cf6a86', { inside: '<path d="M190 128Q258 110 330 130" stroke="#fff" stroke-width="7" fill="none" opacity=".8"/>' }) + shape('M212 110Q214 88 240 88H286Q308 90 306 112Q258 100 212 110Z', '#ff9db0', '#cf6a86', { dx: 5, dy: -5 }) +
    // 桶子
    shape('M160 240Q256 262 354 240Q376 324 350 418Q256 442 164 418Q138 324 160 240Z', ...WOOD, { dx: 14, dy: -8, inside: line('M196 246Q180 330 200 428M232 252Q222 336 234 432M282 252Q292 336 280 432M318 246Q334 330 314 428', 3.5) + '<path d="M150 276Q256 300 362 276V296Q256 320 150 296ZM150 372Q256 396 362 372V392Q256 416 150 392Z" fill="#8b93ad"/><path d="M150 276Q256 300 362 276M150 372Q256 396 362 372" stroke="#cfd6e6" stroke-width="4" fill="none"/>' + line('M150 298Q256 322 362 298M150 394Q256 418 362 394M150 274Q256 298 362 274M150 370Q256 394 362 370', 3.5) }) +
    shape('M160 240Q256 220 354 240Q256 264 160 240Z', '#5a3520', '#3c2114', { line: 5, dx: 0, dy: 4 }) + shape('M186 238Q182 214 200 212Q216 214 216 244Z', ...skin, { line: 4.5, dx: 3, dy: -3 }) + shape('M300 242Q300 214 316 212Q334 214 330 238Z', ...skin, { line: 4.5, dx: 3, dy: -3 }) +
    mouth(258, 344, 74, 34) + limb('M346 306Q386 316 398 352', 24, ...skin) + hand(400, 358, -20, ...skin) + '</g>';
};

/** 投手魔王：超大隻，舉腳準備投球；第二格是被打到 */
const pitcher = (step) => {
  const skin = PURPLE, wear = ['#f6f0df', '#cdc1b4'], red = ['#ff5a4d', '#b9303f'];
  const hurt = step === 1;
  return `<g transform="translate(-18 6)">` +
    // 後腳站著、前腳抬高
    limb('M252 372Q236 412 226 446', 46, ...wear) + shoe(228, 452, 4, '#2b2440', '#191330', 1.25) +
    limb('M292 366Q366 346 372 384Q374 402 366 420', 44, ...wear) + shoe(372, 424, -18, '#2b2440', '#191330', 1.25) +
    limb('M196 268Q136 246 128 184', 38, ...skin) + limb('M200 268Q172 256 156 238', 52, ...wear) +
    `<circle cx="126" cy="150" r="26" fill="#fffbe6" stroke="${INK}" stroke-width="5.5"/>${line('M110 134Q122 150 112 168M142 134Q130 150 140 168', 3.5, '#e8476a')}` + hand(130, 176, -90, ...skin, 1.4) +
    shape('M190 252Q262 228 330 252Q350 316 326 384Q258 404 200 384Q172 316 190 252Z', ...wear, { dx: 14, dy: -10, inside: '<path d="M214 230V400M246 230V400M280 230V400M312 230V400" stroke="#ff5a4d" stroke-width="3.5" opacity=".55"/>' + `<path d="M186 362H340V382H186Z" fill="#2b2440"/>` }) +
    `<path d="M262 292l9 18 20 3-15 14 4 20-18-10-18 10 4-20-15-14 20-3Z" fill="#ff5a4d" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>` +
    limb('M326 268Q366 292 352 318', 38, ...skin) + limb('M322 268Q350 280 356 294', 52, ...wear) +
    `<g transform="translate(346 330) rotate(-14) scale(1.02)">${shape('M-40 16Q-48 -18 -30 -36Q-18 -48 -4 -40Q12 -50 26 -36Q44 -26 40 0Q38 28 18 38Q-8 46 -26 36Q-38 30 -40 16Z', '#c8763a', '#8f4a22')}${line('M-28 -34L-18 -14M-4 -40L-4 -18M24 -34L12 -14', 4)}</g>` +
    `<g transform="rotate(${hurt ? -9 : 3} 262 240)">` + shape('M176 158Q176 72 264 70Q352 72 352 158Q350 250 264 252Q180 250 176 158Z', ...skin, { dx: 13, dy: -10 }) +
    (hurt ? line('M210 142L250 170M250 142L210 170M290 138L322 164M322 138L290 164', 8) + `<path d="M226 214Q264 186 306 212Q296 238 264 238Q234 238 226 214Z" fill="#6d0f2c" stroke="${INK}" stroke-width="5.5"/>` : eyes(270, 158, { big: 30, small: 24, gap: 66, look: -5 }) + line('M206 122L252 136M334 116L292 132', 9) + mouth(270, 214, 92, 44)) +
    shape('M170 128Q172 48 262 46Q354 48 354 124Q262 104 170 128Z', ...red, { dx: 11, dy: -8, inside: line('M262 46V112M214 54Q206 84 204 118M310 54Q320 84 320 112', 3.5, INK, 'opacity=".6"') }) + shape('M258 110Q346 96 408 128Q412 144 392 144Q330 126 260 130Z', '#2b2440', '#191330', { line: 5.5 }) +
    `<path d="M252 66l5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2Z" fill="#ffd93b" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` + stitch(198, 204, 9, 10) + '</g></g>';
};

/** 颱風眼的臉：一顆氣呼呼的大眼睛 */
const storm = (step) => {
  const hurt = step === 1;
  return shape(oval(256, 256, 150, 146), hurt ? '#ffb3a0' : '#e9f0ff', hurt ? '#d9706a' : '#a9b8e6', { dx: 14, dy: -12, line: 8 }) +
    [...Array(7)].map((_, i) => { const a = (i / 7) * Math.PI * 2 + 0.3; const p = (r, b) => `${n(256 + Math.cos(a + b) * r)} ${n(256 + Math.sin(a + b) * r)}`; return line(`M${p(142, 0)}Q${p(122, 0.1)} ${p(108, -0.06)}`, 4, '#e8476a'); }).join('') +
    shape(oval(262, 260, 86, 86), hurt ? '#ff7a5a' : '#ffcf3b', hurt ? '#b93a3a' : '#d6862a', { dx: 10, dy: -9, line: 6 }) + `<circle cx="264" cy="262" r="${hurt ? 24 : 40}" fill="${INK}"/><circle cx="246" cy="240" r="13" fill="#fff"/><circle cx="284" cy="282" r="6" fill="#fff" opacity=".8"/>` +
    // 上眼皮，看起來很兇
    shape('M100 214Q136 104 258 104Q380 108 412 206Q340 158 262 178Q170 166 100 214Z', '#5a6ab0', '#39457f', { dx: 8, dy: -8, line: 7 });
};
/** 颱風的雲：一團一團繞著轉；第二格是露出來的空隙，裡面是閃電 */
const cloud = (step) => (step
  ? `<circle cx="256" cy="256" r="112" fill="#2a1c55" stroke="${INK}" stroke-width="8"/><circle cx="256" cy="256" r="88" fill="#ffd93b"/><circle cx="256" cy="256" r="66" fill="#fff6c9"/>` + shape('M276 168L206 268H250L232 346L312 236H266Z', '#ff7a3c', '#d2412f', { line: 8 })
  : shape('M96 292Q60 236 118 208Q120 146 188 152Q222 98 288 126Q352 110 376 168Q440 186 426 248Q452 306 392 328Q366 384 300 364Q246 398 202 360Q132 368 96 292Z', '#7f90d4', '#4d5aa0', { dx: 16, dy: -14, line: 8, inside: '<path d="M150 250Q200 190 262 236Q320 200 368 250" stroke="#c4d0ff" stroke-width="12" fill="none" stroke-linecap="round" opacity=".7"/><path d="M190 312Q244 280 300 316" stroke="#39457f" stroke-width="9" fill="none" stroke-linecap="round" opacity=".7"/>' }));

/** 神木魔王：背面、正面、被打 */
const tree = (step) => {
  const bark = ['#8a5f43', '#5a3a30'], moss = ['#6fbf62', '#3f8a4c'];
  const face = step !== 0, hurt = step === 2;
  const grain = 'M206 190Q214 260 198 336M250 176Q246 250 256 322M300 190Q292 262 308 336M228 236Q236 290 226 356M280 250Q276 310 286 362';
  return '<g transform="translate(20.5 37) scale(.92)">' + shape('M108 470Q150 440 160 380Q96 400 74 456Q60 470 108 470ZM404 470Q362 440 352 380Q416 400 438 456Q452 470 404 470Z', ...bark) +
    // 左右兩根樹枝手臂
    limb('M170 262Q96 244 62 170', 34, ...bark) + limb('M96 214Q62 212 40 226', 18, ...bark) + limb('M342 262Q418 244 450 170', 34, ...bark) + limb('M418 214Q450 212 474 226', 18, ...bark) +
    [[60, 158], [452, 158], [36, 226], [478, 226]].map(([x, y]) => shape(`M${x - 32} ${y + 4}Q${x - 40} ${y - 22} ${x - 12} ${y - 26}Q${x + 4} ${y - 44} ${x + 20} ${y - 24}Q${x + 42} ${y - 16} ${x + 28} ${y + 8}Q${x} ${y + 22} ${x - 32} ${y + 4}Z`, ...moss, { dx: 6, dy: -6, line: 5 })).join('') +
    shape('M162 200Q168 128 256 124Q344 128 350 200Q356 330 376 470H136Q156 330 162 200Z', ...bark, { dx: 18, dy: -8, line: 7, inside: line(grain, 5, '#4a2e28', 'opacity=".75"') + (face ? '' : `<ellipse cx="258" cy="268" rx="40" ry="50" fill="#5a3a30"/>${line('M258 238Q288 244 284 274Q278 300 256 296Q236 290 240 270Q246 254 260 260Q270 268 260 278', 5.5)}`) }) +
    // 注連繩改成山友綁的登山布條
    shape('M154 372Q256 392 360 372L364 396Q256 416 150 396Z', '#ffd93b', '#cf9f24', { line: 5 }) + ['#ff5d7a', '#5fd8d0', '#fff3d6', '#ff9a3c'].map((c, i) => shape(`M${186 + i * 42} ${396}l18 2l-3 38l-9 -8l-9 6Z`, c, c, { line: 4.5 })).join('') +
    // 樹冠
    shape('M112 168Q70 126 120 92Q122 40 186 50Q222 8 274 36Q340 14 356 66Q420 74 402 128Q430 176 368 184Q316 208 256 190Q176 208 112 168Z', ...moss, { dx: 14, dy: -12, line: 7, inside: '<path d="M150 118Q196 78 246 104Q300 66 366 112" stroke="#b8ec9a" stroke-width="11" fill="none" stroke-linecap="round" opacity=".7"/>' }) +
    (face ? `<ellipse cx="258" cy="282" rx="86" ry="76" fill="#a87850" opacity=".55"/>` + (hurt ? line('M206 250L246 280M246 250L206 280M276 248L310 276M310 248L276 276', 9) + `<path d="M218 330Q258 298 300 328Q290 356 258 356Q228 356 218 330Z" fill="#4a1022" stroke="${INK}" stroke-width="6"/>`
      : eyes(260, 262, { big: 33, small: 27, gap: 78, look: 0, tint: '#ffe98a' }) + line('M192 222L244 240M326 216L278 236', 11) + mouth(260, 328, 98, 46)) : '') +
    '</g>';
};

/** 溫泉蛋魔王：剝了殼的蛋，看得到蛋黃心；第二格是被打。殼另外畫 */
const egg = (step) => {
  const hurt = step === 1;
  return `<ellipse cx="256" cy="448" rx="150" ry="22" fill="#2f8fae" opacity=".55"/>` + shape('M106 288Q106 60 256 54Q406 60 406 288Q404 446 256 450Q108 446 106 288Z', '#fffdf2', '#dccfc0', { dx: 18, dy: -13, line: 8, inside: '<path d="M320 96Q378 160 376 250" stroke="#fff" stroke-width="16" fill="none" stroke-linecap="round"/><ellipse cx="256" cy="300" rx="104" ry="96" fill="#ffc24a" opacity=".35"/>' }) +
    (hurt ? line('M186 214L236 250M236 214L186 250M286 210L328 244M328 210L286 244', 9) + `<path d="M206 318Q256 280 310 316Q298 350 256 350Q218 350 206 318Z" fill="#6d0f2c" stroke="${INK}" stroke-width="6"/>` : eyes(260, 226, { big: 38, small: 31, gap: 96, look: 4 }) + line('M178 172L238 192M348 164L292 186', 11) + mouth(260, 316, 120, 58)) +
    `<ellipse cx="164" cy="286" rx="22" ry="13" fill="#ff7d86" opacity=".55"/><ellipse cx="352" cy="280" rx="20" ry="12" fill="#ff7d86" opacity=".55"/>`;
};
/** 蛋殼：一片六角形，第二格是裂開的 */
const shell = (step) => shape('M150 176L256 128L362 176L372 318L256 384L140 318Z', step ? '#e9c9a4' : '#f0d2ae', step ? '#a67a58' : '#bb8e68', { dx: 16, dy: -12, line: 9, inside: '<circle cx="210" cy="220" r="11" fill="#b98a63"/><circle cx="300" cy="258" r="8" fill="#b98a63"/><circle cx="246" cy="312" r="9" fill="#b98a63"/><circle cx="316" cy="196" r="6" fill="#b98a63"/>' + (step ? line('M196 150L226 208L200 246L246 288L230 350', 7) : '') });

const SHEETS = {
  'catcher-0': [catcher, 3], 'mascot-0': [mascot, 2], 'umbrella-0': [umbrella, 2], 'sign-0': [sign, 2], 'boar-0': [boar, 2], 'squirrel-0': [squirrel, 2],
  'bather-0': [bather(TEAL, ['#ff8c5a', '#cf5d3c'], ['#fff6e0', '#d6c8b6']), 2], 'bather-1': [bather(PINK, ['#5aa9e6', '#3576b4'], ['#ffe06b', '#cf9f24']), 2], 'barrel-0': [barrel, 2],
  'pitcher-0': [pitcher, 2, 1024], 'storm-0': [storm, 2], 'storm-cloud': [cloud, 2], 'tree-0': [tree, 3, 1024], 'egg-0': [egg, 2, 1024], 'egg-shell': [shell, 2],
};

const only = process.argv.slice(2);
const META = new URL('../../src/view/sprites.json', import.meta.url);
const browser = await chromium.launch();
const page = await browser.newPage();
const done = {};
for (const [id, [draw, frames, size = 512]] of Object.entries(SHEETS)) {
  if (only.length && !only.includes(id)) continue;
  const svgs = Array.from({ length: frames }, (_, i) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">${draw(i)}</svg>`);
  const { data, boxes } = await page.evaluate(async ({ svgs, size }) => {
    const sheet = document.createElement('canvas');
    sheet.width = size * svgs.length;
    sheet.height = size;
    const g = sheet.getContext('2d', { willReadFrequently: true });
    const boxes = [];
    for (const [i, svg] of svgs.entries()) {
      const img = new Image();
      img.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      await img.decode();
      g.save();
      g.beginPath();
      g.rect(i * size, 0, size, size);
      g.clip();
      g.drawImage(img, i * size, 0);
      g.restore();
      const { data } = g.getImageData(i * size, 0, size, size);
      let [x0, y0, x1, y1] = [size, size, 0, 0];
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (data[(y * size + x) * 4 + 3] > 24) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      boxes.push([x0, y0, x1 - x0 + 1, y1 - y0 + 1]);
    }
    const blob = await new Promise((ok) => sheet.toBlob(ok, 'image/webp', 0.9));
    return { data: [...new Uint8Array(await blob.arrayBuffer())], boxes };
  }, { svgs, size });
  writeFileSync(new URL(`../../public/art/${id}.webp`, import.meta.url), Buffer.from(data));
  done[id] = { frames, size, boxes };
  console.log(id, data.length, JSON.stringify(boxes));
}
await browser.close();
const meta = { ...JSON.parse(readFileSync(META, 'utf8')), ...done };
writeFileSync(META, `{\n${Object.entries(meta).map(([id, m]) => `  "${id}": {"frames": ${m.frames}, "size": ${m.size}, "boxes": ${JSON.stringify(m.boxes).replaceAll(',', ', ')}}`).join(',\n')}\n}\n`);
