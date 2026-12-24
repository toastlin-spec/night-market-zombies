import { CONFIG, type MonsterKind } from '../config';
import type { Player } from '../core/game';
import { characterIcon } from './characters';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const NAMES: [MonsterKind | 'crate', string][] = [
  ['office', '上班族'], ['rider', '外送員'], ['gas', '瓦斯桶'], ['crate', '箱子'],
];
export type Tally = Record<MonsterKind | 'crate', number>;

/** 計分板：只在數字改變時更新網頁元件。 */
export class Hud {
  private shown: Record<string, string> = {};

  update(player: Player, hasFired: boolean): void {
    const { ammo, coins, tickets } = player.ledger;
    this.text('ammo-value', String(ammo));
    this.text('coin-value', String(coins));
    if (this.text('ticket-value', String(tickets)) && tickets > 0) this.bump();
    const low = ammo <= CONFIG.lowAmmo;
    if (this.changed('low', String(low))) $('ammo').classList.toggle('low', low);
    if (this.changed('call', String(low && coins > 0))) $('coin').classList.toggle('call', low && coins > 0);
    if (this.changed('coin-off', String(coins === 0))) $<HTMLButtonElement>('coin').disabled = coins === 0;
    this.text('hint', this.hint(ammo, coins, hasFired));
  }

  best(value: number): void {
    this.text('best-value', String(value));
  }

  result(tickets: number, best: number, record: boolean, tally: Tally): void {
    $('result').classList.toggle('record', record);
    $('result-title').textContent = record ? '新紀錄！' : '收攤結算';
    $('result-tickets').textContent = String(tickets);
    $('result-best').textContent = record ? '這是你目前最好的一局' : `最佳紀錄 ${best} 張`;
    $('result-list').innerHTML = NAMES.map(([kind, name]) => `<li>${characterIcon(kind)}${tally[kind]}<small>${name}</small></li>`).join('');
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
