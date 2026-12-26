import type { PerkId, TargetKind } from '../config';
import { Gallery } from './boss';
import type { Game, Player } from './game';
import { centerOf, inCircle, isMonster, project, WAIST } from './geometry';
import { createRng, type Rng } from './rng';
import type { Aim, PlayerInput, Target } from './types';

/** 導彈瞄準幾秒後發射、每秒連點魔王幾下 */
const ROCKET_SECONDS = 2;
const TAPS_PER_SECOND = 6;
/** 射氣球時各排的命中率倍數：下排大、上排小又會動 */
const BALLOON_EASE = [1.3, 1, 0.6];
/** 打章魚燒和花燈龍時，每一槍都得先看到、再移過去；跑得快的怪也比較難打中 */
const ARM_EASE = 0.45;
const FAST_EASE = 0.75;
/** 打得中大怪時，又對準弱點的機率：準度再乘上這個倍數 */
const WEAK_EASE = 0.6;
const FAST = new Set<TargetKind>(['crab', 'dog', 'taxi']);
const MISS: Aim = { u: 0, v: -400 };

/** 模擬玩家：每次射擊有 accuracy 的機率瞄準目標中心，否則打空。 */
export class Bot {
  private readonly rng: Rng;
  private aim: Aim = MISS;

  /** side：雙人時各顧一邊，-1 是左、1 是右 */
  constructor(seed: number, private readonly accuracy: number, private readonly likes?: PerkId, private readonly side?: number) {
    this.rng = createRng(seed);
  }

  input(game: Game, player: Player): PlayerInput {
    const { offer } = game;
    if (offer) return { ...this.aim, trigger: false, coin: false, ...(this.ready(offer.age) && { pick: this.pick(offer.cards) }) };
    const coin = player.ledger.ammo === 0;
    if (game.boss instanceof Gallery && game.boss.active) {
      if (player.cooldown <= 1) this.aim = this.rng() < this.accuracy * ARM_EASE ? game.boss.open[0] ?? MISS : MISS;
      // 神木瞪過來時會停手，準度低的人比較常忘記
      return { u: this.aim.u, v: this.aim.v, trigger: !game.boss.wary || this.rng() * 60 > 59.5 + this.accuracy * 0.5, coin };
    }
    if (game.boss.active) {
      return { ...this.aim, trigger: false, coin, taps: this.rng() < TAPS_PER_SECOND / 60 ? 1 : 0 };
    }
    if (game.jackpot.active) {
      if (player.cooldown <= 1) this.aim = this.balloon(game);
      return { ...this.aim, trigger: true, coin };
    }
    if (player.launcher.aiming) {
      const released = player.launcher.aimLeft < game.config.rocket.aimSeconds - ROCKET_SECONDS;
      return { ...(released ? this.crowd(game, player.launcher.radius) : this.aim), trigger: true, coin, released };
    }
    if (player.cooldown <= 1) this.aim = this.choose(game);
    return { ...this.aim, trigger: this.rng() < 0.85, coin };
  }

  private ready(age: number): boolean {
    return age > 1;
  }

  /** 有偏好就選偏好的，否則隨便選一張 */
  private pick(cards: readonly PerkId[]): number {
    const at = this.likes ? cards.indexOf(this.likes) : -1;
    return at >= 0 ? at : Math.floor(this.rng() * cards.length);
  }

  private balloon({ jackpot }: Game): Aim {
    const next = jackpot.balloons.find((b) => !b.popped);
    return next && this.rng() < this.accuracy * BALLOON_EASE[next.row]! ? jackpot.spot(next) : MISS;
  }

  /** 怪最密集的地方 */
  private crowd(game: Game, radius: number): Aim {
    let best: Aim | undefined;
    let most = 0;
    for (const t of game.targets) {
      if (!isMonster(t.kind)) continue;
      const { u, v } = project(t.x, t.dist, t.y + WAIST, game.config.camera);
      const n = inCircle(game.targets, u, v, radius, game.config.camera).length;
      if (n > most) [best, most] = [{ u, v }, n];
    }
    return best ?? this.aim;
  }

  private choose(game: Game): Aim {
    const { targets, config } = game;
    if (this.rng() >= this.accuracy) return MISS;
    let best: Target | undefined;
    let score = -Infinity;
    for (const t of targets) {
      // 空投優先，其次是算命仙和箱子，再來挑近的
      const away = this.side === undefined ? 0 : Math.abs(t.x / config.street.halfWidth - this.side) * 0.6;
      const s = (t.kind === 'airdrop' ? 100 : t.stay !== undefined ? 50 : t.kind === 'crate' ? 1 : 0) - t.dist - away;
      if (s > score) [best, score] = [t, s];
    }
    if (!best || (FAST.has(best.kind) && this.rng() >= FAST_EASE)) return MISS;
    const weak = game.weakOf(best);
    return weak && this.rng() < this.accuracy * WEAK_EASE ? weak : centerOf(best, config.camera);
  }
}
