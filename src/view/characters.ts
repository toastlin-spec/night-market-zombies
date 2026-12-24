import { CONFIG, type BossKind, type TargetKind } from '../config';

/** 角色向量圖。原點在兩腳中間，y 往上為負，1 單位等於街道座標 1 單位。 */

export const INK = '#160a2c';
const LINE = `stroke="${INK}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"`;
const LINE5 = LINE.replace('"6"', '"5"');
const LINE4 = LINE.replace('"6"', '"4"');

/** 每種角色的膚色；依 Target.look 挑選 */
export const SKINS: Record<TargetKind, string[]> = {
  office: ['#79d6b0', '#8fb8ef'],
  rider: ['#8fb8ef', '#79d6b0'],
  gas: ['#c59cf0', '#79d6b0'],
  fat: ['#c59cf0'],
  crab: ['#ff6a4d', '#ff9a3d'],
  puffer: ['#ffd65a', '#7fd0e8'],
  crate: ['#c98544'],
  airdrop: ['#c98544'],
};

/** 隊友頭像：藍帽小弟、綠頭巾老闆、紅捲髮阿姨 */
const ALLY_HEADS = [
  `<path d="M8 26a20 19 0 0 1 40 0Z" fill="#5aa9ff" ${LINE4}/><path d="M26 26h30" ${LINE4}/>`,
  `<path d="M8 25a20 19 0 0 1 40 0q-20-7-40 0Z" fill="#7ddf64" ${LINE4}/><path d="M48 24l9-5-1 11Z" fill="#7ddf64" ${LINE4}/>`,
  `<path d="M8 32q-8-9 1-14 0-11 11-9 8-8 16 0 12-2 11 9 9 5 1 14-4-10-20-10T8 32Z" fill="#ff7486" ${LINE4}/>`,
];
export const allyIcon = (i: number): string =>
  `<svg viewBox="0 0 60 56" aria-hidden="true"><circle cx="28" cy="32" r="20" fill="#ffd9b0" ${LINE4}/><circle cx="21" cy="34" r="3" fill="${INK}"/><circle cx="35" cy="34" r="3" fill="${INK}"/><path d="M21 42q7 6 14 0" fill="none" ${LINE4}/>${ALLY_HEADS[i]}</svg>`;

export const WALK_FRAMES = 4;

interface Pose {
  /** 左右腳抬起的高度 */
  left: number;
  right: number;
  /** 手臂擺動角度 */
  swing: number;
  /** 身體左右傾斜角度 */
  lean: number;
  /** 嘴巴張開程度 */
  jaw: number;
}

const pose = (frame: number, lift: number): Pose => {
  const a = (frame / WALK_FRAMES) * Math.PI * 2;
  return {
    left: Math.max(0, Math.sin(a)) * lift,
    right: Math.max(0, -Math.sin(a)) * lift,
    swing: Math.sin(a) * 9,
    lean: Math.sin(a) * 2.5,
    jaw: 1 + Math.cos(a) * 0.14,
  };
};

const eyes = (y: number, big: number, small: number, gap = 26) =>
  `<g ${LINE5}><circle cx="${-gap}" cy="${y}" r="${big}" fill="#fffde8"/><circle cx="${gap}" cy="${y - 3}" r="${small}" fill="#fffde8"/></g>` +
  `<circle cx="${-gap + 4}" cy="${y + 3}" r="6" fill="${INK}"/><circle cx="${gap - 3}" cy="${y + 1}" r="5" fill="${INK}"/>`;

const mouth = (y: number, w: number, h: number) =>
  `<path d="M${-w} ${y}Q0 ${y - 12} ${w} ${y - 4}Q${w - 4} ${y + h} 0 ${y + h + 4}Q${-w} ${y + h} ${-w} ${y}Z" fill="#6b1230" ${LINE5}/>` +
  `<path d="M${-w + 8} ${y - 1}l5 9 6-11ZM${w - 20} ${y - 6}l6 10 6-9ZM-8 ${y + h + 2}l6-10 7 10Z" fill="#fffde8"/>`;

const up = (n: number, body: string) => `<g transform="translate(0 ${-n})">${body}</g>`;
const turn = (deg: number, x: number, y: number, body: string) => `<g transform="rotate(${deg} ${x} ${y})">${body}</g>`;

