import { cos, sin } from '../core/calc';
import type { MonsterKind } from './index';

/** 地下車站的鏡頭、尺寸和路線。規則和畫面都用這一份，殭屍才會剛好走在樓梯上、從車門出來。 */

const rad = (deg: number) => (deg * Math.PI) / 180;
/** 鏡頭離地高度、往下傾斜的角度、焦距；整座車站轉了 TURN 度，所以看到的是牆角 */
const HEIGHT = 1389;
const FOCAL = 1200;
const [COS, SIN] = [cos(rad(17)), sin(rad(17))];
const [TURN_COS, TURN_SIN] = [cos(rad(42)), sin(rad(42))];
/** 牆角在地面上的位置 */
const CORNER = { x: -94, z: 3528 };

/** 往下傾斜的鏡頭和正面鏡頭是同一條公式，只差鏡頭高度和地平線位置 */
export const STATION_CAMERA = { eye: HEIGHT / COS, tilt: (FOCAL * SIN) / COS };
export const STATION_DEPTH = FOCAL / COS;

/** 車站座標：a 沿著月台往右下，b 離開月台往左下，y 是離地高度；原點是牆角 */
export function floor(a: number, b: number, y = 0): { x: number; y: number; dist: number } {
  const z = CORNER.z - a * TURN_SIN - b * TURN_COS;
  return { x: CORNER.x + a * TURN_COS - b * TURN_SIN, y: y / COS, dist: (z * COS + (HEIGHT - y) * SIN) / FOCAL };
}

/** 車站各部分的尺寸，單位和怪的身高相同 */
export const ROOM = {
  /** 兩座樓梯在牆邊的範圍（b），以及高度和水平長度 */
  stairs: [[90, 500], [900, 1420]] as [number, number][],
  rise: 480,
  run: 620,
  /** 三個車門中心在月台邊的位置（a）和半寬 */
  doors: [330, 830, 1330],
  doorHalf: 80,
  /** 鐵格柵的中心和半邊長 */
  grate: { a: 640, b: 640, half: 190 },
  booth: { a: 40, b: 700, r: 140 },
  /** 列車寬度（往 b 的負方向）、對面月台和牆的位置 */
  train: { near: -24, far: -270, height: 330 },
  tracks: -300,
  wall: -640,
};

type Walker = MonsterKind | 'crate';
/** 一條路線：左右兩條邊線，怪走在中間的某一條上 */
export interface Route {
  rails: [Spots, Spots];
  kinds: Walker[];
  /** 從車門出來，只有列車開門時才走 */
  door?: true;
  /** 站在小火車上，每秒走多遠；沒寫就照怪自己的步速走 */
  ride?: number;
}
type Spots = { x: number; y: number; dist: number }[];

/** 路線上的一點：a、b、高度，以及往兩側最多偏多少 */
type Way = [a: number, b: number, y: number, da: number, db: number];
const route = (kinds: Walker[], ways: Way[], door?: true): Route => {
  const rail = (side: number) => ways.map(([a, b, y, da, db]) => floor(a + da * side, b + db * side, y));
  return { kinds, rails: [rail(-1), rail(1)], ...(door && { door }) };
};

const { rise, run, stairs, doors } = ROOM;
const down = (i: number): Way[] => {
  const [from, to] = stairs[i]!;
  const [mid, half] = [(from + to) / 2, (to - from) / 2 - 90];
  return [[-run - 60, mid, rise, 0, half], [-run, mid, rise, 0, half], [0, mid, 0, 0, half]];
};
const [BACK, LEFT] = [down(0), down(1)];
/** 走出畫面的地方：正下方、左下、右下 */
const OUT: Record<'mid' | 'left' | 'right', Way> = { mid: [1500, 1560, 0, 200, -180], left: [860, 2130, 0, 120, -108], right: [2160, 960, 0, 120, -108] };
/** 車門放出來的；重複的比較常出現 */
const DOOR: Walker[] = ['office', 'lady', 'office', 'lady', 'office', 'lady', 'bomb'];
const crowd: Walker[] = ['office', 'lady', 'dog', 'bomb', 'fat', 'rugby'];

export const ROUTES: Route[] = [
  route(crowd, [...LEFT, [620, 1130, 0, 160, -144], OUT.mid]),
  route(crowd, [...LEFT, [900, 820, 0, 120, -108], OUT.right]),
  route(crowd, [...BACK, [640, 520, 0, 150, -135], OUT.mid]),
  route(crowd, [...BACK, [380, 860, 0, 100, -90], [640, 1300, 0, 140, -126], OUT.left]),
  // 從右側沿著月台走進來，再轉向鏡頭
  route(['office', 'lady', 'dog', 'crate'], [[2150, 210, 0, 0, 90], [980, 260, 0, 0, 90], [560, 900, 0, 120, -108], OUT.left]),
  route(['lady', 'dog', 'crate'], [[2150, 210, 0, 0, 90], [1250, 420, 0, 0, 90], OUT.mid]),
  // 從左側貼著樓梯腳走進來
  route(['office', 'lady', 'dog', 'crate'], [[110, 2080, 0, 60, -54], [420, 1330, 0, 100, -90], [820, 900, 0, 120, -108], OUT.right]),
  // 小黃橫越車站
  route(['taxi'], [[2300, 520, 0, 80, -72], [1250, 640, 0, 120, -108], [620, 1000, 0, 120, -108], [500, 2300, 0, 100, -90]]),
  route(['taxi'], [[110, 2080, 0, 40, -36], [560, 1150, 0, 120, -108], [1150, 850, 0, 120, -108], [2350, 820, 0, 80, -72]]),
  route(DOOR, [[doors[0]!, -30, 0, 34, 0], [doors[0]!, 150, 0, 60, 0], [700, 760, 0, 120, -108], OUT.mid], true),
  route(DOOR, [[doors[1]!, -30, 0, 34, 0], [doors[1]!, 150, 0, 60, 0], [760, 900, 0, 120, -108], OUT.left], true),
  route(DOOR, [[doors[2]!, -30, 0, 34, 0], [doors[2]!, 150, 0, 60, 0], [1200, 860, 0, 120, -108], OUT.mid], true),
];
