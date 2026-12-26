import { OUT, pair, route, type Walker, type Way } from './ways';
import type { Route } from './station';

/** 夜間球場的尺寸和路線。規則和背景都用這一份。x 是橫向，dist 是深度。 */
export const FIELD = {
  /** 全壘打牆：高度，以及三個缺口的中心和半寬 */
  wall: { dist: 3.5, height: 190, gates: [-760, 0, 760], half: 120 },
  /** 兩側休息區出口、投手丘、本壘 */
  dugout: { x: 860, dist: 2.25 },
  mound: { dist: 2.35, r: 190 },
  home: { dist: 1.15 },
};
const { wall, dugout } = FIELD;
const crowd: Walker[] = ['office', 'lady', 'dog', 'catcher', 'gas', 'mascot', 'fat'];
/** 換局時從休息區湧出來的；重複的比較常出現 */
const BENCH: Walker[] = ['office', 'lady', 'office', 'lady', 'office', 'dog', 'catcher'];
const side: Way = [dugout.x, 0, dugout.dist, 0];

export const STADIUM_ROUTES: Route[] = [
  route(crowd, [[0, 0, wall.dist + 0.1, 70], [0, 0, 2.7, 230], [0, 0, 1.7, 260], OUT(0, 330)]),
  ...pair(crowd, [[wall.gates[2]!, 0, wall.dist + 0.1, 70], [520, 0, 2.6, 130], [270, 0, 1.6, 130], OUT(170)]),
  ...pair(['office', 'lady', 'dog', 'catcher', 'gas'], [side, [430, 0, 2.1, 60], [260, 0, 1.45, 90], OUT(-120)]),
  // 道具箱沿著內野的紅土走
  ...pair(['crate'], [[dugout.x, 0, 1.95, 0], [0, 0, 1.75, 60], [-dugout.x, 0, 1.95, 0]]),
  ...pair(BENCH, [side, [400, 0, 2.05, 70], [150, 0, 1.6, 110], OUT(60, 150)], true),
];
