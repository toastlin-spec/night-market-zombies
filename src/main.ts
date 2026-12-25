import * as Phaser from 'phaser';
import { CONFIG, SCENES, type SceneId } from './config';
import type { DexId } from './config/dex';
import { Game, TICKS_PER_SECOND } from './core/game';
import type { GameEvent, PlayerInput } from './core/types';
import { beat, readProfile, type Profile } from './profile';
import { Controls } from './input/controls';
import { load, save } from './storage';
import { Sound } from './view/audio';
import { amount, Book } from './view/book';
import { $, Hud, type Tally } from './view/hud';
import { layoutFor, toAim } from './view/layout';
import { StreetScene } from './view/scene';
import { drawHarbor } from './view/harbor';
import { drawHill } from './view/hill';
import { drawStation } from './view/station';
import { drawStreet, streetViewBox } from './view/street';
import { createArt, FONT } from './view/textures';

const STEP = 1000 / TICKS_PER_SECOND;
/** 卡頓時一次最多補這麼多格，避免越追越慢 */
const MAX_STEPS = 6;
const MAX_PIXELS = 2_600_000;

type Mode = 'title' | 'playing' | 'paused' | 'result' | 'shop' | 'dex';
const newTally = () => Object.fromEntries([...Object.keys(CONFIG.monsters), 'crate'].map((kind) => [kind, 0])) as Tally;

const PLACES = Object.keys(SCENES) as SceneId[];
const BACKDROPS: Record<SceneId, () => string> = { street: drawStreet, harbor: drawHarbor, station: drawStation, hill: drawHill };
/** 夜市大街沿用只有一個場景時的名稱，舊紀錄才會留著 */
const BEST_KEYS: Record<SceneId, string> = { street: 'best', harbor: 'best.harbor', station: 'best.station', hill: 'best.hill' };

class App {
  private mode: Mode = 'title';
  private place: SceneId = 'street';
  private game = this.backdrop();
  private lag = 0;
  private hasFired = false;
  private tally = newTally();
  private readonly best = Object.fromEntries(PLACES.map((id) => [id, Number(load(BEST_KEYS[id])) || 0])) as Record<SceneId, number>;
  /** 沒有存檔時，把以前的最佳紀錄加起來當開戶禮 */
  private readonly profile: Profile = readProfile(load('profile'), PLACES.reduce((sum, id) => sum + this.best[id], 0));
  /** 這一局第一次打倒的怪 */
  private fresh = new Set<string>();
  /** 選了第幾張強化，下一格交給規則 */
  private pick: number | undefined;
  /** 從哪裡打開兌獎所或圖鑑，返回時回去 */
  private from: 'title' | 'result' = 'title';
  private readonly book: Book;
  private readonly controls = new Controls();
  private readonly hud = new Hud();
  private readonly sound = new Sound(load('muted') === '1');

