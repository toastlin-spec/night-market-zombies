import { describe, expect, it } from 'vitest';
import { SCENES } from '../src/config';
import { simulate } from '../src/core/balance';

// 和 balance.test.ts 分開，兩邊才能同時跑
describe('漁港的平衡', () => {
  it('一般玩家一局 75 到 100 秒，彩票和夜市大街相差 15% 以內', { timeout: 30000 }, () => {
    const [street, harbor] = [simulate(0.65, 300), simulate(0.65, 300, SCENES.harbor)];
    expect(harbor.seconds).toBeGreaterThan(75);
    expect(harbor.seconds).toBeLessThan(100);
    expect(harbor.tickets / street.tickets).toBeGreaterThan(0.85);
    expect(harbor.tickets / street.tickets).toBeLessThan(1.15);
    expect(harbor.perBoss).toBeGreaterThan(14);
    expect(harbor.perBoss).toBeLessThan(24);
    expect(harbor.guns).toBeGreaterThan(3);
  });
});
