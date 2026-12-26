/**
 * 規則用的三角函數和距離。瀏覽器內建的 Math.sin、Math.cos、Math.hypot 最後一位數可能不同，
 * 兩台裝置連線時各算各的，差一點點就會越差越多；這裡只用加減乘除和開根號，每一台算出來都一樣。
 */
const HALF_PI = Math.PI / 2;

/** 多項式，x 在 ±π/4 之間 */
const sinPart = (x: number) => {
  const z = x * x;
  return x + x * z * (-1 / 6 + z * (1 / 120 + z * (-1 / 5040 + z * (1 / 362880 + z * (-1 / 39916800 + z * (1 / 6227020800))))));
};
const cosPart = (x: number) => {
  const z = x * x;
  return 1 + z * (-1 / 2 + z * (1 / 24 + z * (-1 / 720 + z * (1 / 40320 + z * (-1 / 3628800 + z * (1 / 479001600 + z * (-1 / 87178291200)))))));
};

export function sin(x: number): number {
  const turns = Math.round(x / HALF_PI);
  const rest = x - turns * HALF_PI;
  switch (((turns % 4) + 4) % 4) {
    case 0: return sinPart(rest);
    case 1: return cosPart(rest);
    case 2: return -sinPart(rest);
    default: return -cosPart(rest);
  }
}
export const cos = (x: number) => sin(x + HALF_PI);
export const hypot = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z);
