import type { Target } from './types';

/** 鏡頭離地高度（街道座標） */
export const CAMERA_HEIGHT = 470;

/** 街道座標 → 準星平面。原點是消失點，s 是縮放比例。 */
export function project(x: number, dist: number, y: number): { u: number; v: number; s: number } {
  const s = 1 / dist;
  return { u: x * s, v: (CAMERA_HEIGHT - y) * s, s };
}

type Box = Pick<Target, 'x' | 'y' | 'dist' | 'w' | 'h'>;

export function rectOf(t: Box): { left: number; right: number; top: number; bottom: number } {
  const { u, v, s } = project(t.x, t.dist, t.y);
  return { left: u - (t.w / 2) * s, right: u + (t.w / 2) * s, top: v - t.h * s, bottom: v };
}

/** 準星位置上最靠近玩家的目標。 */
export function pickTarget(targets: readonly Target[], u: number, v: number, radius: number): Target | undefined {
  let best: Target | undefined;
  for (const t of targets) {
    if (best && t.dist >= best.dist) continue;
    const r = rectOf(t);
    if (u >= r.left - radius && u <= r.right + radius && v >= r.top - radius && v <= r.bottom + radius) best = t;
  }
  return best;
}
