import { CONFIG, SCENES, type BossKind, type MonsterKind, type SceneId } from '../config';
import type { Game } from '../core/game';
import type { MissionItem } from '../core/mission';
import { allyIcon, bossIcon, characterIcon, CRATES } from './sprites';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const NAMES: Record<MonsterKind | 'crate', string> = { office: '上班族', rider: '外送員', gas: '瓦斯桶', fat: '大胃王', crab: '螃蟹', puffer: '河豚', lady: '女乘客', dog: '流浪狗', bomb: '炸彈頭', taxi: '小黃司機', rugby: '橄欖球員', seer: '算命仙', tourist: '遊客', lantern: '天燈怪', miner: '礦工', cracker: '鞭炮人', stilt: '高蹺人', lion: '舞獅', crate: '箱子' };
const BOSSES: Record<BossKind, { name: string; ready: string; unit: string }> = {
  tea: { name: '珍奶魔王', ready: '狂點畫面！', unit: '下' },
  octopus: { name: '章魚燒魔王', ready: '射亮的章魚燒！', unit: '顆' },
  seer: { name: '算命仙', ready: '', unit: '下' },
  dragon: { name: '花燈龍', ready: '射亮的燈籠！', unit: '節' },
};
const PLACES: Record<SceneId, string> = { street: '夜市大街', harbor: '漁港碼頭', station: '地下車站', hill: '山城燈會' };
export type Tally = Record<MonsterKind | 'crate', number>;

/** 計分板：只在數字改變時更新網頁元件。 */
export class Hud {
  private shown: Record<string, string> = {};
  private items: MissionItem[] = [];
  /** 剛點亮燈籠時，提示要顯示到遊戲的第幾秒 */
  private lampUntil = 0;

  constructor() {
    for (const [id, { boss }] of Object.entries(SCENES)) $(`go-${id}`).querySelector('.icon')!.innerHTML = bossIcon(boss.kind);
    document.querySelectorAll('#seats .face').forEach((el, i) => { el.innerHTML = allyIcon(i); });
  }

  /** holding：手指或滑鼠是否按著，瞄準導彈的提示會不同 */
  update(game: Game, hasFired: boolean, holding: boolean): void {
    const player = game.players[0]!;
    const { ammo, coins, tickets } = player.ledger;
    this.text('ammo-value', String(ammo));
    this.text('coin-value', String(coins));
    if (this.text('ticket-value', String(tickets)) && tickets > 0) this.bump();
    const low = ammo <= CONFIG.lowAmmo;
    if (this.changed('low', String(low))) $('ammo').classList.toggle('low', low);
    if (this.changed('call', String(low && coins > 0))) $('coin').classList.toggle('call', low && coins > 0);
    if (this.changed('coin-off', String(coins === 0))) $<HTMLButtonElement>('coin').disabled = coins === 0;
    const aim = holding ? '移到怪最多的地方，放開就發射！' : '按住瞄準，放開就發射！';
    const busy = game.boss.active || game.jackpot.active;
    this.jackpot(game);
    this.text('hint', busy ? '' : player.launcher.aiming ? aim : this.lamp(game) || this.seer(game) || this.sky(game) || this.hint(ammo, coins, hasFired));
    this.mission(player.mission.items, player.mission.complete);
    this.text('mission-reward', `獎 ${player.mission.reward} 張`);
    this.special(game);
  }

  private mission(items: MissionItem[], complete: boolean): void {
    if (items !== this.items) {
      this.items = items;
      $('mission-items').innerHTML = items.map((it, i) => `<span>${characterIcon(it.kind)}<b id="need-${i}"></b></span>`).join('');
      items.forEach((_, i) => delete this.shown[`need-${i}`]);
    }
    items.forEach((it, i) => {
      if (this.text(`need-${i}`, `${it.done}/${it.need}`)) $(`need-${i}`).classList.toggle('full', it.done >= it.need);
    });
    if (this.changed('mission-done', String(complete))) $('mission').classList.toggle('done', complete);
  }

  private jackpot({ jackpot, players }: Game): void {
    this.text('pot-value', String(jackpot.pot));
    if (this.changed('lamps', String(jackpot.lamps))) {
      $('lamps').setAttribute('aria-label', `燈籠亮 ${jackpot.lamps} 盞，共 3 盞`);
      $('lamps').querySelectorAll('i').forEach((el, i) => el.classList.toggle('lit', i < jackpot.lamps));
    }
    for (const { index, ally, ledger } of players) if (ally) this.text(`seat-${index}`, String(ledger.tickets));
  }

  /** 剛點亮燈籠時顯示還差幾盞 */
  private lamp({ time, jackpot, config }: Game): string {
    if (jackpot.ready) return '三盞全亮，挑戰大獎！';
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
  }

  /** 魔王和射氣球共用的進度面板 */
  private special({ boss, jackpot, config }: Game): void {
    const active = boss.active || jackpot.active;
    if (this.changed('special-on', String(active))) $('special').hidden = !active;
    if (!active) return;
    const ready = boss.stage === 'tap' || jackpot.stage === 'shoot';
    const { name, ready: call, unit } = BOSSES[config.boss.kind];
    const [done, need] = boss.active ? [boss.hits, boss.need] : [jackpot.popped, jackpot.balloons.length];
    this.text('special-title', boss.active ? (ready ? call : `${name}來襲！`) : `${ready ? '全破得' : '挑戰大獎'} ${jackpot.pot} 張`);
    this.text('special-count', boss.active ? `${done} / ${need} ${unit}` : `已破 ${done} / ${need}`);
    this.text('special-time', ready ? `剩 ${Math.ceil(boss.active ? boss.left : jackpot.left)} 秒` : '');
    if (this.changed('special-bar', `${done}/${need}`)) $('special-bar').style.transform = `scaleX(${Math.min(1, done / need)})`;
  }

  /** 計分板顯示目前場景的紀錄，選場景的卡片各自顯示 */
  best(bests: Record<SceneId, number>, place: SceneId): void {
    this.text('best-value', String(bests[place]));
    for (const id of Object.keys(bests) as SceneId[]) {
      const card = $(`go-${id}`);
      card.querySelector('.record')!.textContent = bests[id] ? `最佳 ${bests[id]} 張` : '還沒玩過';
      card.classList.toggle('new', id === 'hill' && !bests[id]);
    }
  }

  result(place: SceneId, tickets: number, best: number, record: boolean, tally: Tally): void {
    $('result').classList.toggle('record', record);
    $('result-title').textContent = record ? '新紀錄！' : '收攤結算';
    $('result-tickets').textContent = String(tickets);
    $('result-best').textContent = record ? `這是你在${PLACES[place]}最好的一局` : `${PLACES[place]}最佳紀錄 ${best} 張`;
    const { spawn, boss } = SCENES[place];
    // 算命仙走在街上，算在打倒的怪裡
    $('result-list').innerHTML = ([...Object.keys(spawn.weights), ...(boss.kind === 'seer' ? ['seer'] : []), 'crate'] as (MonsterKind | 'crate')[])
      .map((kind) => `<li>${characterIcon(kind === 'crate' ? CRATES[place] : kind)}${tally[kind]}<small>${kind === 'crate' && place === 'hill' ? '礦車' : NAMES[kind]}</small></li>`).join('');
  }

  private hint(ammo: number, coins: number, hasFired: boolean): string {
    if (ammo === 0) return coins > 0 ? '沒子彈了，按投幣！' : '子彈用完了';
    return hasFired ? '' : '瞄準殭屍，按住就能連發';
  }

  private bump(): void {
    const el = $('tickets');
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