  constructor(private readonly scene: StreetScene, private readonly phaser: Phaser.Game, rocket: HTMLCanvasElement) {
    this.book = new Book(this.profile, rocket, (bought) => { this.dress(); this.keep(); this.sound.unlock(); this.sound.play(bought ? 'buy' : 'ammo'); });
    this.dress();
    this.controls.bind($('stage'));
    scene.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    scene.onShake = (x, y) => { $('stage').style.transform = x || y ? `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` : ''; };
    scene.onFrame = (delta) => this.frame(delta);

    for (const id of PLACES) $(`go-${id}`).addEventListener('click', () => { this.travel(id); this.start(); });
    $('switch').addEventListener('click', () => this.show('title'));
    $('again').addEventListener('click', () => this.start());
    for (const id of ['open-shop', 'result-shop']) $(id).addEventListener('click', () => this.read('shop'));
    $('open-dex').addEventListener('click', () => this.read('dex'));
    for (const el of document.querySelectorAll('.back')) el.addEventListener('click', () => this.show(this.from));
    // 和投幣一樣，另一手按著時不會有 click，所以用 pointerdown；鍵盤觸發的 click detail 是 0
    const choose = (e: Event) => { const card = (e.target as HTMLElement).closest<HTMLElement>('[data-pick]'); if (card) this.pick = Number(card.dataset.pick); };
    $('offer').addEventListener('pointerdown', (e) => { e.preventDefault(); choose(e); });
    $('offer').addEventListener('click', (e) => { if (e.detail === 0) choose(e); });
    $('resume').addEventListener('click', () => this.resume());
    $('pause').addEventListener('click', () => this.pause());
    $('mute').addEventListener('click', () => this.toggleMute());
    // 另一手正在瞄準時，瀏覽器不會送出 click，所以投幣用 pointerdown；detail 為 0 是鍵盤觸發
    $('coin').addEventListener('pointerdown', (e) => { e.preventDefault(); this.controls.pressCoin(); });
    $('coin').addEventListener('click', (e) => { if (e.detail === 0) this.controls.pressCoin(); });
    addEventListener('keydown', (e) => this.key(e));
    addEventListener('keyup', (e) => { if (e.code === 'Space') this.controls.tapKey(false); });
    addEventListener('blur', () => this.controls.release());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); });
    addEventListener('resize', () => this.resize());

    this.showMute();
    this.hud.best(this.best, this.place);
    this.travel(PLACES.find((id) => id === load('place')) ?? 'street');
    this.resize();
    for (const id of PLACES) $<HTMLButtonElement>(`go-${id}`).disabled = false;
  }

  /** 選單背後的街道：只有殭屍走動，沒人開槍，也就不會有補給。 */
  private backdrop(): Game {
    return new Game({ seed: Date.now(), config: SCENES[this.place] });
  }

  /** 換到另一個場景：背景、怪物的畫法和紀錄一起換 */
  private travel(to: SceneId): void {
    if (to === this.place) return;
    this.place = to;
    $('street').innerHTML = BACKDROPS[to]();
    this.scene.travel(to);
    this.game = this.backdrop();
    this.hud.best(this.best, to);
    save('place', to);
  }

  private start(): void {
    this.sound.unlock();
    this.scene.clear();
    const config = SCENES[this.place];
    this.game = new Game({ seed: Date.now(), config, allies: config.ally.seats.length });
    this.hud.reset();
    this.game.drainEvents();
    this.lag = 0;
    this.hasFired = false;
    this.tally = newTally();
    this.fresh.clear();
    this.pick = undefined;
    this.controls.release();
    this.controls.x = innerWidth / 2;
    this.controls.y = innerHeight * 0.45;
    this.show('playing');
    this.sound.play('coin');
  }

  private pause(): void {
    if (this.mode !== 'playing') return;
    this.controls.release();
    this.sound.suspend();
    this.keep();
    this.hud.paused(this.game);
    this.show('paused');
  }

  private resume(): void {
    this.sound.unlock();
    this.lag = 0;
    this.show('playing');
  }

  private finish(): void {
    const { ledger: { tickets }, combo } = this.game.players[0]!;
    const { place, best, profile } = this;
    profile.tickets += tickets;
    this.keep();
    const record = tickets > best[place];
    if (record) {
      best[place] = tickets;
      save(BEST_KEYS[place], String(tickets));
    }
    this.hud.best(best, place);
    this.hud.result(place, tickets, best[place], record, this.tally, `錢包共 ${amount(profile.tickets)} 張　最長連擊 ${combo.best}`, this.fresh);
    this.sound.play(record ? 'record' : 'over');
    this.controls.release();
    this.scene.clear();
    this.game = this.backdrop();
    this.show('result');
  }

  /** 換上兌獎所選的外觀 */
  private dress(): void {
    const { worn } = this.profile;
    this.scene.dress(worn);
    this.hud.dress(worn.outfit);
  }

  private keep(): void {
    save('profile', JSON.stringify(this.profile));
  }

  private read(page: 'shop' | 'dex'): void {
    this.from = this.mode === 'result' ? 'result' : 'title';
    this.book[page]();
    this.show(page);
    $('menu').scrollTop = 0;
  }

  private show(mode: Mode): void {
    this.mode = mode;
    const playing = mode === 'playing';
    $('stage').classList.toggle('playing', playing);
    $('hud').hidden = !playing;
    $('menu').hidden = playing;
    $('title').hidden = mode !== 'title';
    $('paused').hidden = mode !== 'paused';
    $('result').hidden = mode !== 'result';
    $('shop').hidden = mode !== 'shop';
    $('dex').hidden = mode !== 'dex';
    if (mode === 'title') this.book.entries();
    const first = { title: `#go-${this.place}`, paused: '#resume', result: '#again', shop: '#shop .back', dex: '#dex .back' };
    if (playing) this.placeGoals();
    else document.querySelector<HTMLElement>(first[mode as keyof typeof first])!.focus({ preventScroll: true });
  }

  private frame(delta: number): void {
    const { scene } = this;
    const aimPx = { x: this.controls.x * scene.density, y: this.controls.y * scene.density };
    if (this.mode !== 'paused') {
      this.lag = Math.min(this.lag + delta, STEP * MAX_STEPS);
      while (this.lag >= STEP) {
        this.lag -= STEP;
        this.game.step(this.mode === 'playing' ? [this.input(aimPx)] : []);
        this.pick = undefined;
      }
      const events = this.game.drainEvents();
      scene.play(events, this.game, aimPx);
      if (this.mode === 'playing') this.react(events);
    }
    scene.draw({ game: this.game, lead: this.mode === 'paused' ? 0 : this.lag / 1000, aim: aimPx, armed: this.mode === 'playing' || this.mode === 'paused', delta: this.mode === 'paused' ? 0 : delta });
    if (this.mode === 'playing') this.hud.update(this.game, this.hasFired, this.controls.trigger);
  }

  private input(aimPx: { x: number; y: number }): PlayerInput {
    const { controls, game, scene } = this;
    return {
      ...toAim(scene.layout, aimPx.x, aimPx.y),
      trigger: controls.trigger || (game.boss.active && controls.key),
      coin: controls.takeCoin(),
      released: controls.takeReleased(),
      taps: controls.takeTaps(),
      ...(this.pick !== undefined && { pick: this.pick }),
    };
  }

  private react(events: readonly GameEvent[]): void {
    const { sound } = this;
    let over = false;
    for (const e of events) {
      // 隊友的動作不出聲、不計入結算，才聽得清楚自己的
      if ('player' in e && e.player > 0) continue;
      switch (e.type) {
        case 'shot': this.hasFired = true; sound.play(e.weapon); break;
        case 'empty': sound.play('empty'); break;
        case 'hit': sound.play('hit'); break;
        case 'kill': this.tally[e.kind]++; this.meet(e.kind); sound.play(e.tickets >= 4 ? 'bigKill' : 'kill'); break;
        case 'explode': sound.play(e.small ? 'cracker' : 'explode'); break;
        case 'open': this.tally.crate++; if (e.reward === 'ammo') sound.play('ammo'); break;
        case 'weapon': if (e.weapon !== 'pistol') sound.play('weapon'); break;
        case 'aim': sound.play('aim'); break;
        case 'launch': sound.play('launch'); break;
        case 'impact': sound.play('impact'); break;
        case 'bossHit': sound.play('tap'); break;
        case 'mission': sound.play('mission'); break;
        case 'shock': sound.play('shock'); break;
        case 'train':
          if (this.place === 'hill') {
            if (e.stage === 'open') sound.play('sky');
          } else if (e.stage !== 'away') sound.play(({ arrive: 'trainIn', open: 'trainOpen', leave: 'trainOut' } as const)[e.stage]);
          break;
        case 'boss':
          if (e.stage === 'enter') {
            sound.play('boss');
            // 按鈕若還有焦點，空白鍵會變成按按鈕
            (document.activeElement as HTMLElement | null)?.blur();
          } else if (e.stage === 'broken') {
            sound.play('broken');
            // 算命仙走在街上，打倒時已經記過
            if (this.game.config.boss.kind !== 'seer') this.meet(this.game.config.boss.kind);
          }
          break;
        case 'lamp': sound.play('lamp'); this.hud.lit(this.game.time); break;
        case 'pop': sound.play('pop'); break;
        case 'jackpot': if (e.stage !== 'shoot') sound.play(({ enter: 'stall', won: 'jackpot', gone: 'gone' } as const)[e.stage]); break;
        case 'coin': sound.play('coin'); break;
        case 'combo': sound.play(e.times > 1 ? 'combo' : 'comboLost'); break;
        case 'offer':
          sound.play('offer');
          (document.activeElement as HTMLElement | null)?.blur();
          break;
        case 'perk': sound.play('perk'); this.hud.chose(e.perk, e.level, this.game.time); break;
        case 'treat': sound.play('ammo'); break;
        case 'over': over = true; break;
      }
    }
    if (over) this.finish();
  }

  /** 圖鑑記一筆 */
  private meet(id: DexId): void {
    if (beat(this.profile, id)) this.fresh.add(id);
  }

  private key(e: KeyboardEvent): void {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyM') this.toggleMute();
    if (this.mode === 'playing' && e.code === 'KeyC') this.controls.pressCoin();
    const digit = /^(?:Digit|Numpad)([1-3])$/.exec(e.code);
    if (digit && this.mode === 'playing' && this.game.offer) this.pick = Number(digit[1]) - 1;
    if (this.mode === 'playing' && this.game.boss.active && e.code === 'Space') {
      e.preventDefault();
      this.controls.tapKey(true);
    }
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (this.mode === 'playing') this.pause();
      else if (this.mode === 'paused') this.resume();
      else if (e.code === 'Escape' && (this.mode === 'shop' || this.mode === 'dex')) this.show(this.from);
    }
  }

  private toggleMute(): void {
    this.sound.setMuted(!this.sound.muted);
    save('muted', this.sound.muted ? '1' : '0');
    this.showMute();
  }

  private showMute(): void {
    const { muted } = this.sound;
    $('mute').setAttribute('aria-pressed', String(muted));
    $('mute').setAttribute('aria-label', muted ? '開啟聲音' : '關閉聲音');
  }

  private resize(): void {
    const [w, h] = [Math.max(1, innerWidth), Math.max(1, innerHeight)];
    // 高解析度螢幕限制總像素，手機才跑得順
    const density = Math.min(devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / (w * h)));
    this.scene.density = density;
    this.phaser.scale.resize(Math.round(w * density), Math.round(h * density));
    this.scene.setLayout(layoutFor(w * density, h * density));
    // 街道比畫面四周各多 16 像素，震動時才不會露底
    const css = layoutFor(w, h);
    $('street').setAttribute('viewBox', streetViewBox({ ...css, width: w + 32, height: h + 32, cx: css.cx + 16, cy: css.cy + 16 }));
    this.placeGoals();
  }

  /** 計分板元件在畫布上的位置：彩票飛往哪裡、隊友坐在哪裡 */
  private placeGoals(): void {
    const { scene } = this;
    const at = (x: number, y: number) => ({ x: x * scene.density, y: y * scene.density });
    const box = $('tickets').getBoundingClientRect();
    if (!box.width) return;
    scene.ticketGoal = at(box.right - 32, box.top + box.height / 2);
    scene.seats = [...document.querySelectorAll('#seats li')].map((li, i) => {
      const seat = li.getBoundingClientRect();
      const [x, y] = [seat.left + seat.width / 2, seat.top + seat.height / 2];
      // 小螢幕的座位只剩頭像，放在上方；子彈改從畫面下緣射出
      const turret = seat.top > innerHeight / 2;
      return { ...(turret ? at(x, seat.top + 4) : at(innerWidth * [0.08, 0.26, 0.92][i]!, innerHeight)), turret, goal: at(x, y) };
    });
  }
}

