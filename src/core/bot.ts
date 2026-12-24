import type { Game, Player } from './game';
import { isMonster, project, rectOf, WAIST, within } from './geometry';
import { createRng, type Rng } from './rng';
import type { PlayerInput, Target } from './types';

type Aim = Pick<PlayerInput, 'u' | 'v'>;
/** 導彈瞄準幾秒後發射、每秒連點魔王幾下 */
const ROCKET_SECONDS = 2;
const TAPS_PER_SECOND = 6;

/** 模擬玩家：每次射擊有 accuracy 的機率瞄準目標中心，否則打空。 */
export class Bot {
  private readonly rng: Rng;
  private aim: Aim = { u: 0, v: -400 };

  constructor(seed: number, private readonly accuracy: number) {
    this.rng = createRng(seed);
  }

  input(game: Game, player: Player): PlayerInput {
    const coin = player.ledger.ammo === 0;
    if (game.boss.active) {
      return { ...this.aim, trigger: false, coin, taps: this.rng() < TAPS_PER_SECOND / 60 ? 1 : 0 };
    }
    if (player.launcher.aiming) {
      const released = player.launcher.aimLeft < game.config.rocket.aimSeconds - ROCKET_SECONDS;
      return { ...(released ? this.crowd(game) : this.aim), trigger: true, coin, released };
    }
    if (player.cooldown <= 1) this.aim = this.choose(game.targets);
    return { ...this.aim, trigger: this.rng() < 0.85, coin };
  }

  /** 怪最密集的地方 */
  private crowd(game: Game): Aim {
    const { rocket, street } = game.config;
    let best: Target | undefined;
    let most = 0;
    for (const t of game.targets) {
      if (!isMonster(t.kind)) continue;
      const n = within(game.targets, t, rocket.radius, street.depthScale).length;
      if (n > most) [best, most] = [t, n];
    }
    return best ? project(best.x, best.dist, WAIST) : this.aim;
  }

  private choose(targets: readonly Target[]): Aim {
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
