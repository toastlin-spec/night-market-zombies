import { CONFIG } from '../config';

/** 用程式畫的零件。角色本身是圖檔，見 sprites.ts。 */

export const INK = '#160a2c';
const LINE = `stroke="${INK}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"`;

/** 章魚燒魔王的八隻觸手。座標就是準星平面，末端對準核心設定的位置 */
export function drawOctopusArms(): string {
  const arms = CONFIG.octopus.spots.map(({ u, v }, i) => {
    const side = Math.sign(u);
    const [x, y] = [side * 60, 150 + (v - 100) * 0.25];
    const bend = i % 2 ? 50 : -30;
    return `M${x} ${y}C${u * 0.55} ${y + bend} ${u * 0.6 + side * 20} ${v + bend * 0.8} ${u} ${v}`;
  });
  const lines = (color: string, width: number, extra = '') => arms.map((d) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" ${extra}/>`).join('');
  const holders = CONFIG.octopus.spots
    .map(({ u, v }) => `<circle cx="${u}" cy="${v}" r="50" fill="#5c2140" ${LINE}/><circle cx="${u}" cy="${v}" r="38" fill="#3a1230"/>`)
    .join('');
  // 由暗到亮疊四層，看起來才是圓的；吸盤有深色的邊
  return (
    lines(INK, 48) + lines('#9c2a4c', 37) + `<g transform="translate(0 -3)">${lines('#e04a6a', 28)}</g><g transform="translate(0 -9)">${lines('#ff8c9c', 9)}</g>` +
    `<g transform="translate(0 5)">${lines('#9c2a4c', 15, 'stroke-dasharray="1 23"')}${lines('#ffd3d2', 10, 'stroke-dasharray="1 23"')}</g>` + holders
  );
}

/** 導彈，彈頭朝上，原點在中心 */
export const drawRocket = () =>
  `<path d="M-26 40L-54 74V26L-26-6ZM26 40L54 74V26L26-6Z" fill="#ffb52e" ${LINE}/>` +
  `<path d="M-28 50V-22Q-28-70 0-92 28-70 28-22V50Z" fill="#ff5a3c" ${LINE}/>` +
  `<path d="M-24-40Q-18-72 0-92 18-72 24-40Z" fill="#fff8e0" ${LINE}/><circle cx="0" cy="-8" r="13" fill="#7fe3ff" ${LINE}/>`;
