import type { MonsterKind } from './index';
import type { Route } from './station';

/** 山城的石階、平台和路線。規則和背景都用這一份，殭屍才會剛好走在石階上。x 是橫向，y 是離地高度，dist 是深度。 */
export const SLOPE = {
  /** 廣場到石階底、第一段石階頂（平台前緣）、平台後緣、第二段石階頂 */
  foot: { y: 0, dist: 1.95 },
  ledge: { y: 330, dist: 2.5 },
  back: { y: 330, dist: 2.95 },
  top: { y: 800, dist: 3.7 },
  /** 石階半寬 */
  half: 250,
  /** 平台後方的拱門、廣場兩側的巷口、礦車軌道和坑口 */
  arch: { x: 560, half: 70, dist: 2.93 },
  lane: { x: 740, dist: 2.17 },
  rail: { x: 760, dist: 1.6 },
};
const { foot, ledge, back, top, arch, lane, rail } = SLOPE;

type Walker = MonsterKind | 'crate';
/** 路線上的一點，以及往兩側最多偏多少 */
type Way = [x: number, y: number, dist: number, spread: number];
const route = (kinds: Walker[], ways: Way[], door?: true): Route => {
  const edge = (side: number) => ways.map(([x, y, dist, spread]) => ({ x: x + spread * side, y, dist }));
  return { kinds, rails: [edge(-1), edge(1)], ...(door && { door }) };
};
/** 左右對稱的兩條 */
const pair = (kinds: Walker[], ways: Way[], door?: true): Route[] => [1, -1].map((s) => route(kinds, ways.map(([x, y, dist, spread]) => [x * s, y, dist, spread]), door));

/** 走過廣場，從鏡頭旁邊離開 */
const OUT = (x: number, spread = 110): Way => [x, 0, 0.86, spread];
const DOWN: Way[] = [[0, ledge.y, ledge.dist, 180], [0, foot.y, foot.dist, 200]];
const crowd: Walker[] = ['tourist', 'miner', 'cracker', 'stilt', 'lion', 'fat'];

export const HILL_ROUTES: Route[] = [
  // 從石階頂端一路走下來，到廣場後散開
  route(crowd, [[0, top.y, top.dist, 150], [0, back.y, back.dist, 170], ...DOWN, OUT(0, 330)]),
  ...pair(crowd, [[0, top.y, top.dist, 150], [0, back.y, back.dist, 170], ...DOWN, OUT(230)]),
  // 從平台後方的拱門走出來
  ...pair(['tourist', 'miner', 'cracker', 'stilt'], [[arch.x, ledge.y, arch.dist, 30], [arch.x - 40, ledge.y, 2.78, 40], [150, ledge.y, 2.68, 60], [90, ledge.y, ledge.dist, 90], [60, foot.y, foot.dist, 120], OUT(-140)]),
  // 從廣場兩側的巷子走進來
  ...pair(['tourist', 'miner', 'lion', 'fat'], [[lane.x, 0, lane.dist, 0], [400, 0, 2.08, 50], [290, 0, 1.4, 90], OUT(170)]),
  // 礦車從左邊坑口開到右邊坑口
  route(['crate'], [[-rail.x, 0, rail.dist, 0], [rail.x, 0, rail.dist, 0]]),
  // 天燈往上飄；重複的在天燈齊放時才出現
  ...pair(['lantern'], [[380, ledge.y, 2.75, 90], [330, 1500, 2.75, 130]]),
  ...pair(['lantern'], [[330, 0, 1.6, 110], [260, 1150, 1.6, 160]]),
  ...pair(['lantern'], [[400, ledge.y, 2.75, 120], [340, 1500, 2.75, 150]], true),
  route(['lantern'], [[0, 0, 1.65, 330], [0, 1150, 1.65, 380]], true),
];
