import { CONFIG, SCENES, type BossKind, type MonsterKind, type PerkId, type SceneId } from '../config';
import { DEX } from '../config/dex';
import { Gallery } from '../core/boss';
import type { Game, Player } from '../core/game';
import type { MissionItem } from '../core/mission';
import type { Offer } from '../core/perks';
import { cardsHtml, perkIcon, perkName, perkText } from './cards';
import { allyIcon, bossIcon, characterIcon, CRATES } from './sprites';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const BOSSES: Record<BossKind, { name: string; ready: string; unit: string }> = {
  tea: { name: '珍奶魔王', ready: '狂點畫面！', unit: '下' },
  octopus: { name: '章魚燒魔王', ready: '射亮的章魚燒！', unit: '顆' },
  seer: { name: '算命仙', ready: '', unit: '下' },
  dragon: { name: '花燈龍', ready: '射亮的燈籠！', unit: '節' },
  pitcher: { name: '投手魔王', ready: '打掉飛來的球！', unit: '顆' },
  storm: { name: '颱風眼', ready: '射轉動的空隙！', unit: '下' },
  tree: { name: '神木魔王', ready: '趁他背對快打！', unit: '下' },
  egg: { name: '溫泉蛋魔王', ready: '打掉正面的蛋殼！', unit: '片' },
};
/** 剛開放的場景，玩過以前在選單上標「新」 */
export const NEW = new Set<SceneId>(['stadium', 'typhoon', 'railway', 'onsen']);
export type Tally = Record<MonsterKind | 'crate', number>;
/** 連擊到幾發才顯示，免得一直閃 */
const COMBO_FROM = 3;

export interface Result {
  place: SceneId;
  title: string;
  /** 標題用金色 */
  proud: boolean;
  tickets: number;
  /** 最佳紀錄或達標那一行；extra 是錢包和連擊；feats 是這局達成的成就 */
  note: string;
  extra: string;
  feats: string;
  tally: Tally;
  /** 這一局第一次打倒的怪 */
  fresh: ReadonlySet<string>;
  /** 雙人時兩個人各自的成績；單人是空的 */
  each: readonly { tickets: number; combo: number }[];
  /** 兩台一起玩時，這台是哪一位 */
  me?: number;
}

interface Note { text: string; left: number }
/** 一位玩家的計分板；id 是頁面元件的名稱，2P 的後面多了 -2 */
interface Side {
  index: number;
  id: (name: string) => string;
  items: MissionItem[];
  /** 雙人時只給這個人看的短訊 */
  notes: Note[];
}
const CROWN = '<svg class="crown" viewBox="0 0 48 34" aria-label="張數比較多"><path d="M4 30L2 8l12 10L24 3l10 15L46 8l-2 22Z" fill="#ffd93b" stroke="#160a2c" stroke-width="3" stroke-linejoin="round"/></svg>';
/** 觸控裝置沒有滑鼠，操作說明不同 */
const TOUCH = matchMedia('(hover: none)').matches;
const HOW = TOUCH ? ['按住左半邊就能射擊', '按住右半邊就能射擊'] : ['WASD 移動，按住空白鍵射擊', '滑鼠瞄準，按住左鍵射擊'];
const HOW_FAR = TOUCH ? '這是你的砲台，按住畫面就能射擊' : '這是你的砲台，按住左鍵射擊';

/** 計分板：只在數字改變時更新網頁元件。 */
export class Hud {
  private shown: Record<string, string> = {};
  private readonly sides: readonly Side[] = ['', '-2'].map((tail, index) => ({ index, id: (name) => name + tail, items: [], notes: [] }));
  /** 剛點亮燈籠時，提示要顯示到遊戲的第幾秒 */
  private lampUntil = 0;
  /** 排隊等著顯示的短訊：強化的效果、達成的成就、每日挑戰的規則。left 是還要顯示幾秒 */
  private notes: Note[] = [];
  private clock = 0;
  private offer: Offer | undefined;
  /** 兩台一起玩時這台是哪一位；同一台或單人是 undefined */
  private me: number | undefined;

  constructor() {
    for (const [id, { boss }] of Object.entries(SCENES)) $(`go-${id}`).querySelector('.icon')!.innerHTML = bossIcon(boss.kind);
    $('side-2').innerHTML = $('side').innerHTML.replace(/ id="([\w-]+)"/g, ' id="$1-2"');
  }

  /** 一個人玩還是兩個人玩 */
  party(duo: boolean, me?: number): void {
    this.me = me;
    $('hud').dataset.me = me === undefined ? '' : String(me + 1);
    this.wait(undefined);
    $('hud').classList.toggle('duo', duo);
    $('side-2').hidden = $('total').hidden = !duo;
    $('best').hidden = duo;
  }

