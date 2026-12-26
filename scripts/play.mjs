// 用真的瀏覽器玩一局並檢查各種狀況：node scripts/play.mjs <網址> <輸出資料夾> [play|special|harbor|station|hill|stadium|typhoon|railway|onsen|cards|book|pages|daily|rules|feel|duo|duotrip|room|roomtrip|music]
// 分組執行；頁面同時開太多會讓遊戲時間變慢，結果不準。cards 和 station 很看時間，要單獨跑；harbor、hill 和出遊去的四個場景各開三四頁，不要一起跑
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire('/')('playwright');
const [url, out, only] = process.argv.slice(2);
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? '通過' : '失敗'}  ${name} ${extra}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** 點亮燈籠會跳出三選一並停住遊戲：除了專門檢查選牌的那一組，都自動選第一張 */
const autopick = (context) => context.addInitScript(() => setInterval(() => {
  if (!window.byHand) document.querySelector('#offer:not([hidden]) [data-pick="0"]')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
}, 120));

/** day 指定今天是哪一天，每日挑戰才會是固定的題目；只平移日期，時間照走 */
async function open(options, saved = {}, day = undefined) {
  const context = await browser.newContext(options);
  if (day) await context.addInitScript((noon) => {
    const Real = Date;
    const shift = new Real(noon).getTime() - Real.now();
    window.Date = class extends Real {
      constructor(...args) { if (args.length) super(...args); else super(Real.now() + shift); }
      static now() { return Real.now() + shift; }
    };
  }, `${day}T12:00:00`);
  await autopick(context);
  await context.addInitScript((data) => { if (!sessionStorage.getItem('seen')) { sessionStorage.setItem('seen', '1'); for (const [k, v] of Object.entries(data)) localStorage.setItem(`night-market-zombies.${k}`, v); } }, saved);
  const page = await context.newPage();
  page.problems = [];
  page.on('pageerror', (e) => page.problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.problems.push(m.text()); });
  await page.goto(url);
  await page.waitForSelector('#go-street:not([disabled])', { timeout: 20000 });
  return page;
}
/** 目前最值得打的目標在畫面上的位置 */
const target = (page, walkers = false) => page.evaluate((only) => {
  const { game, scene } = window.app;
  const l = scene.layout;
  const { eye, tilt } = game.config.camera;
  let best, score = -Infinity;
  for (const t of game.targets) {
    if (only && !t.walk) continue;
    const s = 1 / t.dist;
    const p = { x: (l.cx + t.x * s * l.k) / scene.density, y: (l.cy + ((eye - t.y - t.h / 2) * s - tilt) * l.k) / scene.density };
    if (p.x < 5 || p.x > innerWidth - 5 || p.y < 5 || p.y > innerHeight - 90) continue;
    const v = (t.kind === 'airdrop' ? 100 : t.kind === 'seer' ? 50 : t.kind === 'crate' ? 1 : 0) - t.dist;
    if (v > score) [best, score] = [p, v];
  }
  return best;
}, walkers);
const state = (page) => page.evaluate(() => {
  const { game, mode, scene } = window.app;
  const p = game.players[0];
  return { mode, time: game.time, ammo: p.ledger.ammo, coins: p.ledger.coins, tickets: p.ledger.tickets, weapon: p.weapon, targets: game.targets.length, trigger: window.app.controls.trigger, fps: Math.round(scene.game.loop.actualFps) };
});

async function desktop() {
  const page = await open({ viewport: { width: 1280, height: 720 } });
  await wait(2500);
  await page.screenshot({ path: `${out}/d1-title.png` });
  await page.click('#go-street');
  await page.mouse.move(640, 400);
  await wait(300);
  await page.screenshot({ path: `${out}/d2-start.png` });
  // 空投要開槍一陣子才會來，先讓它快到期，節省時間
  await page.evaluate(() => { window.app.game.airdropIn = 2; });
  await page.mouse.down();
  let guns = 0, was = 'pistol', shot = 0, n = 0;
  const begin = Date.now();
  while (Date.now() - begin < 17000) {
    const t = await target(page);
    if (t) await page.mouse.move(t.x, t.y);
    const s = await state(page);
    if (s.ammo <= 5 && s.coins > 0) await page.keyboard.press('KeyC');
    if (s.weapon !== 'pistol' && was === 'pistol') guns++;
    if (s.weapon !== 'pistol' && shot < 3 && ++n % 14 === 5) await page.screenshot({ path: `${out}/d3-weapon${shot++}.png` });
    was = s.weapon;
    await wait(60);
  }
  const s = await state(page);
  check('電腦：打得到怪並賺到彩票', s.tickets > 20, JSON.stringify(s));
  const objects = await page.evaluate(() => window.app.scene.children.length);
  check('電腦：畫面物件有重複利用', objects < 400, `${objects} 個`);
  check('電腦：空投給了強力武器', guns >= 1, `${guns} 次`);
  const mates = await page.$$eval('#seats b', (els) => els.map((el) => Number(el.textContent)));
  // 隊友多久打中一次是隨機的，十幾秒內可能有人還沒開張；看計分板和帳本一不一樣
  const books = await page.evaluate(() => window.app.game.players.slice(1).map((p) => p.ledger.tickets));
  check('電腦：隊友有賺到彩票，計分板和帳本一致', mates.length === 3 && mates.reduce((a, b) => a + b) > 0 && mates.every((n, i) => n <= books[i] && n >= books[i] - 8), `${mates.join('、')}｜${books.join('、')}`);

  await page.keyboard.press('KeyP');
  await page.mouse.up();
  const a = await state(page);
  await page.screenshot({ path: `${out}/d4-paused.png` });
  await wait(700);
  const b = await state(page);
  check('暫停：時間與子彈都不動，且已停火', b.mode === 'paused' && a.time === b.time && a.ammo === b.ammo && !b.trigger);
  await page.click('#resume');
  await page.mouse.down();
  await wait(400);
  const c = await state(page);
  check('繼續：不會快轉', c.mode === 'playing' && c.time - b.time < 1, `${(c.time - b.time).toFixed(2)} 秒`);
  await page.mouse.up();

  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  check('切走分頁：自動暫停', (await state(page)).mode === 'paused');
  await page.evaluate(() => { delete document.hidden; });
  await page.click('#resume');

  const before = await state(page);
  await page.setViewportSize({ width: 700, height: 900 });
  await wait(300);
  const after = await state(page);
  check('改變視窗大小：進度保留', after.tickets >= before.tickets && after.coins === before.coins && after.mode === 'playing');
  await page.setViewportSize({ width: 1280, height: 720 });

  // 把剩下的打完，檢查結算
  await page.evaluate(() => { const l = window.app.game.players[0].ledger; l.spend('coins', 'test', l.coins); l.spend('ammo', 'test', l.ammo); });
  await wait(300);
  const empty = await state(page);
  await page.keyboard.press('KeyC');
  await wait(100);
  check('沒代幣時投幣無效', (await state(page)).ammo === 0 && empty.coins === 0);
  await settled(page);
  await wait(300);
  await page.screenshot({ path: `${out}/d5-result.png` });
  const shown = Number(await page.textContent('#result-tickets'));
  check('結算：顯示彩票與紀錄', shown >= after.tickets && (await page.evaluate(() => localStorage.getItem('night-market-zombies.best'))) === String(shown), String(shown));
  await page.keyboard.press('Enter');
  await wait(200);
  const again = await state(page);
  check('再玩一局：重新開始', again.mode === 'playing' && again.tickets === 0 && again.coins === 6 && again.ammo === 20, JSON.stringify(again));
  check('電腦：沒有錯誤訊息', page.problems.length === 0, page.problems.join(' / '));
}

async function phone(name, device, place) {
  const page = await open({ ...devices[device] });
  await wait(1200);
  await page.screenshot({ path: `${out}/${name}1-title.png` });
  await page.tap(`#go-${place}`);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const { width, height } = page.viewportSize();
  let finger = { x: width / 2, y: height * 0.7, id: 1 };
  await touch('touchStart', [finger]);
  await wait(250);
  check(`${name}：按住就連發`, (await state(page)).ammo < 20);
  // 第二根手指按投幣，瞄準的手指不放
  const box = await page.locator('#coin').boundingBox();
  const second = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 2 };
  const s1 = await state(page);
  await touch('touchStart', [finger, second]);
  await touch('touchEnd', [second]);
  await wait(250);
  const s2 = await state(page);
  check(`${name}：一手瞄準、另一手投幣`, s2.coins === s1.coins - 1 && s2.trigger, `代幣 ${s1.coins} 到 ${s2.coins}`);
  const begin = Date.now();
  while (Date.now() - begin < 11000) {
    const t = await target(page);
    if (t) { finger = { x: t.x, y: Math.min(height - 1, t.y + 80), id: 1 }; await touch('touchMove', [finger]); }
    const s = await state(page);
    if (s.ammo <= 5 && s.coins > 0) await page.evaluate(() => window.app.controls.pressCoin());
    await wait(60);
  }
  await page.screenshot({ path: `${out}/${name}2-play.png` });
  const s3 = await state(page);
  check(`${name}：打得到怪`, s3.tickets > 5, JSON.stringify(s3));
  await fill(page);
  await until(page, () => window.app.game.players[0].launcher.aiming);
  await wait(700);
  await page.screenshot({ path: `${out}/${name}3-aim.png` });
  await touch('touchCancel', []);
  await wait(150);
  check(`${name}：手指被取消就停火，導彈不會誤射`, !(await state(page)).trigger && (await special(page)).aiming);
  // 最後打的怪可能在投幣鈕底下，重新按下時要按在街道上
  finger = { x: width / 2, y: height * 0.6, id: 1 };
  await touch('touchStart', [finger]);
  await wait(200);
  // 離自動發射還很久，這時發射才算是放開手指觸發的
  const spare = await page.evaluate(() => window.app.game.players[0].launcher.aimLeft);
  await touch('touchEnd', []);
  await page.waitForFunction(() => !window.app.game.players[0].launcher.aiming, null, { timeout: 1000, polling: 30 }).catch(() => undefined);
  check(`${name}：放開手指就發射`, spare > 1.2 && !(await special(page)).aiming, `還剩 ${spare.toFixed(1)} 秒`);
  await until(page, () => !window.app.game.players[0].launcher.busy);
  await page.evaluate(() => { window.app.game.boss.clock = 45; });
  await until(page, () => window.app.game.boss.stage === 'tap');
  if (place === 'harbor') await gallery(page, name, async (x, y) => {
    finger = { x, y: y + 80, id: 1 };
    if (finger.y >= height) check(`${name}：手指碰得到每一顆章魚燒`, false, `${finger.y}`);
    await touch('touchMove', [finger]);
  }, () => touch('touchStart', [finger]), () => touch('touchEnd', []));
  else {
    // 兩根手指輪流點
    const before = await special(page);
    for (let i = 0; i < 3; i++) {
      const one = { x: width * 0.3, y: height * 0.5, id: 1 };
      const two = { x: width * 0.6, y: height * 0.5, id: 2 };
      await touch('touchStart', [one]);
      await touch('touchStart', [one, two]);
      await touch('touchEnd', []);
      await wait(60);
    }
    await wait(150);
    const after = await special(page);
    check(`${name}：兩指輪流點魔王都算`, after.hits - before.hits >= 6, `${after.hits - before.hits} 下`);
  }
  await until(page, () => window.app.game.boss.stage === 'away');
  await challenge(page, name, async (x, y) => {
    // 手指在準星下方 80 像素；底排也要碰得到
    finger = { x, y: y + 80, id: 1 };
    if (finger.y >= height) check(`${name}：手指碰得到每一排氣球`, false, `${finger.y}`);
    await touch('touchMove', [finger]);
  }, () => touch('touchStart', [finger]), () => touch('touchEnd', []));
  await page.screenshot({ path: `${out}/${name}4-after.png` });
  check(`${name}：沒有錯誤訊息`, page.problems.length === 0, page.problems.join(' / '));
}

/** 等結算。導彈剛好充滿時要等它瞄準、落地才會結算，最久約 11 秒 */
const settled = (page) => page.waitForSelector('#result:not([hidden])', { timeout: 20000 });

/** 記下魔王或挑戰進行中最後一格的狀態。結束後街道立刻恢復，事後才讀會不準 */
const watch = (page) => page.evaluate(() => {
  const { game } = window.app;
  const look = () => JSON.stringify([game.players[0].ledger.ammo, game.targets.map((t) => [t.id, t.x, t.dist]), game.players.slice(1).map((m) => m.ledger.tickets)]);
  const result = () => ({ hits: game.boss.hits, popped: game.jackpot.popped, pot: game.jackpot.pot, lamps: game.jackpot.lamps, tickets: game.players[0].ledger.tickets, from: game.players[0].ledger.bySource('tickets') });
  const step = Object.getPrototypeOf(game).step;
  window.still = { before: look(), after: '' };
  game.step = function (inputs) {
    const active = this.boss.active || this.jackpot.active;
    if (active) window.still.after = look();
    step.call(this, inputs);
    if (active && !this.boss.active && !this.jackpot.active) window.still.end ??= result();
  };
});
/** 魔王或挑戰結束那一格的結果 */
const ended = async (page) => (await page.waitForFunction(() => window.still.end, null, { timeout: 5000, polling: 30 })).jsonValue();
/** 這段期間子彈、怪的位置、隊友的彩票是否完全沒變 */
const still = (page) => page.evaluate(() => window.still.before === window.still.after);

/** 計分元件是否互相遮住 */
async function overlap(page, name) {
  const clash = await page.evaluate(() => {
    const find = (id) => document.querySelector(id);
    const box = (id) => find(id).getBoundingClientRect();
    const seen = (id) => box(id).width > 0 && getComputedStyle(find(id)).visibility === 'visible';
    const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const ids = ['#mission', '#best', '#tools', '#special', '#jackpot', '#coin', '#panel', '#hint', '#combo', ...[1, 2, 3].map((n) => `#seats li:nth-child(${n})`)].filter(seen);
    return ids.flatMap((a, i) => ids.slice(i + 1).filter((b) => hit(box(a), box(b))).map((b) => `${a}/${b}`));
  });
  check(`${name}：計分元件互不重疊`, clash.length === 0, clash.join(' '));
}

