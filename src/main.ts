import * as Phaser from 'phaser';
import { CONFIG, SCENES, type SceneId } from './config';
import { duoOf } from './config/duo';
import { DAILY, dailyOf, RULES, type Daily } from './config/daily';
import { GUNS, PLACES as PLACE_NAMES, type DexId } from './config/dex';
import { TUNES } from './config/tunes';
import { FEATS, type FeatId } from './config/feats';
import { Game, TICKS_PER_SECOND } from './core/game';
import { isBig, isMonster } from './core/geometry';
import type { GameEvent, PlayerInput } from './core/types';
import { Feats } from './feats';
import { beat, claim, finishDaily, readProfile, type Profile } from './profile';
import { Desk } from './input/desk';
import { load, save } from './storage';
import { Sound } from './view/audio';
import { boardEntries, dayOf, featNames, showDaily, showFeats } from './view/board';
import { amount, Book } from './view/book';
import { $, Hud, type Tally } from './view/hud';
import { layoutFor, toAim } from './view/layout';
import { StreetScene } from './view/scene';
import { paceOf, type Mood } from './view/score';
import { drawHarbor } from './view/harbor';
import { drawHill } from './view/hill';
import { drawStation } from './view/station';
import { drawStreet, streetViewBox } from './view/street';
import { Tempo } from './view/tempo';
import { createArt, FONT } from './view/textures';

const STEP = 1000 / TICKS_PER_SECOND;
/** 卡頓時一次最多補這麼多格，避免越追越慢 */
const MAX_STEPS = 6;
const MAX_PIXELS = 2_600_000;

type Page = 'shop' | 'dex' | 'daily' | 'feats';
type Mode = 'title' | 'playing' | 'paused' | 'result' | Page;
const BOOKS: Page[] = ['shop', 'dex', 'daily', 'feats'];
const newTally = () => Object.fromEntries([...Object.keys(CONFIG.monsters), 'crate'].map((kind) => [kind, 0])) as Tally;

const PLACES = Object.keys(SCENES) as SceneId[];
const BACKDROPS: Record<SceneId, () => string> = { street: drawStreet, harbor: drawHarbor, station: drawStation, hill: drawHill };
/** 夜市大街沿用只有一個場景時的名稱，舊紀錄才會留著 */
const BEST_KEYS: Record<SceneId, string> = { street: 'best', harbor: 'best.harbor', station: 'best.station', hill: 'best.hill' };
const readBests = (prefix = '') => Object.fromEntries(PLACES.map((id) => [id, Number(load(prefix + BEST_KEYS[id])) || 0])) as Record<SceneId, number>;
/** 雙人的紀錄是兩個人合計，和單人分開記 */
const DUO_KEY = 'duo.';
/** 雙人要多大的畫面才放得下兩份計分板；橫放才夠寬 */
const DUO_SIZE = { width: 900, height: 560 };

class App {
  private mode: Mode = 'title';
  private place: SceneId = 'street';
  private game = this.backdrop();
  private lag = 0;
  private hasFired = [false, false];
  /** 停格和慢動作 */
  private readonly tempo = new Tempo(matchMedia('(prefers-reduced-motion: reduce)').matches);
  /** 打開網頁後說明過一次弱點就不再說 */
  private toldWeak = false;
  private tally = newTally();
  private readonly best = readBests();
  private readonly bestDuo = readBests(DUO_KEY);
  /** 選單上選了雙人；真的能不能玩還要看畫面夠不夠大 */
  private wantsDuo = load('duo') === '1';
  /** 這一局是不是兩個人玩 */
  private duo = false;
  /** 沒有存檔時，把以前的最佳紀錄加起來當開戶禮 */
  private readonly profile: Profile = readProfile(load('profile'), PLACES.reduce((sum, id) => sum + this.best[id], 0), PLACES.filter((id) => this.best[id] > 0));
  /** 這一局第一次打倒的怪 */
  private fresh = new Set<string>();
  private readonly feats = new Feats(this.profile);
  /** 這一局達成的成就，以及達成了還沒去成就頁看過的 */
  private won: FeatId[] = [];
  private readonly unseen = new Set<FeatId>();
  /** 正在玩或剛看過的每日挑戰；一般場景是 undefined */
  private today: Daily | undefined;
  private reached = false;
  /** 選了第幾張強化，下一格交給規則 */
  private pick: number | undefined;
  /** 從哪裡打開兌獎所這幾頁，返回時回去 */
  private from: 'title' | 'result' = 'title';
  private readonly book: Book;
  private readonly desk = new Desk();
  private readonly hud = new Hud();
  private readonly sound = new Sound(load('muted') === '1', load('music') !== '0');
  /** 上次告訴音效的雨勢 */
  private wet = 0;

