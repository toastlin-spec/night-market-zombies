import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const read = (dir: string): string =>
  readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).map((f) => (f.isDirectory() ? read(join(dir, f.name)) : readFileSync(join(dir, f.name), 'utf8'))).join('');

/** 只下載介面實際用到的字：掃描原始碼，把用到的字填進字型網址。 */
function glyphs(): Plugin {
  return {
    name: 'glyphs',
    transformIndexHtml(html) {
      const ascii = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)).join('');
      const wide = [...new Set(html + read('src'))].filter((c) => c > '\u2fff').sort().join('');
      return html.replace('__GLYPHS__', encodeURIComponent(ascii + wide));
    },
  };
}

// 相對路徑：發佈後的網址無法事先得知
export default defineConfig({
  base: './',
  plugins: [glyphs()],
  // 兩台裝置的程式要一模一樣才能開房間一起玩
  define: { __BUILD__: JSON.stringify(createHash('sha256').update(read('src')).digest('hex').slice(0, 10)) },
  // 平衡測試要模擬幾百局，機器忙的時候會超過預設的 5 秒
  test: { testTimeout: 30000 },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
    assetsInlineLimit: 0,
    // 檔名固定，重新發佈時直接覆蓋舊檔
    rollupOptions: { output: { entryFileNames: 'assets/game.js', assetFileNames: 'assets/[name][extname]' } },
  },
});
