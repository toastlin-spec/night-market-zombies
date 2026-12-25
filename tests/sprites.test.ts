import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONFIG, SCENES, type SceneId, type TargetKind } from '../src/config';
import { allyIcon, bossIcon, characterIcon, CRATES, framesOf, looksOf, skinIndex } from '../src/view/sprites';
import sheets from '../src/view/sprites.json';

const file = (id: string) => `public/art/${id}.webp`;
/** 圖檔的寬和高，讀 WebP 的 VP8X 檔頭 */
const sizeOf = (id: string) => {
  const b = readFileSync(file(id));
  expect(b.toString('latin1', 12, 16)).toBe('VP8X');
  return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
};

describe('角色圖', () => {
  it('每張圖都在，大小和記錄的格數相符，沒有多餘的檔案', () => {
    for (const [id, { frames, size }] of Object.entries(sheets)) expect([id, ...sizeOf(id)]).toEqual([id, frames * size, size]);
    expect(readdirSync('public/art').sort()).toEqual(Object.keys(sheets).map((id) => `${id}.webp`).sort());
  });

  it('角色完整落在自己那一格裡，不會被切到', () => {
    for (const [id, { frames, size, boxes }] of Object.entries(sheets)) {
      expect(boxes).toHaveLength(frames);
      for (const [x, y, w, h] of boxes as [number, number, number, number][]) {
        expect(Math.min(x, y), id).toBeGreaterThan(0);
        expect(Math.max(x + w, y + h), id).toBeLessThan(size);
        expect(Math.min(w, h), id).toBeGreaterThan(size * 0.15);
      }
    }
  });

  it.each(Object.keys(SCENES) as SceneId[])('%s 會出現的東西都有圖和圖示', (scene) => {
    const { spawn, boss } = SCENES[scene];
    const kinds = [...(Object.keys(spawn.weights) as TargetKind[]).filter((k) => k !== 'crate'), CRATES[scene], 'airdrop' as const];
    for (const kind of kinds) {
      expect(framesOf(kind), kind).toBeGreaterThan(0);
      const files = [...characterIcon(kind).matchAll(/art\/([\w-]+)\.webp/g)].map((m) => m[1]!);
      expect(files).toHaveLength(1);
      expect(existsSync(file(files[0]!))).toBe(true);
      expect([0, 0.5, 0.999].map((look) => skinIndex(kind, look)).every((i) => i >= 0 && i < looksOf(kind))).toBe(true);
    }
    expect(bossIcon(boss.kind)).toContain('art/');
  });

  it('每一種怪都至少用在一個場景', () => {
    const used = new Set(Object.values(SCENES).flatMap(({ spawn, boss }) => [...Object.keys(spawn.weights), boss.kind]));
    expect(Object.keys(CONFIG.monsters).filter((k) => !used.has(k as never))).toEqual([]);
  });

  it('三位隊友的頭像都不同', () => {
    expect(new Set([0, 1, 2].map((i) => allyIcon(i))).size).toBe(3);
  });
});