  constructor(private readonly scene: StreetScene, private readonly phaser: Phaser.Game, rocket: HTMLCanvasElement) {
    this.book = new Book(this.profile, rocket, (bought) => this.traded(bought));
    this.dress();
    this.desk.bind($('stage'));
    scene.calm = scene.fair.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    scene.onShake = (x, y) => { $('stage').style.transform = x || y ? `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` : ''; };
    scene.onFrame = (delta) => this.frame(delta);

    for (const id of PLACES) $(`go-${id}`).addEventListener('click', () => { this.today = undefined; this.travel(id); this.start(); });
    $('daily-go').addEventListener('click', () => { this.today = dailyOf(dayOf()); this.travel(this.today.place, false); this.start(); });
    for (const duo of [false, true]) $(duo ? 'party-duo' : 'party-solo').addEventListener('click', () => this.choose(duo));
    $('switch').addEventListener('click', () => { this.today = undefined; this.show('title'); });
    $('again').addEventListener('click', () => this.start());
    for (const id of ['open-shop', 'result-shop']) $(id).addEventListener('click', () => this.read('shop'));
    for (const id of ['dex', 'daily', 'feats'] as const) $(`open-${id}`).addEventListener('click', () => this.read(id));
    for (const el of document.querySelectorAll('.back')) el.addEventListener('click', () => this.show(this.from));
    // 和投幣一樣，另一手按著時不會有 click，所以用 pointerdown；鍵盤觸發的 click detail 是 0
    const choose = (e: Event) => { const card = (e.target as HTMLElement).closest<HTMLElement>('[data-pick]'); if (card) this.pick = Number(card.dataset.pick); };
    $('offer').addEventListener('pointerdown', (e) => { e.preventDefault(); choose(e); });
    $('offer').addEventListener('click', (e) => { if (e.detail === 0) choose(e); });
    $('resume').addEventListener('click', () => this.resume());
    $('pause').addEventListener('click', () => this.pause());
    for (const id of ['mute', 'menu-mute']) $(id).addEventListener('click', () => this.toggleMute());
    $('music').addEventListener('click', () => this.toggleMusic());
    // 瀏覽器要等玩家點過畫面才准出聲，選單的音樂從第一次點擊開始
    $('menu').addEventListener('click', () => { if (this.mode !== 'paused') this.sound.unlock(); });
    // 另一手正在瞄準時，瀏覽器不會送出 click，所以投幣用 pointerdown；detail 為 0 是鍵盤觸發
    this.desk.players.forEach((controls, i) => {
      const coin = $(i ? 'coin-2' : 'coin');
      coin.addEventListener('pointerdown', (e) => { e.preventDefault(); controls.pressCoin(); });
      coin.addEventListener('click', (e) => { if (e.detail === 0) controls.pressCoin(); });
    });
    addEventListener('keydown', (e) => this.key(e));
    addEventListener('keyup', (e) => { if (!this.desk.key(e.code, false) && e.code === 'Space') this.controls.tapKey(false); });
    addEventListener('blur', () => this.desk.release());
    document.addEventListener('visibilitychange', () => {
      this.pause();
      if (document.hidden) this.sound.suspend();
      else if (this.mode !== 'paused') this.sound.wake();
    });
    addEventListener('resize', () => this.resize());

    // 舊存檔可能已經符合一些成就
    this.award(claim(this.profile));
    if (this.unseen.size) this.keep();
    boardEntries(this.profile, this.unseen);
    this.showMute();
    this.hud.best(this.best, this.place);
    this.travel(PLACES.find((id) => id === load('place')) ?? 'street');
    this.resize();
    for (const id of PLACES) $<HTMLButtonElement>(`go-${id}`).disabled = false;
  }

