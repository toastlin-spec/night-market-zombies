import { describe, expect, it } from 'vitest';
import { layoutFor, toAim, toScreen } from '../src/view/layout';

const sizes = [[1280, 720], [1920, 1080], [390, 844], [844, 390], [768, 1024]] as const;

describe('版面', () => {
  it.each(sizes)('%i×%i：畫面與準星座標可互逆', (w, h) => {
    const l = layoutFor(w, h);
    const p = toScreen(l, 123, -45);
    const a = toAim(l, p.x, p.y);
    expect(a.u).toBeCloseTo(123);
    expect(a.v).toBeCloseTo(-45);
  });

  it.each(sizes)('%i×%i：最前方的殭屍仍打得到上半身，空投整段都看得到', (w, h) => {
    const l = layoutFor(w, h);
    // 腳會略低於畫面，但腰部（離地 134）要在下方 12% 的計分板之上
    expect(toScreen(l, 0, 470 - 134).y).toBeLessThan(h * 0.88);
    // 空投最邊緣：x=380、寬 160、深度 1.7；最高點 y=520 加箱體 130
    const edge = (380 + 80) / 1.7;
    expect(toScreen(l, edge, 0).x).toBeLessThanOrEqual(w);
    expect(toScreen(l, 0, (470 - 520 - 130) / 1.7).y).toBeGreaterThan(0);
  });
});
