import type { TrainSpec } from '../config';
import type { TrainStage } from './types';

const NEXT: Record<TrainStage, TrainStage> = { away: 'arrive', arrive: 'open', open: 'leave', leave: 'away' };

/** 列車：進站 → 開門放人 → 關門開走 → 過一陣子再來。 */
export class Train {
  stage: TrainStage = 'away';
  /** 目前階段剩餘秒數 */
  left: number;

  constructor(readonly spec: TrainSpec, prefill: number) {
    this.left = prefill + spec.first;
  }

  /** 前進一格，階段改變時回傳新階段。 */
  tick(dt: number): TrainStage | undefined {
    this.left -= dt;
    if (this.left > 1e-9) return undefined;
    this.stage = NEXT[this.stage];
    this.left = this.spec[this.stage];
    return this.stage;
  }
}