  /** 1P 的操作；單人時整個畫面都是他的 */
  private get controls() {
    return this.desk.players[0]!;
  }

  /** 選單上選單人或雙人 */
  private choose(duo: boolean): void {
    this.wantsDuo = duo;
    save('duo', duo ? '1' : '0');
    this.showParty();
  }

  private get roomy(): boolean {
    return innerWidth >= DUO_SIZE.width && innerHeight >= DUO_SIZE.height;
  }

  /** 選單上的人數開關；手機怎麼轉都放不下，就不顯示 */
  private showParty(): void {
    const { roomy } = this;
    const [long, short] = [Math.max(innerWidth, innerHeight), Math.min(innerWidth, innerHeight)];
    const duo = this.wantsDuo && roomy;
    $('party').hidden = long < DUO_SIZE.width || short < DUO_SIZE.height;
    $('party-note').hidden = roomy;
    $<HTMLButtonElement>('party-duo').disabled = !roomy;
    $('party-solo').setAttribute('aria-pressed', String(!duo));
    $('party-duo').setAttribute('aria-pressed', String(duo));
    $('tagline').hidden = duo;
    $('tagline-duo').hidden = !duo;
    $('key-coin').hidden = duo;
    this.hud.best(duo ? this.bestDuo : this.best, this.place);
  }

  /** 選單背後的街道：只有殭屍走動，沒人開槍，也就不會有補給。 */
  private backdrop(): Game {
    return new Game({ seed: Date.now(), config: SCENES[this.place] });
  }

  /** 換到另一個場景：背景、怪物的畫法和紀錄一起換。每日挑戰不記成常去的場景 */
  private travel(to: SceneId, remember = true): void {
    if (remember) save('place', to);
    if (to === this.place) return;
    this.place = to;
    $('street').innerHTML = BACKDROPS[to]();
    this.scene.travel(to);
    this.scene.fair.scan(to, this.scene.density);
    this.game = this.backdrop();
    this.showParty();
  }

  private start(): void {
    this.sound.unlock();
    this.scene.clear();
    const { today } = this;
    // 每日挑戰只有單人
    this.duo = !today && this.wantsDuo && this.roomy;
    const usual = this.duo ? duoOf(SCENES[this.place]) : SCENES[this.place];
    const { config, seed, allies } = today ?? { config: usual, seed: Date.now(), allies: usual.ally.seats.length };
    this.game = new Game({ seed, config, allies, fair: !!today, playerCount: this.duo ? 2 : 1 });
    this.scene.duo = this.duo;
    this.scene.fair.reset(true);
    this.hud.party(this.duo);
    this.feats.reset();
    this.won = [];
    this.reached = false;
    this.hud.reset();
    this.hud.allies(allies);
    if (today) {
      this.hud.goal(today.goal);
      this.hud.note(`${RULES[today.rule].name}！拿到 ${today.goal} 張就達標`, 3);
    } else this.hud.best(this.duo ? this.bestDuo : this.best, this.place);
    this.game.drainEvents();
    this.lag = 0;
    this.tempo.reset();
    this.hasFired = [false, false];
    this.tally = newTally();
    this.fresh.clear();
    this.pick = undefined;
    this.desk.begin(this.duo, innerWidth, innerHeight);
    this.show('playing');
    this.sound.play('coin');
  }

  private pause(): void {
    if (this.mode !== 'playing') return;
    this.desk.release();
    this.sound.suspend();
    this.keep();
    this.hud.paused(this.game);
    this.show('paused');
  }

  private resume(): void {
    if (this.duo && !this.roomy) return;
    this.sound.unlock();
    this.lag = 0;
    this.show('playing');
  }

