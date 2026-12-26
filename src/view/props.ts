import { INK } from './characters';

/** 新關卡道具的向量圖：棒球、溫泉開關和水柱、小火車。大小和街道座標相同，y 往下。 */
const edge = (width = 7) => `stroke="${INK}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"`;
const rect = (x: number, y: number, w: number, h: number, fill: string, r = 6, width = 7) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${edge(width)}/>`;

/** 圓心在 (64, 64)，半徑 56 */
export const drawBall = () => {
  const stitches = [-1, 1].map((s) => {
    const x = (a: number) => 64 + s * (74 - Math.cos(a) * 46);
    let o = `<path d="M${64 + s * 38} 18Q${64 + s * 8} 64 ${64 + s * 38} 110" stroke="#e8415a" stroke-width="5" fill="none"/>`;
    for (let a = -0.9; a <= 0.91; a += 0.3) o += `<path d="M${(x(a) - s * 9).toFixed(1)} ${(64 + Math.sin(a) * 52).toFixed(1)}l${s * 15} ${(a * 5).toFixed(1)}" stroke="#e8415a" stroke-width="4" stroke-linecap="round"/>`;
    return o;
  }).join('');
  return `<circle cx="64" cy="64" r="56" fill="#fffdf4" ${edge(8)}/><path d="M22 92A52 52 0 0 0 112 82A60 60 0 0 1 22 92Z" fill="#d9d2e6"/>${stitches}<ellipse cx="46" cy="36" rx="13" ry="7" fill="#fff" transform="rotate(-30 46 36)"/>`;
};

/** 轉盤中心在 (66, 66)，往下接水管到地面 */
export const drawValve = () => {
  let o = rect(54, 76, 24, 92, '#8b93ad', 4) + rect(44, 148, 44, 22, '#6f7590', 5) + rect(48, 100, 36, 14, '#a9b1c8', 4, 5);
  o += `<circle cx="66" cy="66" r="50" fill="none" stroke="${INK}" stroke-width="27"/><circle cx="66" cy="66" r="50" fill="none" stroke="#e8415a" stroke-width="15"/><path d="M26 44A46 46 0 0 1 72 18" stroke="#ff9aa8" stroke-width="6" fill="none" stroke-linecap="round"/>`;
  for (let i = 0; i < 4; i++) {
    const [x, y] = [66 + Math.cos(i * Math.PI / 2 + 0.785) * 44, 66 + Math.sin(i * Math.PI / 2 + 0.785) * 44].map((n) => n.toFixed(1));
    o += `<path d="M66 66L${x} ${y}" stroke="${INK}" stroke-width="20"/><path d="M66 66L${x} ${y}" stroke="#e8415a" stroke-width="9"/>`;
  }
  // 中間的溫泉記號
  return o + `<circle cx="66" cy="66" r="23" fill="#fff8e0" ${edge(6)}/><path d="M53 70q13 13 26 0M58 64q-4-5 0-9M66 62q-4-6 0-11M74 64q-4-5 0-9" stroke="#e8415a" stroke-width="4.5" fill="none" stroke-linecap="round"/>`;
};

/** 水柱：底部中央是噴口 */
export const drawGeyser = () =>
  '<defs><linearGradient id="w" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#58c8e0"/><stop offset=".6" stop-color="#b9f4ff"/><stop offset="1" stop-color="#fff"/></linearGradient></defs>' +
  `<path d="M44 256Q60 150 30 96Q4 92 12 62Q-2 40 24 30Q30 4 60 14Q80 -6 104 12Q132 2 138 30Q164 36 152 62Q160 92 132 98Q104 152 120 256Z" fill="url(#w)" ${edge(8)}/>` +
  '<path d="M66 250Q78 150 64 84M96 250Q88 160 104 92" stroke="#fff" stroke-width="9" fill="none" stroke-linecap="round" opacity=".8"/><circle cx="50" cy="48" r="12" fill="#fff" opacity=".8"/><circle cx="106" cy="42" r="9" fill="#fff" opacity=".8"/>';

const wheel = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#4a4f6a" ${edge(7)}/><circle cx="${x}" cy="${y}" r="${r * 0.45}" fill="#ffd23f" ${edge(4)}/>`;

/** 平台車：輪子底下是 y = 316，台面是 258 */
export const drawCar = () => {
  let o = rect(-4, 282, 22, 12, '#4a4f6a', 3, 5) + rect(332, 282, 22, 12, '#4a4f6a', 3, 5) + wheel(80, 293, 23) + wheel(270, 293, 23);
  o += rect(12, 256, 326, 28, '#a8683c', 5) + '<path d="M18 263H332" stroke="#d99a5e" stroke-width="6" stroke-linecap="round"/>';
  for (let x = 66; x < 330; x += 54) o += `<path d="M${x} 260V281" stroke="${INK}" stroke-width="4" opacity=".6"/>`;
  // 前後的護欄
  for (const x of [18, 326]) o += rect(x - 6, 206, 12, 54, '#c98d4e', 3, 5);
  return o;
};

/** 小火車頭，朝右 */
export const drawEngine = () => {
  let o = rect(-4, 282, 24, 12, '#4a4f6a', 3, 5);
  // 駕駛室
  o += rect(26, 112, 118, 160, '#c0383f', 8, 8) + rect(12, 92, 146, 26, '#33405f', 8, 8) + rect(50, 140, 70, 56, '#ffe9a0', 6, 6) + '<path d="M85 142V194" stroke="#160a2c" stroke-width="5"/>';
  // 鍋爐
  o += rect(140, 150, 166, 104, '#2f3a5c', 26, 8) + '<path d="M156 168H284" stroke="#6d80b8" stroke-width="9" stroke-linecap="round"/>';
  for (const x of [184, 236]) o += rect(x, 148, 12, 108, '#ffd23f', 2, 4);
  // 煙囪、汽笛、頭燈
  o += rect(252, 78, 34, 76, '#2f3a5c', 4, 8) + rect(240, 58, 58, 26, '#c0383f', 8, 8) + rect(192, 118, 28, 34, '#ffd23f', 10, 7);
  o += `<circle cx="306" cy="182" r="19" fill="#fff6c0" ${edge(7)}/>` + '<circle cx="302" cy="177" r="6" fill="#fff"/>';
  o += rect(18, 250, 304, 26, '#c0383f', 5, 8) + `<path d="M318 274L346 306H290Z" fill="#ffd23f" ${edge(7)}/>`;
  o += wheel(76, 283, 33) + wheel(164, 283, 33) + wheel(248, 290, 25);
  return o + `<path d="M76 283H164" stroke="${INK}" stroke-width="15" stroke-linecap="round"/><path d="M76 283H164" stroke="#cfd6e6" stroke-width="7" stroke-linecap="round"/>`;
};
