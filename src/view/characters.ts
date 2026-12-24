import type { TargetKind } from '../config';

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
    case 'crate': return crate();
    case 'airdrop': return airdrop();
  }
}

export const CHARACTER_DEFS =
  '<defs><radialGradient id="spark"><stop offset="0" stop-color="#fff6c0"/><stop offset=".4" stop-color="#ffd23f"/><stop offset="1" stop-color="#ff8a00" stop-opacity="0"/></radialGradient></defs>';

/** 選單和結算畫面用的小圖示 */
export const characterIcon = (kind: TargetKind) =>
  `<svg viewBox="${kind === 'fat' ? '-170 -340 350 350' : '-125 -330 260 340'}" aria-hidden="true">${CHARACTER_DEFS}${drawCharacter(kind, SKINS[kind][0]!, 1)}</svg>`;