function office(skin: string, p: Pose): string {
  return (
    up(p.left, `<path d="M-24-62L-28-6h22L-2-62Z" fill="#39406e" ${LINE}/><path d="M-38-6h34v10h-40Z" fill="#241a35" ${LINE}/>`) +
    up(p.right, `<path d="M2-62L6-6h22L24-62Z" fill="#39406e" ${LINE}/><path d="M4-6h34l6 10H4Z" fill="#241a35" ${LINE}/>`) +
    turn(p.lean, 0, -50,
      `<path d="M-34-122Q0-136 34-122L30-56Q0-48-30-56Z" fill="#f4f0ff" ${LINE}/>` +
      `<path d="M-7-124h14l5 46-12 14-12-14Z" fill="#ff4d6d" ${LINE4}/>` +
      turn(p.swing, -30, -108, `<path d="M-32-116Q-74-112-84-86l14 10Q-52-92-30-92Z" fill="${skin}" ${LINE}/>`) +
      turn(p.swing, 30, -108, `<path d="M32-116Q66-124 88-146l10 14Q74-98 32-92Z" fill="${skin}" ${LINE}/>`) +
      turn(-p.lean * 2, 0, -124,
        `<path d="M-62-190Q-66-250 0-252 66-250 62-186 58-126 0-124-58-126-62-190Z" fill="${skin}" ${LINE}/>` +
        `<path d="M-64-206Q-60-262-6-268 58-268 66-208 48-232 30-226 10-240-10-226-34-236-64-206Z" fill="#2b2250" ${LINE}/>` +
        `${eyes(-190, 20, 15)}${mouth(-158, 30, 20 * p.jaw)}<path d="M36-226l14 12M40-212l12-4" ${LINE4}/>`))
  );
}

function rider(skin: string, p: Pose): string {
  return (
    up(p.left, `<path d="M-24-62L-30-4h24L-2-62Z" fill="#2f5f8a" ${LINE}/><path d="M-40-6h36v10h-42Z" fill="#fff4e0" ${LINE}/>`) +
    up(p.right, `<path d="M2-62L6-4h24L24-62Z" fill="#2f5f8a" ${LINE}/><path d="M4-6h36l6 10H4Z" fill="#fff4e0" ${LINE}/>`) +
    turn(p.lean * 1.6, 0, -50,
      `<rect x="-88" y="-158" width="62" height="78" rx="8" fill="#ff7a2e" ${LINE}/><path d="M-78-124h42" stroke="#fff4e0" stroke-width="10"/>` +
      `<path d="M-34-122Q0-134 34-122L30-54Q0-46-30-54Z" fill="#ff9d3b" ${LINE}/>` +
      turn(p.swing * 1.6, 30, -104, `<path d="M30-114Q70-104 92-122l8 16Q66-78 28-90Z" fill="${skin}" ${LINE}/>`) +
      `<path d="M-60-186Q-60-236 0-238 62-236 60-182 56-124 0-122-56-124-60-186Z" fill="${skin}" ${LINE}/>` +
      `<path d="M-68-194Q-70-262 0-266 70-262 70-194Z" fill="#ff7a2e" ${LINE}/><path d="M-68-196h140v12H-68Z" fill="#fff4e0" ${LINE4}/>` +
      `${eyes(-168, 17, 14)}${mouth(-144, 26, 14 * p.jaw)}`)
  );
}

function gas(skin: string, p: Pose): string {
  return (
    up(p.left, `<path d="M-32-52L-38-4h30L-4-52Z" fill="#6a4a8c" ${LINE}/>`) +
    up(p.right, `<path d="M4-52L10-4h30L34-52Z" fill="#6a4a8c" ${LINE}/>`) +
    turn(p.lean * 1.4, 0, -40,
      turn(p.swing, -60, -100, `<path d="M-60-112Q-104-96-106-60l20 6Q-78-82-54-86Z" fill="${skin}" ${LINE}/>`) +
      turn(p.swing, 60, -100, `<path d="M60-112Q104-110 118-142l14 12Q112-78 58-86Z" fill="${skin}" ${LINE}/>`) +
      `<path d="M-66-60V-206Q-66-242 0-244 66-242 66-206V-60Q66-40 0-38-66-40-66-60Z" fill="#c9d0dc" ${LINE}/>` +
      `<path d="M-52-70V-190" stroke="#fff" stroke-width="10" stroke-linecap="round" opacity=".5"/>` +
      `<path d="M-66-206Q-66-242 0-244 66-242 66-206V-196H-66Z" fill="#ff4040" ${LINE}/><path d="M-66-92H66v18H-66Z" fill="#ff4040" ${LINE4}/>` +
      `<rect x="-24" y="-268" width="48" height="26" rx="6" fill="#8a93a5" ${LINE}/><path d="M-36-276h72" ${LINE.replace('"6"', '"11"')}/>` +
      `<path d="M36-276q22-4 26-22" ${LINE} fill="none"/>` +
      `<circle cx="62" cy="-302" r="${16 + p.jaw * 8}" fill="url(#spark)"/><circle cx="62" cy="-302" r="7" fill="#fff"/>` +
      `${eyes(-168, 23, 17, 29)}${mouth(-134, 38, 24 * p.jaw)}`)
  );
}