  /** 隊友換裝 */
  dress(outfit: string): void {
    document.querySelectorAll('#seats .face').forEach((el, i) => { el.innerHTML = allyIcon(i, outfit); });
  }

  /** holding：手指或滑鼠是否按著，瞄準導彈的提示會不同 */
  update(game: Game, hasFired: readonly boolean[], holding: readonly boolean[]): void {
    const duo = game.humans.length > 1;
    const busy = game.boss.active || game.jackpot.active || !!game.offer;
    const passed = Math.min(0.1, game.time - this.clock);
    this.clock = game.time;
    const tips = game.humans.map((player, i) => this.side(game, player, this.sides[i]!, hasFired[i]!, holding[i]!));
    const shared = () => this.lamp(game) || this.noted(this.notes, passed) || this.seer(game) || this.sky(game);
    if (duo) {
      this.text('hint', busy ? '' : shared());
      tips.forEach(({ aim, how }, i) => { const { id, notes } = this.sides[i]!; this.text(id('tip'), busy || (this.me ?? i) !== i ? '' : aim || this.noted(notes, passed) || how); });
      this.text('total-value', String(game.humans.reduce((sum, p) => sum + p.ledger.tickets, 0)));
    } else this.text('hint', busy ? '' : tips[0]!.aim || shared() || tips[0]!.how);
    this.jackpot(game);
    this.special(game);
    this.cards(game);
  }

  /** 一位玩家自己的數字；回傳要給這個人看的提示 */
  private side(game: Game, player: Player, side: Side, hasFired: boolean, holding: boolean): { aim: string; how: string } {
    const { id } = side;
    const { ammo, coins, tickets } = player.ledger;
    const duo = game.humans.length > 1;
    const theirs = (this.me ?? player.index) !== player.index;
    this.text(id('ammo-value'), String(ammo));
    this.text(id('coin-value'), String(coins));
    if (this.text(id('ticket-value'), String(tickets))) {
      $(id('tickets')).classList.toggle('long', tickets >= 1000);
      if (tickets > 0) this.bump($(id('tickets')));
    }
    const low = ammo <= CONFIG.lowAmmo;
    const lender = coins === 0 && low ? game.lender(player) : undefined;
    const can = !theirs && (coins > 0 || !!lender);
    if (this.changed(id('low'), String(low))) $(id('ammo')).classList.toggle('low', low);
    if (this.changed(id('call'), String(low && can))) $(id('coin')).classList.toggle('call', low && can);
    if (this.changed(id('coin-off'), String(!can))) $<HTMLButtonElement>(id('coin')).disabled = !can;
    if (this.changed(id('coin-lend'), String(!!lender))) {
      $(id('coin-own')).hidden = !!lender;
      $(id('coin-lend')).hidden = !lender;
      if (lender) $(id('coin-lend')).textContent = `向 ${lender.index + 1}P 借`;
    }
    const { items, complete, reward } = player.mission;
    this.mission(side, items, complete);
    this.text(id('mission-reward'), `獎 ${reward} 張`);
    this.combo(game, player, id);
    const aim = !player.launcher.aiming ? '' : holding ? '移到怪最多的地方，放開就發射！' : '按住瞄準，放開就發射！';
    if (ammo > 0) return { aim, how: hasFired ? '' : this.me !== undefined ? HOW_FAR : duo ? HOW[player.index]! : '瞄準殭屍，按住就能連發' };
    return { aim, how: coins > 0 ? '沒子彈了，按投幣！' : lender ? `沒代幣了，向 ${lender.index + 1}P 借一枚！` : duo ? `子彈用完了，幫 ${2 - player.index}P 加油！` : '子彈用完了' };
  }

  private combo({ config, boss, jackpot }: Game, player: Player, id: Side['id']): void {
    const { count, times, next, guard } = player.combo;
    const show = count >= COMBO_FROM && !boss.active && !jackpot.active;
    if (this.changed(id('combo-on'), String(show))) $(id('combo')).hidden = !show;
    if (!show) return;
    if (this.text(id('combo-times'), `×${times}`)) $(id('combo')).dataset.times = String(times);
    this.text(id('combo-count'), `${count} 連擊`);
    if (this.changed(id('combo-guard'), String(guard === 0))) $(id('combo-guard')).hidden = guard !== 0;
    const from = Math.max(0, ...config.combo.steps.filter((n) => n <= count));
    if (this.changed(id('combo-bar'), String(count))) $(id('combo-bar')).style.transform = `scaleX(${next ? (count - from) / (next - from) : 1})`;
  }

