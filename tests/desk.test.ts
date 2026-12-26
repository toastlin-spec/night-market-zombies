import { describe, expect, it } from 'vitest';
import type { PointerLike } from '../src/input/controls';
import { Desk } from '../src/input/desk';

const W = 1000;
const H = 600;
const ev = (type: string, over: Partial<PointerLike> = {}): PointerLike => ({ type, pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 300, button: 0, ...over });
const make = (duo = true) => {
  const desk = new Desk();
  desk.begin(duo, W, H);
  return { desk, one: desk.players[0]!, two: desk.players[1]! };
};
const LEFT = { pointerId: 1, clientX: 200 };
const RIGHT = { pointerId: 2, clientX: 800 };

describe('兩個人的操作', () => {
  it('單人：整個畫面都是 1P 的，第二根手指算點擊', () => {
    const { desk, one, two } = make(false);
    desk.handle(ev('pointerdown', RIGHT), W);
    expect([one.trigger, one.x, two.trigger]).toEqual([true, 800, false]);
    desk.handle(ev('pointerdown', { pointerId: 3, clientX: 100 }), W);
    expect([one.x, one.takeTaps()]).toEqual([800, 2]);
  });

  it('雙人：手指從哪一半按下就是誰的，兩個人同時按互不影響', () => {
    const { desk, one, two } = make();
    desk.handle(ev('pointerdown', LEFT), W);
    desk.handle(ev('pointerdown', RIGHT), W);
    expect([one.trigger, one.x, two.trigger, two.x]).toEqual([true, 200, true, 800]);
    desk.handle(ev('pointerup', LEFT), W);
    expect([one.trigger, two.trigger]).toEqual([false, true]);
    expect([one.takeReleased(), two.takeReleased()]).toEqual([true, false]);
  });

  it('雙人：按下後拖過中線，還是同一個人的', () => {
    const { desk, one, two } = make();
    desk.handle(ev('pointerdown', LEFT), W);
    desk.handle(ev('pointermove', { ...LEFT, clientX: 900 }), W);
    expect([one.x, two.x]).toEqual([900, W * 0.75]);
    // 放開再從右邊按下，就換成 2P 的
    desk.handle(ev('pointerup', { ...LEFT, clientX: 900 }), W);
    desk.handle(ev('pointerdown', { ...LEFT, clientX: 900 }), W);
    expect([one.trigger, two.trigger, two.x]).toEqual([false, true, 900]);
  });

  it('雙人：同一邊的第二根手指算那個人的點擊', () => {
    const { desk, one, two } = make();
    desk.handle(ev('pointerdown', LEFT), W);
    desk.handle(ev('pointerdown', { pointerId: 5, clientX: 300 }), W);
    expect([one.takeTaps(), two.takeTaps(), one.x]).toEqual([2, 0, 200]);
  });

  it('雙人：滑鼠一律是 2P 的', () => {
    const { desk, one, two } = make();
    desk.handle(ev('pointermove', { pointerType: 'mouse', clientX: 100 }), W);
    desk.handle(ev('pointerdown', { pointerType: 'mouse', clientX: 100 }), W);
    expect([one.trigger, two.trigger, two.x]).toEqual([false, true, 100]);
  });

  it('雙人：WASD 移動 1P，方向鍵移動 2P，停在畫面邊緣', () => {
    const { desk, one, two } = make();
    const [x1, x2] = [one.x, two.x];
    expect(desk.key('KeyD', true)).toBe(true);
    expect(desk.key('ArrowLeft', true)).toBe(true);
    desk.steer(0.2, W, H);
    expect(one.x).toBeGreaterThan(x1);
    expect(two.x).toBeLessThan(x2);
    expect(one.x - x1).toBeCloseTo(x2 - two.x);
    for (let i = 0; i < 100; i++) desk.steer(0.1, W, H);
    expect([one.x, two.x]).toEqual([W, 0]);
    desk.key('KeyD', false);
    desk.key('ArrowLeft', false);
    desk.steer(0.2, W, H);
    expect(one.x).toBe(W);
  });

  it('剛按下時走得慢才好微調；斜著走不會比較快', () => {
    const { desk, one, two } = make();
    const at = { x: one.x, y: one.y };
    desk.key('KeyD', true);
    desk.steer(1 / 60, W, H);
    const first = one.x - at.x;
    for (let i = 0; i < 30; i++) desk.steer(1 / 60, W, H);
    const before = one.x;
    desk.steer(1 / 60, W, H);
    expect(one.x - before).toBeGreaterThan(first * 1.8);
    const from = { x: two.x, y: two.y };
    desk.key('ArrowLeft', true);
    desk.key('ArrowUp', true);
    desk.steer(1 / 60, W, H);
    expect(Math.hypot(two.x - from.x, two.y - from.y)).toBeCloseTo(first);
  });

  it('雙人：空白鍵和 Enter 是扳機，放開能發射導彈；C 和斜線投幣', () => {
    const { desk, one, two } = make();
    desk.key('Space', true);
    desk.key('Enter', true);
    expect([one.firing, two.firing, one.takeTaps(), two.takeTaps()]).toEqual([true, true, 1, 1]);
    desk.key('Space', false);
    expect([one.firing, one.takeReleased(), two.firing, two.takeReleased()]).toEqual([false, true, true, false]);
    desk.key('KeyC', true);
    desk.key('KeyC', true, true);
    desk.key('Slash', true);
    expect([one.takeCoin(), one.takeCoin(), two.takeCoin()]).toEqual([true, false, true]);
  });

  it('單人時不接 WASD，空白鍵也不射擊', () => {
    const { desk, one } = make(false);
    expect(desk.key('KeyD', true)).toBe(false);
    expect(desk.key('Space', true)).toBe(false);
    expect(one.firing).toBe(false);
  });

  it('暫停後要重新按下才會動', () => {
    const { desk, one, two } = make();
    desk.handle(ev('pointerdown', RIGHT), W);
    desk.key('KeyD', true);
    desk.key('Space', true);
    desk.release();
    const { x } = one;
    desk.steer(0.2, W, H);
    desk.handle(ev('pointermove', { ...RIGHT, clientX: 600 }), W);
    expect([one.x, one.firing, two.trigger, two.x]).toEqual([x, false, false, 800]);
    desk.handle(ev('pointerdown', RIGHT), W);
    expect(two.trigger).toBe(true);
  });
});
