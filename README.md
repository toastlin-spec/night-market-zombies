# 夜市殭屍

瀏覽器射擊街機遊戲：掃射殭屍賺彩票，打破空投拿機關槍、散彈槍、閃電槍、冰爆槍、煙火砲，集滿火箭環發射導彈，三個電腦隊友一起打，點亮三盞燈籠就能射氣球抱走大獎。開局可選八個場景，選單分兩頁：

- **夜市大街**：外送員、瓦斯桶，連點擊退珍奶魔王
- **漁港碼頭**：橫著走的螃蟹、越打越大的河豚，射中亮起的章魚燒打倒章魚燒魔王
- **地下車站**：從斜上方看月台，列車進站開門就放出一批怪，還有炸彈頭、小黃司機、橄欖球員和會放電的算命仙
- **山城燈會**：殭屍從長石階走下來，天燈怪打下來會燒到底下的怪，箱子坐著礦車經過，還有鞭炮人、高蹺人、舞獅，和要追著射的花燈龍
- **夜間球場**：捕手舉起手套時打不動，換局時兩邊休息區湧出人；投手魔王投來的球要在飛到面前以前打掉
- **颱風夜**：陣風把整條街的殭屍吹成一堆，雨傘人跟著飄起來，招牌滿天飛；颱風眼要從轉動的空隙射進去
- **高山小火車**：小火車載來一整排殭屍，還有往前衝的山豬、從樹上滑翔下來的飛鼠；神木魔王背對時才能打，轉過來要停手
- **溫泉鄉**：射紅色轉盤，熱水沖飛旁邊的怪；溫泉蛋魔王一直轉，把正面的蛋殼一片片打掉

**雙人同樂**：兩個人左右各一座砲台一起打，結算比誰的彩票多。

- **兩台裝置**：平板（橫放）和筆電各開這個頁面，都登入能開它的 Claude 帳號。一台選「雙人同樂」按「開房間」，另一台會看到房號，按下去就加入；場景由開房間的人選。
- **同一台**：平板各用自己那半邊；電腦上 1P 用 WASD 和空白鍵，2P 用滑鼠（或方向鍵和 Enter）。

八個場景各有一首原創曲子，連擊越高樂器越多，魔王來了會變急；燈籠和招牌跟著拍子亮，還會下雨、放煙火。曲子由程式即時合成，暫停畫面可以只關音樂。

每一局都不太一樣，打完還有東西可以收集：

- **連擊**：連續打中 5 次彩票 2 倍，15 次 3 倍；打空就歸零
- **大怪弱點**：瓦斯桶的閥門、鞭炮人的引信、舞獅額頭的鏡子……大怪身上有靶心，打中扣兩倍
- **武器進化**：同一局第二次拿到同一種強力武器，就變成特別版，例如五管機關槍、爆米花散彈槍
- **三選一強化**：每點亮一盞燈籠，從三張牌選一張，共 8 種，只在這局有效
- **彩票兌獎所**：用累積的彩票換砲台、準星和隊友服裝，只換外觀，不會變強
- **殭屍圖鑑**：33 種怪和魔王，打倒過就解鎖
- **每日挑戰**：每天換一種規則和場景，同一天大家遇到的是同一批殭屍；達標送彩票和集點卡一格
- **成就**：18 項，達成送彩票

彩票、外觀、圖鑑、成就、集點卡和最佳紀錄都存在瀏覽器裡，換裝置或清除瀏覽資料就會重新開始。

設計在 `docs/`，所有數值在 `src/config/index.ts`。

```bash
npm install
npm run dev        # 開發，邊改邊看
npm test           # 核心規則、平衡、版面、操作測試
npm run balance    # 每種玩家模擬 3000 局，印出平衡報表；別的場景在後面加上名稱（harbor、station、hill、stadium、typhoon、railway、onsen），例如 npm run balance -- 3000 0 station；雙人再加 duo
npm run daily      # 每日挑戰七種規則在八個場景各模擬 60 局，用來訂達標張數；npm run daily -- 60 hill 只跑一個場景
npm run build      # 打包到 dist/
```

實際遊玩檢查（需要 Playwright）：

```bash
npx vite build --mode test --outDir testbuild && npx vite preview --outDir testbuild --port 4179
node scripts/play.mjs http://localhost:4179/ shots
# 只跑其中一組：最後加上 cards、book、daily、rules、feel、pages、play、special、harbor、station、hill、stadium、typhoon、railway、onsen、duo、duotrip、room、roomtrip 或 music
```

- `src/core/`：規則，不認得畫面，可單獨測試（`route.ts` 路線、`train.ts` 列車、`rocket.ts` 導彈、`boss.ts` 魔王、`mission.ts` 任務、`jackpot.ts` 大獎、`ally.ts` 隊友、`combo.ts` 連擊、`springs.ts` 溫泉開關、`perks.ts` 三選一強化）
- `src/config/`：所有數值；一個場景就是一份設定（`SCENES`），規則不判斷現在是哪個場景；兌獎所的商品在 `shop.ts`，圖鑑的介紹在 `dex.ts`，每日挑戰的規則在 `daily.ts`，成就在 `feats.ts`，雙人和單人不同的數值在 `duo.ts`，八首曲子的譜在 `tunes.ts`；車站、山城、球場、高山和溫泉的路線和背景共用 `station.ts`、`hill.ts`、`stadium.ts`、`railway.ts`、`onsen.ts` 的尺寸，正面看的路線寫法在 `ways.ts`
- `src/profile.ts`：錢包、外觀、圖鑑、成就和集點卡的存檔；`src/feats.ts` 看著一局發生的事，累計成就的數字
- `src/view/`：角色圖（`sprites.ts`）、街道（`street.ts`）、漁港（`harbor.ts`）、車站（`station.ts`、`train.ts`）、山城（`hill.ts`、`dragon.ts`）、出遊去的四個背景（`stadium.ts`、`typhoon.ts`、`railway.ts`、`onsen.ts`，共用 `parts.ts`）和機關（`wind.ts` 陣風、`rail.ts` 小火車、`springs.ts` 溫泉開關、`props.ts` 道具圖）、四隻新魔王（`gallery.ts`）、砲台外觀和隊友服裝（`skins.ts`）、強化的牌（`cards.ts`）、兌獎所和圖鑑（`book.ts`）、每日挑戰和成就（`board.ts`）、停格和慢動作（`tempo.ts`）、玩家的砲台和準星（`gunner.ts`）、音樂（`score.ts` 決定哪一格出哪些音、`band.ts` 合成）、燈光天氣和煙火（`lights.ts`）、魔王、特效、計分板、音效
- `public/art/`：角色圖。前四個場景的用 Nano Banana 繪製，清單和提示詞在 `scripts/art/characters.json`，換圖的步驟在 `scripts/art.py` 開頭；後四個場景的由 `scripts/art/draw.mjs` 畫
- `src/net/`：兩台一起玩。兩台各跑一份一樣的遊戲，只交換操作（`code.ts` 打包操作、`lockstep.ts` 逐格同步、`match.ts` 一局、`room.ts` 開房間和加入、`line.ts` 連線）。規則裡的三角函數和距離要用 `src/core/calc.ts`，不能用 `Math.sin`、`Math.cos`、`Math.hypot`，不同瀏覽器算出來才會一樣
- `src/input/`：滑鼠、觸控、鍵盤（`desk.ts` 分給兩個人）
