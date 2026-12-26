import { describe, expect, it } from 'vitest';
import { SCENES, type SceneId } from '../src/config';
import { duoOf } from '../src/config/duo';
import { simulate } from '../src/core/balance';

describe('雙人平衡', () => {
  it.each(Object.keys(SCENES) as SceneId[])('%s：一局 75 到 110 秒，兩人都有得拿，大獎不會每次都滿', (id) => {
    const r = simulate(0.65, 60, duoOf(SCENES[id]), undefined, 2);
    expect(r.seconds).toBeGreaterThan(75);
    expect(r.seconds).toBeLessThan(110);
    expect(r.tickets).toBeGreaterThan(280);
    expect(r.tickets).toBeLessThan(520);
    expect(r.bosses).toBeGreaterThan(0.6);
    expect(r.gap).toBeLessThan(0.35);
  });

  it('兩個新手也常常遇得到大獎', () => {
    expect(simulate(0.45, 60, duoOf(SCENES.street), undefined, 2).reached).toBeGreaterThan(0.6);
  });

  it('兩個高手也不會無限玩下去', () => {
    expect(simulate(0.95, 40, duoOf(SCENES.harbor), undefined, 2).longest).toBeLessThan(200);
  });
});