/** 用真的滑鼠或手指打章魚燒魔王或花燈龍：看到亮的就移過去 */
async function gallery(page, name, move, press, letGo) {
  const boss = await page.evaluate(() => (window.app.game.config.boss.kind === 'dragon' ? '花燈龍' : '章魚燒魔王'));
  await overlap(page, `${name}（${boss}）`);
  const read = () => page.evaluate(() => { const { boss: b, players: [p], jackpot: j } = window.app.game; return { hits: b.hits, from: p.ledger.bySource('tickets'), lamps: j.lamps }; });
  // 每一個位置都要看得到、手指也碰得到（手指在準星下方 80 像素），沒有被計分元件蓋住
  const hidden = await page.evaluate(() => {
    const { game: { boss: b, config: c }, scene: { layout: l, density } } = window.app;
    const dragon = c.boss.kind === 'dragon';
    const { swum } = b;
    const spots = dragon ? Array.from({ length: 600 }, (_, i) => { b.swum = i / 10; return b.spot(-1); }) : c.octopus.spots;
    b.swum = swum;
    const { r: size } = dragon ? c.dragon : c.octopus;
    const boxes = ['#mission', '#best', '#tools', '#special', '#coin', '#panel'].map((id) => document.querySelector(id)).filter((el) => getComputedStyle(el).visibility === 'visible').map((el) => el.getBoundingClientRect());
    return spots.filter(({ u, v }) => {
      const [x, y, r] = [(l.cx + u * l.k) / density, (l.cy + v * l.k) / density, (size * l.k) / density];
      return x - r < 0 || x + r > innerWidth || y + 80 > innerHeight || boxes.some((b) => x + r > b.left && x - r < b.right && y + r > b.top && y - r < b.bottom);
    }).length;
  });
  check(`${name}：${boss}要射的地方都沒有被蓋住`, hidden === 0, `${hidden} 處被蓋住`);
  const a = await read();
  await watch(page);
  let held = false;
  while (true) {
    const next = await page.evaluate(() => {
      const { game: { boss: b }, scene: { layout: l, density } } = window.app;
      const arm = b.stage === 'tap' && (b.arms ? b.arms.find((x) => x.left > 0.2) : b.open[0]);
      return b.active ? arm ? { x: (l.cx + arm.u * l.k) / density, y: (l.cy + arm.v * l.k) / density } : 'wait' : null;
    });
    if (!next) break;
    if (next !== 'wait') { await move(next.x, next.y).catch(() => undefined); if (!held) { await press(); held = true; await move(next.x, next.y); } }
    await wait(40);
  }
  await letGo();
  const b = await ended(page);
  check(`${name}：射中 10 個擊破${boss}，不耗子彈、街道停住`, b.hits === 10 && await still(page), `${b.hits} 個`);
  const gain = Object.fromEntries(Object.entries(b.from).map(([k, n]) => [k, n - (a.from[k] ?? 0)]).filter(([, n]) => n));
  check(`${name}：得 25 張並點亮一盞燈`, gain.boss === 25 && b.lamps === a.lamps + 1, `${JSON.stringify(gain)}，燈 ${b.lamps} 盞`);
}

/** 選場景、紀錄分開記、換場景不殘留 */
async function travel() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await autopick(context);
  await context.addInitScript(() => { if (!localStorage.getItem('seen')) { localStorage.setItem('seen', '1'); localStorage.setItem('night-market-zombies.best', '438'); } });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  const ready = async () => { await page.goto(url); await page.waitForSelector('#go-harbor:not([disabled])'); };
  const record = (id) => page.textContent(`#go-${id} .record`);
  const sea = () => page.evaluate(() => !!document.querySelector('#street #sea'));
  await ready();
  check('舊的最佳紀錄歸夜市大街', (await record('street')) === '最佳 438 張' && (await record('harbor')) === '還沒玩過');
  const fresh = () => page.evaluate(() => [...document.querySelectorAll('.card.new')].map((el) => el.id).join());
  const four = 'go-stadium,go-typhoon,go-railway,go-onsen';
  check('還沒玩過的四個新場景有「新」標記，換頁的按鈕也有', (await fresh()) === four && await page.evaluate(() => document.getElementById('flip').classList.contains('new')), await fresh());
  await page.click('#go-harbor');
  await wait(1200);
  const kinds = await page.evaluate(() => [...new Set(window.app.game.targets.map((t) => t.kind))].sort().join());
  check('漁港：背景和怪都換了', (await sea()) && !/rider|gas/.test(kinds) && (await page.textContent('#best-value')) === '0', kinds);
  // 讓螃蟹從右邊的海裡爬上岸，走到左邊離場
  const crab = await page.evaluate(() => window.app.game.spawn('crab', { x: 640, dist: 1.8 }).id);
  await page.waitForFunction((id) => !window.app.game.targets.some((t) => t.id === id), crab, { timeout: 15000 });
  check('漁港：螃蟹橫越街道後離場', true);
  await page.evaluate(() => { const g = window.app.game; g.boss.clock = 45; g.players[0].launcher.charge = 0; });
  await page.waitForFunction(() => window.app.game.boss.stage === 'tap', null, { timeout: 15000, polling: 30 });
  await gallery(page, '電腦', (x, y) => page.mouse.move(x, y), () => page.mouse.down(), () => page.mouse.up());
  await page.evaluate(() => { const g = window.app.game, l = g.players[0].ledger; g.jackpot.lamps = 0; l.spend('coins', 'test', l.coins); l.spend('ammo', 'test', l.ammo); });
  await settled(page);
  const got = Number(await page.textContent('#result-tickets'));
  const names = await page.$$eval('#result-list small', (els) => els.map((el) => el.textContent).join());
  check('漁港：結算列出漁港的怪', names === '上班族,螃蟹,河豚,大胃王,箱子', names);
  await page.click('#switch');
  check('換場景：回到選單，紀錄分開', (await record('harbor')) === `最佳 ${got} 張` && (await record('street')) === '最佳 438 張' && (await fresh()) === four, `漁港 ${got}`);
  await page.click('#go-street');
  await wait(600);
  const back = await page.evaluate(() => ({ kinds: window.app.game.targets.map((t) => t.kind).join(), boss: window.app.game.config.boss.kind, best: document.getElementById('best-value').textContent }));
  check('換回夜市大街：沒有殘留漁港的東西', !(await sea()) && !/crab|puffer/.test(back.kinds) && back.boss === 'tea' && back.best === '438');
  await ready();
  check('重新整理後紀錄還在', (await record('harbor')) === `最佳 ${got} 張` && (await record('street')) === '最佳 438 張');
  check('漁港：沒有錯誤訊息', problems.length === 0, problems.join(' / '));
}

/** 小螢幕：選單、章魚燒、結算都要放得下 */
async function small(name, viewport) {
  const page = await open({ viewport, hasTouch: true, isMobile: true });
  const fits = (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((el) => { const b = el.getBoundingClientRect(); return b.left < 0 || b.right > innerWidth || b.top < 0 || b.bottom > innerHeight; }).map((el) => el.id || el.textContent), sel);
  let out = await fits('#title h1, .card, .doors button');
  check(`${name} ${viewport.width}x${viewport.height}：選單放得下`, out.length === 0, out.join(' '));
  await page.tap('#go-harbor');
  await page.evaluate(() => { window.app.game.boss.clock = 45; window.app.controls.trigger = true; });
  await page.waitForFunction(() => window.app.game.boss.stage === 'tap', null, { timeout: 15000, polling: 30 });
  await gallery(page, name, (x, y) => page.evaluate(([a, b]) => Object.assign(window.app.controls, { x: a, y: b }), [x, y]), async () => undefined, () => page.evaluate(() => { window.app.controls.trigger = false; }));
  await page.evaluate(() => { const g = window.app.game, l = g.players[0].ledger; g.jackpot.lamps = 0; l.spend('coins', 'test', l.coins); l.spend('ammo', 'test', l.ammo); });
  await settled(page);
  out = await fits('#result, #result li, #again, #switch, #result-shop');
  check(`${name} ${viewport.width}x${viewport.height}：結算放得下`, out.length === 0, out.join(' '));
  check(`${name}：沒有錯誤訊息`, page.problems.length === 0, page.problems.join(' / '));
}

/** 地下車站：列車、算命仙、冰爆槍，結束後換場景不殘留 */
async function station(name, options) {
  const page = await open(options);
  const portrait = page.viewportSize().width < page.viewportSize().height;
  await page.click('#go-station');
  await wait(400);
  const until = (test) => page.waitForFunction(test, null, { timeout: 20000, polling: 20 });
  const seen = await page.evaluate(() => ({ kinds: [...new Set(window.app.game.targets.map((t) => t.kind))], walk: window.app.game.targets.every((t) => t.walk || t.kind === 'airdrop') }));
  check(`${name}：車站的怪都沿著路線走`, seen.walk && seen.kinds.length > 1, seen.kinds.join());

  // 列車：每班車從三個車門放出 9 隻，開走後畫面乾淨
  await page.evaluate(() => { const { game } = window.app; const enter = game.enter; window.doors = {}; game.enter = function (kind, route, t) { if (route.door) window.doors[game.config.routes.indexOf(route)] = (window.doors[game.config.routes.indexOf(route)] ?? 0) + 1; return enter.call(this, kind, route, t); }; });
  await until(() => window.app.game.train.stage === 'leave');
  const doors = await page.evaluate(() => Object.values(window.doors));
  check(`${name}：列車三個車門各放出 3 隻`, doors.join() === '3,3,3', doors.join('、'));
  await until(() => window.app.game.train.stage === 'away');
  const drawn = await page.evaluate(() => window.app.scene.train.drawn === '' && window.app.scene.train.g.commandBuffer.length === 0);
  check(`${name}：列車開走後沒有殘留`, drawn);

  // 算命仙：叫他出來，用真的滑鼠打死他
  const aim = async (kind) => page.evaluate((k) => {
    const { game, scene } = window.app;
    const { eye, tilt } = game.config.camera;
    const t = game.targets.find((x) => x.kind === k);
    if (!t) return null;
    return { x: (scene.layout.cx + (t.x / t.dist) * scene.layout.k) / scene.density, y: (scene.layout.cy + ((eye - t.y - t.h / 2) / t.dist - tilt) * scene.layout.k) / scene.density };
  }, kind);
  const drop = () => page.evaluate(() => { const g = window.app.game; g.boss.clock = 45; g.players[0].launcher.charge = 0; });
  await drop();
  await until(() => window.app.game.targets.some((t) => t.kind === 'seer'));
  await overlap(page, `${name}（算命仙）`);
  const bar = await page.evaluate(() => { const { game, scene } = window.app; const t = game.targets.find((x) => x.kind === 'seer'); return t.hp / game.config.monsters.seer.hp; });
  check(`${name}：算命仙登場滿血`, bar === 1);
  const before = await page.evaluate(() => ({ tickets: window.app.game.players[0].ledger.tickets, lamps: window.app.game.jackpot.lamps }));
  await page.evaluate(() => { const g = window.app.game; g.giveWeapon(g.players[0], 'gatling'); });
  let held = false;
  const begin = Date.now();
  let shocks = 0;
  await page.evaluate(() => { window.shocks = 0; const { scene } = window.app; const play = scene.play; scene.play = function (events, ...rest) { window.shocks += events.filter((e) => e.type === 'shock').length; return play.call(this, events, ...rest); }; });
  while (Date.now() - begin < 11000) {
    const p = await aim('seer');
    if (!p) break;
    await page.mouse.move(p.x, p.y);
    if (!held) { await page.mouse.down(); held = true; }
    await wait(40);
  }
  await page.mouse.up();
  shocks = await page.evaluate(() => window.shocks);
  const after = await page.evaluate(() => ({ seer: window.app.game.targets.some((t) => t.kind === 'seer'), tickets: window.app.game.players[0].ledger.tickets, lamps: window.app.game.jackpot.lamps, from: window.app.game.players[0].ledger.bySource('tickets') }));
  check(`${name}：打倒算命仙，水晶球電到旁邊的殭屍，亮一盞燈`, !after.seer && after.lamps === before.lamps + 1 && shocks > 0, `電 ${shocks} 次，彩票 ${before.tickets} 到 ${after.tickets}`);

  // 冰爆槍：打中的那一圈會結冰，2.5 秒後化掉。亮燈後會停下來選牌，等選完再給槍
  await until(() => !window.app.game.offer && window.app.game.players[0].perks.taken.size > 0 && !window.app.game.players[0].launcher.busy);
  await page.evaluate(() => { const g = window.app.game; g.players[0].launcher.charge = 0; g.giveWeapon(g.players[0], 'ice'); });
  let froze = 0;
  // 先在街道中央按下；怪可能剛好在投幣鈕底下
  await page.mouse.move(page.viewportSize().width / 2, page.viewportSize().height / 2);
  await page.mouse.down();
  for (let i = 0; i < 90 && !froze; i++) {
    // 空投會換掉手上的槍，所以只打走路的
    const p = await target(page, true);
    if (p) await page.mouse.move(p.x, p.y);
    await wait(30);
    froze = await page.evaluate(() => window.app.game.targets.filter((t) => t.frozen).length);
  }
  await page.mouse.up();
  await wait(60);
  const { blocks, at } = await page.evaluate(() => ({ blocks: [...window.app.scene.actors.values()].filter((a) => a.ice).length, at: window.app.game.time }));
  check(`${name}：冰爆槍把一圈怪凍住`, froze > 0 && blocks > 0, `${froze} 隻、${blocks} 塊冰`);
  await page.waitForFunction((t) => window.app.game.time > t + 3.8, at, { timeout: 20000, polling: 30 });
  const thawed = await page.evaluate(() => ({ frozen: window.app.game.targets.filter((t) => t.frozen).length, ice: [...window.app.scene.actors.values()].filter((a) => a.ice).length }));
  check(`${name}：冰會化掉`, thawed.frozen === 0 && thawed.ice === 0, JSON.stringify(thawed));

  // 換場景：列車、冰塊、算命仙都不能留下
  await drop();
  await page.evaluate(() => { const g = window.app.game, l = g.players[0].ledger; g.train.stage = 'open'; g.train.left = 3; g.jackpot.lamps = 0; l.spend('coins', 'test', l.coins); l.spend('ammo', 'test', l.ammo); });
  await settled(page);
  const names = await page.$$eval('#result-list small', (els) => els.map((el) => el.textContent).join());
  check(`${name}：結算列出車站的怪`, names === '上班族,女乘客,流浪狗,炸彈頭,小黃司機,橄欖球員,大胃王,算命仙,箱子', names);
  const lost = await page.evaluate(() => [...document.querySelectorAll('#result, #result li, #again, #switch')].filter((el) => { const b = el.getBoundingClientRect(); return b.left < 0 || b.right > innerWidth || b.top < 0 || b.bottom > innerHeight + 1; }).length);
  check(`${name}：結算放得下`, lost === 0, `${lost} 個`);
  await page.click('#switch');
  await page.click('#go-street');
  await wait(900);
  const clean = await page.evaluate(() => { const { game, scene } = window.app; return { kinds: game.targets.map((t) => t.kind).join(), cam: JSON.stringify(game.config.camera), train: scene.train.drawn, bars: scene.bars.commandBuffer.length, ice: [...scene.actors.values()].filter((a) => a.ice).length, station: [...scene.actors.values()].some((a) => a.art === 'box' || ['lady', 'dog', 'bomb', 'taxi', 'rugby', 'seer'].includes(a.kind)) }; });
  check(`${name}：換回夜市大街沒有殘留`, clean.train === '' && clean.bars === 0 && clean.ice === 0 && !clean.station && clean.cam === '{"eye":470,"tilt":0}', JSON.stringify(clean));
  check(`${name}：沒有錯誤訊息`, page.problems.length === 0, page.problems.join(' / '));
  if (portrait) await page.screenshot({ path: `${out}/station-portrait.png` });
}

