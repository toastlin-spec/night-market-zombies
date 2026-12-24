// 用真的瀏覽器玩一局並檢查各種狀況：node scripts/play.mjs <網址> <輸出資料夾> [play|special|harbor|station|hill]
// 分組執行；頁面同時開太多會讓遊戲時間變慢，結果不準
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire('/')('playwright');
const [url, out, only] = process.argv.slice(2);
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? '通過' : '失敗'}  ${name} ${extra}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(options) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.problems = [];
  page.on('pageerror', (e) => page.problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.problems.push(m.text()); });
  await page.goto(url);
  await page.waitForSelector('#go-street:not([disabled])', { timeout: 20000 });
  return page;
}
/** 目前最值得打的目標在畫面上的位置 */
const target = (page) => page.evaluate(() => {
  const { game, scene } = window.app;
  const l = scene.layout;
  const { eye, tilt } = game.config.camera;
  let best, score = -Infinity;
  for (const t of game.targets) {
    const s = 1 / t.dist;
    const p = { x: (l.cx + t.x * s * l.k) / scene.density, y: (l.cy + ((eye - t.y - t.h / 2) * s - tilt) * l.k) / scene.density };
    if (p.x < 5 || p.x > innerWidth - 5 || p.y < 5 || p.y > innerHeight - 90) continue;
    const v = (t.kind === 'airdrop' ? 100 : t.kind === 'seer' ? 50 : t.kind === 'crate' ? 1 : 0) - t.dist;
    if (v > score) [best, score] = [p, v];
  }
  return best;
});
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
  check('電腦：三個隊友都有賺到彩票', mates.length === 3 && mates.every((n) => n > 0), mates.join('、'));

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
  check('再玩一局：重新開始', again.mode === 'playing' && again.tickets === 0 && again.coins === 7 && again.ammo === 20, JSON.stringify(again));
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
    const ids = ['#mission', '#best', '#tools', '#special', '#jackpot', '#coin', '#panel', '#hint', ...[1, 2, 3].map((n) => `#seats li:nth-child(${n})`)].filter(seen);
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
  check('還沒玩過的山城有「新」標記', (await fresh()) === 'go-hill');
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
  check('換場景：回到選單，紀錄分開', (await record('harbor')) === `最佳 ${got} 張` && (await record('street')) === '最佳 438 張' && (await fresh()) === 'go-hill', `漁港 ${got}`);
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
  let out = await fits('#title h1, .card');
  check(`${name} ${viewport.width}x${viewport.height}：選單放得下`, out.length === 0, out.join(' '));
  await page.tap('#go-harbor');
  await page.evaluate(() => { window.app.game.boss.clock = 45; window.app.controls.trigger = true; });
  await page.waitForFunction(() => window.app.game.boss.stage === 'tap', null, { timeout: 15000, polling: 30 });
  await gallery(page, name, (x, y) => page.evaluate(([a, b]) => Object.assign(window.app.controls, { x: a, y: b }), [x, y]), async () => undefined, () => page.evaluate(() => { window.app.controls.trigger = false; }));
  await page.evaluate(() => { const g = window.app.game, l = g.players[0].ledger; g.jackpot.lamps = 0; l.spend('coins', 'test', l.coins); l.spend('ammo', 'test', l.ammo); });
  await settled(page);
  out = await fits('#result, #result li, #again, #switch');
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

  // 冰爆槍：打中的那一圈會結冰，2.5 秒後化掉
  await page.evaluate(() => { const g = window.app.game; g.giveWeapon(g.players[0], 'ice'); });
  const froze = await (async () => {
    for (let i = 0; i < 60; i++) {
      const p = await aim((await page.evaluate(() => window.app.game.targets.find((t) => t.walk && t.dist < 1.9)?.kind)) ?? 'office');
      if (p) { await page.mouse.move(p.x, Math.min(p.y, page.viewportSize().height - 100)); await page.mouse.down(); await wait(30); await page.mouse.up(); }
      const n = await page.evaluate(() => window.app.game.targets.filter((t) => t.frozen).length);
      if (n) return n;
      await wait(60);
    }
    return 0;
  })();
  const blocks = await page.evaluate(() => [...window.app.scene.actors.values()].filter((a) => a.ice).length);
  check(`${name}：冰爆槍把一圈怪凍住`, froze > 0 && blocks > 0, `${froze} 隻、${blocks} 塊冰`);
  await wait(2900);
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
  await page.evaluate(() => { const g = window.app.game; g.giveWeapon(g.players[0], 'firework'); window.most = 0; const { sparkle } = g; g.sparkle = function (player, at, hit) { const hp = new Map(this.targets.map((t) => [t, t.hp])); sparkle.call(this, player, at, hit); window.most = Math.max(window.most, [...hp].filter(([t, n]) => t.hp < n).length + (hit ? 1 : 0)); }; });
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
const until = (page, test) => page.waitForFunction(test, null, { timeout: 20000, polling: 30 });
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

const groups = {
  play: [desktop, () => phone('直式', 'iPhone 13', 'harbor'), () => phone('橫式', 'iPhone 13 landscape', 'street')],
  special: [specials, pixels, blocked],
  harbor: [travel, () => small('直式小螢幕', { width: 375, height: 553 }), () => small('橫式', { width: 750, height: 342 }), () => small('平板', { width: 768, height: 1024 })],
  station: [() => station('車站電腦', { viewport: { width: 1280, height: 720 } }), () => station('車站直式', { viewport: { width: 375, height: 553 } }), () => station('車站小螢幕', { viewport: { width: 667, height: 375 } })],
  hill: [() => hill('山城電腦', { viewport: { width: 1280, height: 720 } }), () => hill('山城直式', { viewport: { width: 375, height: 553 } }), () => hill('山城小螢幕', { viewport: { width: 667, height: 375 } })],
};
for (const [name, jobs] of Object.entries(groups)) {
  if (only && only !== name) continue;
  await Promise.all(jobs.map((job) => job().catch((e) => check('執行中斷', false, e.message))));
}
await browser.close();
console.log(failed ? `${failed} 項失敗` : '全部通過');
process.exit(failed ? 1 : 0);