  private finish(): void {
    const each = this.game.humans.map((p) => ({ tickets: p.ledger.tickets, combo: p.combo.best }));
    const tickets = each.reduce((sum, p) => sum + p.tickets, 0);
    const { place, profile, today, duo } = this;
    profile.tickets += tickets;
    if (!profile.places.includes(place)) profile.places.push(place);
    const { title, proud, note } = today ? this.settle(today, tickets) : this.record(place, tickets);
    this.award(claim(profile));
    this.keep();
    this.hud.result({
      place, title, proud, tickets, note, extra: `錢包共 ${amount(profile.tickets)} 張${duo ? '' : `　最長連擊 ${each[0]!.combo}`}`,
      each: duo ? each : [],
      feats: this.won.length ? featNames(this.won) : '', tally: this.tally, fresh: this.fresh,
    });
    this.sound.play(proud ? 'record' : 'over');
    this.desk.release();
    this.scene.clear();
    this.scene.fair.reset(false);
    if (proud) this.scene.fair.celebrate(7, this.scene.layout);
    this.game = this.backdrop();
    this.show('result');
  }

  private record(place: SceneId, tickets: number): { title: string; proud: boolean; note: string } {
    const { duo } = this;
    const best = duo ? this.bestDuo : this.best;
    const proud = tickets > best[place];
    if (proud) {
      best[place] = tickets;
      save((duo ? DUO_KEY : '') + BEST_KEYS[place], String(tickets));
    }
    this.hud.best(best, place);
    return { title: proud ? '新紀錄！' : '收攤結算', proud, note: proud ? `這是${duo ? '你們' : '你'}在${PLACE_NAMES[place]}最好的一局` : `${PLACE_NAMES[place]}${duo ? '雙人' : ''}最佳紀錄 ${best[place]} 張` };
  }

  /** 每日挑戰的結算；不影響場景的最佳紀錄 */
  private settle(today: Daily, tickets: number): { title: string; proud: boolean; note: string } {
    const { profile } = this;
    const { reward, full } = finishDaily(profile, today, tickets);
    const passed = tickets >= today.goal;
    const note = full ? `集滿一張集點卡，送 ${reward} 張！` : reward ? `送 ${reward} 張，集點卡 ${profile.stamps} / ${DAILY.stamps}` : passed ? `今天領過獎了，最多 ${amount(profile.daily.best)} 張` : `達標要 ${amount(today.goal)} 張，今天最多 ${amount(profile.daily.best)} 張`;
    return { title: passed ? '每日挑戰達標！' : '每日挑戰，差一點！', proud: passed, note };
  }

  /** 剛達成的成就 */
  private award(won: FeatId[]): void {
    for (const id of won) {
      this.won.push(id);
      this.unseen.add(id);
    }
  }