/** 山城燈會：天燈齊放、礦車、煙火砲、花燈龍，結束後換場景不殘留 */
async function hill(name, options) {
  const page = await open(options);
  await page.click('#go-hill');
  await wait(400);
  const until = (test) => page.waitForFunction(test, null, { timeout: 20000, polling: 20 });
  const seen = await page.evaluate(() => ({ kinds: [...new Set(window.app.game.targets.map((t) => t.kind))], walk: window.app.game.targets.every((t) => t.walk || t.kind === 'airdrop') }));
  check(`${name}：山城的怪都沿著路線走`, seen.walk && seen.kinds.length > 1, seen.kinds.join());

  // 天燈齊放：每個起點各放出兩盞，畫面上不會出現列車
  await page.evaluate(() => { const { game } = window.app; const enter = game.enter; window.sky = []; game.enter = function (kind, route, t) { if (route.door) window.sky.push(kind); return enter.call(this, kind, route, t); }; });
  await until(() => window.app.game.train.stage === 'leave');
  const sky = await page.evaluate(() => { const { config } = window.app.game; return { got: window.sky.join(), want: Array(config.routes.filter((r) => r.door).length * config.train.crowd).fill('lantern').join(), train: window.app.scene.train.drawn }; });
  check(`${name}：天燈齊放`, sky.got === sky.want && sky.train === '', `${sky.got.split(',').length} 盞`);

  // 煙火砲：對著人多的地方打，一發傷到好幾隻
  await page.evaluate(() => { const g = window.app.game; g.giveWeapon(g.players[0], 'firework'); window.most = 0; const { sparkle } = g; g.sparkle = function (...args) { const caught = sparkle.apply(this, args); window.most = Math.max(window.most, caught.length + (args[2] ? 1 : 0)); return caught; }; });
  // 在街道中央按下；怪可能剛好在投幣鈕底下
  await page.mouse.move(page.viewportSize().width / 2, page.viewportSize().height / 2);
  await page.mouse.down();
  for (let i = 0; i < 50; i++) {
    const p = await target(page);
    if (p) await page.mouse.move(p.x, p.y);
    if ((await state(page)).weapon !== 'firework') break;
    await wait(50);
  }
  await page.mouse.up();
  const most = await page.evaluate(() => window.most);
  check(`${name}：煙火砲一發傷到好幾隻`, most >= 3, `最多 ${most} 隻`);
  const carts = await page.evaluate(() => { const g = window.app.game; g.enter('crate', g.config.routes.find((r) => r.kinds.includes('crate')), 0.5); return new Promise((done) => setTimeout(() => done([...window.app.scene.actors.values()].filter((a) => a.kind === 'crate').map((a) => a.art)), 200)); });
  check(`${name}：箱子裝在礦車上`, carts.length > 0 && carts.every((a) => a === 'cart'), `${carts.length} 台`);

  await page.evaluate(() => { const g = window.app.game; g.boss.clock = 45; g.players[0].launcher.charge = 0; g.players[0].sinceShot = 0; });
  await until(() => window.app.game.boss.stage === 'tap');
  await gallery(page, name, (x, y) => page.mouse.move(x, y), () => page.mouse.down(), () => page.mouse.up());

  await page.evaluate(() => { const g = window.app.game, l = g.players[0].ledger; g.jackpot.lamps = 0; l.spend('coins', 'test', l.coins); l.spend('ammo', 'test', l.ammo); });
  await settled(page);
  const names = await page.$$eval('#result-list small', (els) => els.map((el) => el.textContent).join());
  check(`${name}：結算列出山城的怪`, names === '遊客,天燈怪,礦工,鞭炮人,高蹺人,舞獅,大胃王,礦車', names);
  const lost = await page.evaluate(() => [...document.querySelectorAll('#result, #result li, #again, #switch')].filter((el) => { const b = el.getBoundingClientRect(); return b.left < 0 || b.right > innerWidth || b.top < 0 || b.bottom > innerHeight + 1; }).length);
  check(`${name}：結算放得下`, lost === 0, `${lost} 個`);
  await page.click('#switch');
  await page.click('#go-street');
  await wait(900);
  const clean = await page.evaluate(() => { const { game, scene } = window.app; return { cam: JSON.stringify(game.config.camera), hill: [...scene.actors.values()].filter((a) => a.art === 'cart' || ['tourist', 'lantern', 'miner', 'cracker', 'stilt', 'lion'].includes(a.kind)).length, dragon: scene.children.list.filter((o) => o.visible && /^dragon/.test(o.texture?.key ?? '')).length }; });
  check(`${name}：換回夜市大街沒有殘留`, clean.hill === 0 && clean.dragon === 0 && clean.cam === '{"eye":470,"tilt":0}', JSON.stringify(clean));
  check(`${name}：沒有錯誤訊息`, page.problems.length === 0, page.problems.join(' / '));
}

/** 出遊去的四個場景：魔王、要列在結算的怪、專屬機關的檢查 */
const TRIPS = {
  stadium: {
    name: '球場', boss: '投手魔王', list: '上班族,女乘客,流浪狗,捕手,瓦斯桶,吉祥物,大胃王,箱子',
    async special(page, name, until) {
      // 捕手舉起手套：打中了但不扣血
      const guard = await page.evaluate(() => new Promise((done) => {
        const g = window.app.game;
        const t = g.spawn('catcher', { x: 0, dist: 1.6 });
        const [open] = g.config.monsters.catcher.guard;
        t.age = open + 0.02;
        const { hp } = t;
        const seen = new Set();
        const id = setInterval(() => seen.add(window.app.scene.actors.get(t.id)?.body.texture.key), 20);
        for (let i = 0; i < 3; i++) if (g.guarding(t)) g.damage(g.players[0], t, 0);
        setTimeout(() => { clearInterval(id); done({ frames: [...seen], hp: t.hp === hp, guarding: g.guarding(t) }); }, 260);
      }));
      check(`${name}：捕手舉起手套有自己的姿勢`, guard.hp && guard.guarding && guard.frames.every((f) => f?.endsWith('-2')), JSON.stringify(guard));
      await page.screenshot({ path: `${out}/${name}-捕手.png` });
      await page.evaluate(() => { const { train } = window.app.game; window.rush = 0; const g = window.app.game; const { enter } = g; g.enter = function (kind, route, t) { if (route.door) window.rush++; return enter.call(this, kind, route, t); }; if (train.stage === 'away') train.left = Math.min(train.left, 0.4); });
      await until(() => window.app.game.train.stage === 'arrive');
      await wait(500);
      await page.screenshot({ path: `${out}/${name}-換局.png` });
      await until(() => window.app.game.train.stage === 'leave');
      const [rush, want] = await page.evaluate(() => [window.rush, 2 * window.app.game.config.train.crowd]);
      check(`${name}：換局時兩邊休息區湧出人`, rush === want, `${rush} 個`);
    },
  },
  typhoon: {
    name: '颱風夜', boss: '颱風眼', list: '上班族,雨傘人,外送員,瓦斯桶,飛天招牌,大胃王,箱子',
    async special(page, name, until) {
      check(`${name}：一直在下雨`, await page.evaluate(() => window.app.scene.fair.rainLeft === Infinity));
      await page.evaluate(() => { const { train } = window.app.game; if (train.stage === 'away') train.left = Math.min(train.left, 0.4); });
      await until(() => window.app.game.breeze !== 0);
      await wait(350);
      await page.screenshot({ path: `${out}/${name}-預告.png` });
      const way = await page.evaluate(() => window.app.game.breeze);
      await until(() => window.app.game.wind !== 0);
      const mean = () => page.evaluate(() => { const list = window.app.game.targets.filter((t) => !t.walk?.ride && t.kind !== 'sign' && t.kind !== 'airdrop' && t.kind !== 'crate'); return list.reduce((n, t) => n + t.x, 0) / Math.max(1, list.length); });
      const from = await mean();
      await wait(1700);
      await page.screenshot({ path: `${out}/${name}-陣風.png` });
      const [to, wind, power] = [await mean(), await page.evaluate(() => window.app.game.wind), await page.evaluate(() => window.app.scene.wind.power)];
      check(`${name}：陣風照預告的方向把怪吹過去`, (to - from) * way > 40 && (wind === 0 || wind === way) && power * way > 0, `平均移動 ${Math.round(to - from)}`);
    },
  },
  railway: {
    name: '高山', boss: '神木魔王', list: '遊客,飛鼠,山豬,礦工,鞭炮人,大胃王,箱子',
    async special(page, name, until) {
      await page.evaluate(() => { const { train } = window.app.game; if (train.stage === 'away') train.left = Math.min(train.left, 0.4); });
      await until(() => window.app.game.targets.some((t) => t.walk?.ride && Math.abs(t.x) < 500));
      // 每一個搭車的殭屍腳下都要有車
      const feet = await page.evaluate(() => { const { scene, game } = window.app; const cars = scene.rail.cars.filter((c) => c.visible); return game.targets.filter((t) => t.walk?.ride).map((t) => { const { body } = scene.actors.get(t.id); return Math.min(...cars.map((c) => Math.hypot(c.x - body.x, 0))) / scene.layout.k; }); });
      check(`${name}：車上的殭屍都站在車上`, feet.length > 0 && feet.every((d) => d < 26), feet.map((d) => d.toFixed(1)).join('、'));
      await page.screenshot({ path: `${out}/${name}-火車.png` });
    },
  },
  onsen: {
    name: '溫泉', boss: '溫泉蛋魔王', list: '泡湯客,女乘客,遊客,木桶人,高蹺人,大胃王,箱子',
    async special(page, name, until) {
      // 清出前面的位置，用真的準星射左邊的開關
      const at = await page.evaluate(() => {
        const { game, scene: { layout: l, density } } = window.app;
        const { u, v } = game.springs.spot(0);
        for (const t of game.targets.filter((t) => t.x < 0 && t.dist < 2.2)) { t.walk = undefined; [t.x, t.dist] = [30, 3]; }
        return { x: (l.cx + u * l.k) / density, y: (l.cy + v * l.k) / density };
      });
      await page.mouse.move(at.x, at.y);
      await page.mouse.down();
      await until(() => window.app.game.springs.valves[0].rest > 0);
      await page.mouse.up();
      await until(() => window.app.scene.children.list.some((o) => o.visible && o.texture?.key === 'geyser' && o.scaleY > 0.5));
      await page.screenshot({ path: `${out}/${name}-水柱.png` });
      check(`${name}：射開關會噴出水柱`, true);
    },
  },
};

/** 用真的滑鼠打第十二階段的四隻魔王：瞄準開著的地方；神木轉過來就放開 */
async function bout(page, name, boss) {
  await overlap(page, `${name}（${boss}）`);
  const read = () => page.evaluate(() => { const { boss: b, players: [p], jackpot: j, config: c } = window.app.game; const rule = c[c.boss.kind]; return { hits: b.hits, need: b.need, prize: b.need * rule.tickets + rule.bonus, tickets: p.ledger.bySource('tickets').boss ?? 0, lamps: j.lamps }; });
  const a = await read();
  await watch(page);
  let [held, covered, shot, scolded] = [false, 0, 0, 0];
  while (true) {
    const next = await page.evaluate(() => {
      const { game: { boss: b, config: c }, scene: { layout: l, density } } = window.app;
      if (!b.active) return null;
      // 快轉過來以前就放開
      const stop = b.wary || (c.boss.kind === 'tree' && b.pose !== 'back');
      const at = !stop && b.stage === 'tap' && b.open[0];
      if (!at) return { wait: true, hits: b.hits };
      const p = { x: (l.cx + at.u * l.k) / density, y: (l.cy + at.v * l.k) / density, hits: b.hits };
      const boxes = ['#mission', '#best', '#tools', '#special', '#coin', '#panel'].map((id) => document.querySelector(id)).filter((el) => getComputedStyle(el).visibility === 'visible').map((el) => el.getBoundingClientRect());
      p.covered = p.x < 8 || p.x > innerWidth - 8 || p.y + 80 > innerHeight || boxes.some((r) => p.x > r.left && p.x < r.right && p.y > r.top && p.y < r.bottom);
      return p;
    });
    if (!next) break;
    if (next.wait) { if (held) { await page.mouse.up(); held = false; } }
    else {
      covered += Number(next.covered);
      await page.mouse.move(next.x, next.y);
      if (!held) { await page.mouse.down(); held = true; }
    }
    if (next.hits >= a.need / 2 && shot++ === 0) await page.screenshot({ path: `${out}/${name}-魔王.png` });
    await wait(24);
  }
  await page.mouse.up();
  const b = await ended(page);
  await wait(500);
  await page.screenshot({ path: `${out}/${name}-擊破.png` });
  const after = await read();
  check(`${name}：擊破${boss}，不耗子彈、街道停住`, b.hits === a.need && await still(page), `${b.hits}/${a.need}`);
  check(`${name}：${boss}要射的地方都沒有被蓋住`, covered === 0, `${covered} 次`);
  check(`${name}：得 ${a.prize} 張並點亮一盞燈`, b.from.boss - a.tickets === a.prize && b.lamps === a.lamps + 1, `${b.from.boss - a.tickets} 張，燈 ${b.lamps} 盞`);
}

async function trip(place, size) {
  const { name: at, boss, list, special } = TRIPS[place];
  const name = `${at}${size.name}`;
  const page = await open({ viewport: size.viewport });
  const lost = (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && (b.left < 0 || b.right > innerWidth || b.top < 0 || b.bottom > innerHeight + 1); }).map((el) => el.id || el.textContent), sel);
  await page.click('#flip');
  const off = await lost('#title h1, .card, #flip, .doors button');
  check(`${name}：選單第二頁放得下`, off.length === 0, off.join(' '));
  await page.click(`#go-${place}`);
  await wait(400);
  const until = (test) => page.waitForFunction(test, null, { timeout: 25000, polling: 20 });
  const seen = await page.evaluate(() => ({ kinds: [...new Set(window.app.game.targets.map((t) => t.kind))].join(), note: document.getElementById('hint')?.textContent }));
  check(`${name}：第一次進場會說明玩法`, (seen.note ?? '').length > 8 && (await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.getElementById('hint')); return new Set([...r.getClientRects()].map((b) => Math.round(b.top))).size; })) === 1, seen.note);
  await special(page, name, until);
  await page.evaluate(() => { const g = window.app.game; g.boss.clock = 45; g.players[0].launcher.charge = 0; g.players[0].sinceShot = 0; });
  await until(() => window.app.game.boss.stage === 'tap');
  await bout(page, name, boss);
  // 等選完強化再把子彈花光：選到加菜子彈會多 12 發
  await wait(600);
  await until(() => !window.app.game.offer);
  await page.evaluate(() => { const g = window.app.game, l = g.players[0].ledger; g.jackpot.lamps = 0; l.spend('coins', 'test', l.coins); l.spend('ammo', 'test', l.ammo); });
  await settled(page);
  const names = await page.$$eval('#result-list small', (els) => els.map((el) => el.textContent).join());
  check(`${name}：結算列出這裡的怪`, names === list, names);
  const cut = await lost('#result, #result li, #again, #switch');
  check(`${name}：結算放得下`, cut.length === 0, cut.join(' '));
  await page.screenshot({ path: `${out}/${name}-結算.png` });
  await page.click('#switch');
  await page.reload();
  await page.waitForSelector(`#go-${place}:not([disabled])`);
  check(`${name}：重新打開還是停在這一頁，「新」標記不見了`, await page.evaluate((id) => { const el = document.getElementById(`go-${id}`); return !el.hidden && !el.classList.contains('new') && document.querySelectorAll('.card.new').length === 3; }, place));
  await page.click('#flip');
  await page.click('#go-street');
  await wait(900);
  const left = await page.evaluate(() => { const { game, scene } = window.app; const keys = /^(pitcher|baseball|storm|tree-|egg|valve|geyser|rail-)/; return { kinds: [...scene.actors.values()].filter((a) => !(a.kind in game.config.spawn.weights) && !['crate', 'airdrop'].includes(a.kind)).map((a) => a.kind), art: scene.children.list.filter((o) => o.visible && keys.test(o.texture?.key ?? '')).map((o) => o.texture.key), rain: scene.fair.rainLeft, wind: scene.wind.power }; });
  check(`${name}：換回夜市大街沒有殘留`, left.kinds.length === 0 && left.art.length === 0 && left.rain === 0 && left.wind === 0, JSON.stringify(left));
  check(`${name}：沒有錯誤訊息`, page.problems.length === 0, page.problems.join(' / '));
  await page.context().close();
}
const SIZES = [{ name: '電腦', viewport: { width: 1280, height: 720 } }, { name: '直式', viewport: { width: 375, height: 553 } }, { name: '橫式', viewport: { width: 667, height: 375 } }];

