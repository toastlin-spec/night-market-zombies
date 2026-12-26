import { hypot } from './calc';
import type { GameConfig } from '../config';
import { project } from './geometry';
import type { Aim } from './types';

type Spec = NonNullable<GameConfig['springs']>;

/** 溫泉鄉的開關：射幾下就打開，之後要等一陣子。 */
export class Springs {
  /** 每個開關打中幾下、還要等幾秒 */
  readonly valves: { hits: number; rest: number }[];

  constructor(readonly spec: Spec, private readonly camera: GameConfig['camera']) {
    this.valves = spec.spots.map(() => ({ hits: 0, rest: 0 }));
  }

  /** 前進一格，回傳剛好又能用的 */
  tick(dt: number): number[] {
    return this.valves.flatMap((valve, i) => {
      if (valve.rest <= 0) return [];
      valve.rest = Math.max(0, valve.rest - dt);
      return valve.rest > 0 ? [] : [i];
    });
  }

  /** 開關在準星平面上的位置和半徑 */
  spot(index: number): Aim & { r: number } {
    const { x, y, dist } = this.spec.spots[index]!;
    const { u, v, s } = project(x, dist, y, this.camera);
    return { u, v, r: this.spec.r * s };
  }

  /** 準星對到哪一個還能用的開關；被擋在後面的不算。limit 是前面那隻怪的深度 */
  at(u: number, v: number, slack: number, limit = Infinity): number | undefined {
    const index = this.valves.findIndex(({ rest }, i) => {
      const { r, ...at } = this.spot(i);
      return rest <= 0 && this.spec.spots[i]!.dist < limit && hypot(at.u - u, at.v - v) <= r + slack;
    });
    return index < 0 ? undefined : index;
  }

  /** 準星在任何一個開關上，用過的也算 */
  covers(u: number, v: number, slack: number): boolean {
    return this.valves.some((_, i) => {
      const { r, ...at } = this.spot(i);
      return hypot(at.u - u, at.v - v) <= r + slack;
    });
  }

  /** 打中一下，回傳是不是打開了 */
  hit(index: number): boolean {
    const valve = this.valves[index]!;
    if (++valve.hits < this.spec.need) return false;
    valve.hits = 0;
    valve.rest = this.spec.rest;
    return true;
  }
}
