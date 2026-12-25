import type { GameConfig } from '../config';
import type { Aim, PlayerInput } from './types';

/** 狂熱導彈：打怪充能 → 瞄準 → 飛行。每位玩家一個。 */
export class Launcher {
  charge = 0;
  aimLeft = 0;
  flight: (Aim & { left: number }) | undefined;
  /** 爆炸圈的大小、充能的倍數；強化會改 */
  radius: number;
  boost = 1;

  constructor(private readonly config: GameConfig) {
    this.radius = config.rocket.radius;
  }

  get aiming(): boolean { return this.aimLeft > 0; }
  get ready(): boolean { return this.charge >= this.config.rocket.need && !this.aiming && !this.flight; }
  /** 導彈還沒處理完：魔王要等，也不能結算 */
  get busy(): boolean { return this.ready || this.aiming || this.flight !== undefined; }

  add(tickets: number): void {
    this.charge = Math.min(this.config.rocket.need, this.charge + tickets * this.boost);
  }

  begin(): void {
    this.aimLeft = this.config.rocket.aimSeconds;
  }

  /** 瞄準中的一格；發射時回傳落點。剛切換時手指可能正好放開，所以有保護時間。 */
  aim(input: PlayerInput | undefined, dt: number): Aim | undefined {
    const { aimSeconds, guard, flight } = this.config.rocket;
    this.aimLeft -= dt;
    const fire = input?.released === true && aimSeconds - this.aimLeft > guard;
    if (!fire && this.aimLeft > 1e-9) return undefined;
    this.aimLeft = 0;
    this.charge = 0;
    const at = { u: input?.u ?? 0, v: input?.v ?? 0 };
    this.flight = { ...at, left: flight };
    return at;
  }

  /** 飛行中的一格；落地時回傳爆炸位置。 */
  fly(dt: number): Aim | undefined {
    if (!this.flight) return undefined;
    this.flight.left -= dt;
    if (this.flight.left > 1e-9) return undefined;
    const { u, v } = this.flight;
    this.flight = undefined;
    return { u, v };
  }
}
