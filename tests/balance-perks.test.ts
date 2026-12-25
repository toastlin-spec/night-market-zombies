import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { simulate } from '../src/core/balance';

// 和其他平衡測試分開，才能同時跑
describe('強化的平衡', () => {
  it('沒有哪一張強化一定要選：只偏好一張，彩票和隨便選相差 15% 以內', { timeout: 60000 }, () => {
    const usual = simulate(0.65, 150).tickets;
    for (const id of CONFIG.perks.cards) {
      const ratio = simulate(0.65, 150, undefined, id).tickets / usual;
      expect(Math.abs(ratio - 1), id).toBeLessThan(0.15);
    }
  });
});