const skewer = [-296, -268, -240]
  .map((y, i) => `<ellipse cx="154" cy="${y}" rx="21" ry="15" fill="${i % 2 ? '#e0752e' : '#c8552b'}" ${LINE4}/>`)
  .join('');

/** 大胃王：廚師帽、圍裙，手拿烤串。整體縮小一點，帽子才不會超出貼圖 */
function fat(skin: string, p: Pose): string {
  return (
    `<g transform="translate(-8 0) scale(.93)">` +
    up(p.left, `<path d="M-52-46L-56-4h42L-6-42Z" fill="#3b5a7a" ${LINE}/>`) +
    up(p.right, `<path d="M6-42L14-4h42L52-46Z" fill="#3b5a7a" ${LINE}/>`) +
    turn(p.lean * 0.8, 0, -40,
      turn(p.swing, -88, -124, `<path d="M-94-140Q-146-120-150-70l26 4Q-116-100-82-106Z" fill="${skin}" ${LINE}/>`) +
      turn(p.swing * 0.35, 88, -124,
        `<path d="M94-140Q140-150 142-204l24 0Q170-116 84-104Z" fill="${skin}" ${LINE}/>` +
        `<path d="M154-120V-312" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><path d="M154-120V-312" stroke="#e8c48a" stroke-width="5"/>${skewer}`) +
      `<path d="M-98-120Q-96-172 0-174 96-172 98-120 106-40 0-34-106-40-98-120Z" fill="#fff4e0" ${LINE}/>` +
      `<path d="M-62-150Q0-128 62-150L70-60Q0-38-70-60Z" fill="#e8415a" ${LINE}/>` +
      `<path d="M-60-222Q-62-276 0-278 62-276 60-218 70-158 0-154-70-158-60-222Z" fill="${skin}" ${LINE}/>` +
      `<path d="M-50-268Q-86-300-46-322-20-350 6-326 50-346 56-308 80-284 50-266 0-254-50-268Z" fill="#fff" ${LINE}/>` +
      `${eyes(-226, 17, 14)}${mouth(-196, 36, 22 * p.jaw)}`) +
    `</g>`
  );
}

/** 螃蟹：橫著走，兩支大螯舉高 */
function crab(shell: string, p: Pose): string {
  const legs = [-1, 1]
    .flatMap((side) => [0, 1, 2].map((i) => {
      const lift = (i + (side > 0 ? 1 : 0)) % 2 ? p.left : p.right;
      const [x, y] = [side * (58 + i * 7), -52 + i * 12];
      return `<path d="M${x} ${y}L${side * (92 + i * 5)} ${y - 18 - lift}L${side * (104 - i * 14)} ${-lift}" fill="none" stroke="${INK}" stroke-width="17" stroke-linejoin="round" stroke-linecap="round"/><path d="M${x} ${y}L${side * (92 + i * 5)} ${y - 18 - lift}L${side * (104 - i * 14)} ${-lift}" fill="none" stroke="${shell}" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/>`;
    }))
    .join('');
  const claw = (side: number) =>
    turn(side * p.swing * 1.4, side * 70, -84,
      `<path d="M${side * 62}-78L${side * 92}-112" stroke="${INK}" stroke-width="22" stroke-linecap="round"/><path d="M${side * 62}-78L${side * 92}-112" stroke="${shell}" stroke-width="11" stroke-linecap="round"/>` +
      `<path d="M${side * 78}-110Q${side * 62}-150 ${side * 92}-168L${side * 96}-136 ${side * 112}-166Q${side * 132}-138 ${side * 112}-108 ${side * 94}-96 ${side * 78}-110Z" fill="${shell}" ${LINE}/>`);
  return (
    legs + turn(p.lean * 1.5, 0, -40,
      `${claw(-1)}${claw(1)}<path d="M-26-96V-132M26-96V-136" stroke="${INK}" stroke-width="13" stroke-linecap="round"/>` +
      `<path d="M-82-64Q-78-112 0-114 78-112 82-64 66-24 0-22-66-24-82-64Z" fill="${shell}" ${LINE}/>` +
      `<path d="M-60-88Q-30-104 6-104" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity=".5"/><path d="M44-98l12 20M42-84l16-6" ${LINE4}/>` +
      `${eyes(-140, 17, 14)}${mouth(-66, 34, 20 * p.jaw)}`)
  );
}