async function boot(): Promise<void> {
  $('street').innerHTML = drawStreet();
  // 字型載不到就用系統字型，不讓玩家乾等
  const font = document.fonts.load(FONT.replace('%', '40'), '+0123456789發機關槍散彈閃電狂熱導連環爆珍奶魔王擊破任務完成射氣球收攤大獎冰算命仙登場煙火砲擊×斷了！').catch(() => undefined);
  await Promise.race([font, new Promise((done) => setTimeout(done, 2500))]);
  const art = await createArt();
  const scene = new StreetScene(art);
  scene.onReady = () => {
    const app = new App(scene, scene.game, art.get('rocket')!);
    // 只有測試版才開放，正式版不會留下後門
    if (import.meta.env.MODE === 'test') Object.assign(window, { app });
  };
  new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: innerWidth,
    height: innerHeight,
    transparent: true,
    banner: false,
    autoFocus: false,
    scale: { mode: Phaser.Scale.NONE },
    audio: { noAudio: true },
    input: { mouse: false, touch: false, keyboard: false, gamepad: false },
    // maxTextures 必須是 1：多張貼圖併批繪製時，部分顯示環境會漏畫像素（降落傘缺角）
    render: { antialias: true, mipmapFilter: 'LINEAR_MIPMAP_LINEAR', maxTextures: 1, powerPreference: 'high-performance' },
    scene,
  });
}

boot().catch((error: unknown) => {
  console.error(error);
  $('tagline').textContent = '無法啟動，請重新整理';
});
