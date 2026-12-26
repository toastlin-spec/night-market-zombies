import { hypot } from './calc';
import type { Spot, Walk } from './types';

/** 沿路線往前走 far 這麼遠，回傳新位置和下一個要走到的點。 */
export function advance(from: Spot, { path, leg }: Walk, far: number, depthScale: number): Spot & { leg: number } {
  let at: Spot = { x: from.x, y: from.y, dist: from.dist };
  for (; leg < path.length; leg++) {
    const to = path[leg]!;
    const gap = hypot(to.x - at.x, to.y - at.y, (to.dist - at.dist) * depthScale);
    if (gap > far) {
      const k = far / gap;
      return { x: at.x + (to.x - at.x) * k, y: at.y + (to.y - at.y) * k, dist: at.dist + (to.dist - at.dist) * k, leg };
    }
    far -= gap;
    at = { ...to };
  }
  return { ...at, leg };
}

/** 兩條邊線之間的一條路；t 是 0 到 1 */
export const between = ([left, right]: [Spot[], Spot[]], t: number): Spot[] =>
  left.map((a, i) => {
    const b = right[i]!;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, dist: a.dist + (b.dist - a.dist) * t };
  });
