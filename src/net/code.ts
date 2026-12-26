import type { PlayerInput } from '../core/types';

/** 把一格的操作壓成 8 個字：準星 u、v 各 3 個字，其餘合成 2 個字。兩台都用還原後的數字，才會完全相同 */
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export const SIZE = 8;
/** 準星精細到四分之一個單位；超出這個範圍就貼在邊上 */
const FINE = 4;
const HALF = 2 ** 17;
const MOST_TAPS = 15;

const put = (n: number, digits: number) => { let out = ''; for (let i = digits - 1; i >= 0; i--) out += LETTERS[Math.floor(n / 64 ** i) % 64]; return out; };
const pull = (text: string) => { let n = 0; for (const c of text) { const at = LETTERS.indexOf(c); if (at < 0) return -1; n = n * 64 + at; } return n; };
const place = (x: number) => Math.min(2 * HALF - 1, Math.max(0, Math.round((Number.isFinite(x) ? x : 0) * FINE) + HALF));

export function encode(i: PlayerInput): string {
  const taps = Math.min(MOST_TAPS, i.taps ?? 0);
  const pick = i.pick === undefined ? 0 : Math.min(3, i.pick + 1);
  return put(place(i.u), 3) + put(place(i.v), 3) + put((i.trigger ? 1 : 0) + (i.coin ? 2 : 0) + (i.released ? 4 : 0) + pick * 8 + taps * 32, 2);
}

/** 看不懂就回傳 undefined；對方送來的東西不能直接相信 */
export function decode(text: string): PlayerInput | undefined {
  if (text.length !== SIZE) return undefined;
  const [u, v, rest] = [pull(text.slice(0, 3)), pull(text.slice(3, 6)), pull(text.slice(6))];
  if (u < 0 || v < 0 || rest < 0) return undefined;
  const pick = Math.floor(rest / 8) % 4;
  return {
    u: (u - HALF) / FINE, v: (v - HALF) / FINE,
    trigger: rest % 2 === 1, coin: Math.floor(rest / 2) % 2 === 1, released: Math.floor(rest / 4) % 2 === 1,
    taps: Math.floor(rest / 32) % 16,
    ...(pick > 0 && { pick: pick - 1 }),
  };
}