/** 河豚：圓滾滾、全身是刺，越打越大（大小由核心決定） */
function puffer(skin: string, p: Pose): string {
  const spikes = Array.from({ length: 15 }, (_, i) => {
    const a = (-205 + i * 16.5) * (Math.PI / 180);
    const [cx, cy, r] = [0, -116, 84];
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const f = (n: number) => n.toFixed(1);
    return `<path d="M${f(cx + c * r - s * 11)} ${f(cy + s * r + c * 11)}L${f(cx + c * (r + 24))} ${f(cy + s * (r + 24))}L${f(cx + c * r + s * 11)} ${f(cy + s * r - c * 11)}Z" fill="#fff4e0" ${LINE4}/>`;
  }).join('');
  return (
    up(p.left, `<path d="M-30-40L-34-4h26L-8-36Z" fill="#ff8f5a" ${LINE}/>`) +
    up(p.right, `<path d="M8-36L8-4h26L30-40Z" fill="#ff8f5a" ${LINE}/>`) +
    turn(p.lean * 1.6, 0, -40,
      spikes +
      turn(p.swing * 1.8, -84, -112, `<path d="M-80-126Q-122-146-126-112-124-84-80-98Z" fill="#ff8f5a" ${LINE}/>`) +
      turn(p.swing * 1.8, 84, -112, `<path d="M80-126Q122-146 126-112 124-84 80-98Z" fill="#ff8f5a" ${LINE}/>`) +
      `<circle cx="0" cy="-116" r="86" fill="${skin}" ${LINE}/><path d="M-78-84Q0-52 78-84 58-34 0-32-58-34-78-84Z" fill="#fff8e0"/>` +
      `<g fill="${INK}" opacity=".28"><circle cx="-44" cy="-176" r="9"/><circle cx="-14" cy="-188" r="7"/><circle cx="22" cy="-184" r="10"/><circle cx="52" cy="-168" r="7"/></g>` +
      `<path d="M-58-172Q-40-190-16-194" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".6"/>` +
      `<circle cx="0" cy="-116" r="86" fill="none" ${LINE}/>${eyes(-134, 22, 17, 34)}${mouth(-98, 30, 24 * p.jaw)}`)
  );
}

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
  return lines(INK, 46) + lines('#e8506e', 34) + lines('#ffc2c8', 9, 'stroke-dasharray="1 21"') + holders;
}

/** 一顆章魚燒，圓心在原點、半徑 42；lit 是熱騰騰、打得中的 */
export function drawTakoyaki(lit: boolean): string {
  const [ball, sauce, mayo] = lit ? ['#f0a040', '#7a2f12', '#fffbe0'] : ['#7a5548', '#4a2a2a', '#a8948c'];
  return (
    `<circle r="39" fill="${ball}" ${LINE}/><path d="M-34-12Q-28-38 0-38 28-38 34-12 26 2 16-8 8 8-2-6-14 8-22-6-32 2-34-12Z" fill="${sauce}"/>` +
    `<path d="M-26-20L-14-8-4-24 8-10 18-24 28-12" fill="none" stroke="${mayo}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<circle cx="-12" cy="-30" r="3" fill="#5fbf4a"/><circle cx="12" cy="-32" r="3" fill="#5fbf4a"/><circle r="39" fill="none" ${LINE}/>`
  );
}

