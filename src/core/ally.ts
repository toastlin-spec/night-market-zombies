import type { GameConfig } from '../config';
import type { Game, Player } from './game';
import { centerOf, inCircle, isMonster, pickTarget, rectOf } from './geometry';
import type { Rng } from './rng';
import type { Aim, PlayerInput, Target } from './types';

/** 電腦隊友：和真人一樣只決定瞄準和開火。不碰箱子、空投和你正在打的怪，也不打算命仙。 */
export class Ally {
  private target: Target | undefined;
  /** 這一槍會不會瞄準；不會就故意打在頭頂上方 */
  private sharp = true;
  private next: number;

  constructor(private readonly config: GameConfig, private readonly seat: { accuracy: number; side: number }, private readonly rng: Rng) {
    this.next = this.rollGap();
  }

  input(game: Game, player: Player): PlayerInput {
    const taken = this.taken(game);
    const open = (t: Target) => isMonster(t.kind) && t.stay === undefined && !taken.has(t);
    if (!this.target || !game.targets.includes(this.target) || !open(this.target)) this.target = this.choose(game.targets.filter(open));
    if (this.target) player.aim = this.aimAt(this.target);
    const shot = { ...player.aim, trigger: false, coin: false };
    if (!this.target || game.time < this.next || player.cooldown > 1 || player.lock > 0) return shot;
    // 前面有箱子或你的怪擋住就先不開槍，換一隻瞄
    const hit = pickTarget(game.targets, shot.u, shot.v, this.config.aimRadius, this.config.camera);
    this.target = undefined;
    if (hit && !open(hit)) return shot;
    this.next = game.time + this.rollGap();
    this.sharp = this.rng() < this.seat.accuracy;
    return { ...shot, trigger: true };
  }

  private rollGap(): number {
    return this.config.ally.gap * (0.7 + this.rng() * 0.6);
  }

  /** 真人剛打過、正在瞄準，或導彈圈裡的怪 */
  private taken(game: Game): Set<Target> {
    const { near, claim } = this.config.ally;
    const out = new Set(game.targets.filter((t) => t.claimed !== undefined && game.time - t.claimed < claim));
    for (const { launcher, aim } of game.humans) {
      const { u, v } = launcher.flight ?? aim;
      for (const t of inCircle(game.targets, u, v, launcher.busy ? this.config.rocket.radius : near, this.config.camera)) out.add(t);
    }
    return out;
  }

  /** 挑近的、靠自己這一側的 */
  private choose(targets: readonly Target[]): Target | undefined {
    const { halfWidth } = this.config.street;
    let best: Target | undefined;
    let score = -Infinity;
    for (const t of targets) {
      const s = -t.dist - Math.abs(t.x / halfWidth - this.seat.side) * 0.9;
      if (s > score) [best, score] = [t, s];
    }
    return best;
  }

  private aimAt(t: Target): Aim {
    if (this.sharp) return centerOf(t, this.config.camera);
    const { left, right, top } = rectOf(t, this.config.camera);
    return { u: (left + right) / 2, v: top - this.config.aimRadius - 14 };
  }
}