  /** 三選一；牌只在換一組時重畫，才不會打斷按鈕 */
  private cards({ offer, players, humans }: Game): void {
    if (offer === this.offer) return;
    this.offer = offer;
    $('offer').hidden = !offer;
    if (!offer) return;
    const duo = humans.length > 1;
    const theirs = (this.me ?? offer.player) !== offer.player;
    $('offer').classList.toggle('theirs', theirs);
    // 雙人時牌放在輪到的人那一半，另一個人才不會按到
    $('offer').dataset.side = duo ? String(offer.player + 1) : '';
    $('offer-title').textContent = theirs ? `${offer.player + 1}P 正在選強化` : duo ? `${offer.player + 1}P，選一個強化！` : '燈籠亮了，選一個強化！';
    $('offer-wait').hidden = !duo;
    $('offer-wait').textContent = `${offer.player + 1}P 選好就繼續`;
    $('offer-cards').innerHTML = cardsHtml(offer.cards, (id) => players[offer.player]!.perks.level(id));
  }

  /** 輪到的那一則短訊；只有真的顯示出來的時間才算 */
  private noted(notes: Note[], passed: number): string {
    const [note] = notes;
    if (!note) return '';
    note.left -= passed;
    if (note.left <= 0) notes.shift();
    return note.text;
  }

  /** player：雙人時只給這個人看 */
  note(text: string, seconds = 2.4, player?: number): void {
    if (player !== undefined && (this.me ?? player) !== player) return;
    this.queue(player).push({ text, left: seconds });
  }

  /** 剛選好時，用一行字說明效果 */
  chose(id: PerkId, level: number, player: number): void {
    if ((this.me ?? player) !== player) return;
    this.queue(player).unshift({ text: `${perkName(id)}：${perkText(id, level)}`, left: 2.2 });
    this.lampUntil = 0;
  }

  /** 兩台一起玩，停下來等對方時蓋在畫面上 */
  wait(why: { text: string; leave: boolean } | undefined): void {
    if (!this.changed('wait', why ? `${why.text}${why.leave}` : '')) return;
    $('wait').hidden = !why;
    $('wait-text').textContent = why?.text ?? '';
    $('wait-end').hidden = !why?.leave;
  }

  private queue(player: number | undefined): Note[] {
    return player !== undefined && $('hud').classList.contains('duo') ? this.sides[player]!.notes : this.notes;
  }

  /** 暫停時列出這局選過的強化 */
  paused({ humans }: Game): void {
    const duo = humans.length > 1;
    $('paused-perks').innerHTML = humans.map(({ index, perks }) => {
      const list = [...perks.taken].map(([id, level]) => `<li>${perkIcon(id)}<span>${perkName(id)}${level > 1 ? ` ×${level}` : ''}</span></li>`).join('');
      return duo && list ? `<li class="p${index + 1}">${index + 1}P</li>${list}<li class="break"></li>` : list;
    }).join('');
  }

  private mission(side: Side, items: MissionItem[], complete: boolean): void {
    const { id } = side;
    if (items !== side.items) {
      side.items = items;
      $(id('mission-items')).innerHTML = items.map((it, i) => `<span>${characterIcon(it.kind)}<b id="${id(`need-${i}`)}"></b></span>`).join('');
      items.forEach((_, i) => delete this.shown[id(`need-${i}`)]);
    }
    items.forEach((it, i) => {
      if (this.text(id(`need-${i}`), `${it.done}/${it.need}`)) $(id(`need-${i}`)).classList.toggle('full', it.done >= it.need);
    });
    if (this.changed(id('mission-done'), String(complete))) $(id('mission')).classList.toggle('done', complete);
  }

  private jackpot({ jackpot, players, config }: Game): void {
    this.text('pot-value', String(jackpot.pot));
    const { lamps } = config.jackpot;
    if (this.changed('lamps-all', String(lamps))) $('lamps').innerHTML = '<i></i>'.repeat(lamps);
    if (this.changed('lamps', `${jackpot.lamps}/${lamps}`)) {
      $('lamps').setAttribute('aria-label', `燈籠亮 ${jackpot.lamps} 盞，共 ${lamps} 盞`);
      $('lamps').querySelectorAll('i').forEach((el, i) => el.classList.toggle('lit', i < jackpot.lamps));
    }
    for (const { index, ally, ledger } of players) if (ally) this.text(`seat-${index}`, String(ledger.tickets));
  }

  /** 剛點亮燈籠時顯示還差幾盞 */
  private lamp({ time, jackpot, config }: Game): string {
    if (jackpot.ready) return '燈籠全亮，挑戰大獎！';
    if (time > this.lampUntil) return '';
    return `燈籠亮了！再 ${config.jackpot.lamps - jackpot.lamps} 盞就挑戰大獎`;
  }

  /** 算命仙剛登場的幾秒，說明為什麼要打他 */
  private seer({ targets, config }: Game): string {
    return targets.some((t) => t.stay !== undefined && t.stay > config.seer.stay - 4) ? '打算命仙，水晶球會電旁邊的殭屍！' : '';
  }

