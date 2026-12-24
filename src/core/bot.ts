import type { Game, Player } from './game';
import { rectOf } from './geometry';
import { createRng, type Rng } from './rng';
import type { PlayerInput, Target } from './types';

/** 模擬玩家：每次射擊有 accuracy 的機率瞄準目標中心，否則打空。 */
export class Bot {
  private readonly rng: Rng;
  private aim = { u: 0, v: -400 };

  constructor(seed: number, private readonly accuracy: number) {
    this.rng = createRng(seed);
  }

  input(game: Game, player: Player): PlayerInput {
    if (player.cooldown <= 1) this.aim = this.choose(game.targets);
    return { ...this.aim, trigger: this.rng() < 0.85, coin: player.ledger.ammo === 0 };
  }

  private choose(targets: readonly Target[]): { u: number; v: number } {
    const miss = { u: 0, v: -400 };
    if (this.rng() >= this.accuracy) return miss;
    let best: Target | undefined;
    let score = -Infinity;
    for (const t of targets) {
      // 空投優先，其次箱子，再來挑近的
      const s = (t.kind === 'airdrop' ? 100 : t.kind === 'crate' ? 1 : 0) - t.dist;
      if (s > score) [best, score] = [t, s];
    }
    if (!best) return miss;
    const r = rectOf(best);
    return { u: (r.left + r.right) / 2, v: (r.top + r.bottom) / 2 };
  }
}
