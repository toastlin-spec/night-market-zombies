import { describe, expect, it } from 'vitest';
import { simulate } from '../src/core/balance';

describe('平衡', () => {
  it('一般玩家一局 75 到 100 秒，強力武器 3 到 5 次、導彈 2 到 4 次', () => {
    const r = simulate(0.65, 300);
    expect(r.seconds).toBeGreaterThan(75);
    expect(r.seconds).toBeLessThan(100);
    expect(r.guns).toBeGreaterThan(3);
    expect(r.guns).toBeLessThan(5);
    expect(r.rockets).toBeGreaterThan(2);
    expect(r.rockets).toBeLessThan(4);
    for (const gun of ['gatling', 'shotgun', 'lightning'] as const) expect(r.rate[gun] / r.rate.pistol).toBeGreaterThan(1.7);
  });

  it('高手也不會無限玩下去', () => {
    expect(simulate(0.95, 100).longest).toBeLessThan(180);
  });
});