/** 用真的滑鼠或手指射氣球：一排一排掃過去 */
async function challenge(page, name, move, press, letGo) {
  const read = () => page.evaluate(() => {
    const { jackpot: j, players: [p] } = window.app.game;
    return { popped: j.popped, pot: j.pot, lamps: j.lamps, tickets: p.ledger.tickets };
  });
  await page.evaluate(() => { const g = window.app.game; g.players[0].launcher.charge = 0; g.boss.clock = 0; g.jackpot.lamps = 2; window.app.hud.lit(g.time); });
  await wait(200);
  await overlap(page, `${name}（點燈時）`);
  await page.evaluate(() => { window.app.game.jackpot.lamps = 3; });
  await until(page, () => window.app.game.jackpot.stage === 'shoot');
  await overlap(page, `${name}（挑戰時）`);
  const a = await read();
  await watch(page);
  let held = false;
  while (true) {
    const next = await page.evaluate(() => {
      const { game: { jackpot: j }, scene: { layout: l, density } } = window.app;
      const b = j.stage === 'shoot' && j.balloons.find((x) => !x.popped);
      if (!b) return null;
      const { u, v } = j.spot(b);
      return { x: (l.cx + u * l.k) / density, y: (l.cy + v * l.k) / density };
    });
    if (!next) break;
    if (held) await move(next.x, next.y);
    else { await move(next.x, next.y).catch(() => undefined); await press(); held = true; await move(next.x, next.y); }
    await wait(40);
  }
  await letGo();
  const b = await ended(page);
  check(`${name}：射氣球不耗子彈、街道停住、隊友停手`, b.popped >= 15 && await still(page), `破 ${b.popped} 顆`);
  const won = b.popped === 24;
  check(`${name}：彩票和獎池正確`, b.lamps === 0 && b.tickets - a.tickets === b.popped + (won ? a.pot : 0) && b.pot === (won ? 100 : a.pot), won ? `全破，拿到 ${a.pot} 張` : `沒全破，獎池 ${b.pot}`);
}

/** 直接擺出導彈和魔王的狀況，用真的滑鼠與鍵盤操作 */
const special = (page) => page.evaluate(() => {
  const { game, mode } = window.app;
  const p = game.players[0];
  return { mode, aiming: p.launcher.aiming, flying: !!p.launcher.flight, charge: p.launcher.charge, stage: game.boss.stage, hits: game.boss.hits, coins: p.ledger.coins, ammo: p.ledger.ammo, tickets: p.ledger.tickets, first: game.targets[0]?.dist };
});
const until = (page, test, arg = null) => page.waitForFunction(test, arg, { timeout: 20000, polling: 30 });
const fill = (page) => page.evaluate(() => { window.app.game.players[0].launcher.charge = 50; });

async function specials() {
  const page = await open({ viewport: { width: 1280, height: 720 } });
  await page.click('#go-street');
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await wait(300);
  await fill(page);
  await until(page, () => window.app.game.players[0].launcher.aiming);
  const a = await special(page);
  await wait(700);
  check('導彈：瞄準時不耗子彈', (await special(page)).ammo === a.ammo);
  await page.keyboard.press('KeyP');
  await page.mouse.up();
  await page.click('#resume');
  await wait(300);
  const b = await special(page);
  check('導彈：暫停時放開不會發射，回來仍在瞄準', b.aiming && !b.flying);
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await wait(250);
  await page.mouse.up();
  await until(page, () => window.app.game.players[0].launcher.flight);
  await until(page, () => !window.app.game.players[0].launcher.flight);
  const c = await special(page);
  check('導彈：按住再放開就發射，炸到怪', !c.aiming && c.tickets > b.tickets, `彩票 ${b.tickets} 到 ${c.tickets}`);

  await page.focus('#coin');
  await page.evaluate(() => { window.app.game.boss.clock = 45; });
  await until(page, () => window.app.game.boss.stage === 'tap');
  const d = await special(page);
  for (let i = 0; i < 3; i++) { await page.keyboard.press('Space'); await wait(130); }
  const e = await special(page);
  check('魔王：空白鍵算點擊，不會誤投幣', e.hits >= 2 && e.coins === d.coins, `${e.hits} 下`);
  for (let i = 0; i < 4; i++) { await page.mouse.click(300 + i * 90, 300); await wait(100); }
  const f = await special(page);
  check('魔王：點畫面任何地方都算，街道停住、不耗子彈', f.hits >= e.hits + 3 && f.ammo === d.ammo && f.first === d.first, `${f.hits} 下`);
  await until(page, () => window.app.game.boss.stage === 'away');
  check('魔王：時間到離場，街道繼續', (await special(page)).tickets >= c.tickets + 3);
  const g = await special(page);
  await wait(400);
  check('魔王：結束後不會快轉', g.first - (await special(page)).first < 0.35);

  await page.evaluate(() => { window.app.game.jackpot.lamps = 3; });
  await until(page, () => window.app.game.jackpot.stage === 'enter');
  await page.keyboard.press('KeyP');
  const h = await page.evaluate(() => window.app.game.jackpot.left);
  await wait(500);
  check('大獎：暫停時倒數也停住', (await page.evaluate(() => window.app.game.jackpot.left)) === h);
  await page.click('#resume');
  await until(page, () => window.app.game.jackpot.stage === 'shoot');
  await page.evaluate(() => { window.app.game.jackpot.left = 0.1; });
  await until(page, () => window.app.game.jackpot.stage === 'away');
  await challenge(page, '電腦', (x, y) => page.mouse.move(x, y), () => page.mouse.down(), () => page.mouse.up());
  check('導彈與魔王：沒有錯誤訊息', page.problems.length === 0, page.problems.join(' / '));
}

/** 固定空投位置，連續讀取顯示卡畫面：可見像素應該幾乎不變，才沒有漏畫 */
async function pixels() {
  const page = await open({ viewport: { width: 1280, height: 720 } });
  await page.click('#go-street');
  const counts = await page.evaluate(async () => {
    const { game, scene } = window.app;
    game.config = { ...game.config, airdrop: { ...game.config.airdrop, life: 1e9 } };
    game.spawn('airdrop', { x: 150, y: 500 });
    game.spawn('airdrop', { x: -250, y: 500 });
    await new Promise((r) => setTimeout(r, 1500));
    const c = document.createElement('canvas');
    const g = c.getContext('2d', { willReadFrequently: true });
    [c.width, c.height] = [460, 185];
    const out = [];
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => setTimeout(r, 250));
      const image = await new Promise((r) => scene.game.renderer.snapshotArea(400, 60, 460, 185, r));
      await image.decode();
      g.clearRect(0, 0, 460, 185);
      g.drawImage(image, 0, 0);
      out.push(g.getImageData(0, 0, 460, 185).data.filter((v, k) => k % 4 === 3 && v > 200).length);
    }
    return out;
  });
  const [low, high] = [Math.min(...counts), Math.max(...counts)];
  check('畫面沒有漏畫', low > 12000 && low / high > 0.97, `${low} 到 ${high} 像素`);
}

async function blocked() {
  const context = await browser.newContext();
  await context.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto(url);
  await page.waitForSelector('#go-street:not([disabled])');
  await page.click('#go-street');
  await wait(300);
  check('不能存資料時仍可遊玩', (await state(page)).mode === 'playing' && problems.length === 0, problems.join(' / '));
}

/** 擺出三選一；remember 記下當下的狀態，用來檢查遊戲有沒有停住 */
const deal = (page) => page.evaluate(() => { const { game } = window.app; game.lightLamp(game.players[0]); });
const frozen = (page) => page.evaluate(() => { const { game: g } = window.app; return JSON.stringify([g.time, g.players[0].ledger.ammo, g.targets.map((t) => [t.id, t.dist]), g.players.slice(1).map((p) => p.ledger.tickets)]); });
const taken = (page) => page.evaluate(() => [...window.app.game.players[0].perks.taken].map(([id, n]) => `${id}${n}`).join());
const shown = (page) => page.waitForSelector('#offer:not([hidden])', { timeout: 6000 });

/** 連擊和三選一：滑鼠、鍵盤、暫停 */
async function cards() {
  const page = await open({ viewport: { width: 1280, height: 720 } });
  await page.evaluate(() => { window.byHand = true; });
  await page.click('#go-street');
  await page.mouse.move(640, 360);
  await wait(200);
  // 連擊：真的打 5 隻以上
  await page.mouse.down();
  let most = 0, times = 1;
  for (let i = 0; i < 160 && times < 2; i++) {
    const t = await target(page);
    if (t) await page.mouse.move(t.x, t.y);
    ({ most, times } = await page.evaluate(() => { const { combo } = window.app.game.players[0]; return { most: combo.best, times: combo.times }; }));
    await wait(40);
  }
  await wait(80);
  const hud = await page.evaluate(() => ({ seen: !document.getElementById('combo').hidden, times: document.getElementById('combo-times').textContent }));
  check('連擊：連續打中就加倍，畫面有顯示', times === 2 && hud.seen && hud.times === '×2', `最長 ${most}`);
  await overlap(page, '連擊顯示時');
  await page.mouse.move(640, 30);
  await wait(500);
  check('連擊：打空就歸零', await page.evaluate(() => window.app.game.players[0].combo.count === 0 && document.getElementById('combo').hidden));

  // 按著不放時跳出三張牌
  // 牌出現的那一刻就在頁面裡按下，機器再慢也還在保護時間裡
  const age = await page.evaluate(() => new Promise((done) => {
    const { game } = window.app;
    const wait = () => {
      if (document.getElementById('offer').hidden) return requestAnimationFrame(wait);
      dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit1' }));
      done(game.offer.age);
    };
    game.lightLamp(game.players[0]);
    wait();
  }));
  const a = await frozen(page);
  await wait(100);
  check('選牌：剛跳出來時不會誤選', (await taken(page)) === '' && age < 0.6, age.toFixed(2));
  await wait(900);
  check('選牌：三張不同的牌，街道停住、不耗子彈', a === await frozen(page) && new Set(await page.$$eval('.perk strong', (els) => els.map((el) => el.textContent))).size === 3);
  const text = await page.textContent('#offer-cards');
  await page.keyboard.press('KeyP');
  const hidden = await page.evaluate(() => { const b = document.getElementById('offer').getBoundingClientRect(); return b.width === 0; });
  await page.mouse.up();
  await page.click('#resume');
  await wait(200);
  check('選牌：暫停時收起來，回來還是同樣三張', hidden && (await state(page)).mode === 'playing' && text === await page.textContent('#offer-cards') && a === await frozen(page));
  const want = await page.evaluate(() => window.app.game.offer.cards[1]);
  await page.keyboard.press('2');
  await wait(300);
  check('選牌：按 2 選中間那張，街道繼續', (await taken(page)) === `${want}1` && a !== await frozen(page) && await page.isHidden('#offer'), want);

  await deal(page);
  await shown(page);
  await wait(800);
  const ammo = (await state(page)).ammo;
  const third = await page.evaluate(() => { const g = window.app.game; return [g.offer.cards[2], g.players[0].perks.level(g.offer.cards[2]) + 1]; });
  await page.click('[data-pick="2"]');
  await wait(250);
  const now = await state(page);
  check('選牌：滑鼠點得到，不會順便開槍', (await taken(page)).includes(third.join('')) && now.ammo === ammo + (third[0] === 'ammo' ? 12 : 0), third.join(''));
  await page.keyboard.press('KeyP');
  check('暫停時列出這局的強化', (await page.$$('#paused-perks li')).length === Number(await page.evaluate(() => window.app.game.players[0].perks.taken.size)));
  await page.click('#resume');

  // 八種牌各拿一張：畫面跟著規則走，沒有錯誤
  await page.evaluate(() => { const { game } = window.app; for (const id of ['ammo', 'pierce', 'chain', 'long', 'charge', 'blast', 'steady', 'share']) if (!game.players[0].perks.level(id)) game.givePerk(game.players[0], id); });
  await page.mouse.move(640, 330);
  await page.mouse.down();
  await fill(page);
  await until(page, () => window.app.game.players[0].launcher.aiming);
  const zone = await page.evaluate(() => { const { game } = window.app; return game.players[0].launcher.radius / game.config.rocket.radius; });
  await wait(500);
  await page.mouse.up();
  await until(page, () => !window.app.game.players[0].launcher.busy);
  check('強化：特大份導彈的爆炸圈變大', zone === 1.5, `${zone} 倍`);
  // 新的一局要從頭來過
  await page.evaluate(() => { const l = window.app.game.players[0].ledger; l.spend('coins', 'test', l.coins); l.spend('ammo', 'test', l.ammo); });
  await settled(page);
  const extra = await page.textContent('#result-extra');
  check('結算：寫出錢包和最長連擊', /錢包共 [\d,]+ 張/.test(extra) && Number(/最長連擊 (\d+)/.exec(extra)[1]) >= most, extra);
  await page.click('#again');
  await wait(200);
  check('再玩一局：強化和連擊都歸零', (await taken(page)) === '' && await page.evaluate(() => window.app.game.players[0].combo.best < 5 && document.getElementById('combo').hidden));
  check('連擊與選牌：沒有錯誤訊息', page.problems.length === 0, page.problems.join(' / '));
}

/** 手機：一根手指按著瞄準，另一根選牌；放開再選也可以 */
async function cardsTouch(name, viewport) {
  const page = await open({ viewport, hasTouch: true, isMobile: true });
  await page.evaluate(() => { window.byHand = true; });
  await page.tap('#go-hill');
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const finger = { x: viewport.width / 2, y: viewport.height * 0.7, id: 1 };
  await touch('touchStart', [finger]);
  await wait(300);
  await deal(page);
  await shown(page);
  await wait(900);
  const lost = await page.evaluate(() => [...document.querySelectorAll('#offer-title, .perk, .perk .text, .perk strong')].filter((el) => { const b = el.getBoundingClientRect(); const c = (el.closest('.perk') ?? el).getBoundingClientRect(); return b.left < 0 || b.right > innerWidth || b.top < 0 || b.bottom > innerHeight || b.bottom > c.bottom + 1 || b.right > c.right + 1; }).length);
  check(`${name}：三張牌都放得下`, lost === 0, `${lost} 個超出`);
  await page.screenshot({ path: `${out}/cards-${viewport.width}.png` });
  const centre = async (n) => { const b = await page.locator(`[data-pick="${n}"]`).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, id: 2 }; };
  const want = await page.evaluate(() => window.app.game.offer.cards[1]);
  const second = await centre(1);
  await touch('touchStart', [finger, second]);
  await touch('touchEnd', [second]);
  await wait(250);
  check(`${name}：一手瞄準、另一手選牌`, (await taken(page)) === `${want}1` && (await state(page)).trigger, want);
  await touch('touchCancel', []);
  await deal(page);
  await shown(page);
  await wait(900);
  await page.tap('[data-pick="0"]');
  await wait(250);
  check(`${name}：放開手指再點牌也可以`, await page.isHidden('#offer') && !(await state(page)).trigger);
  check(`${name}：沒有錯誤訊息`, page.problems.length === 0, page.problems.join(' / '));
}

