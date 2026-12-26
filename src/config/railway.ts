import { OUT, pair, route, type Walker } from './ways';
import type { Route } from './station';

/** 高山小站的尺寸和路線。規則和背景都用這一份。x 是橫向，y 是離地高度，dist 是深度。 */
export const RAIL = {
  /** 棧橋上的鐵軌，殭屍從橋下走出來 */
  bridge: { y: 340, dist: 2.75, x: 1900 },
  /** 平台車的台面高度、前後兩節的距離、每秒開多遠 */
  deck: 58,
  car: 330,
  speed: 430,
  /** 兩側神木的位置和飛鼠起飛的高度 */
  tree: { x: 640, y: 720, dist: 2.35 },
  /** 山路的起點 */
  path: 3.6,
};
const { bridge, deck, speed, tree, path } = RAIL;
const crowd: Walker[] = ['tourist', 'miner', 'cracker', 'boar', 'fat'];

export const RAIL_ROUTES: Route[] = [
  route(crowd, [[0, 0, path, 160], [0, 0, 2.5, 230], OUT(0, 330)]),
  ...pair(crowd, [[330, 0, path, 100], [380, 0, 2.5, 120], [260, 0, 1.6, 120], OUT(170)]),
  ...pair(['tourist', 'boar', 'miner'], [[860, 0, 2.2, 0], [430, 0, 2.05, 50], [280, 0, 1.4, 90], OUT(-100)]),
  // 飛鼠從樹上滑下來，再跑出畫面
  ...pair(['squirrel'], [[tree.x, tree.y, tree.dist, 40], [-120, 60, 1.6, 170], [-220, 0, 1.3, 170], OUT(-300, 60)]),
  ...pair(['crate'], [[860, 0, 1.85, 0], [0, 0, 1.7, 60], [-860, 0, 1.85, 0]]),
  // 平台車上的殭屍跟著小火車從左邊到右邊
  { ...route(['tourist', 'tourist', 'miner', 'tourist', 'cracker'], [[-bridge.x, bridge.y + deck, bridge.dist, 0], [bridge.x, bridge.y + deck, bridge.dist, 0]], true), ride: speed },
];