  /** 在兌獎所兌換或換裝之後 */
  private traded(bought: boolean): void {
    this.dress();
    const won = claim(this.profile);
    this.award(won);
    this.keep();
    this.sound.unlock();
    this.sound.play(won.length ? 'feat' : bought ? 'buy' : 'ammo');
    if (won.length) $('shop-note').textContent = featNames(won);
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

  private read(page: Page): void {
    this.from = this.mode === 'result' ? 'result' : 'title';
    if (page === 'daily') showDaily(this.profile);
    else if (page === 'feats') {
      showFeats(this.profile, this.unseen);
      this.unseen.clear();
    } else this.book[page]();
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
    for (const id of BOOKS) $(id).hidden = mode !== id;
    if (mode === 'title') {
      this.book.entries();
      boardEntries(this.profile, this.unseen);
      this.showParty();
    }
    const first = { title: `#go-${this.place}`, paused: '#resume', result: '#again', shop: '#shop .back', dex: '#dex .back', daily: '#daily-go', feats: '#feats .back' };
    if (playing) this.placeGoals();
    else document.querySelector<HTMLElement>(first[mode as keyof typeof first])!.focus({ preventScroll: true });
  }

  private frame(delta: number): void {
    const { scene } = this;
    this.perform();
    // 停格和慢動作時，遊戲和動畫一起變慢；準星照樣跟著手
    if (this.mode === 'playing') this.desk.steer(Math.min(delta, 100) / 1000, innerWidth, innerHeight);
    this.desk.players.forEach((c, i) => { scene.gunners[i]!.aim = { x: c.x * scene.density, y: c.y * scene.density }; });
    const pace = this.mode === 'playing' ? this.tempo.advance(delta) : delta;
    scene.tweens.timeScale = delta > 0 ? pace / delta : 1;
    if (this.mode !== 'paused') {
      this.lag = Math.min(this.lag + pace, STEP * MAX_STEPS);
      while (this.lag >= STEP) {
        this.lag -= STEP;
        this.game.step(this.mode === 'playing' ? this.game.humans.map(({ index }) => this.input(index)) : []);
        this.pick = undefined;
      }
      const events = this.game.drainEvents();
      scene.play(events, this.game);
      if (this.mode === 'playing') {
        this.feel(events);
        this.react(events);
      }
    }
    scene.draw({ game: this.game, lead: this.mode === 'paused' ? 0 : this.lag / 1000, armed: this.mode === 'playing' || this.mode === 'paused', delta: this.mode === 'paused' ? 0 : pace });
    if (this.mode === 'playing') this.hud.update(this.game, this.hasFired, this.desk.players.map((c) => (this.duo ? c.firing : c.trigger)));
  }

  /** 配樂和燈光：看現在在做什麼、連擊多高 */
  private perform(): void {
    const { scene, game, sound, place } = this;
    const tune = TUNES[place];
    const playing = this.mode === 'playing' || this.mode === 'paused';
    const mood: Mood = !playing ? 'menu' : game.boss.stage !== 'away' ? 'boss' : game.jackpot.active ? 'jackpot' : 'play';
    // 雙人時看連擊比較高的那個人
    const level = playing ? Math.max(...game.humans.map((p) => p.combo.times)) : 1;
    if (this.mode !== 'paused') sound.conduct(tune, mood, level);
    // 三拍子一小節亮一次，才不會閃太快
    scene.beat = { pulse: sound.pulse, pace: paceOf(tune, mood) / (tune.beats === 3 ? 3 : 1), level };
    const { wet } = scene.fair;
    if (Math.abs(wet - this.wet) < 0.05 && (wet > 0 || this.wet === 0)) return;
    this.wet = wet;
    sound.rain(wet * 0.06);
  }

  private input(player: number): PlayerInput {
    const { game, scene } = this;
    const controls = this.desk.players[player]!;
    const { aim } = scene.gunners[player]!;
    return {
      ...toAim(scene.layout, aim.x, aim.y),
      // 單人的空白鍵只用來打魔王
      trigger: controls.trigger || ((this.duo || game.boss.active) && controls.key),
      coin: controls.takeCoin(),
      released: controls.takeReleased(),
      taps: controls.takeTaps(),
      ...(this.pick !== undefined && { pick: this.pick }),
    };
  }

  /** 自己打倒大怪、導彈命中時停一下，擊破魔王時放慢。雙人只在導彈命中時停，才不會一直被對方打斷 */
  private feel(events: readonly GameEvent[]): void {
    const people = this.game.humans.length;
    for (const e of events) {
      if (e.type === 'boss' && e.stage === 'broken') this.tempo.linger();
      else if (e.type === 'impact' && e.player < people) this.tempo.stop(0.12);
      else if (!this.duo && e.type === 'kill' && e.player === 0 && isBig(e.kind)) this.tempo.stop(0.07);
    }
  }

  private react(events: readonly GameEvent[]): void {
    const { sound } = this;
    const people = this.game.humans.length;
    let over = false;
    for (const e of events) {
      // 隊友的動作不出聲、不計入結算，才聽得清楚自己的
      if ('player' in e && e.player >= people) continue;
      // 雙人時聲音偏向自己坐的那一邊
      sound.side = this.duo && 'player' in e ? e.player * 2 - 1 : 0;
      switch (e.type) {
        case 'shot': this.hasFired[e.player] = true; sound.play(e.weapon); break;
        case 'empty': sound.play('empty'); break;
        case 'hit': sound.play(e.weak ? 'weak' : 'hit'); break;
        case 'spawn':
          if (this.toldWeak || !isMonster(e.kind) || !CONFIG.monsters[e.kind].weak) break;
          this.toldWeak = true;
          this.hud.note('打大怪身上的靶心，傷害兩倍', 3);
          break;
        case 'kill': this.tally[e.kind]++; this.meet(e.kind); sound.play(e.tickets >= 4 ? 'bigKill' : 'kill'); break;
        case 'explode': sound.play(e.small ? 'cracker' : 'explode'); break;
        case 'open': this.tally.crate++; if (e.reward === 'ammo') sound.play('ammo'); break;
        case 'weapon':
          if (e.weapon === 'pistol') break;
          sound.play(e.now ? 'evolve' : 'weapon');
          if (e.now) this.hud.note(GUNS[e.weapon].text, 2.4, e.player);
          break;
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
        case 'lend':
          this.hud.note(`借給 ${e.to + 1}P 一枚代幣`, 2, e.player);
          this.hud.note(`向 ${e.player + 1}P 借了一枚代幣`, 2, e.to);
          break;
        case 'combo': sound.play(e.times > 1 ? 'combo' : 'comboLost'); break;
        case 'offer':
          sound.play('offer');
          (document.activeElement as HTMLElement | null)?.blur();
          break;
        case 'perk': sound.play('perk'); this.hud.chose(e.perk, e.level, e.player); break;
        case 'treat': sound.play('ammo'); break;
        case 'over': over = true; break;
      }
    }
    sound.side = 0;
    this.meetFeats(events);
    if (over) this.finish();
  }

  private meetFeats(events: readonly GameEvent[]): void {
    const { today, game, sound, hud } = this;
    const won = this.feats.watch(events, game);
    this.award(won);
    for (const id of won) hud.note(`成就達成：${FEATS[id].name}　＋${FEATS[id].reward} 張`);
    if (won.length) sound.play('feat');
    if (!today || this.reached || game.players[0]!.ledger.tickets < today.goal) return;
    this.reached = true;
    hud.goal(today.goal, true);
    hud.note('達標了！繼續衝高分');
    sound.play('feat');
  }

  /** 圖鑑記一筆 */
  private meet(id: DexId): void {
    if (beat(this.profile, id)) this.fresh.add(id);
  }

  private key(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.mode === 'playing' && this.desk.key(e.code, true, e.repeat)) {
      // 方向鍵會捲動頁面；按鈕若還有焦點，空白鍵和 Enter 會變成按按鈕
      e.preventDefault();
      (document.activeElement as HTMLElement | null)?.blur();
      return;
    }
    if (e.repeat) return;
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
      else if (e.code === 'Escape' && BOOKS.some((id) => id === this.mode)) this.show(this.from);
    }
  }

  private toggleMute(): void {
    this.sound.setMuted(!this.sound.muted);
    save('muted', this.sound.muted ? '1' : '0');
    this.showMute();
  }

  /** 只關掉音樂，音效照舊 */
  private toggleMusic(): void {
    this.sound.music = !this.sound.music;
    save('music', this.sound.music ? '1' : '0');
    this.showMute();
  }

  private showMute(): void {
    const { muted, music } = this.sound;
    for (const id of ['mute', 'menu-mute']) {
      $(id).setAttribute('aria-pressed', String(muted));
      $(id).setAttribute('aria-label', muted ? '開啟聲音' : '關閉聲音');
    }
    $('music').textContent = `音樂：${music ? '開' : '關'}`;
    $('music').setAttribute('aria-pressed', String(music));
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
    this.scene.fair.scan(this.place, density);
    if (this.duo && !this.roomy) this.pause();
    $<HTMLButtonElement>('resume').disabled = this.duo && !this.roomy;
    $('paused-note').hidden = !this.duo || this.roomy;
    if (this.mode === 'title') this.showParty();
    this.placeGoals();
  }

  /** 計分板元件在畫布上的位置：彩票飛往哪裡、隊友坐在哪裡 */
  private placeGoals(): void {
    const { scene } = this;
    const at = (x: number, y: number) => ({ x: x * scene.density, y: y * scene.density });
    for (const g of scene.gunners) {
      const box = $(g.index ? 'tickets-2' : 'tickets').getBoundingClientRect();
      if (box.width) g.goal = at(box.right - 32, box.top + box.height / 2);
    }
    if (!$('tickets').offsetWidth) return;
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
  const font = document.fonts.load(FONT.replace('%', '40'), '+0123456789發機關槍散彈閃電狂熱導連環爆珍奶魔王擊破任務完成射氣球收攤大獎冰算命仙登場煙火砲擊×斷了！五管爆米花雷雨剉跨年武器進化弱點').catch(() => undefined);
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