const profile = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('night-market-zombies.profile') ?? 'null'));

/** 兌獎所和圖鑑：兌換、換裝、解鎖、重新整理後還在 */
async function shopping() {
  const page = await open({ viewport: { width: 1280, height: 720 } }, { best: '438', 'best.harbor': '300' });
  const state7 = (id) => page.textContent(`#${id} .state`);
  check('兌獎所：第一次打開，以前的最佳紀錄加起來當開戶禮', (await page.textContent('#open-shop-note')) === '738 張' && (await page.textContent('#open-dex-note')) === '0 / 33');
  await page.click('#open-shop');
  await page.click('#turret-tea');
  check('兌獎所：彩票不夠換不了', (await state7('turret-tea')) === '還差 162 張' && (await page.textContent('#shop-tickets')) === '738');
  await page.click('#turret-lantern');
  const ask = await state7('turret-lantern');
  await page.click('#reticle-star');
  check('兌獎所：要再按一次才會換，改按別的就取消', ask === '再按一次兌換' && (await state7('turret-lantern')) === '400 張' && (await page.textContent('#shop-tickets')) === '738');
  await page.click('#turret-lantern');
  await page.click('#turret-lantern');
  await page.click('#reticle-star');
  await page.click('#reticle-star');
  check('兌獎所：扣掉彩票並直接換上，第一次換有成就送 50 張', (await page.textContent('#shop-tickets')) === '188' && (await page.textContent('#shop-note')).startsWith('成就達成：換新裝') && (await state7('turret-lantern')) === '使用中' && (await state7('reticle-star')) === '使用中' && (await state7('turret-classic')) === '換上');
  await page.keyboard.press('Escape');
  check('兌獎所：Esc 回到選單', await page.isVisible('#title') && (await page.textContent('#open-shop-note')) === '188 張');
  await page.reload();
  await page.waitForSelector('#go-street:not([disabled])');
  await page.click('#go-street');
  await page.mouse.move(640, 360);
  await wait(400);
  const look = () => page.evaluate(() => window.app.scene.children.list.map((o) => o.texture?.key ?? '').filter((k) => k.startsWith('turret-')).join());
  check('重新整理後外觀還在，遊戲裡看得到', (await look()).includes('turret-lantern/pistol') && (await look()).includes('turret-lantern/base'), await look());

  // 打倒過就解鎖；魔王也算
  await page.evaluate(() => { window.app.game.boss.clock = 45; window.app.game.players[0].launcher.charge = 0; });
  await until(page, () => window.app.game.boss.stage === 'tap');
  await page.evaluate(() => { window.app.game.boss.hits = window.app.game.boss.need - 1; }).catch(() => undefined);
  for (let i = 0; i < 40 && (await special(page)).stage === 'tap'; i++) { await page.mouse.click(640, 360); await wait(30); }
  await until(page, () => window.app.game.boss.stage === 'away');
  await page.mouse.down();
  for (let i = 0; i < 60; i++) { const t = await target(page); if (t) await page.mouse.move(t.x, t.y); await wait(50); }
  await page.mouse.up();
  const kills = await page.evaluate(() => Object.entries(window.app.tally).filter(([k, n]) => n && k !== 'airdrop').map(([k]) => k).sort().join());
  const before = await profile(page);
  await page.evaluate(() => { const l = window.app.game.players[0].ledger; l.spend('coins', 'test', l.coins); l.spend('ammo', 'test', l.ammo); });
  await settled(page);
  const after = await profile(page);
  const got = Number(await page.textContent('#result-tickets'));
  // 這一局剛好達成的成就也會送彩票
  const prizes = Object.fromEntries([...readFileSync(new URL('../src/config/feats.ts', import.meta.url), 'utf8').matchAll(/^  (\w+): \{ name.*? reward: (\d+)/gm)].map((m) => [m[1], Number(m[2])]));
  const feats = after.feats.filter((id) => !before.feats.includes(id)).reduce((n, id) => n + prizes[id], 0);
  check('結算：彩票存進錢包', before.tickets === 188 && after.tickets === 188 + got + feats, `188 + ${got} + 成就 ${feats} = ${after.tickets}`);
  const found = Object.keys(after.beaten).sort();
  check('圖鑑：打倒的怪和魔王都解鎖', found.includes('tea') && kills.split(',').filter((k) => k !== 'crate').every((k) => found.includes(k)), found.join());
  check('結算：第一次打倒的有「新」標記', (await page.$$('#result .fresh')).length === found.filter((k) => k !== 'tea').length);
  await page.click('#result-shop');
  await page.click('#shop .back');
  check('從結算打開兌獎所，返回時回到結算', await page.isVisible('#result'));
  await page.click('#switch');
  await page.click('#open-dex');
  await page.click('#dex-tea');
  const known = await page.textContent('#dex-name');
  await page.click('#dex-dragon');
  const unknown = await page.evaluate(() => [document.getElementById('dex-name').textContent, document.getElementById('dex-facts').textContent, document.getElementById('dex-dragon').className].join());
  check('圖鑑：打過的看得到名字，沒打過的只有剪影和出沒地點', known === '珍奶魔王' && unknown === '？？？,出沒：山城燈會,cell locked', unknown);
  check('圖鑑：剛好 33 格', (await page.$$('#dex-list .cell')).length === 33 && (await page.textContent('#dex-count')) === `${found.length} / 33`);
  check('兌獎所與圖鑑：沒有錯誤訊息', page.problems.length === 0, page.problems.join(' / '));
}

/** 壞掉或被改過的存檔不能讓遊戲打不開 */
async function broken() {
  for (const [name, saved] of Object.entries({ 亂碼: '{{{', 型別不對: '{"tickets":"lots","owned":5,"worn":null,"beaten":[1]}', 不存在的外觀: '{"tickets":-9,"owned":["x"],"worn":{"turret":"x","reticle":"turret-gold","outfit":7},"beaten":{"office":"a","ghost":3}}' })) {
    const page = await open({ viewport: { width: 800, height: 600 } }, { profile: saved });
    await page.click('#open-shop');
    const worn = await page.$$eval('.item.worn', (els) => els.map((el) => el.id).join());
    await page.click('#shop .back');
    await page.click('#go-street');
    await wait(300);
    check(`存檔壞掉（${name}）：用原廠外觀照常開始`, worn === 'turret-classic,reticle-classic,outfit-classic' && (await state(page)).mode === 'playing' && page.problems.length === 0, `${worn} ${page.problems.join(' / ')}`);
    await page.context().close();
  }
}

/** 各種螢幕：兌獎所和圖鑑不能左右超出，返回鍵一直看得到 */
/** 把子彈和代幣用光，等結算 */
async function finish(page) {
  await page.evaluate(() => {
    const { game } = window.app;
    const { ledger } = game.players[0];
    [game.offer, game.picks] = [undefined, []];
    ledger.spend('coins', 'test', ledger.coins);
    ledger.spend('ammo', 'test', ledger.ammo);
  });
  await page.waitForSelector('#result:not([hidden])', { timeout: 20000 });
}
const stored = (page, key) => page.evaluate((k) => localStorage.getItem(`night-market-zombies.${k}`), key);
const words = (page, id) => page.$eval(`#${id}`, (el) => el.textContent.trim());

/** 每日挑戰從開始到領獎，以及成就頁；存檔是第七階段的樣子 */
async function daily() {
  const old = { tickets: 700, owned: ['turret-lantern'], worn: { turret: 'turret-lantern' }, beaten: { office: 95, rider: 20 } };
  const page = await open({ viewport: { width: 1280, height: 720 } }, { profile: JSON.stringify(old), 'best.hill': '321', place: 'harbor' }, '2027-01-22');
  // 2027-01-22 是星期五：連擊派對，夜市大街
  check('成就：舊存檔已經做到的，打開就補領', (await words(page, 'open-feats-note')) === '2 / 18' && JSON.parse(await stored(page, 'profile')).tickets === 800, await stored(page, 'profile'));
  await page.click('#open-feats');
  const list = await page.$$eval('#feats-list li', (els) => els.map((el) => [el.id, el.className]));
  check('成就：18 項都在，新達成的有記號', list.length === 18 && list.filter(([, c]) => c === 'done fresh').map(([id]) => id).join() === 'feat-opening,feat-dress', JSON.stringify(list.filter(([, c]) => c)));
  await page.keyboard.press('Escape');
  await page.click('#open-feats');
  check('成就：看過就不再標新', await page.$$eval('#feats-list .fresh', (els) => els.length === 0));
  await page.click('#feats .back');

  await page.click('#open-daily');
  check('每日挑戰：日期、規則、場景和達標張數', (await words(page, 'daily-date')) === '1 月 22 日' && (await words(page, 'daily-rule')) === '連擊派對' && (await words(page, 'daily-place')) === '場景：夜市大街', await words(page, 'daily-goal'));
  await page.screenshot({ path: `${out}/daily-page.png` });
  await page.click('#daily-go');
  await wait(400);
  const goal = Number(await words(page, 'best-value'));
  check('每日挑戰：右上角是達標張數，開場說明規則', (await words(page, 'best-label')) === '達標' && goal > 0 && (await words(page, 'hint')).startsWith('連擊派對'), await words(page, 'hint'));
  const seed = await page.evaluate(() => window.app.today.seed);
  await page.mouse.move(640, 380);
  await page.mouse.down();
  await wait(3200);
  await page.evaluate((n) => { const p = window.app.game.players[0]; p.combo.best = 30; p.ledger.add('tickets', 'test', n); }, goal);
  // 兩則通知誰先都可以
  const heard = new Set();
  for (let i = 0; i < 120 && heard.size < 2; i++) {
    const hint = await words(page, 'hint');
    if (hint.startsWith('成就達成') && !heard.has('feat')) { heard.add('feat'); await page.screenshot({ path: `${out}/daily-feat.png` }); }
    if (hint.startsWith('達標了')) heard.add('goal');
    await wait(80);
  }
  check('遊戲中的通知：成就達成和達標都會說一聲', heard.size === 2, [...heard].join());
  check('每日挑戰：右上角改成已達標', (await words(page, 'best-label')) === '已達標');
  await page.mouse.up();
  await finish(page);
  await page.screenshot({ path: `${out}/daily-result.png` });
  const saved = JSON.parse(await stored(page, 'profile'));
  check('每日挑戰：結算說達標並送獎', (await words(page, 'result-title')) === '每日挑戰達標！' && (await words(page, 'result-best')) === '送 100 張，集點卡 1 / 7' && (await words(page, 'result-feats')).includes('今日特餐'), `${await words(page, 'result-best')} ${await words(page, 'result-feats')}`);
  check('每日挑戰：存檔記了一格，場景紀錄和常去的場景都沒動', saved.daily.done && saved.stamps === 1 && (await stored(page, 'best')) === null && (await stored(page, 'place')) === 'harbor', `${JSON.stringify(saved.daily)} ${await stored(page, 'place')}`);
  const earned = saved.tickets;
  await page.click('#again');
  check('每日挑戰：再玩一局還是同一題', (await page.evaluate(() => window.app.today.seed)) === seed && (await words(page, 'best-label')) === '達標');
  await finish(page);
  const again = JSON.parse(await stored(page, 'profile'));
  check('每日挑戰：同一天不重複領獎', again.stamps === 1 && again.tickets - earned === Number(await words(page, 'result-tickets')), `${await words(page, 'result-title')} ${await words(page, 'result-best')}`);
  await page.click('#switch');
  check('選單：每日挑戰標示已達標', (await words(page, 'open-daily-note')) === '連擊派對，已達標');
  await page.click('#go-hill');
  await wait(200);
  check('回到一般場景：右上角是最佳紀錄，規則是原本的', (await words(page, 'best-label')) === '最佳紀錄' && (await words(page, 'best-value')) === '321' && (await page.evaluate(() => window.app.game.config.combo.steps.length)) === 2);
  await page.reload();
  await page.waitForSelector('#go-street:not([disabled])');
  check('重新整理：成就和集點都還在', (await words(page, 'open-daily-note')).includes('已達標') && Number((await words(page, 'open-feats-note')).split(' ')[0]) >= 4, await words(page, 'open-feats-note'));
  await page.evaluate(() => localStorage.setItem('night-market-zombies.profile', JSON.stringify({ tickets: 0, stamps: 6, stats: { days: 6 } })));
  await page.reload();
  await page.waitForSelector('#go-street:not([disabled])');
  await page.click('#open-daily');
  await page.click('#daily-go');
  await page.evaluate(() => window.app.game.players[0].ledger.add('tickets', 'test', 900));
  await finish(page);
  const full = JSON.parse(await stored(page, 'profile'));
  check('集點卡：集滿 7 格送 400 張，換一張新卡', (await words(page, 'result-best')) === '集滿一張集點卡，送 400 張！' && full.stamps === 0 && full.feats.includes('stamps'), await words(page, 'result-best'));
  check('每日挑戰：沒有錯誤訊息', page.problems.length === 0, page.problems.join(' / '));
  await page.context().close();
}

/** 七天各玩幾秒；cards 是這時候至少選過幾張強化 */
async function rules(list) {
  for (const [day, name, test, cards = 0] of list) {
    const page = await open({ viewport: { width: 1280, height: 720 } }, {}, day);
    await page.click('#open-daily');
    const rule = await words(page, 'daily-rule');
    await page.click('#daily-go');
    await wait(300);
    const first = await page.evaluate(test);
    await page.evaluate(() => { window.app.game.airdropIn = 0.5; });
    await page.mouse.move(640, 380);
    await page.mouse.down();
    for (let i = 0; i < 60; i++) { const t = await target(page); if (t) await page.mouse.move(t.x, t.y); await wait(50); }
    await page.screenshot({ path: `${out}/rule-${day}.png` });
    const s = await state(page);
    const picked = await page.evaluate(() => [...window.app.game.players[0].perks.taken.values()].reduce((sum, n) => sum + n, 0));
    check(`${name}：規則有生效，玩得動`, rule === name && first && picked >= cards && s.tickets > 0 && page.problems.length === 0, `${first} ${JSON.stringify(s)} ${page.problems.join(' / ')}`);
    await page.context().close();
  }
}

async function pages(sizes) {
  for (const [width, height] of sizes) {
    const page = await open({ viewport: { width, height }, hasTouch: true, isMobile: width < 800 }, { profile: JSON.stringify({ tickets: 12345, owned: [], worn: {}, beaten: { office: 1234, seer: 2 } }) });
    for (const [name, id] of [['兌獎所', 'shop'], ['圖鑑', 'dex'], ['每日挑戰', 'daily'], ['成就', 'feats']]) {
      await page.click(`#open-${id}`);
      if (id === 'dex') await page.click('#dex-office');
      const bad = await page.evaluate((s) => {
        const menu = document.getElementById('menu');
        const cut = [...document.querySelectorAll(`#${s} :is(button, strong, .state, h2, h3, p, svg, canvas)`)].filter((el) => { const b = el.getBoundingClientRect(); return !el.ownerSVGElement && b.width && (b.left < -1 || b.right > innerWidth + 1 || el instanceof HTMLElement && el.tagName !== 'CANVAS' && el.clientWidth && el.scrollWidth > el.clientWidth + 2); }).map((el) => `${el.tagName}#${el.id}「${el.textContent}」`);
        menu.scrollTop = 1e5;
        const last = document.querySelector(`#${s}`).getBoundingClientRect(), back = document.querySelector(`#${s} .back`).getBoundingClientRect();
        if (last.bottom > innerHeight + 1) cut.push(`底部超出 ${last.bottom - innerHeight}`);
        if (back.top < -1) cut.push('返回鍵捲走了');
        return cut;
      }, id);
      check(`${width}x${height}：${name}放得下`, bad.length === 0, bad.join(' '));
      await page.screenshot({ path: `${out}/${id}-${width}.png` });
      await page.click(`#${id} .back`);
    }
    check(`${width}x${height}：沒有錯誤訊息`, page.problems.length === 0, page.problems.join(' / '));
    await page.context().close();
  }
}

/** 清空街道，在中央放一隻大怪，回傳弱點和身體中央在畫面上的位置 */
const lone = (page, kind, hp) => page.evaluate(([kind, hp]) => {
  const { game, scene } = window.app;
  for (const t of game.targets) scene.dismiss(t.id, 0);
  game.targets = [];
  game.config = { ...game.config, spawn: { ...game.config.spawn, cap: 0 }, monsters: { ...game.config.monsters, [kind]: { ...game.config.monsters[kind], cross: Infinity } } };
  const t = game.spawn(kind, { x: 0, dist: 1.5 });
  t.speed = 0;
  if (hp) t.hp = hp;
  const l = scene.layout;
  const px = ({ u, v }) => ({ x: (l.cx + u * l.k) / scene.density, y: (l.cy + v * l.k) / scene.density });
  const w = game.weakOf(t);
  return { id: t.id, weak: w && px(w), body: px({ u: 0, v: (game.config.camera.eye - t.h * 0.45) / t.dist }) };
}, [kind, hp]);
/** 在畫面上點一下，打一發 */
const tap = async (page, { x, y }) => { await page.mouse.move(x, y); await wait(60); await page.mouse.down(); await wait(90); await page.mouse.up(); await wait(120); };

async function feel() {
  const page = await open({ viewport: { width: 1280, height: 720 } });
  await page.click('#go-street');
  await wait(300);
  // 隊友不要來搶
  await page.evaluate(() => { const { game } = window.app; game.players.splice(1); window.log = []; const take = game.drainEvents.bind(game); game.drainEvents = () => { const e = take(); window.log.push(...e); return e; }; });
  const hits = () => page.evaluate(() => { const list = window.log.filter((e) => e.type === 'hit' && e.player === 0); window.log = []; return list; });

  const fat = await lone(page, 'fat');
  await wait(500);
  const mark = await page.evaluate((id) => { const { scene } = window.app; const w = scene.actors.get(id).weak; return { on: w.visible, x: w.x / scene.density, y: w.y / scene.density }; }, fat.id);
  check('弱點：靶心畫在真正算弱點的位置', mark.on && Math.hypot(mark.x - fat.weak.x, mark.y - fat.weak.y) < 3, `差 ${Math.hypot(mark.x - fat.weak.x, mark.y - fat.weak.y).toFixed(1)} 像素`);
  await hits();
  await tap(page, fat.weak);
  const on = await hits();
  await page.screenshot({ path: `${out}/feel-weak.png` });
  await tap(page, fat.body);
  const off = await hits();
  check('弱點：點靶心扣兩倍，點肚子照舊', on.length > 0 && on.every((e) => e.weak && e.damage === 2) && off.length > 0 && off.every((e) => !e.weak && e.damage === 1), `${on.map((e) => e.damage)}｜${off.map((e) => e.damage)}`);

  /** 按下去打倒大怪後，記下每一格畫面走了多少遊戲時間 */
  const paces = (seconds) => page.evaluate((ms) => new Promise((done) => {
    const { app } = window;
    const list = [];
    let [t0, real] = [app.game.time, performance.now()];
    const end = real + ms;
    const tick = (now) => { list.push([now - real, (app.game.time - t0) * 1000]); [t0, real] = [app.game.time, now]; if (now < end) requestAnimationFrame(tick); else done(list); };
    requestAnimationFrame(tick);
  }), seconds * 1000);
  const total = (list) => list.reduce((a, [r, g]) => [a[0] + r, a[1] + g], [0, 0]);
  await page.evaluate(() => { const t = window.app.tempo; window.stops = []; const stop = t.stop.bind(t); t.stop = (s) => { stop(s); window.stops.push([s, t.held]); }; });
  const last = await lone(page, 'fat', 1);
  await wait(400);
  await tap(page, last.body);
  const [stop] = await page.evaluate(() => window.stops);
  check('打擊手感：打倒大怪停格一下', stop?.[0] === 0.07 && stop[1] > 0.05, JSON.stringify(stop));
  await wait(500);
  await page.evaluate(() => { window.stops = []; });
  const small = await lone(page, 'office', 1);
  await wait(300);
  await tap(page, small.body);
  check('打擊手感：小怪不停格', (await page.evaluate(() => window.stops.length)) === 0 && (await hits()).length > 0);

  await page.evaluate(() => { window.app.tempo.linger(); });
  const slow = total(await paces(0.4));
  const scale = await page.evaluate(() => window.app.scene.tweens.timeScale);
  await wait(700);
  const usual = total(await paces(0.5));
  check('打擊手感：慢動作時遊戲和動畫一起變慢，之後恢復', slow[1] / slow[0] < 0.5 && scale < 0.6 && usual[1] / usual[0] > 0.85, `${(slow[1] / slow[0]).toFixed(2)} 倍，動畫 ${scale.toFixed(2)}，之後 ${(usual[1] / usual[0]).toFixed(2)}`);

  const give = (gun) => page.evaluate((g) => { const { game } = window.app; game.giveWeapon(game.players[0], g); }, gun);
  const turret = () => page.evaluate(() => window.app.scene.gunners[0].turret.texture.key);
  for (const [gun, text] of [['gatling', '一次掃五排'], ['shotgun', '子彈更多'], ['lightning', '7 隻'], ['ice', '凍得更多'], ['firework', '煙火炸得更大']]) {
    await give(gun);
    await wait(150);
    const first = await turret();
    await give(gun);
    // 上一把的說明還沒播完時會排隊
    await until(page, (t) => document.getElementById('hint').textContent.includes(t), text);
    check(`進化：第二把 ${gun} 換成特別版，說明差在哪裡`, first.endsWith(`/${gun}`) && (await turret()).endsWith(`/${gun}+`), await words(page, 'hint'));
    await page.screenshot({ path: `${out}/feel-${gun}.png` });
  }
  check('手感組：沒有錯誤訊息', page.problems.length === 0, page.problems.join());
  await page.context().close();
}

/** 減少動態效果時不停格；圖鑑寫出弱點；擊破魔王真的會放慢 */
async function feelMore() {
  const calm = await open({ viewport: { width: 900, height: 600 }, reducedMotion: 'reduce' });
  await calm.click('#go-street');
  await wait(300);
  const held = await calm.evaluate(() => { const { tempo } = window.app; tempo.stop(1); tempo.linger(); return [tempo.held, tempo.slow]; });
  check('減少動態效果：不停格也不放慢', held.join() === '0,0', held.join());
  await calm.context().close();

  const page = await open({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true }, { profile: JSON.stringify({ tickets: 0, owned: [], worn: {}, beaten: { gas: 3, office: 9 } }) });
  await page.click('#open-dex');
  await page.click('#dex-gas');
  const gas = await words(page, 'dex-text');
  await page.screenshot({ path: `${out}/feel-dex.png` });
  await page.click('#dex-office');
  check('圖鑑：大怪寫出弱點，小怪沒有', gas.endsWith('弱點是桶頂的閥門。') && !(await words(page, 'dex-text')).includes('弱點'), gas);
  await page.click('#dex-fat');
  check('圖鑑：還沒打倒過不會先說破', !(await words(page, 'dex-text')).includes('弱點'));
  await page.click('#dex .back');
  await page.click('#go-street');
  await wait(300);
  await page.evaluate(() => { const { tempo, game } = window.app; window.slowed = 0; const linger = tempo.linger.bind(tempo); tempo.linger = () => { linger(); window.slowed = tempo.slow; }; game.boss.clock = 45; });
  // 魔王要開著槍才會來
  await page.evaluate(() => { window.app.controls.trigger = true; });
  await until(page, () => window.app.game.boss.stage === 'tap');
  // 先打到剩最後幾下，機器再慢也點得完
  await page.evaluate(() => { const { game } = window.app; game.boss.hits = game.config.boss.breakHits - 4; });
  for (let i = 0; i < 40 && await page.evaluate(() => window.app.game.boss.stage === 'tap'); i++) { await page.touchscreen.tap(120 + (i % 3) * 40, 260); await wait(40); }
  await until(page, () => window.slowed > 0 || window.app.game.boss.stage === 'away');
  check('打擊手感：擊破魔王會放慢', (await page.evaluate(() => window.slowed)) > 0.5);
  check('手感組（手機）：沒有錯誤訊息', page.problems.length === 0, page.problems.join());
  await page.context().close();
}

/** 雙人：平板上四隻手指、借代幣、選牌、轉螢幕、結算 */
async function duoTouch(name, viewport, place) {
  const page = await open({ viewport, hasTouch: true, isMobile: true }, { best: '50', 'best.hill': '60', 'duo.best': '300' });
  await page.evaluate(() => { window.byHand = true; });
  await page.tap('#party-duo');
  await page.tap('#room-here');
  check(`${name}：選雙人後，卡片顯示雙人的紀錄`, (await page.textContent('#go-street .record')).includes('300') && (await page.textContent('#go-hill .record')).includes('還沒'));
  if (!(await page.isVisible(`#go-${place}`))) await page.tap('#flip');
  await page.tap(`#go-${place}`);
  await page.evaluate(() => { const { game } = window.app; game.config = { ...game.config, spawn: { ...game.config.spawn, cap: 0 }, airdrop: { ...game.config.airdrop, every: Infinity }, perks: { ...game.config.perks, opening: 0 } }; game.targets = []; });
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const { width: w, height: h } = viewport;
  const [one, two] = [{ x: w * 0.3, y: h * 0.6, id: 1 }, { x: w * 0.7, y: h * 0.6, id: 2 }];
  const both = () => page.evaluate(() => window.app.desk.players.map((c) => [c.trigger, Math.round(c.x)]));
  const ammo = () => page.evaluate(() => window.app.game.humans.map((p) => p.ledger.ammo));
  await touch('touchStart', [one]);
  await touch('touchStart', [one, two]);
  await wait(500);
  const [a, b] = await both();
  check(`${name}：兩隻手指各控制一座砲台`, a[0] && b[0] && a[1] === Math.round(one.x) && b[1] === Math.round(two.x), JSON.stringify([a, b]));
  check(`${name}：兩個人各用自己的子彈`, (await ammo()).every((n) => n < 20), String(await ammo()));
  await page.screenshot({ path: `${out}/${name}1-play.png` });
  await overlap(page, `${name}：計分板互不重疊`);
  // 1P 拖過中線，2P 放開
  one.x = w * 0.6;
  await touch('touchMove', [one, two]);
  await touch('touchEnd', [two]);
  await wait(120);
  const [c, d] = await both();
  check(`${name}：拖過中線仍是 1P，2P 放開只停自己的`, c[0] && c[1] === Math.round(one.x) && !d[0], JSON.stringify([c, d]));
  // 2P 用完代幣，向 1P 借；1P 的手指不放
  await page.evaluate(() => { const { ledger } = window.app.game.players[1]; ledger.spend('coins', 'test', ledger.coins); ledger.spend('ammo', 'test', ledger.ammo); });
  await wait(200);
  check(`${name}：沒代幣時投幣鈕變成借代幣`, (await page.textContent('#coin-lend-2')) === '向 1P 借' && (await page.isVisible('#coin-lend-2')) && (await page.isEnabled('#coin-2')) && !(await page.isVisible('#coin-lend')));
  const coin = await page.locator('#coin-2').boundingBox();
  const before = await page.evaluate(() => window.app.game.players[0].ledger.coins);
  const tap = { x: coin.x + coin.width / 2, y: coin.y + coin.height / 2, id: 3 };
  await touch('touchStart', [one, tap]);
  await wait(60);
  await touch('touchEnd', [tap]);
  await wait(200);
  const lent = await page.evaluate(() => [window.app.game.players[0].ledger.coins, window.app.game.players[1].ledger.ammo, window.app.desk.players[0].trigger]);
  check(`${name}：借到一枚，1P 射擊不中斷`, lent[0] === before - 1 && lent[1] === 20 && lent[2], String(lent));
  // 三選一只在 2P 那一半
  await touch('touchEnd', []);
  await page.evaluate(() => { const { game } = window.app; game.lightLamp(game.players[1]); });
  await until(page, () => !document.getElementById('offer').hidden);
  await wait(700);
  const cards = await page.evaluate(() => [...document.querySelectorAll('#offer .perk')].map((el) => { const r = el.getBoundingClientRect(); return [r.left, r.right, r.top, r.bottom]; }));
  check(`${name}：牌只出現在 2P 那一半，沒有超出畫面`, cards.length === 3 && cards.every(([l, r, t, bottom]) => l >= w / 2 && r <= w && t >= 0 && bottom <= h), JSON.stringify(cards[0]));
  await page.touchscreen.tap(w * 0.25, h * 0.5);
  await wait(200);
  check(`${name}：1P 按自己那一半不會選到牌`, await page.isVisible('#offer'));
  await page.screenshot({ path: `${out}/${name}2-offer.png` });
  await page.touchscreen.tap((cards[1][0] + cards[1][1]) / 2, (cards[1][2] + cards[1][3]) / 2);
  await until(page, () => document.getElementById('offer').hidden);
  check(`${name}：選到的是 2P 的強化`, (await page.evaluate(() => window.app.game.humans.map((p) => p.perks.taken.size))).join() === '0,1');
  await wait(300);
  check(`${name}：效果寫在 2P 那邊`, (await page.textContent('#tip-2')).includes('：') && !(await page.textContent('#tip')).includes('：'), await page.textContent('#tip-2'));
  // 轉成直的會暫停，轉回來才能繼續
  await page.setViewportSize({ width: h, height: w });
  await until(page, () => window.app.mode === 'paused');
  check(`${name}：轉直會暫停，不能繼續`, (await page.isDisabled('#resume')) && (await page.isVisible('#paused-note')));
  await page.setViewportSize(viewport);
  await until(page, () => !document.getElementById('resume').disabled);
  await page.tap('#resume');
  check(`${name}：轉回來可以繼續`, await page.evaluate(() => window.app.mode === 'playing') && !(await page.isVisible('#paused-note')));
  // 射氣球：兩輪、平分
  await page.evaluate(() => { const { jackpot } = window.app.game; while (!jackpot.ready) jackpot.light(); });
  await until(page, () => window.app.game.jackpot.stage === 'shoot');
  await wait(300);
  check(`${name}：氣球要破兩輪`, (await page.textContent('#special-count')).endsWith('/ 48'), await page.textContent('#special-count'));
  await overlap(page, `${name}：射氣球時計分板互不重疊`);
  await page.screenshot({ path: `${out}/${name}3-jackpot.png` });
  await page.evaluate(() => { window.app.game.jackpot.stage = 'away'; const [p, q] = window.app.game.humans; p.ledger.add('tickets', 'test', 400 - p.ledger.tickets); q.ledger.add('tickets', 'test', 250 - q.ledger.tickets); for (const { ledger } of [p, q]) { ledger.spend('ammo', 'test', ledger.ammo); ledger.spend('coins', 'test', ledger.coins); } });
  await until(page, () => window.app.mode === 'result');
  const saved = await page.evaluate((id) => ({ duo: localStorage.getItem(`night-market-zombies.duo.best${id === 'street' ? '' : `.${id}`}`), solo: localStorage.getItem(`night-market-zombies.best${id === 'street' ? '' : `.${id}`}`) }), place);
  check(`${name}：結算是兩個人合計，皇冠給張數多的`, (await page.textContent('#result-tickets')) === '650' && (await page.locator('#result-duo .p1 .crown').count()) === 1 && (await page.locator('#result-duo .p2 .crown').count()) === 0);
  check(`${name}：記在雙人紀錄，單人紀錄不變`, saved.duo === '650' && Number(saved.solo) < 100, JSON.stringify(saved));
  await wait(300);
  await page.screenshot({ path: `${out}/${name}4-result.png` });
  // 每日挑戰還是一個人
  await page.tap('#switch');
  await page.tap('#open-daily');
  await page.tap('#daily-go');
  await wait(200);
  check(`${name}：每日挑戰維持單人`, (await page.evaluate(() => window.app.game.humans.length)) === 1 && !(await page.isVisible('#side-2')) && (await page.isVisible('#best')));
  check(`${name}：沒有錯誤訊息`, page.problems.length === 0, page.problems.join());
  await page.context().close();
}

/** 雙人：電腦上 1P 用鍵盤、2P 用滑鼠；哪些裝置看得到雙人 */
async function duoKeys() {
  const page = await open({ viewport: { width: 1280, height: 720 } });
  await page.click('#party-duo');
  await page.click('#room-here');
  await page.click('#go-street');
  await page.evaluate(() => { const { game } = window.app; game.config = { ...game.config, spawn: { ...game.config.spawn, cap: 0 } }; game.targets = []; });
  await page.mouse.move(900, 300);
  const from = await page.evaluate(() => window.app.desk.players[0].x);
  await page.keyboard.down('KeyD');
  await page.keyboard.down('Space');
  await until(page, (x) => window.app.desk.players[0].x > x + 200 && window.app.game.players[0].ledger.ammo < 20, from);
  await page.keyboard.up('KeyD');
  const now = await page.evaluate(() => ({ x: window.app.desk.players.map((c) => c.x), ammo: window.app.game.humans.map((p) => p.ledger.ammo) }));
  check('雙人電腦：WASD 移動 1P，空白鍵射擊；滑鼠是 2P', now.x[1] === 900 && now.ammo[0] < 20 && now.ammo[1] === 20, JSON.stringify(now));
  await page.keyboard.up('Space');
  await page.mouse.down();
  await wait(300);
  await page.mouse.up();
  const later = await page.evaluate(() => window.app.game.humans.map((p) => p.ledger.ammo));
  check('雙人電腦：滑鼠左鍵只射 2P 的', later[1] < 20 && later[0] >= now.ammo[0] - 1, String(later));
  await page.keyboard.press('KeyC');
  await page.keyboard.press('Slash');
  await wait(100);
  check('雙人電腦：C 和斜線各投自己的幣', (await page.evaluate(() => window.app.game.humans.map((p) => p.ledger.coins))).join() === '5,5');
  await page.keyboard.press('KeyP');
  check('雙人電腦：P 暫停', await page.evaluate(() => window.app.mode === 'paused'));
  await page.screenshot({ path: `${out}/雙人電腦1-paused.png` });
  await page.keyboard.press('Enter');
  await wait(200);
  check('雙人電腦：Enter 繼續後不會自己開槍', await page.evaluate(() => window.app.mode === 'playing' && !window.app.desk.players[1].firing));
  check('雙人電腦：沒有錯誤訊息', page.problems.length === 0, page.problems.join());
  await page.context().close();

  for (const [name, viewport, seen, usable] of [['手機直式', { width: 390, height: 844 }, false, false], ['手機橫式', { width: 932, height: 430 }, false, false], ['平板直式', { width: 768, height: 1024 }, true, false], ['平板橫式', { width: 1024, height: 700 }, true, true]]) {
    // 上次選了雙人，換到放不下的畫面要自動回到單人
    const p = await open({ viewport, hasTouch: true, isMobile: true }, { duo: '2' });
    const [party, note] = [await p.isVisible('#party'), await p.isVisible('#party-note')];
    await p.tap('#go-street');
    await wait(150);
    const people = await p.evaluate(() => window.app.game.humans.length);
    check(`雙人：${name}${usable ? '可以玩' : seen ? '提示要橫放' : '不顯示'}`, party === seen && note === (seen && !usable) && people === (usable ? 2 : 1), JSON.stringify({ party, note, people }));
    await p.context().close();
  }
}

/** 兩台一起玩：同一個瀏覽器的兩個分頁，中間有延遲、會漏掉一些 */
async function pair(name, [one, two], line = '50,0.1') {
  const context = await browser.newContext();
  const pages = [];
  for (const viewport of [one, two]) {
    const page = await context.newPage();
    page.problems = [];
    page.on('pageerror', (e) => page.problems.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') page.problems.push(m.text()); });
    await page.setViewportSize(viewport);
    await page.goto(`${url}?line=${line}`);
    await page.waitForSelector('#go-street:not([disabled])', { timeout: 20000 });
    pages.push(page);
  }
  const [a, b] = pages;
  await a.click('#party-duo');
  await a.click('#room-open');
  await until(a, () => /^房號 \d{4}$/.test(document.getElementById('lobby-title').textContent));
  const code = (await a.textContent('#lobby-title')).slice(3);
  await a.screenshot({ path: `${out}/${name}1-waiting.png` });
  await b.click('#party-duo');
  await until(b, () => document.querySelector('#room-list button'));
  check(`${name}：另一台看到房號，不用打字`, (await b.textContent('#room-list')) === `加入 ${code}`);
  await b.click('#room-list button');
  await Promise.all(pages.map((p) => until(p, () => window.app.stage === 'together')));
  await wait(100);
  check(`${name}：連上後只有房主能選場景`, (await a.isVisible('#go-street')) && !(await b.isVisible('#go-street')) && (await b.textContent('#lobby-title')).includes('你是 2P'));
  await a.screenshot({ path: `${out}/${name}2-host.png` });
  return { context, a, b, code };
}
const both = (a, b, fn, arg) => Promise.all([a.evaluate(fn, arg), b.evaluate(fn, arg)]);
/** 兩台在同一格的檢查碼 */
const marks = () => [...window.app.match.net.marks];
const same = async (a, b) => { const [x, y] = await both(a, b, marks); const other = new Map(y); const common = x.filter(([tick]) => other.has(tick)); return { count: common.length, equal: common.every(([tick, code]) => other.get(tick) === code) }; };

async function roomPlay() {
  const name = '開房間';
  const { context, a, b } = await pair(name, [{ width: 1180, height: 820 }, { width: 1024, height: 700 }]);
  await a.click('#go-harbor');
  await until(b, () => window.app.mode === 'playing' && window.app.game.time > 0.3);
  const begin = await both(a, b, () => ({ place: window.app.place, seat: window.app.seat, who: getComputedStyle(document.querySelector(`#side${window.app.seat ? '-2' : ''} .who`), '::before').content }));
  check(`${name}：另一台自動開始同一個場景，各坐一邊`, begin.map((s) => `${s.place}${s.seat}${s.who}`).join() === 'harbor0"1P 你",harbor1"2P 你"', JSON.stringify(begin));
  // 各自射擊：只用自己的子彈，另一台看得到
  await b.mouse.move(700, 300);
  await b.mouse.down();
  await until(a, () => window.app.game.players[1].ledger.ammo < 18);
  await b.mouse.up();
  const ammo = await a.evaluate(() => window.app.game.humans.map((p) => p.ledger.ammo));
  check(`${name}：2P 開槍，1P 那台看得到，而且只用 2P 的子彈`, ammo[0] === 20 && ammo[1] < 18, String(ammo));
  const aims = await both(a, b, () => window.app.game.players[1].aim);
  check(`${name}：兩台看到的 2P 準星一樣`, Math.abs(aims[0].u - aims[1].u) < 1 && Math.abs(aims[0].v - aims[1].v) < 1, JSON.stringify(aims));
  // 對方的投幣鈕按不動；按 C 只投自己的
  const coins = () => a.evaluate(() => window.app.game.humans.map((p) => p.ledger.coins).join());
  const coin = await a.locator('#coin-2').boundingBox();
  await a.mouse.click(coin.x + 40, coin.y + 40);
  await b.keyboard.press('KeyC');
  await until(a, () => window.app.game.players[1].ledger.coins === 5);
  check(`${name}：各投各的幣`, (await coins()) === '6,5', await coins());
  // 三選一：兩台同時亮燈籠，輪到 2P 選
  await until(a, () => window.app.match.net.tick > 0);
  const lit = Math.max(...(await both(a, b, () => window.app.match.net.tick))) + 90;
  await both(a, b, (tick) => { const { game } = window.app; const step = game.step.bind(game); let n = window.app.match.net.tick; game.step = (inputs) => { step(inputs); if (++n === tick) game.lightLamp(game.players[1]); }; }, lit);
  await Promise.all([a, b].map((p) => until(p, () => !document.getElementById('offer').hidden)));
  await wait(400);
  check(`${name}：輪到的人才能選牌，另一台寫著誰在選`, (await a.textContent('#offer-title')) === '2P 正在選強化' && (await b.textContent('#offer-title')) === '2P，選一個強化！');
  await a.keyboard.press('Digit1');
  await a.screenshot({ path: `${out}/${name}3-offer.png` });
  await wait(700);
  check(`${name}：1P 按了也不會幫 2P 選`, await b.isVisible('#offer'));
  await b.click('#offer [data-pick="1"]');
  await Promise.all([a, b].map((p) => until(p, () => document.getElementById('offer').hidden)));
  const picked = await both(a, b, () => window.app.game.humans.map((p) => [...p.perks.taken.keys()].join()).join('/'));
  check(`${name}：兩台都算在 2P 身上，而且是同一張`, picked[0] === picked[1] && /^\/\w+$/.test(picked[0]), picked.join('　'));
  // 暫停、繼續
  await a.keyboard.press('KeyP');
  await until(b, () => !document.getElementById('wait').hidden);
  check(`${name}：一台暫停，另一台也停並說明`, (await b.textContent('#wait-text')) === '1P 暫停了，等一下就繼續', await b.textContent('#wait-text'));
  const stopped = await b.evaluate(() => window.app.game.time);
  // 等的時候就按住，恢復後要能直接開槍
  await b.mouse.move(640, 300);
  await b.mouse.down();
  await wait(500);
  check(`${name}：停住時街道不會自己走`, (await b.evaluate(() => window.app.game.time)) === stopped);
  await a.click('#resume');
  await until(b, (t) => window.app.game.time > t + 1 && document.getElementById('wait').hidden, stopped);
  check(`${name}：等的時候先按住，恢復後直接開槍`, await b.evaluate(() => window.app.game.players[1].sinceShot < 1));
  await b.mouse.up();
  await until(a, () => window.app.match.net.marks.size >= 4);
  const equal = await same(a, b);
  check(`${name}：兩台每一次比對都相同`, equal.equal && equal.count >= 3 && !(await both(a, b, () => window.app.match.net.broken)).includes(true), JSON.stringify(equal));
  // 打完：各自存自己的彩票
  const purse = await both(a, b, () => window.app.profile.tickets);
  const last = Math.max(...(await both(a, b, () => window.app.match.net.tick))) + 90;
  await both(a, b, (tick) => { const { game } = window.app; const step = game.step.bind(game); let n = window.app.match.net.tick; game.step = (inputs) => { step(inputs); if (++n !== tick) return; const [p, q] = game.humans; p.ledger.add('tickets', 'test', 400 - p.ledger.tickets); q.ledger.add('tickets', 'test', 250 - q.ledger.tickets); for (const { ledger } of [p, q]) { ledger.spend('ammo', 'test', ledger.ammo); ledger.spend('coins', 'test', ledger.coins); } }; }, last);
  await Promise.all([a, b].map((p) => until(p, () => window.app.mode === 'result')));
  const gained = (await both(a, b, () => window.app.profile.tickets)).map((n, i) => n - purse[i]);
  const totals = await both(a, b, () => document.getElementById('result-tickets').textContent);
  check(`${name}：兩台結算相同，各存各的彩票`, totals[0] === totals[1] && gained[0] >= 400 && gained[1] >= 250 && gained[1] < gained[0], JSON.stringify({ totals, gained }));
  check(`${name}：由房主決定下一局`, (await a.isVisible('#again')) && !(await b.isVisible('#again')) && (await b.textContent('#result-wait')) === '等 1P 選下一局…' && (await b.locator('#result-duo .p2 b').textContent()) === '2P 你');
  await b.screenshot({ path: `${out}/${name}4-result.png` });
  await a.click('#again');
  await until(b, () => window.app.mode === 'playing' && window.app.game.time > 0.2);
  check(`${name}：再玩一局，另一台跟著開始`, (await both(a, b, () => window.app.match.round.id)).every((id, _, all) => id === all[0]));
  // 其中一台關掉
  await b.close();
  await until(a, () => !document.getElementById('wait-end').hidden);
  check(`${name}：對方斷線會說明，可以不等`, (await a.textContent('#wait-text')).includes('斷線'), await a.textContent('#wait-text'));
  await a.screenshot({ path: `${out}/${name}5-gone.png` });
  await a.click('#wait-end');
  await until(a, () => window.app.mode === 'result' && window.app.stage === 'waiting');
  check(`${name}：不等就結算，房間繼續開著等人`, (await a.textContent('#result-wait')) === '2P 離開房間了' && !(await a.isVisible('#again')));
  check(`${name}：沒有錯誤訊息`, [...a.problems, ...b.problems].length === 0, [...a.problems, ...b.problems].join());
  await context.close();
}

/** 小平板、離開房間、提早結束、轉螢幕、改回一台 */
/** 兩台裝置玩出遊去的四個場景：各自掃射，遇到機關和魔王，每次比對都要相同 */
async function roomTrip(places) {
  for (const place of places) {
    const name = `開房間${TRIPS[place].name}`;
    const { context, a, b } = await pair(name, [{ width: 1180, height: 820 }, { width: 1024, height: 700 }]);
    await a.click('#flip');
    await a.click(`#go-${place}`);
    await until(b, () => window.app.mode === 'playing' && window.app.game.time > 0.3);
    // 讓魔王提早到，兩台在同一格改
    const at = Math.max(...(await both(a, b, () => window.app.match.net.tick))) + 90;
    await both(a, b, (tick) => { const { game } = window.app; const step = game.step.bind(game); let n = window.app.match.net.tick; game.step = (inputs) => { step(inputs); if (++n === tick) game.boss.clock = game.config.boss.every - 1; }; }, at);
    for (const p of [a, b]) await p.mouse.down();
    // 魔王來了以後再打 6 秒
    let shot = false;
    let end = Date.now() + 30000;
    for (let i = 0; Date.now() < end; i++) {
      await a.mouse.move(590 + Math.sin(i / 5) * 330, 400 + Math.cos(i / 7) * 120);
      await b.mouse.move(512 + Math.cos(i / 6) * 300, 340 + Math.sin(i / 4) * 110);
      if (!shot && await a.evaluate(() => window.app.game.boss.stage === 'tap')) { shot = true; end = Date.now() + 6000; await a.screenshot({ path: `${out}/${name}-魔王.png` }); await overlap(a, `${name}（魔王）`); }
      await wait(60);
    }
    const [x, y] = await both(a, b, () => ({ place: window.app.place, broken: window.app.match.net.broken }));
    const equal = await same(a, b);
    check(`${name}：兩台同一個場景，遇過魔王，每次比對都相同`, x.place === place && y.place === place && shot && !x.broken && !y.broken && equal.equal && equal.count >= 3, JSON.stringify({ ...equal, shot, x, y }));
    check(`${name}：沒有錯誤訊息`, [...a.problems, ...b.problems].length === 0, [...a.problems, ...b.problems].join());
    await context.close();
  }
}

async function roomLeave() {
  const name = '房間小平板';
  const { context, a, b } = await pair(name, [{ width: 900, height: 560 }, { width: 1366, height: 768 }], '120,0.2');
  for (const [p, who] of [[a, '房主'], [b, '加入的人']]) {
    const spill = await p.evaluate(() => { const m = document.getElementById('menu'); return m.scrollHeight - m.clientHeight; });
    check(`${name}：${who}的選單放得下`, spill <= 0, String(spill));
  }
  await a.click('#go-hill');
  await until(b, () => window.app.mode === 'playing' && window.app.game.time > 1);
  // 轉直：兩台都停；轉回來才能繼續
  await a.setViewportSize({ width: 560, height: 900 });
  await until(b, () => !document.getElementById('wait').hidden);
  check(`${name}：轉直會暫停，另一台會等`, (await a.isDisabled('#resume')) && (await a.isVisible('#paused-note')));
  await a.setViewportSize({ width: 900, height: 560 });
  await a.screenshot({ path: `${out}/${name}3-paused.png` });
  await a.click('#give-up');
  await Promise.all([a, b].map((p) => until(p, () => window.app.mode === 'result')));
  check(`${name}：一台結束，另一台也結算`, (await b.textContent('#result-best')) === '對方先結算了', await b.textContent('#result-best'));
  await a.click('#switch');
  await wait(200);
  check(`${name}：換場景時還在房間裡`, (await a.isVisible('#go-street')) && (await a.textContent('#lobby-title')) === '連上了，你是 1P');
  await b.click('#switch');
  await b.click('#room-leave');
  await until(a, () => document.getElementById('lobby').dataset.stage === 'waiting');
  check(`${name}：2P 離開，房主回去等人`, (await a.textContent('#lobby-text')).startsWith('2P 離開了'));
  await a.click('#party-solo');
  await until(b, () => !document.querySelector('#room-list button'));
  await a.click('#go-street');
  await wait(200);
  check(`${name}：改成單人就離開房間，照常一個人玩`, (await a.evaluate(() => window.app.game.humans.length)) === 1 && (await a.evaluate(() => window.app.stage)) === 'alone');
  check(`${name}：沒有錯誤訊息`, [...a.problems, ...b.problems].length === 0, [...a.problems, ...b.problems].join());
  await context.close();

  const alone = await open({ viewport: { width: 1180, height: 820 } });
  await alone.click('#party-duo');
  await until(alone, () => document.getElementById('lobby').dataset.stage === 'none');
  check('房間：連不上時說明，還是可以兩個人玩一台', (await alone.textContent('#lobby-title')) === '這裡連不上房間' && (await alone.isVisible('#room-here')) && !(await alone.isVisible('#room-open')));
  await alone.screenshot({ path: `${out}/房間連不上.png` });
  await alone.click('#room-here');
  check('房間：改成一台後可以改回來', (await alone.isVisible('#go-street')) && (await alone.isVisible('#room-back')));
  await alone.context().close();
}

/** 音樂現在的樣子 */
const tune = (page) => page.evaluate(() => {
  const { sound, scene } = window.app;
  const { band, ctx } = sound;
  return { on: sound.pulse !== undefined, mood: band?.mood, level: band?.level, bpm: band?.tune?.bpm, state: ctx?.state, wet: scene.fair.wet };
});

async function music() {
  const page = await open({ viewport: { width: 1000, height: 640 } });
  check('音樂：還沒點過畫面不出聲', !(await tune(page)).on);
  await page.click('#menu-mute');
  await page.click('#menu-mute');
  await until(page, () => window.app.sound.pulse !== undefined);
  const menu = await tune(page);
  check('音樂：選單輕輕地演奏', menu.on && menu.mood === 'menu', JSON.stringify(menu));
  await page.click('#go-street');
  await wait(300);
  const street = await tune(page);
  check('音樂：開始後換成完整的曲子', street.on && street.mood === 'play' && street.level === 1, JSON.stringify(street));
  await page.evaluate(() => { window.app.game.players[0].combo.count = 20; });
  await wait(150);
  check('音樂：連擊高時加樂器', (await tune(page)).level >= 3, String((await tune(page)).level));

  await page.keyboard.press('KeyP');
  await wait(200);
  check('音樂：暫停時停下來', (await tune(page)).state === 'suspended');
  await page.click('#music');
  await page.click('#resume');
  await wait(300);
  const off = await tune(page);
  check('音樂：可以只關音樂、留著音效', !off.on && off.state === 'running' && !(await page.evaluate(() => window.app.sound.muted)), JSON.stringify(off));
  check('音樂：會記住關掉', (await page.evaluate(() => localStorage.getItem('night-market-zombies.music'))) === '0');
  await page.keyboard.press('KeyP');
  await page.click('#music');
  await page.click('#resume');
  await until(page, () => window.app.sound.pulse !== undefined);
  await page.keyboard.press('KeyM');
  await wait(200);
  check('音樂：靜音時全部停下來', !(await tune(page)).on && (await page.getAttribute('#menu-mute', 'aria-pressed')) === 'true');
  await page.keyboard.press('KeyM');

  await page.evaluate(() => { window.app.game.boss.clock = 999; });
  await until(page, () => window.app.sound.band.mood === 'boss');
  check('音樂：魔王出場換成緊張的', (await tune(page)).mood === 'boss');
  await page.evaluate(() => window.app.finish());
  await wait(200);
  check('音樂：結束後回到輕輕的', (await tune(page)).mood === 'menu');
  check('音樂：沒有錯誤訊息', page.problems.length === 0, page.problems.join('|'));
  await page.context().close();
}

/** 每首曲子離線算出波形：不能破音，也要比槍聲小 */
async function loudness() {
  const page = await open({ viewport: { width: 700, height: 500 } });
  for (const place of ['street', 'harbor', 'station', 'hill', ...Object.keys(TRIPS)]) {
    if (!(await page.isVisible(`#go-${place}`))) await page.click('#flip');
    await page.click(`#go-${place}`);
    await until(page, () => window.app.sound.pulse !== undefined);
    const r = await page.evaluate(async () => {
      const { sound } = window.app;
      const { tune, constructor: Band } = sound.band;
      class Offline extends OfflineAudioContext { constructor() { super(1, 22050 * 8, 22050); } get state() { return 'running'; } resume() { return Promise.resolve(); } }
      const measure = async (ctx) => {
        const data = (await ctx.startRendering()).getChannelData(0);
        let [peak, loud, all] = [0, 0, 0];
        for (let i = 0; i < data.length; i += 1100) {
          let sum = 0;
          for (const v of data.subarray(i, i + 1100)) { sum += v * v; peak = Math.max(peak, Math.abs(v)); }
          loud = Math.max(loud, Math.sqrt(sum / 1100));
          all += sum;
        }
        return { peak, loud, mean: Math.sqrt(all / data.length) };
      };
      const Real = window.AudioContext;
      let made;
      window.AudioContext = function () { return (made = new Offline()); };
      const effect = async (name) => {
        const one = new sound.constructor(false);
        one.unlock();
        one.play(name);
        return measure(made);
      };
      const [pistol, coin] = [await effect('pistol'), await effect('coin')];
      window.AudioContext = Real;
      const list = {};
      for (const [mood, level] of [['play', 1], ['play', 3], ['boss', 1], ['jackpot', 1]]) {
        const ctx = new Offline();
        const out = new GainNode(ctx, { gain: sound.out.gain.value });
        out.connect(ctx.destination);
        const band = new Band(ctx, out, sound.noise);
        band.play(tune, mood, level);
        band.tick(8);
        list[mood + level] = await measure(ctx);
      }
      return { pistol, coin, list };
    });
    const all = Object.values(r.list);
    const text = (key) => all.map((v) => v[key].toFixed(3)).join('、');
    check(`音量：${place} 不破音，平均不超過槍聲、最大聲不超過投幣聲`, all.every((v) => v.peak < 0.5 && v.mean > 0.005 && v.mean <= r.pistol.loud && v.loud <= r.coin.loud), `槍 ${r.pistol.loud.toFixed(3)}，平均 ${text('mean')}；投幣 ${r.coin.loud.toFixed(3)}，最大 ${text('loud')}`);
    await page.evaluate(() => window.app.finish());
    await wait(900);
    await page.click('#switch');
  }
  await page.context().close();
}

async function weather() {
  const page = await open({ viewport: { width: 1000, height: 640 } });
  await page.click('#go-harbor');
  await page.evaluate(() => { window.app.scene.fair.rainIn = 0; });
  await until(page, () => window.app.scene.fair.wet > 0.9);
  const rain = await page.evaluate(() => { const f = window.app.scene.fair; return { drops: f.drops.length, volume: window.app.sound.drizzle?.gain.value, beacon: !!f.beacon, lamps: f.lamps.length, signs: f.signs.length }; });
  check('聲光：下雨有雨滴和雨聲，漁港有燈塔的光', rain.drops > 20 && rain.volume > 0.02 && rain.beacon && rain.lamps > 5 && rain.signs > 2, JSON.stringify(rain));
  await page.screenshot({ path: `${out}/聲光-雨.png` });
  await page.evaluate(() => { window.app.scene.fair.rainLeft = 0; });
  await until(page, () => window.app.scene.fair.wet === 0);
  check('聲光：雨會停', await page.evaluate(() => window.app.scene.fair.wet === 0));

  // 燈光一秒最多亮三次，避免閃得不舒服
  const flashes = await page.evaluate(() => new Promise((done) => {
    const { fair } = window.app.scene;
    window.app.scene.game.loop.wake();
    let [n, up, low, high] = [0, false, 1, 0];
    const t0 = performance.now();
    const look = () => {
      const a = fair.lamps[0].img.alpha;
      if (!up && a > low + 0.08) { up = true; n++; high = a; } else if (up && a < high - 0.08) { up = false; low = a; }
      [low, high] = [Math.min(low, a), Math.max(high, a)];
      if (performance.now() - t0 < 5000) requestAnimationFrame(look); else done(n / 5);
    };
    look();
  }));
  check('聲光：燈一秒亮不到三次', flashes > 0.2 && flashes < 3, `每秒 ${flashes} 次`);
  check('聲光：沒有錯誤訊息', page.problems.length === 0, page.problems.join('|'));
  await page.context().close();
}

async function fireworks() {
  const page = await open({ viewport: { width: 1000, height: 640 } });
  await page.click('#go-hill');
  await until(page, () => window.app.scene.fair.sparks.length > 0);
  check('聲光：山城會放煙火', await page.evaluate(() => window.app.scene.fair.sparks.length > 0));
  await page.evaluate(() => window.app.finish());
  await wait(900);
  await page.click('#switch');
  await page.click('#go-station');
  await page.evaluate(() => { const { scene } = window.app; scene.fair.celebrate(5, scene.layout); });
  await wait(700);
  const paper = await page.evaluate(() => [window.app.scene.fair.papers.length, window.app.scene.fair.queue.length]);
  check('聲光：車站撒彩紙，不放煙火', paper[0] > 20 && paper[1] === 0, String(paper));
  await page.screenshot({ path: `${out}/聲光-彩紙.png` });
  await page.context().close();

  const calm = await open({ viewport: { width: 1000, height: 640 }, reducedMotion: 'reduce' });
  await calm.click('#go-harbor');
  await calm.evaluate(() => { const { scene } = window.app; scene.fair.rainIn = 0; scene.fair.celebrate(5, scene.layout); });
  const seen = new Set();
  for (let i = 0; i < 12; i++) { seen.add(await calm.evaluate(() => window.app.scene.fair.lamps[0].img.alpha.toFixed(3))); await wait(90); }
  const still = await calm.evaluate(() => { const f = window.app.scene.fair; return f.wet === 0 && f.queue.length === 0 && f.sparks.length === 0; });
  check('聲光：減少動態效果時燈不閃、不下雨、不放煙火', still && seen.size === 1, [...seen].join('、'));
  await calm.context().close();
}

const groups = {
  room: [roomPlay, roomLeave],
  roomtrip: [() => roomTrip(['stadium', 'typhoon', 'railway', 'onsen'])],
  duotrip: [() => duoTouch('雙人平板球場', { width: 1180, height: 820 }, 'stadium'), () => duoTouch('雙人小平板溫泉', { width: 900, height: 560 }, 'onsen')],
  music: [music, loudness, weather, fireworks],
  duo: [() => duoTouch('雙人平板', { width: 1180, height: 820 }, 'street'), () => duoTouch('雙人小平板', { width: 900, height: 560 }, 'hill'), duoKeys],
  feel: [feel, feelMore],
  cards: [cards, () => cardsTouch('選牌直式', { width: 375, height: 553 }), () => cardsTouch('選牌橫式', { width: 667, height: 375 })],
  book: [shopping, broken],
  daily: [daily],
  rules: [
    () => rules([
      ['2026-12-25', '連擊派對', () => window.app.game.config.combo.steps.join() === '3,8,15'],
      ['2026-12-26', '夜市大塞車', () => window.app.game.config.spawn.cap === 32],
      ['2026-12-27', '隊友放假', () => window.app.game.players.length === 1 && document.getElementById('seats').hidden],
      ['2026-12-28', '散彈槍之夜', () => window.app.game.players[0].weapon === 'shotgun'],
    ]),
    () => rules([
      ['2026-12-29', '導彈特賣', () => window.app.game.config.rocket.need === 25],
      ['2026-12-30', '大怪出巡', () => window.app.game.config.spawn.weights.fat === 12],
      ['2026-12-31', '加菜日', () => window.app.game.config.perks.opening === 2, 2],
    ]),
  ],
  pages: [() => pages([[375, 553], [667, 375]]), () => pages([[320, 568], [750, 342]]), () => pages([[768, 1024], [1280, 720]])],
  play: [desktop, () => phone('直式', 'iPhone 13', 'harbor'), () => phone('橫式', 'iPhone 13 landscape', 'street')],
  special: [specials, pixels, blocked],
  harbor: [travel, () => small('直式小螢幕', { width: 375, height: 553 }), () => small('橫式', { width: 750, height: 342 }), () => small('平板', { width: 768, height: 1024 })],
  station: [() => station('車站電腦', { viewport: { width: 1280, height: 720 } }), () => station('車站直式', { viewport: { width: 375, height: 553 } }), () => station('車站小螢幕', { viewport: { width: 667, height: 375 } })],
  hill: [() => hill('山城電腦', { viewport: { width: 1280, height: 720 } }), () => hill('山城直式', { viewport: { width: 375, height: 553 } }), () => hill('山城小螢幕', { viewport: { width: 667, height: 375 } })],
  ...Object.fromEntries(Object.keys(TRIPS).map((place) => [place, SIZES.map((size) => () => trip(place, size))])),
};
for (const [name, jobs] of Object.entries(groups)) {
  if (only && only !== name) continue;
  await Promise.all(jobs.map((job) => job().catch((e) => check('執行中斷', false, e.message))));
}
await browser.close();
console.log(failed ? `${failed} 項失敗` : '全部通過');
process.exit(failed ? 1 : 0);