/** 章魚燒魔王的身體。原點在球心，半徑約 120 */
export function drawOctopusBody(hurt: boolean): string {
  const face = hurt
    ? `<path d="M-78-22l36 20-36 20M78-22l-36 20 36 20" fill="none" ${LINE.replace('"6"', '"12"')}/><path d="M-38 62Q0 22 38 62 24 84 0 84-24 84-38 62Z" fill="#6b1230" ${LINE}/>`
    : `<g ${LINE}><circle cx="-46" cy="0" r="32" fill="#fffde8"/><circle cx="46" cy="-3" r="28" fill="#fffde8"/></g><circle cx="-37" cy="6" r="12" fill="${INK}"/><circle cx="39" cy="3" r="11" fill="${INK}"/>` +
      `<path d="M-84-42l48 20M84-45l-48 20" ${LINE.replace('"6"', '"12"')}/><path d="M-54 52Q0 34 54 50 48 96 0 100-48 96-54 52Z" fill="#6b1230" ${LINE}/><path d="M-40 48l9 18 11-21ZM22 45l9 20 11-17ZM-9 99l9-19 10 19Z" fill="#fffde8"/>`;
  const flakes = [[-70, -100, -30], [-28, -128, 12], [20, -126, -18], [66, -104, 26]]
    .map(([x, y, a]) => `<path transform="translate(${x} ${y}) rotate(${a})" d="M-22 6Q-12-18 4-6 14-20 24-4 10 12-4 6-14 14-22 6Z" fill="#ffd9b0" ${LINE4}/>`)
    .join('');
  return (
    `<circle r="118" fill="#e0923e" ${LINE}/><path d="M-96 66Q0 128 96 66 70 116 0 118-70 116-96 66Z" fill="#b8682a"/>${flakes}` +
    `<path d="M-112-34Q-96-114 0-118 96-114 112-34 100-8 84-34 74-54 62-40 46-68 24-52 2-38-10-58-28-74-44-46-60-30-74-48-92-6-112-34Z" fill="#6b2a12" ${LINE4}/>` +
    `<path d="M-90-62L-62-92-40-66-14-102 10-74 38-100 58-70 88-84" fill="none" stroke="#fffbe0" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<g fill="#5fbf4a"><circle cx="-66" cy="-72" r="5"/><circle cx="-24" cy="-88" r="5"/><circle cx="22" cy="-94" r="5"/><circle cx="66" cy="-62" r="5"/><circle cx="0" cy="-62" r="4"/></g>` +
    `<circle r="118" fill="none" ${LINE}/>${face}`
  );
}

