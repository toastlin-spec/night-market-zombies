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
  crate: ['#c98544'],
  airdrop: ['#c98544'],
};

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

const crate = () =>
  `<path d="M-48-78h96V0h-96Z" fill="#c98544" ${LINE}/><path d="M-48-78l16-20H64L48-78Z" fill="#eab06a" ${LINE}/>` +
  `<path d="M48-78l16-20v76L48 0Z" fill="#9c5f2e" ${LINE}/><path d="M-48-52H48M-48-24H48" stroke="${INK}" stroke-width="4" opacity=".6"/>` +
  `<path d="M6-70l-24 34h16l-6 28 26-38H2Z" fill="#ffe14a" ${LINE4}/>`;

const airdrop = () =>
  `<path d="M-104-196Q-96-292 0-296 96-292 104-196 80-214 54-196 28-214 0-196-28-214-54-196-80-214-104-196Z" fill="#ff4d6d" ${LINE}/>` +
  `<path d="M-54-196Q-46-280 0-296 46-280 54-196 28-214 0-196-28-214-54-196Z" fill="#fff4e0" ${LINE}/>` +
  `<path d="M-100-196L-20-98M-54-196L-8-98M54-196L18-98M100-196L40-98" stroke="${INK}" stroke-width="3.5"/>` +
  crate();

const isWalker = (kind: TargetKind) => kind === 'office' || kind === 'rider' || kind === 'gas';
export const framesOf = (kind: TargetKind) => (isWalker(kind) ? WALK_FRAMES : 1);

export function drawCharacter(kind: TargetKind, skin: string, frame = 0): string {
  switch (kind) {
    case 'office': return office(skin, pose(frame, 14));
    case 'rider': return rider(skin, pose(frame, 24));
    case 'gas': return gas(skin, pose(frame, 12));
    case 'crate': return crate();
    case 'airdrop': return airdrop();
  }
}

export const CHARACTER_DEFS =
  '<defs><radialGradient id="spark"><stop offset="0" stop-color="#fff6c0"/><stop offset=".4" stop-color="#ffd23f"/><stop offset="1" stop-color="#ff8a00" stop-opacity="0"/></radialGradient></defs>';

/** 選單和結算畫面用的小圖示 */
export const characterIcon = (kind: TargetKind) =>
  `<svg viewBox="-125 -330 260 340" aria-hidden="true">${CHARACTER_DEFS}${drawCharacter(kind, SKINS[kind][0]!, 1)}</svg>`;
