import { describe, expect, it } from 'vitest';
import { SCENES } from '../src/config';
import { simulate } from '../src/core/balance';

// 和其他平衡測試分開，才能同時跑
describe('山城的平衡', () => {
  it('一般玩家一局 75 到 100 秒，彩票和夜市大街相差 15% 以內', { timeout: 60000 }, () => {
    const [street, hill] = [simulate(0.65, 300), simulate(0.65, 300, SCENES.hill)];
    expect(hill.seconds).toBeGreaterThan(75);
    expect(hill.seconds).toBeLessThan(100);
    expect(hill.tickets / street.tickets).toBeGreaterThan(0.85);
    expect(hill.tickets / street.tickets).toBeLessThan(1.15);
    expect(hill.perBoss).toBeGreaterThan(14);
    expect(hill.perBoss).toBeLessThan(26);
    expect(hill.guns).toBeGreaterThan(3);
    // 煙火砲不能比普通槍弱，也不能獨強
    expect(hill.rate.firework / hill.rate.pistol).toBeGreaterThan(1.5);
    expect(hill.rate.firework).toBeLessThan(hill.rate.gatling);
  });
});