/** 珍奶魔王。原點在杯底中央，約 360 寬、560 高；hurt 是被打的表情 */
export function drawBoss(hurt: boolean): string {
  const pearls = [[-92, -34], [-48, -26], [-4, -32], [42, -26], [88, -36], [-70, -68], [-24, -64], [22, -68], [66, -70], [-46, -102], [44, -106]]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="21" fill="#2a1512"/><circle cx="${x! - 7}" cy="${y! - 7}" r="5" fill="#fff" opacity=".45"/>`)
    .join('');
  const face = hurt
    ? `<path d="M-86-300l40 22-40 22M86-300l-40 22 40 22" fill="none" ${LINE.replace('"6"', '"13"')}/>` +
      `<path d="M-46-196Q0-246 46-196 30-168 0-168-30-168-46-196Z" fill="#6b1230" ${LINE}/>`
    : `<g ${LINE}><circle cx="-62" cy="-276" r="42" fill="#fffde8"/><circle cx="62" cy="-280" r="36" fill="#fffde8"/></g>` +
      `<circle cx="-50" cy="-268" r="15" fill="${INK}"/><circle cx="52" cy="-272" r="13" fill="${INK}"/>` +
      `<path d="M-112-334l62 26M112-338l-62 26" ${LINE.replace('"6"', '"14"')}/>` +
      `<path d="M-74-206Q0-232 74-210 68-140 0-136-66-140-74-206Z" fill="#6b1230" ${LINE}/>` +
      `<path d="M-58-211l12 24 14-29ZM32-220l12 28 14-24ZM-14-138l12-26 14 26Z" fill="#fffde8"/>`;
  return (
    `<path d="M52-392L92-566l38 9L92-384Z" fill="#ff4d6d" ${LINE}/><path d="M60-430l38 9M72-482l38 9M84-532l38 9" stroke="#fff4e0" stroke-width="9"/>` +
    `<path d="M-150-196Q-214-188-226-128l34 12Q-190-152-140-154Z" fill="#c9905a" ${LINE}/><path d="M150-196Q214-214 238-276l30 22Q236-172 142-154Z" fill="#c9905a" ${LINE}/>` +
    `<path d="M-168-384H168L128-6Q0 14-128-6Z" fill="#e2ad74" ${LINE}/>` +
    `<path d="M-168-384H168L162-330Q80-304 0-330T-162-330Z" fill="#fff1d6" opacity=".9"/>${pearls}` +
    `<path d="M-146-360L-116-60" stroke="#fff" stroke-width="13" stroke-linecap="round" opacity=".55"/>` +
    `<path d="M-168-384H168L128-6Q0 14-128-6Z" fill="none" ${LINE}/>` +
    `<path d="M-182-412Q-150-470 0-472 150-470 182-412Z" fill="#7fe3ff" opacity=".8"/><path d="M-182-412Q-150-470 0-472 150-470 182-412Z" fill="none" ${LINE}/>` +
    `<rect x="-192" y="-416" width="384" height="34" rx="14" fill="#27c4c0" ${LINE}/>${face}`
  );
}

/** 導彈，彈頭朝上，原點在中心 */
export const drawRocket = () =>
  `<path d="M-26 40L-54 74V26L-26-6ZM26 40L54 74V26L26-6Z" fill="#ffb52e" ${LINE}/>` +
  `<path d="M-28 50V-22Q-28-70 0-92 28-70 28-22V50Z" fill="#ff5a3c" ${LINE}/>` +
  `<path d="M-24-40Q-18-72 0-92 18-72 24-40Z" fill="#fff8e0" ${LINE}/><circle cx="0" cy="-8" r="13" fill="#7fe3ff" ${LINE}/>`;

const crate = () =>
  `<path d="M-48-78h96V0h-96Z" fill="#c98544" ${LINE}/><path d="M-48-78l16-20H64L48-78Z" fill="#eab06a" ${LINE}/>` +
  `<path d="M48-78l16-20v76L48 0Z" fill="#9c5f2e" ${LINE}/><path d="M-48-52H48M-48-24H48" stroke="${INK}" stroke-width="4" opacity=".6"/>` +
  `<path d="M6-70l-24 34h16l-6 28 26-38H2Z" fill="#ffe14a" ${LINE4}/>`;

const airdrop = () =>
  `<path d="M-104-196Q-96-292 0-296 96-292 104-196 80-214 54-196 28-214 0-196-28-214-54-196-80-214-104-196Z" fill="#ff4d6d" ${LINE}/>` +
  `<path d="M-54-196Q-46-280 0-296 46-280 54-196 28-214 0-196-28-214-54-196Z" fill="#fff4e0" ${LINE}/>` +
  `<path d="M-100-196L-20-98M-54-196L-8-98M54-196L18-98M100-196L40-98" stroke="${INK}" stroke-width="3.5"/>` +
  crate();

const isWalker = (kind: TargetKind) => kind !== 'crate' && kind !== 'airdrop';
export const framesOf = (kind: TargetKind) => (isWalker(kind) ? WALK_FRAMES : 1);

export function drawCharacter(kind: TargetKind, skin: string, frame = 0): string {
  switch (kind) {
    case 'office': return office(skin, pose(frame, 14));
    case 'rider': return rider(skin, pose(frame, 24));
    case 'gas': return gas(skin, pose(frame, 12));
    case 'fat': return fat(skin, pose(frame, 10));
    case 'crab': return crab(skin, pose(frame, 16));
    case 'puffer': return puffer(skin, pose(frame, 12));
    case 'crate': return crate();
    case 'airdrop': return airdrop();
  }
}

export const CHARACTER_DEFS =
  '<defs><radialGradient id="spark"><stop offset="0" stop-color="#fff6c0"/><stop offset=".4" stop-color="#ffd23f"/><stop offset="1" stop-color="#ff8a00" stop-opacity="0"/></radialGradient></defs>';

/** 選單和結算畫面用的小圖示 */
const ICON_BOX: Partial<Record<TargetKind, string>> = { fat: '-170 -340 350 350', crab: '-140 -190 280 200', puffer: '-135 -235 270 245' };
export const characterIcon = (kind: TargetKind) =>
  `<svg viewBox="${ICON_BOX[kind] ?? '-125 -330 260 340'}" aria-hidden="true">${CHARACTER_DEFS}${drawCharacter(kind, SKINS[kind][0]!, 1)}</svg>`;

/** 選場景卡片上的魔王 */
export const bossIcon = (kind: BossKind) =>
  kind === 'tea'
    ? `<svg viewBox="-250 -590 500 610" aria-hidden="true">${drawBoss(false)}</svg>`
    : `<svg viewBox="-325 -110 650 430" aria-hidden="true">${drawOctopusArms()}${CONFIG.octopus.spots.map(({ u, v }) => `<g transform="translate(${u} ${v})">${drawTakoyaki(true)}</g>`).join('')}<g transform="translate(0 130)">${drawOctopusBody(false)}</g></svg>`;
