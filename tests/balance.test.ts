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
    expect(r.reached).toBeGreaterThan(0.8);
    expect(r.winRate).toBeGreaterThan(0.25);
    expect(r.winRate).toBeLessThan(0.55);
    expect(r.allyTickets).toBeLessThan(r.tickets / 4);
    for (const gun of ['gatling', 'shotgun', 'lightning'] as const) expect(r.rate[gun] / r.rate.pistol).toBeGreaterThan(1.4);
    // 選強化不能太常打斷；連擊是錦上添花，不是主要收入
    expect(r.picks).toBeGreaterThan(3.5);
    expect(r.picks).toBeLessThan(6.5);
    expect(r.comboTickets / r.tickets).toBeLessThan(0.2);
  });

  it('新手多半也遇得到大獎', () => {
    expect(simulate(0.45, 200).reached).toBeGreaterThan(0.5);
  });

  it('高手也不會無限玩下去，選了強化也一樣', () => {
    expect(simulate(0.95, 100).longest).toBeLessThan(180);
  });
});
