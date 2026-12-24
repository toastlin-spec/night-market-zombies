import { describe, expect, it } from 'vitest';
import { simulate } from '../src/core/balance';

describe('平衡', () => {
  it('一般玩家一局 75 到 100 秒，機關槍 3 到 5 次且明顯更賺', () => {
    const r = simulate(0.65, 300);
    expect(r.seconds).toBeGreaterThan(75);
    expect(r.seconds).toBeLessThan(100);
    expect(r.gatlings).toBeGreaterThan(3);
    expect(r.gatlings).toBeLessThan(5);
    expect(r.gatlingRate / r.pistolRate).toBeGreaterThan(2);
  });

  it('高手也不會無限玩下去', () => {
    expect(simulate(0.95, 100).longest).toBeLessThan(180);
  });
});
