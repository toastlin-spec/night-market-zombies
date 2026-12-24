import { describe, expect, it } from 'vitest';
import { SCENES } from '../src/config';
import { Train } from '../src/core/train';
import type { Point } from '../src/view/effects';
import { layoutFor } from '../src/view/layout';
import { TrainView } from '../src/view/train';

/** 只記下畫了哪些多邊形 */
const paper = () => {
  let shapes: Point[][] = [];
  const g = { clear: () => { shapes = []; return g; }, fillStyle: () => g, lineStyle: () => g, strokePoints: () => g, fillPoints: (p: Point[]) => { shapes.push(p); return g; } };
  return { g: g as never, shapes: () => shapes };
};

describe('列車的畫面', () => {
  const spec = SCENES.station.train!;

  it('進站到開走的每一刻，都不會跑到鏡頭後面蓋住整個畫面', () => {
    for (const [w, h] of [[1280, 720], [390, 664], [2560, 1080]] as const) {
      const layout = layoutFor(w, h);
      const { g, shapes } = paper();
      const view = new TrainView(g);
      const train = new Train(spec, 0);
      let drawn = 0;
      const x: number[] = [Infinity, -Infinity];
      let finite = true;
      for (let i = 0; i < 60 * (spec.first + spec.arrive + spec.open + spec.leave + 1); i++) {
        train.tick(1 / 60);
        view.draw(train, layout, 0);
        for (const shape of shapes()) {
          drawn++;
          for (const p of shape) {
            x[0] = Math.min(x[0]!, p.x);
            x[1] = Math.max(x[1]!, p.x);
            finite &&= Number.isFinite(p.y);
          }
        }
      }
      expect(drawn).toBeGreaterThan(1000);
      expect(finite).toBe(true);
      // 車在軌道上，只會在隧道口的右邊；左下角永遠看得到地板
      expect(x[0]).toBeGreaterThan(layout.cx - 60 * layout.k);
      expect(x[1]).toBeLessThan(layout.cx + 9000 * layout.k);
      expect(train.stage).toBe('away');
      expect(shapes()).toHaveLength(0);
    }
  });

  it('停著不動時不重畫，換場景後會清掉', () => {
    const { g, shapes } = paper();
    const view = new TrainView(g);
    const train = new Train(spec, 0);
    train.stage = 'open';
    train.left = spec.open / 2;
    const layout = layoutFor(1280, 720);
    view.draw(train, layout, 0);
    const first = shapes();
    train.left -= 0.2;
    view.draw(train, layout, 0);
    expect(shapes()).toBe(first);
    view.draw(undefined, layout, 0);
    expect(shapes()).toHaveLength(0);
  });
});
