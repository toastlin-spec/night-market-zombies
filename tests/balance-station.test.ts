import { describe, expect, it } from 'vitest';
import { SCENES } from '../src/config';
import { simulate } from '../src/core/balance';

// 和其他平衡測試分開，才能同時跑
describe('車站的平衡', () => {
  it('一般玩家一局 75 到 100 秒，彩票和夜市大街相差 15% 以內', { timeout: 60000 }, () => {
    const [street, station] = [simulate(0.65, 300), simulate(0.65, 300, SCENES.station)];
    expect(station.seconds).toBeGreaterThan(75);
    expect(station.seconds).toBeLessThan(100);
    expect(station.tickets / street.tickets).toBeGreaterThan(0.85);
    expect(station.tickets / street.tickets).toBeLessThan(1.15);
    expect(station.perBoss).toBeGreaterThan(14);
    expect(station.perBoss).toBeLessThan(26);
    expect(station.guns).toBeGreaterThan(3);
    // 冰爆槍不能比普通槍弱，也不能獨強
    expect(station.rate.ice / station.rate.pistol).toBeGreaterThan(1.5);
    expect(station.rate.ice).toBeLessThan(station.rate.gatling);
  });
});
