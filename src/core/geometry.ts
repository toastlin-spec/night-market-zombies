import type { MonsterKind, TargetKind } from '../config';
import type { Aim, Spot, Target } from './types';

export const isMonster = (kind: TargetKind): kind is MonsterKind => kind !== 'crate' && kind !== 'airdrop';

/** 鏡頭離地高度（街道座標） */
export const CAMERA_HEIGHT = 470;

/** 街道座標 → 準星平面。原點是消失點，s 是縮放比例。 */
export function project(x: number, dist: number, y: number): { u: number; v: number; s: number } {
  const s = 1 / dist;
  return { u: x * s, v: (CAMERA_HEIGHT - y) * s, s };
}

/** 怪物腰部的離地高度，閃電連到這裡 */
export const WAIST = 135;

type Box = Pick<Target, 'x' | 'y' | 'dist' | 'w' | 'h'>;

export function rectOf(t: Box): { left: number; right: number; top: number; bottom: number } {
  const { u, v, s } = project(t.x, t.dist, t.y);
  return { left: u - (t.w / 2) * s, right: u + (t.w / 2) * s, top: v - t.h * s, bottom: v };
}

export function centerOf(t: Box): Aim {
  const r = rectOf(t);
  return { u: (r.left + r.right) / 2, v: (r.top + r.bottom) / 2 };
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

/** 範圍內的怪物，由近到遠。箱子和空投不算。 */
export function within(targets: readonly Target[], at: Pick<Spot, 'x' | 'dist'>, radius: number, depthScale: number): Target[] {
  const gap = (t: Target) => Math.hypot(t.x - at.x, (t.dist - at.dist) * depthScale);
  return targets.filter((t) => isMonster(t.kind) && gap(t) <= radius).sort((a, b) => gap(a) - gap(b));
}

/** 準星平面上，碰到圓圈的所有怪物，不分遠近。玩家看到的圈就是導彈的範圍。 */
export function inCircle(targets: readonly Target[], u: number, v: number, radius: number): Target[] {
  return targets.filter((t) => {
    if (!isMonster(t.kind)) return false;
    const r = rectOf(t);
    return Math.hypot(Math.max(r.left - u, 0, u - r.right), Math.max(r.top - v, 0, v - r.bottom)) <= radius;
  });
}
