# 夜市殭屍

瀏覽器射擊街機遊戲：掃射殭屍賺彩票，打破空投拿機關槍、散彈槍、閃電槍、冰爆槍、煙火砲，集滿火箭環發射導彈，三個電腦隊友一起打，點亮三盞燈籠就能射氣球抱走大獎。開局可選四個場景：

- **夜市大街**：外送員、瓦斯桶，連點擊退珍奶魔王
- **漁港碼頭**：橫著走的螃蟹、越打越大的河豚，射中亮起的章魚燒打倒章魚燒魔王
- **地下車站**：從斜上方看月台，列車進站開門就放出一批怪，還有炸彈頭、小黃司機、橄欖球員和會放電的算命仙
- **山城燈會**：殭屍從長石階走下來，天燈怪打下來會燒到底下的怪，箱子坐著礦車經過，還有鞭炮人、高蹺人、舞獅，和要追著射的花燈龍

設計在 `docs/`，所有數值在 `src/config/index.ts`。

```bash
npm install
npm run dev        # 開發，邊改邊看
npm test           # 核心規則、平衡、版面、操作測試
npm run balance    # 每種玩家模擬 3000 局，印出平衡報表；別的場景在後面加上 harbor、station 或 hill，例如 npm run balance -- 3000 0 station
npm run build      # 打包到 dist/
```

實際遊玩檢查（需要 Playwright）：

```bash
npx vite build --mode test --outDir testbuild && npx vite preview --outDir testbuild --port 4179
node scripts/play.mjs http://localhost:4179/ shots
# 只跑其中一組：最後加上 play、special、harbor、station 或 hill
```

- `src/core/`：規則，不認得畫面，可單獨測試（`route.ts` 路線、`train.ts` 列車、`rocket.ts` 導彈、`boss.ts` 魔王、`mission.ts` 任務、`jackpot.ts` 大獎、`ally.ts` 隊友）
- `src/config/`：所有數值；一個場景就是一份設定（`SCENES`），規則不判斷現在是哪個場景；車站和山城的路線、背景共用 `station.ts`、`hill.ts` 的尺寸
- `src/view/`：角色圖（`sprites.ts`）、街道（`street.ts`）、漁港（`harbor.ts`）、車站（`station.ts`、`train.ts`）、山城（`hill.ts`、`dragon.ts`）、魔王、特效、計分板、音效
- `public/art/`：角色圖，用 Nano Banana 繪製。清單和提示詞在 `scripts/art/characters.json`，換圖的步驟在 `scripts/art.py` 開頭
- `src/input/`：滑鼠、觸控
