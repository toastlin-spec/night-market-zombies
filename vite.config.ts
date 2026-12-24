import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** 只下載介面實際用到的字：掃描原始碼，把用到的字填進字型網址。 */
function glyphs(): Plugin {
  const read = (dir: string): string =>
    readdirSync(dir, { withFileTypes: true }).map((f) => (f.isDirectory() ? read(join(dir, f.name)) : readFileSync(join(dir, f.name), 'utf8'))).join('');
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
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
    assetsInlineLimit: 0,
    // 檔名固定，重新發佈時直接覆蓋舊檔
    rollupOptions: { output: { entryFileNames: 'assets/game.js', assetFileNames: 'assets/[name][extname]' } },
  },
});
