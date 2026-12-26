import { OUT, pair, route, type Walker } from './ways';
import type { Route } from './station';

/** 溫泉鄉的尺寸、開關和路線。規則和背景都用這一份。x 是橫向，y 是離地高度，dist 是深度。 */
export const SPA = {
  /** 拱橋：橋頭、橋頂、橋尾 */
  bridge: { far: 3.7, top: { y: 170, dist: 3.15 }, near: 2.6, half: 190 },
  /** 兩側旅館的門口 */
  inn: { x: 800, dist: 2.3 },
};
const { bridge, inn } = SPA;
const crowd: Walker[] = ['bather', 'tourist', 'barrel', 'stilt', 'fat'];

/** 三個溫泉開關；池子在開關旁邊 */
export const SPRINGS = {
  spots: [
    { x: -430, y: 95, dist: 1.95, vent: { x: -250, dist: 1.85 } },
    { x: 330, y: 95, dist: 2.6, vent: { x: 130, dist: 2.45 } },
    { x: 440, y: 95, dist: 1.6, vent: { x: 230, dist: 1.5 } },
  ],
  r: 52, need: 2, rest: 9, delay: 0.35, radius: 360, damage: 4,
};

export const ONSEN_ROUTES: Route[] = [
  // 走過拱橋再散開
  route(crowd, [[0, 0, bridge.far, 130], [0, bridge.top.y, bridge.top.dist, 140], [0, 0, bridge.near, 160], OUT(0, 330)]),
  ...pair(crowd, [[0, 0, bridge.far, 130], [0, bridge.top.y, bridge.top.dist, 140], [0, 0, bridge.near, 160], [220, 0, 1.7, 110], OUT(200)]),
  // 從旅館門口出來
  ...pair(['bather', 'lady', 'tourist', 'barrel', 'fat'], [[inn.x, 0, inn.dist, 0], [420, 0, 2.15, 50], [260, 0, 1.5, 100], OUT(-120)]),
  ...pair(['bather', 'lady'], [[inn.x, 0, 1.75, 0], [360, 0, 1.65, 60], OUT(120)]),
  ...pair(['crate'], [[860, 0, 2.05, 0], [0, 0, 1.9, 60], [-860, 0, 2.05, 0]]),
];
