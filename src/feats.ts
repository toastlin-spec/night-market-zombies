import type { FeatId } from './config/feats';
import type { Game } from './core/game';
import type { GameEvent } from './core/types';
import { claim, peak, tally, type Profile } from './profile';

/** 看著一局遊戲發生的事，累計成就需要的數字。只算第一位玩家，隊友打的不算。 */
export class Feats {
  /** 這一發導彈炸倒幾隻、這一局選了幾張強化 */
  private blown = 0;
  private picks = 0;

  constructor(private readonly profile: Profile) {}

  reset(): void {
    this.blown = 0;
    this.picks = 0;
  }

  /** 回傳剛達成的成就 */
  watch(events: readonly GameEvent[], game: Game): FeatId[] {
    if (events.length === 0) return [];
    const { profile } = this;
    const { combo, ledger } = game.players[0]!;
    for (const e of events) {
      if ('player' in e && e.player !== 0) continue;
      if (e.type === 'impact') this.blown = 0;
      else if (e.type === 'kill' && e.rocket) peak(profile, 'rocket', ++this.blown);
      else if (e.type === 'freeze') peak(profile, 'frozen', e.ids.length);
      else if (e.type === 'perk') peak(profile, 'picks', ++this.picks);
      else if (e.type === 'open' && e.kind === 'crate') tally(profile, 'crates');
      else if (e.type === 'mission') tally(profile, 'missions');
      else if (e.type === 'jackpot' && e.stage === 'won') tally(profile, 'jackpots');
    }
    peak(profile, 'combo', combo.best);
    peak(profile, 'round', ledger.tickets);
    return claim(profile);
  }
}
