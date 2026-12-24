import type { GameConfig, MonsterKind } from '../config';
import type { Rng } from './rng';

export interface MissionItem {
  readonly kind: MonsterKind;
  readonly need: number;
  done: number;
}

/** 收集任務：打滿兩種指定的怪就完成，稍後換下一題。 */
export class Mission {
  items: MissionItem[];
  /** 完成後，還要多久才換題 */
  wait = 0;

  constructor(private readonly config: GameConfig, private readonly rng: Rng) {
    this.items = this.draw();
  }

  get complete(): boolean { return this.items.every((i) => i.done >= i.need); }

  /** 完成這一題給幾張 */
  get reward(): number {
    const { big, bigTickets, tickets } = this.config.mission;
    return this.items.every((i) => big.includes(i.kind)) ? bigTickets : tickets;
  }

  tick(dt: number): void {
    if (!this.complete) return;
    this.wait -= dt;
    if (this.wait <= 0) this.items = this.draw();
  }

  /** 記一隻怪，剛好完成時回傳 true。 */
  count(kind: MonsterKind): boolean {
    const item = this.items.find((i) => i.kind === kind && i.done < i.need);
    if (!item) return false;
    item.done++;
    if (!this.complete) return false;
    this.wait = this.config.mission.pause;
    return true;
  }

  private draw(): MissionItem[] {
    const { need } = this.config.mission;
    const kinds = Object.keys(need) as MonsterKind[];
    const first = Math.floor(this.rng() * kinds.length);
    const second = (first + 1 + Math.floor(this.rng() * (kinds.length - 1))) % kinds.length;
    return [first, second].map((i) => ({ kind: kinds[i]!, need: need[kinds[i]!]!, done: 0 }));
  }
}
