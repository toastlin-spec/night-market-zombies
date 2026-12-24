/** 準星平面 (u, v) 與畫面像素的換算。k 是縮放，(cx, cy) 是消失點。 */
export interface Layout {
  width: number;
  height: number;
  k: number;
  cx: number;
  cy: number;
}

const REF_HEIGHT = 720;
const HORIZON = 262;
/** 至少要看得到這麼寬的街道，直式手機才不會切掉空投 */
const MIN_WIDTH = 640;

export function layoutFor(width: number, height: number): Layout {
  const k = Math.min(height / REF_HEIGHT, width / MIN_WIDTH);
  const spare = height - REF_HEIGHT * k;
  return { width, height, k, cx: width / 2, cy: HORIZON * k + spare * 0.4 };
}

export const toScreen = (l: Layout, u: number, v: number) => ({ x: l.cx + u * l.k, y: l.cy + v * l.k });
export const toAim = (l: Layout, x: number, y: number) => ({ u: (x - l.cx) / l.k, v: (y - l.cy) / l.k });
