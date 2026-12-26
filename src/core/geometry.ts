import { hypot } from './calc';
import { CONFIG, type GameConfig, type MonsterKind, type TargetKind, type WeakSpot } from '../config';
import type { Aim, Spot, Target } from './types';

/** 停格、震動用：8 滴血以上才算大怪 */
export const isBig = (kind: TargetKind) => isMonster(kind) && CONFIG.monsters[kind].hp >= 8;
export const isMonster = (kind: TargetKind): kind is MonsterKind => kind !== 'crate' && kind !== 'airdrop';

export type Camera = GameConfig['camera'];
/** 正面看街道的鏡頭；沒有指定時都用它 */
const FRONT = CONFIG.camera;
/** 正面鏡頭離地高度（街道座標） */
export const CAMERA_HEIGHT = FRONT.eye;

/** 街道座標 → 準星平面。正面鏡頭的原點是消失點，s 是縮放比例。 */
export function project(x: number, dist: number, y: number, { eye, tilt }: Camera = FRONT): { u: number; v: number; s: number } {
  const s = 1 / dist;
  return { u: x * s, v: (eye - y) * s - tilt, s };
}

/** 怪物腰部的離地高度，閃電連到這裡 */
export const WAIST = 135;

type Box = Pick<Target, 'x' | 'y' | 'dist' | 'w' | 'h'>;

export function rectOf(t: Box, camera?: Camera): { left: number; right: number; top: number; bottom: number } {
  const { u, v, s } = project(t.x, t.dist, t.y, camera);
  return { left: u - (t.w / 2) * s, right: u + (t.w / 2) * s, top: v - t.h * s, bottom: v };
}

export function centerOf(t: Box, camera?: Camera): Aim {
  const r = rectOf(t, camera);
  return { u: (r.left + r.right) / 2, v: (r.top + r.bottom) / 2 };
}

/** 沿路線走的怪，臉朝前進的方向；圖都畫成朝右。從正面走來的一律朝右 */
export function facesLeft({ walk, x, dist }: Pick<Target, 'walk' | 'x' | 'dist'>): boolean {
  const to = walk?.path[walk.leg];
  return !!to && to.x / to.dist < x / dist;
}

/** 弱點在準星平面上的位置和半徑 */
export function weakAt(t: Target, { x, y, r, leap }: WeakSpot, width: number, leaping = false, camera?: Camera): Aim & { r: number } {
  const { u, v, s } = project(t.x + x * t.w * (facesLeft(t) ? -1 : 1), t.dist, t.y + (leaping ? leap ?? y : y) * t.h, camera);
  // 河豚變大時弱點也跟著變大
  return { u, v, r: r * s * (t.w / width) };
}

/** 準星位置上最靠近玩家的目標。 */
export function pickTarget(targets: readonly Target[], u: number, v: number, radius: number, camera?: Camera): Target | undefined {
  let best: Target | undefined;
  for (const t of targets) {
    if (best && t.dist >= best.dist) continue;
    const r = rectOf(t, camera);
    if (u >= r.left - radius && u <= r.right + radius && v >= r.top - radius && v <= r.bottom + radius) best = t;
  }
  return best;
}

/** 範圍內的怪物，由近到遠。箱子和空投不算。 */
export function within(targets: readonly Target[], at: Spot, radius: number, { depthScale, rise }: Pick<GameConfig['street'], 'depthScale' | 'rise'>): Target[] {
  const gap = (t: Target) => hypot(t.x - at.x, (t.y - at.y) * rise, (t.dist - at.dist) * depthScale);
  return targets.filter((t) => isMonster(t.kind) && gap(t) <= radius).sort((a, b) => gap(a) - gap(b));
}

/** 準星平面上，碰到圓圈的所有怪物，不分遠近。玩家看到的圈就是導彈的範圍。 */
export function inCircle(targets: readonly Target[], u: number, v: number, radius: number, camera?: Camera): Target[] {
  return targets.filter((t) => {
    if (!isMonster(t.kind)) return false;
    const r = rectOf(t, camera);
    return hypot(Math.max(r.left - u, 0, u - r.right), Math.max(r.top - v, 0, v - r.bottom)) <= radius;
  });
}