  /** 第一次天燈齊放時，說明打下來有什麼用 */
  private sky({ config, train, time }: Game): string {
    return config.boss.kind === 'dragon' && time < 20 && (train?.stage === 'open' || train?.stage === 'arrive') ? '射下天燈，掉下來會燒到殭屍！' : '';
  }

  lit(time: number): void {
    this.lampUntil = time + 2.5;
  }

  reset(): void {
    this.lampUntil = 0;
    this.notes = [];
    for (const side of this.sides) side.notes = [];
    this.clock = 0;
  }

  /** 魔王和射氣球共用的進度面板 */
  private special({ boss, jackpot, config }: Game): void {
    const active = boss.active || jackpot.active;
    if (this.changed('special-on', String(active))) $('special').hidden = !active;
    if (!active) return;
    const ready = boss.stage === 'tap' || jackpot.stage === 'shoot';
    const { name, ready: call, unit } = BOSSES[config.boss.kind];
    const [done, need] = boss.active ? [boss.hits, boss.need] : [jackpot.popped, jackpot.total];
    this.text('special-title', boss.active ? (!ready ? `${name}來襲！` : boss instanceof Gallery && boss.wary ? '他轉過來了，停手！' : call) : `${ready ? '全破得' : '挑戰大獎'} ${jackpot.pot} 張`);
    this.text('special-count', boss.active ? `${done} / ${need} ${unit}` : `已破 ${done} / ${need}`);
    this.text('special-time', ready ? `剩 ${Math.ceil(boss.active ? boss.left : jackpot.left)} 秒` : '');
    if (this.changed('special-bar', `${done}/${need}`)) $('special-bar').style.transform = `scaleX(${Math.min(1, done / need)})`;
  }

  /** 計分板顯示目前場景的紀錄，選場景的卡片各自顯示 */
  /** 每日挑戰沒有最佳紀錄，右上角改成達標張數 */
  goal(tickets: number, done = false): void {
    this.text('best-label', done ? '已達標' : '達標');
    this.text('best-value', String(tickets));
  }

  /** 隊友放假時收起座位 */
  allies(n: number): void {
    $('seats').hidden = n === 0;
  }

  /** bests 是目前這種人數的紀錄；單人和雙人分開 */
  best(bests: Record<SceneId, number>, place: SceneId): void {
    this.text('best-label', '最佳紀錄');
    this.text('best-value', String(bests[place]));
    this.text('total-best', String(bests[place]));
    for (const id of Object.keys(bests) as SceneId[]) {
      const card = $(`go-${id}`);
      card.querySelector('.record')!.textContent = bests[id] ? `最佳 ${bests[id]} 張` : '還沒玩過';
      card.classList.toggle('new', NEW.has(id) && !bests[id]);
    }
  }

  result({ place, title, proud, tickets, note, extra, feats, tally, fresh, each, me }: Result): void {
    const most = Math.max(...each.map((p) => p.tickets));
    $('result-duo').hidden = each.length === 0;
    $('result-sum').hidden = each.length === 0;
    $('result-duo').innerHTML = each.map((p, i) => `<p class="p${i + 1}">${p.tickets === most ? CROWN : ''}<b>${i + 1}P${i === me ? ' 你' : ''}</b><strong>${p.tickets}</strong><small>最長連擊 ${p.combo}</small></p>`).join('');
    $('result').classList.toggle('record', proud);
    $('result-title').textContent = title;
    $('result-tickets').textContent = String(tickets);
    $('result-best').textContent = note;
    $('result-extra').textContent = extra;
    $('result-feats').hidden = !feats;
    $('result-feats').textContent = feats;
    const { spawn, boss } = SCENES[place];
    // 算命仙走在街上，算在打倒的怪裡
    $('result-list').innerHTML = ([...Object.keys(spawn.weights), ...(boss.kind === 'seer' ? ['seer'] : []), 'crate'] as (MonsterKind | 'crate')[])
      .map((kind) => `<li${fresh.has(kind) ? ' class="fresh"' : ''}>${characterIcon(kind === 'crate' ? CRATES[place] : kind)}${tally[kind]}<small>${kind === 'crate' && place === 'hill' ? '礦車' : kind === 'crate' ? '箱子' : DEX[kind].name}</small></li>`).join('');
  }

  private bump(el: HTMLElement): void {
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  }

  private text(id: string, value: string): boolean {
    if (!this.changed(id, value)) return false;
    $(id).textContent = value;
    return true;
  }

  private changed(key: string, value: string): boolean {
    if (this.shown[key] === value) return false;
    this.shown[key] = value;
    return true;
  }
}
