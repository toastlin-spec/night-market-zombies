# 夜市殭屍

瀏覽器射擊街機遊戲。設計在 `docs/`，所有數值在 `src/config/index.ts`。

```bash
npm install
npm run dev        # 開發，邊改邊看
npm test           # 核心規則、平衡、版面、操作測試
npm run balance    # 每種玩家模擬 3000 局，印出平衡報表
npm run build      # 打包到 dist/
```

實際遊玩檢查（需要 Playwright）：

```bash
npx vite build --mode test --outDir testbuild && npx vite preview --outDir testbuild --port 4179
node scripts/play.mjs http://localhost:4179/ shots
```

- `src/core/`：規則，不認得畫面，可單獨測試
- `src/view/`：角色、街道、特效、計分板、音效
- `src/input/`：滑鼠、觸控
