import { describe, expect, it } from 'vitest';
import { Tempo } from '../src/view/tempo';

const FRAME = 1000 / 60;
/** 走 seconds 秒真實時間，回傳遊戲走了幾秒 */
const pass = (t: Tempo, seconds: number) => {
  let sum = 0;
  for (let i = 0; i < Math.round(seconds * 60); i++) sum += t.advance(FRAME);
  return sum / 1000;
};

describe('打擊手感', () => {
  it('平常時間照走', () => expect(pass(new Tempo(), 1)).toBeCloseTo(1));

  it('停格只停那麼久，之後恢復正常', () => {
    const t = new Tempo();
    t.stop(0.1);
    expect(t.advance(FRAME)).toBe(0);
    expect(pass(t, 1)).toBeCloseTo(1 - (0.1 - 1 / 60));
  });

  it('連續打倒一排，不會一直卡', () => {
    const t = new Tempo();
    let sum = 0;
    for (let i = 0; i < 60; i++) { t.stop(0.07); sum += t.advance(FRAME); }
    expect(sum / 1000).toBeGreaterThan(0.75);
    expect(sum / 1000).toBeLessThan(0.9);
  });

  it('慢動作先放慢，再回到正常；期間不再停格', () => {
    const t = new Tempo();
    t.linger();
    expect(t.advance(FRAME) / FRAME).toBeCloseTo(0.3);
    t.stop(0.5);
    expect(t.advance(FRAME)).toBeGreaterThan(0);
    expect(pass(t, 0.9)).toBeLessThan(0.6);
    expect(t.advance(FRAME)).toBeCloseTo(FRAME);
  });

  it('減少動態效果時不停也不慢；重新開始會清掉', () => {
    const calm = new Tempo(true);
    calm.stop(1);
    calm.linger();
    expect(pass(calm, 1)).toBeCloseTo(1);
    const t = new Tempo();
    t.linger();
    t.reset();
    expect(t.advance(FRAME)).toBeCloseTo(FRAME);
  });
});
