import { describe, expect, it } from 'vitest';
import { SCENES } from '../src/config';
import { simulate } from '../src/core/balance';

describe('四個新關卡的平衡', () => {
  it.each(['stadium', 'typhoon', 'railway', 'onsen'] as const)('%s：一般玩家一局 75 到 100 秒，彩票和夜市大街相差 15%% 以內', { timeout: 60000 }, (id) => {
    const [street, there] = [simulate(0.65, 300), simulate(0.65, 300, SCENES[id])];
    expect(there.seconds).toBeGreaterThan(75);
    expect(there.seconds).toBeLessThan(100);
    expect(there.tickets / street.tickets).toBeGreaterThan(0.85);
    expect(there.tickets / street.tickets).toBeLessThan(1.15);
    expect(there.perBoss).toBeGreaterThan(14);
    expect(there.perBoss).toBeLessThan(26);
    expect(there.guns).toBeGreaterThan(3);
  });
});
