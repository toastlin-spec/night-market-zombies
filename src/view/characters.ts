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
  lady: ['#a9d98a', '#8fb8ef'],
  dog: ['#e0a46a', '#b9b4cc'],
  bomb: ['#4a4868'],
  taxi: ['#8fb8ef', '#a9d98a'],
  rugby: ['#93d47c'],
  seer: ['#dfe6bd'],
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

const f = (n: number) => n.toFixed(1);
/** 把顏色調暗；k 是亮度倍數 */
const mix = (color: string, k: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(color.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');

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

/** 女乘客：棕色長髮，兩手往前伸。以下車站的角色都面向右方，往左走時由場景翻面 */
function lady(skin: string, p: Pose): string {
  const hair = '#8a4b2a';
  return (
    `<path d="M-64-196Q-82-110-58-82-34-70-20-96H30Q52-74 62-96 76-130 62-200Z" fill="${mix(hair, 0.72)}" ${LINE}/>` +
    up(p.left, `<path d="M-24-62L-26-8h22L-2-62Z" fill="#3f6fd0" ${LINE}/><path d="M-32-8h30v12h-34Z" fill="${skin}" ${LINE}/>`) +
    up(p.right, `<path d="M2-62L6-8h22L24-62Z" fill="#3f6fd0" ${LINE}/><path d="M4-8h32l4 12H4Z" fill="${skin}" ${LINE}/>`) +
    turn(p.lean, 0, -50,
      `<path d="M-32-120Q0-134 32-120L28-54Q0-46-28-54Z" fill="#ff8f3d" ${LINE}/><path d="M-20-122q20 22 40 0" fill="${skin}" ${LINE4}/>` +
      turn(p.swing, 24, -104, `<path d="M-10-112Q46-116 84-136l10 16Q56-92-8-90Z" fill="${skin}" ${LINE}/>`) +
      turn(-p.swing, 28, -100, `<path d="M26-112Q72-104 104-112l4 18Q66-80 24-88Z" fill="${skin}" ${LINE}/>`) +
      turn(-p.lean * 2, 0, -124,
        `<path d="M-58-190Q-60-246 2-248 62-246 58-186 54-126 2-124-54-126-58-190Z" fill="${skin}" ${LINE}/>` +
        `<path d="M-66-150Q-86-262 4-264 84-260 66-164 58-200 34-218 6-214-14-232-30-196-44-196-48-172-66-150Z" fill="${hair}" ${LINE}/>` +
        `<path d="M-34-242Q-6-256 24-248" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity=".35"/>` +
        `<g transform="translate(8 0)">${eyes(-182, 19, 15, 24)}${mouth(-152, 24, 18 * p.jaw)}</g>`))
  );
}

/** 流浪狗：側面奔跑，耳朵缺一角，身上貼著繃帶 */
function dog(fur: string, p: Pose): string {
  const leg = (x: number, lift: number, back: boolean) =>
    `<path d="M${x} -46L${x + (back ? -8 : 8) + lift * 0.9} ${-8 - lift * 0.5}h16L${x + 22}-46Z" fill="${mix(fur, back ? 0.72 : 1)}" ${LINE5}/>`;
  return (
    leg(-58, p.right, true) + leg(30, p.left, true) +
    turn(p.lean * 1.4, 0, -50,
      `<path d="M-66-78Q-104-96-98-128-78-124-72-104-62-96-54-88Z" fill="${fur}" ${LINE5}/>` +
      `<path d="M-72-66Q-74-98-30-98H34Q58-96 56-60 52-34 14-36H-44Q-70-38-72-66Z" fill="${fur}" ${LINE}/>` +
      `<path d="M-34-97l-8 60 24 1 6-61Z" fill="#fff4e0" ${LINE4}/><path d="M-36-78l22 4M-40-56l24 4" ${LINE4}/>` +
      `<path d="M30-106Q34-136 70-134 104-132 104-104 122-100 118-82 108-66 82-68 40-66 30-106Z" fill="${fur}" ${LINE}/>` +
      `<path d="M38-126Q18-140 22-108 30-86 46-104ZM76-134l12-20 14 10 6 26Z" fill="${mix(fur, 0.6)}" ${LINE5}/><circle cx="116" cy="-96" r="8" fill="${INK}"/>` +
      `<path d="M66-78q22 12 44-2l-6 ${10 * p.jaw}q-16 12-30 2Z" fill="#6b1230" ${LINE4}/><path d="M84-70q2 20 14 ${14 * p.jaw}l6-18Z" fill="#ff7a90" ${LINE4}/><path d="M72-77l5 9 6-6ZM98-78l4 9 6-10Z" fill="#fffde8"/>` +
      `<g ${LINE4}><circle cx="70" cy="-110" r="12" fill="#fffde8"/><circle cx="94" cy="-112" r="9" fill="#fffde8"/></g><circle cx="73" cy="-109" r="4" fill="${INK}"/><circle cx="96" cy="-111" r="4" fill="${INK}"/>` +
      `<path d="M30-94Q34-74 54-66" fill="none" stroke="${INK}" stroke-width="16"/><path d="M30-94Q34-74 54-66" fill="none" stroke="#ff4d6d" stroke-width="8"/>`) +
    leg(-40, p.left, false) + leg(16, p.right, false)
  );
}

/** 炸彈頭：頭是一顆點著引信的炸彈 */
function bomb(iron: string, p: Pose): string {
  return (
    up(p.left, `<path d="M-28-54L-32-6h26L-4-54Z" fill="#3f7a4a" ${LINE}/><path d="M-40-6h36v10h-40Z" fill="#241a35" ${LINE}/>`) +
    up(p.right, `<path d="M4-54L8-6h26L28-54Z" fill="#3f7a4a" ${LINE}/><path d="M6-6h36l4 10H6Z" fill="#241a35" ${LINE}/>`) +
    turn(p.lean * 1.3, 0, -46,
      turn(p.swing, -30, -92, `<path d="M-28-106Q-72-98-86-70l16 10Q-52-80-26-84Z" fill="#8fd07a" ${LINE}/>`) +
      `<path d="M-38-112Q0-122 38-112L34-50Q0-40-34-50Z" fill="#5fae6a" ${LINE}/><path d="M-20-112v34h40v-34" fill="none" ${LINE}/>` +
      turn(p.swing, 30, -92, `<path d="M28-106Q66-112 92-130l10 16Q74-86 28-84Z" fill="#8fd07a" ${LINE}/>`) +
      `<path d="M-20-258h44v-24h-44Z" fill="#6a6890" ${LINE}/><path d="M4-280Q10-312 40-306 58-300 62-318" fill="none" stroke="${INK}" stroke-width="13" stroke-linecap="round"/><path d="M4-280Q10-312 40-306 58-300 62-318" fill="none" stroke="#e8c48a" stroke-width="5" stroke-linecap="round"/>` +
      `<circle cx="64" cy="-316" r="${16 + p.jaw * 8}" fill="url(#spark)"/><circle cx="64" cy="-316" r="7" fill="#fff"/>` +
      `<circle cx="0" cy="-184" r="82" fill="${iron}" ${LINE}/><path d="M-58-216Q-46-248-14-254" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" opacity=".55"/>` +
      `<g transform="translate(8 0)">${eyes(-194, 25, 19, 31)}${mouth(-154, 40, 22 * p.jaw)}</g>`)
  );
}

/** 小黃司機：戴墨鏡，擠在一台小小的計程車裡 */
function taxi(skin: string, p: Pose): string {
  const spin = p.swing * 6;
  const wheel = (x: number) => `<circle cx="${x}" cy="-28" r="30" fill="#241a35" ${LINE}/>` + turn(spin, x, -28, `<circle cx="${x}" cy="-28" r="15" fill="#c9d0dc" ${LINE4}/><path d="M${x - 15}-28h30M${x}-43v30" ${LINE4}/>`);
  const check = Array.from({ length: 9 }, (_, i) => `<path d="M${-112 + i * 24}-${i % 2 ? 62 : 74}h12v12h-12Z" fill="${INK}"/>`).join('');
  return up(p.left * 0.18,
    `<path d="M-104-104V-190" ${LINE.replace('"6"', '"10"')}/><rect x="-136" y="-216" width="62" height="34" rx="8" fill="#fffbe0" ${LINE}/><path d="M-126-207h14v8h-14ZM-98-207h14v8h-14ZM-112-199h14v8h-14Z" fill="#ff4d6d"/>` +
    turn(p.lean * 0.8, 0, -90,
      `<path d="M-52-96Q-58-160 0-164 54-160 50-96Z" fill="#ff7a3d" ${LINE}/><g fill="#fff4e0"><circle cx="-26" cy="-132" r="8"/><circle cx="16" cy="-140" r="8"/><circle cx="34" cy="-116" r="8"/><circle cx="-4" cy="-114" r="8"/></g>` +
      `<path d="M-50-208Q-50-262 6-264 62-262 60-206 58-152 6-150-46-152-50-208Z" fill="${skin}" ${LINE}/>` +
      `<path d="M-54-222Q-60-280 4-282 66-280 64-232 40-250 6-248-30-250-54-222Z" fill="#241a35" ${LINE}/>` +
      `<path d="M-24-226H62L58-198Q42-188 26-202H12Q-6-186-20-200Z" fill="#160a2c" ${LINE4}/><path d="M-12-218l12 14M34-218l10 14" stroke="#7fe3ff" stroke-width="6" stroke-linecap="round"/>` +
      `<g transform="translate(16 0)">${mouth(-180, 24, 14 * p.jaw)}</g>`) +
    `<path d="M-138-34V-96Q-138-108-124-108H62Q78-108 88-98L132-82Q142-78 142-64V-34Z" fill="#ffd23f" ${LINE}/><path d="M-138-50H142V-34H-138Z" fill="#d98e1f" ${LINE4}/>${check}` +
    turn(p.swing * 0.5, 40, -120, `<path d="M30-140Q66-142 82-122l-10 14Q56-122 28-118Z" fill="${skin}" ${LINE}/>`) + `<path d="M72-138l22 34" ${LINE.replace('"6"', '"9"')}/><circle cx="130" cy="-68" r="10" fill="#fffbe0" ${LINE4}/>` +
    wheel(-84) + wheel(86));
}

/** 橄欖球員：頭盔、厚護肩，腳下冒火 */
function rugby(skin: string, p: Pose): string {
  const flame = (x: number, h: number, lean: number) =>
    `<path d="M${x - 26} 6Q${x - 34} ${-h * 0.4} ${x + lean} ${-h}Q${x + 6} ${-h * 0.55} ${x + 28} ${-h * 0.7}Q${x + 36} ${-h * 0.2} ${x + 26} 6Z" fill="#ff7a1e" ${LINE4}/><path d="M${x - 12} 4Q${x - 14} ${-h * 0.28} ${x + lean * 0.4} ${-h * 0.56}Q${x + 14} ${-h * 0.2} ${x + 14} 4Z" fill="#ffe14a"/>`;
  const [a, b] = [70 + p.swing * 3, 70 - p.swing * 3];
  return (
    `<g transform="translate(-12 0)">` + flame(-74, a, -20) + flame(74, b, 14) + flame(-20, b * 0.8, -8) +
    up(p.left, `<path d="M-40-72L-46-8h36L-4-72Z" fill="#fff4e0" ${LINE}/><path d="M-54-8h46v14h-50Z" fill="#241a35" ${LINE}/>`) +
    up(p.right, `<path d="M4-72L10-8h36L40-72Z" fill="#fff4e0" ${LINE}/><path d="M8-8h46l4 14H8Z" fill="#241a35" ${LINE}/>`) +
    flame(30, a * 0.55, 10) +
    turn(p.lean * 1.2, 0, -60,
      turn(p.swing, -66, -140, `<path d="M-84-154Q-124-128-116-84l28 2Q-88-112-62-120Z" fill="${skin}" ${LINE}/>`) +
      `<path d="M-52-150Q0-164 52-150L46-64Q0-52-46-64Z" fill="#e8415a" ${LINE}/><path d="M-12-128h22l-12 24h16l-26 34 8-26h-16Z" fill="#ffe14a" ${LINE4}/>` +
      `<path d="M-34-164Q-92-170-104-128-70-112-34-132ZM34-164Q92-170 104-128 70-112 34-132Z" fill="#ff6f80" ${LINE}/>` +
      turn(p.swing, 66, -140, `<path d="M84-150Q122-142 134-176l22 14Q142-108 70-116Z" fill="${skin}" ${LINE}/><ellipse cx="148" cy="-184" rx="30" ry="19" transform="rotate(-38 148 -184)" fill="#b5652e" ${LINE}/><path d="M134-176l28-18" stroke="#fff4e0" stroke-width="5"/>`) +
      `<path d="M-56-214Q-56-262 4-264 62-262 60-210 58-158 4-156-52-158-56-214Z" fill="${skin}" ${LINE}/><g transform="translate(10 0)">${eyes(-206, 17, 14, 24)}${mouth(-184, 24, 12 * p.jaw)}</g>` +
      `<path d="M-66-192Q-78-292 4-296 78-292 74-226 34-240-14-234-30-222-30-176-52-170-66-192Z" fill="#e8415a" ${LINE}/><path d="M-18-292Q-2-266 0-236L22-238Q20-268 14-295Z" fill="#fff4e0" ${LINE4}/><circle cx="-44" cy="-206" r="9" fill="${INK}"/>` +
      `<path d="M-32-186Q30-166 74-192M-28-168Q30-146 68-172M50-184l-4 28" fill="none" stroke="${INK}" stroke-width="13" stroke-linecap="round"/><path d="M-32-186Q30-166 74-192M-28-168Q30-146 68-172M50-184l-4 28" fill="none" stroke="#fff4e0" stroke-width="6" stroke-linecap="round"/>`) + `</g>`
  );
}

/** 算命仙：瓜皮帽、小圓墨鏡、長袍，一手拿布旗，一手托著會放電的水晶球 */
function seer(skin: string, p: Pose): string {
  const glow = 30 + p.jaw * 12;
  return (
    `<path d="M-122 4V-318" stroke="${INK}" stroke-width="15" stroke-linecap="round"/><path d="M-122 4V-318" stroke="#c9905a" stroke-width="7" stroke-linecap="round"/>` +
    turn(p.swing * 0.5, -122, -306, `<path d="M-166-304H-74V-168L-120-186-166-168Z" fill="#ffd95a" ${LINE}/><circle cx="-120" cy="-246" r="28" fill="#fff" ${LINE5}/><path d="M-120-274a28 28 0 0 1 0 56 14 14 0 0 1 0-28 14 14 0 0 0 0-28Z" fill="${INK}"/><circle cx="-120" cy="-260" r="5" fill="${INK}"/><circle cx="-120" cy="-232" r="5" fill="#fff"/>`) +
    up(p.left, `<path d="M-46-14h42v18h-46Z" fill="#241a35" ${LINE}/>`) + up(p.right, `<path d="M6-14h42l4 18H6Z" fill="#241a35" ${LINE}/>`) +
    turn(p.lean * 0.8, 0, -60,
      `<path d="M-40-160Q0-174 40-160L66-14Q0 6-66-14Z" fill="#6a3fc0" ${LINE}/><path d="M-12-164L-4-6M12-164L6-100-4-60" fill="none" ${LINE5}/><path d="M-60-40Q0-20 62-40L66-16Q0 4-66-16Z" fill="#ffb52e" ${LINE5}/>` +
      `<path d="M-36-154Q-84-150-124-122l10 26Q-76-108-34-116Z" fill="#7d52d6" ${LINE}/><circle cx="-120" cy="-108" r="16" fill="${skin}" ${LINE5}/>` +
      turn(p.swing * 0.6, 40, -140, `<path d="M36-154Q82-148 110-124l-14 26Q70-112 34-116Z" fill="#7d52d6" ${LINE}/><path d="M92-120h40q4 22-20 22t-20-22Z" fill="${skin}" ${LINE5}/>` +
        `<circle cx="112" cy="-150" r="${f(glow + 18)}" fill="url(#orb)"/><circle cx="112" cy="-150" r="34" fill="#8fd4ff" ${LINE}/><circle cx="112" cy="-150" r="25" fill="#b48cff" opacity=".7"/><path d="M104-168l-6 18 14-4-4 20 18-26-13 3 5-13Z" fill="#fffde8"/><path d="M90-160q4-14 14-18" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>`) +
      `<path d="M-54-216Q-54-272 0-274 54-272 54-216 50-172 0-170-50-172-54-216Z" fill="${skin}" ${LINE}/>` +
      `<path d="M-58-242Q-54-300 0-302 54-300 58-242 0-262-58-242Z" fill="#241a35" ${LINE}/><circle cx="0" cy="-306" r="11" fill="#ff4d6d" ${LINE5}/><path d="M-60-246Q0-268 60-246" fill="none" stroke="#ffb52e" stroke-width="7"/>` +
      `<g ${LINE5}><circle cx="-23" cy="-218" r="21" fill="#160a2c"/><circle cx="25" cy="-218" r="21" fill="#160a2c"/><path d="M-3-220h8" /></g><path d="M-34-226l10-6M14-226l10-6" stroke="#b48cff" stroke-width="6" stroke-linecap="round"/>` +
      `<path d="M-3-204l-5 12h11Z" fill="${INK}"/><path d="M-30-188Q0-198 32-188L22-172 12-184 2-170-8-184-18-172Z" fill="#fffde8" ${LINE4}/>` +
      `<path d="M-26-174Q0-184 26-174 20-122 0-104-20-122-26-174Z" fill="#fff" ${LINE5}/><path d="M-8-164l4 34M8-164l-4 34" ${LINE4} opacity=".5"/>`)
  );
}

/** 車站的箱子：長了眼睛和腳，自己會走 */
function walkingBox(p: Pose): string {
  return (
    up(p.left, `<path d="M-32-22V-2h-14v8h30v-28Z" fill="#6f8a2e" ${LINE5}/>`) + up(p.right, `<path d="M14-22V6h30v-8H30v-20Z" fill="#6f8a2e" ${LINE5}/>`) +
    turn(p.lean * 2, 0, -30,
      `<path d="M-50-92h92v76h-92Z" fill="#c8da5c" ${LINE}/><path d="M-50-92l16-18H60L42-92Z" fill="#e6f08a" ${LINE}/><path d="M42-92l18-18v74L42-16Z" fill="#94ab3a" ${LINE}/>` +
      `<path d="M-14-92l14-18h14L0-92v18h-14Z" fill="#fff4e0" ${LINE4}/><g ${LINE4}><circle cx="-24" cy="-56" r="14" fill="#fffde8"/><circle cx="16" cy="-58" r="12" fill="#fffde8"/></g><circle cx="-20" cy="-54" r="5" fill="${INK}"/><circle cx="19" cy="-56" r="5" fill="${INK}"/><path d="M-20-32q14 ${8 * p.jaw} 30-2" fill="none" ${LINE5}/>`)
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

/** 貼圖的種類：車站的箱子會走，畫法和其他場景不同 */
export type ArtKind = TargetKind | 'box';
const isWalker = (kind: ArtKind) => kind !== 'crate' && kind !== 'airdrop';
export const framesOf = (kind: ArtKind) => (isWalker(kind) ? WALK_FRAMES : 1);

export function drawCharacter(kind: ArtKind, skin: string, frame = 0): string {
  switch (kind) {
    case 'office': return office(skin, pose(frame, 14));
    case 'rider': return rider(skin, pose(frame, 24));
    case 'gas': return gas(skin, pose(frame, 12));
    case 'fat': return fat(skin, pose(frame, 10));
    case 'crab': return crab(skin, pose(frame, 16));
    case 'puffer': return puffer(skin, pose(frame, 12));
    case 'lady': return lady(skin, pose(frame, 16));
    case 'dog': return dog(skin, pose(frame, 20));
    case 'bomb': return bomb(skin, pose(frame, 13));
    case 'taxi': return taxi(skin, pose(frame, 16));
    case 'rugby': return rugby(skin, pose(frame, 18));
    case 'seer': return seer(skin, pose(frame, 6));
    case 'box': return walkingBox(pose(frame, 12));
    case 'crate': return crate();
    case 'airdrop': return airdrop();
  }
}

export const CHARACTER_DEFS =
  '<defs><radialGradient id="spark"><stop offset="0" stop-color="#fff6c0"/><stop offset=".4" stop-color="#ffd23f"/><stop offset="1" stop-color="#ff8a00" stop-opacity="0"/></radialGradient>' +
  '<radialGradient id="orb"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#9fd8ff" stop-opacity=".9"/><stop offset="1" stop-color="#8a5cff" stop-opacity="0"/></radialGradient></defs>';

/** 選單和結算畫面用的小圖示 */
const ICON_BOX: Partial<Record<ArtKind, string>> = { fat: '-170 -340 350 350', crab: '-140 -190 280 200', puffer: '-135 -235 270 245', dog: '-120 -170 250 182', taxi: '-155 -300 310 312', bomb: '-120 -345 240 356', rugby: '-140 -310 330 325', seer: '-180 -330 360 345' };
export const characterIcon = (kind: ArtKind) =>
  `<svg viewBox="${ICON_BOX[kind] ?? '-125 -330 260 340'}" aria-hidden="true">${CHARACTER_DEFS}${drawCharacter(kind, kind === 'box' ? '' : SKINS[kind][0]!, 1)}</svg>`;

/** 選場景卡片上的魔王 */
export const bossIcon = (kind: BossKind) =>
  kind === 'seer'
    ? `<svg viewBox="-180 -330 360 345" aria-hidden="true">${CHARACTER_DEFS}${drawCharacter('seer', SKINS.seer[0]!, 1)}</svg>`
    : kind === 'tea'
    ? `<svg viewBox="-250 -590 500 610" aria-hidden="true">${drawBoss(false)}</svg>`
    : `<svg viewBox="-325 -110 650 430" aria-hidden="true">${drawOctopusArms()}${CONFIG.octopus.spots.map(({ u, v }) => `<g transform="translate(${u} ${v})">${drawTakoyaki(true)}</g>`).join('')}<g transform="translate(0 130)">${drawOctopusBody(false)}</g></svg>`;
