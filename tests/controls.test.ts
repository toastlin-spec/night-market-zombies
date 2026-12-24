import { describe, expect, it } from 'vitest';
import { Controls, type PointerLike } from '../src/input/controls';

const ev = (type: string, over: Partial<PointerLike> = {}): PointerLike => ({
  type, pointerId: 1, pointerType: 'mouse', clientX: 100, clientY: 200, button: 0, ...over,
});
const touch = (type: string, over: Partial<PointerLike> = {}) => ev(type, { pointerType: 'touch', ...over });

describe('操作', () => {
  it('滑鼠：移動瞄準，按住左鍵連發，放開停火', () => {
    const c = new Controls();
    c.handle(ev('pointermove', { clientX: 50, clientY: 60 }));
    expect([c.x, c.y, c.trigger]).toEqual([50, 60, false]);
    c.handle(ev('pointerdown'));
    expect(c.trigger).toBe(true);
    c.handle(ev('pointerup'));
    expect(c.trigger).toBe(false);
  });

  it('右鍵不射擊', () => {
    const c = new Controls();
    c.handle(ev('pointerdown', { button: 2 }));
    expect(c.trigger).toBe(false);
  });

  it('觸控：準星在手指上方 80 像素', () => {
    const c = new Controls();
    c.handle(touch('pointerdown'));
    expect([c.x, c.y, c.trigger]).toEqual([100, 120, true]);
  });

  it('被系統取消時立刻停火', () => {
    const c = new Controls();
    c.handle(touch('pointerdown'));
    c.handle(touch('pointercancel'));
    expect(c.trigger).toBe(false);
  });

  it('第二根手指不影響瞄準，也不會讓射擊中斷', () => {
    const c = new Controls();
    c.handle(touch('pointerdown'));
    c.handle(touch('pointerdown', { pointerId: 2, clientX: 300 }));
    c.handle(touch('pointermove', { pointerId: 2, clientX: 310 }));
    c.handle(touch('pointerup', { pointerId: 2 }));
    expect([c.x, c.trigger]).toEqual([100, true]);
  });

  it('release 之後要重新按下才會射擊', () => {
    const c = new Controls();
    c.handle(touch('pointerdown'));
    c.release();
    expect(c.trigger).toBe(false);
    c.handle(touch('pointermove'));
    expect(c.trigger).toBe(false);
    c.handle(touch('pointerdown'));
    expect(c.trigger).toBe(true);
  });

  it('正常放開才算發射，被取消或失去焦點都不算', () => {
    const c = new Controls();
    c.handle(touch('pointerdown'));
    c.handle(touch('pointerup'));
    c.handle(touch('lostpointercapture'));
    expect([c.takeReleased(), c.takeReleased()]).toEqual([true, false]);
    c.handle(touch('pointerdown'));
    c.handle(touch('pointercancel'));
    expect(c.takeReleased()).toBe(false);
    c.handle(ev('pointerdown'));
    c.handle(ev('lostpointercapture'));
    expect(c.takeReleased()).toBe(false);
    c.handle(ev('pointerdown'));
    c.handle(ev('pointerup'));
    expect(c.takeReleased()).toBe(true);
  });

  it('右鍵放開不算發射', () => {
    const c = new Controls();
    c.handle(ev('pointerdown', { button: 2 }));
    c.handle(ev('pointerup', { button: 2 }));
    expect([c.takeReleased(), c.takeTaps()]).toEqual([false, 0]);
  });

  it('每根手指按下都算一次點擊，取用後歸零', () => {
    const c = new Controls();
    c.handle(ev('pointerdown'));
    c.handle(touch('pointerdown', { pointerId: 2 }));
    c.handle(touch('pointerdown', { pointerId: 3 }));
    expect([c.takeTaps(), c.takeTaps()]).toEqual([3, 0]);
  });

  it('空白鍵：按下算一次點擊，放開才算下一次', () => {
    const c = new Controls();
    c.tapKey(true);
    c.tapKey(true);
    expect([c.takeTaps(), c.key]).toEqual([1, true]);
    c.tapKey(false);
    c.tapKey(true);
    expect(c.takeTaps()).toBe(1);
  });

  it('release 會清掉還沒處理的放開、點擊和按鍵', () => {
    const c = new Controls();
    c.handle(ev('pointerdown'));
    c.handle(ev('pointerup'));
    c.tapKey(true);
    c.release();
    expect([c.takeReleased(), c.takeTaps(), c.key]).toEqual([false, 0, false]);
  });

  it('投幣每按一次只算一次，連按會排隊', () => {
    const c = new Controls();
    c.pressCoin();
    c.pressCoin();
    expect([c.takeCoin(), c.takeCoin(), c.takeCoin()]).toEqual([true, true, false]);
  });
});
