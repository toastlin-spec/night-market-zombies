import type { MonsterKind } from './index';
import type { Route } from './station';

/** 正面看的場景共用的路線寫法。 */

export type Walker = MonsterKind | 'crate';
/** 路線上的一點，以及往兩側最多偏多少 */
export type Way = [x: number, y: number, dist: number, spread: number];
export const route = (kinds: Walker[], ways: Way[], door?: true): Route => {
  const edge = (side: number) => ways.map(([x, y, dist, spread]) => ({ x: x + spread * side, y, dist }));
  return { kinds, rails: [edge(-1), edge(1)], ...(door && { door }) };
};
/** 左右對稱的兩條 */
export const pair = (kinds: Walker[], ways: Way[], door?: true): Route[] => [1, -1].map((s) => route(kinds, ways.map(([x, y, dist, spread]) => [x * s, y, dist, spread]), door));

/** 走到最前面，從鏡頭旁邊離開 */
export const OUT = (x: number, spread = 110): Way => [x, 0, 0.86, spread];
