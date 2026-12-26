import type { FeatId } from './config/feats';
import type { Game } from './core/game';
import type { GameEvent } from './core/types';
import { claim, peak, tally, type Profile } from './profile';

/** 看著一局遊戲發生的事，累計成就需要的數字。同一台雙人時兩個人打的都算，兩台一起玩時只算自己打的，單局最高看比較高的那個人；電腦隊友打的不算。 */
export class Feats {
  /** 每位玩家這一發導彈炸倒幾隻、這一局選了幾張強化 */
  private blown: number[] = [];
  private picks: number[] = [];

  constructor(private readonly profile: Profile) {}

  reset(): void {
    this.blown = [];
    this.picks = [];
  }

  /** 回傳剛達成的成就。me：只算這個人的 */
  watch(events: readonly GameEvent[], game: Game, me?: number): FeatId[] {
    if (events.length === 0) return [];
    const { profile } = this;
    const { humans } = game;
    const more = (counts: number[], player: number) => (counts[player] = (counts[player] ?? 0) + 1);
    for (const e of events) {
      if ('player' in e && (e.player >= humans.length || (me ?? e.player) !== e.player)) continue;
      if (e.type === 'impact') this.blown[e.player] = 0;
      else if (e.type === 'kill' && e.rocket) peak(profile, 'rocket', more(this.blown, e.player));
      else if (e.type === 'freeze') peak(profile, 'frozen', e.ids.length);
      else if (e.type === 'perk') peak(profile, 'picks', more(this.picks, e.player));
      else if (e.type === 'open' && e.kind === 'crate') tally(profile, 'crates');
      else if (e.type === 'mission') tally(profile, 'missions');
      else if (e.type === 'jackpot' && e.stage === 'won') tally(profile, 'jackpots');
    }
    for (const { index, combo, ledger } of humans) {
      if ((me ?? index) !== index) continue;
      peak(profile, 'combo', combo.best);
      peak(profile, 'round', ledger.tickets);
    }
    return claim(profile);
  }
}
