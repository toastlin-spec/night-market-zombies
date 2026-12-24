import { describe, expect, it } from 'vitest';
import { pickTarget, project, rectOf } from '../src/core/geometry';
import type { Target } from '../src/core/types';

const make = (id: number, over: Partial<Target>): Target => ({
  id, kind: 'office', hp: 2, x: 0, lane: 0, y: 0, dist: 1, w: 120, h: 260, speed: 0, age: 0, look: 0, ...over,
});

describe('geometry', () => {
  it('越遠越靠近消失點，也越小', () => {
    expect(project(200, 1, 0)).toEqual({ u: 200, v: 470, s: 1 });
    expect(project(200, 2, 0)).toEqual({ u: 100, v: 235, s: 0.5 });
  });

  it('目標範圍從腳底往上', () => {
    expect(rectOf(make(1, { dist: 2 }))).toEqual({ left: -30, right: 30, top: 105, bottom: 235 });
  });

  it('重疊時打中較近的', () => {
    const far = make(1, { dist: 1.5 });
    const near = make(2, { dist: 1 });
    expect(pickTarget([far, near], 0, 300, 0)?.id).toBe(2);
    expect(pickTarget([near, far], 0, 300, 0)?.id).toBe(2);
  });

  it('打空回傳 undefined，準星半徑可容許些微偏差', () => {
    const t = make(1, {});
    expect(pickTarget([t], 70, 300, 0)).toBeUndefined();
    expect(pickTarget([t], 70, 300, 12)?.id).toBe(1);
  });
});
