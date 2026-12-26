import type { Game } from '../core/game';
import type { PlayerInput } from '../core/types';
import { digest } from './digest';
import { Lockstep } from './lockstep';
import type { Room, Round } from './room';

/** 每幾格比對一次兩台的檢查碼 */
const CHECK = 120;
/** 停住多久才告訴玩家在等對方（毫秒）；網路抖一下不用說 */
const NOTICE = 700;
/** 停住多久才可以選擇不等 */
const PATIENCE = 5000;

/** 兩台裝置一起玩的一局：各跑一份一樣的遊戲，缺對方的操作就停下來等 */
export class Match {
  lag = 0;
  private readonly net: Lockstep;
  /** 已經停住多久 */
  private stuck = 0;

  constructor(readonly room: Room, readonly round: Round) {
    this.net = new Lockstep(round.id, room.seat);
    room.playing = true;
  }

  /** 過了 delta 毫秒。sample 讀自己手上的操作 */
  run(delta: number, step: number, most: number, game: Game, sample: () => PlayerInput): void {
    const { net, room } = this;
    net.receive(room.other.net);
    this.lag = Math.min(this.lag + delta * net.rate, step * most);
    while (this.lag >= step) {
      net.feed(sample);
      const inputs = net.take();
      if (!inputs) {
        this.lag = step;
        this.stuck += delta;
        break;
      }
      this.stuck = 0;
      this.lag -= step;
      game.step(inputs);
      if (net.tick % CHECK === 0) net.check(digest(game));
    }
    room.tell({ net: net.packet() });
  }

  hold(on: boolean): void {
    this.stuck = 0;
    this.room.tell({ hold: on });
  }

  /** 這一局在這台結束了；最後的操作要一起送，另一台才走得到終點 */
  end(): void {
    this.room.tell({ net: this.net.packet(), done: this.round.id, hold: false });
    this.room.playing = false;
  }

  /** 該提早結算的原因：對方先結束了，或兩台對不上 */
  get cut(): string {
    if (this.net.broken) return '兩台的畫面對不上，先結算到這裡';
    return this.settled && this.stuck > NOTICE ? '對方先結算了' : '';
  }

  /** 對方那台已經結算了 */
  get settled(): boolean {
    return this.room.other.done === this.round.id;
  }

  /** 正在等對方時要顯示的話；可以不等了就多給一個按鈕 */
  get waiting(): { text: string; leave: boolean } | undefined {
    const { hold, gone } = this.room.other;
    const who = `${2 - this.room.seat}P`;
    if (this.stuck < NOTICE && !(hold && this.stuck > 0)) return undefined;
    return { text: gone ? `${who} 斷線了，等連線恢復…` : hold ? `${who} 暫停了，等一下就繼續` : `等 ${who} 的連線…`, leave: this.stuck > PATIENCE };
  }

  /** 按下到射出差幾秒 */
  get delay(): number {
    return this.net.delay / 60;
  }
}
