import type { PlayerInput } from '../core/types';
import { decode, encode, SIZE } from './code';

/** 送給對方的東西。每次都送完整的現況，漏掉幾次也沒關係 */
export interface Packet {
  /** 第幾局 */
  g: number;
  /** ops 從第幾格開始 */
  f: number;
  /** 對方還沒說收到的操作，全部接在一起 */
  ops: string;
  /** 對方的操作我收到第幾格了 */
  a: number;
  /** 我手上還有對方幾格的操作可用；最近一秒裡最少的時候 */
  m: number;
  /** 檢查碼：第幾格、整條街的摘要 */
  h?: [number, number];
}

const DELAY = { start: 8, min: 3, max: 24 };
/** 多久看一次餘裕（格） */
const WATCH = 60;
/** 調整延遲之後等幾格，看到效果再調 */
const RAISE = 40;
const LOWER = 300;
/** 對方送來的操作一次最多收幾格 */
const MOST = 500;

/**
 * 逐格同步：兩台各跑一份一樣的遊戲，這一格兩個人的操作都到齊了才前進。
 * 現在按下的，排到 delay 格之後才執行，留時間讓對方收到。
 */
export class Lockstep {
  /** 下一個要執行的格 */
  tick = 0;
  delay = DELAY.start;
  /** 兩台的檢查碼對不上 */
  broken = false;
  /** 自己還要留著的操作，第一個是第 from 格 */
  private ops: string[] = [];
  private from = 0;
  /** 對方說收到第幾格了 */
  private acked = 0;
  private readonly theirs = new Map<number, PlayerInput>();
  private got = 0;
  private last: PlayerInput | undefined;
  private recent: number[] = [];
  private changed = 0;
  /** 對方手上還有我幾格的操作 */
  private margin: number | undefined;
  private readonly marks = new Map<number, number>();
  private mark: [number, number] | undefined;
  private theirMark: [number, number] | undefined;

  constructor(readonly id: number, readonly seat: 0 | 1) {}

  /** 補齊到 delay 格之後的操作；sample 讀現在手上按著什麼 */
  feed(sample: () => PlayerInput): void {
    this.adjust();
    let fresh = true;
    while (this.from + this.ops.length <= this.tick + this.delay) {
      // 延遲剛拉長時多補的那幾格：按著的照舊，但投幣、放開、點擊不能重複算
      const now: PlayerInput = fresh ? sample() : { u: this.last!.u, v: this.last!.v, trigger: this.last!.trigger, coin: false };
      fresh = false;
      this.last = now;
      this.ops.push(encode(now));
    }
  }

  /** 兩個人這一格的操作；對方的還沒到就是 undefined */
  take(): readonly [PlayerInput, PlayerInput] | undefined {
    this.recent.push(this.got - this.tick);
    if (this.recent.length > WATCH) this.recent.shift();
    const theirs = this.theirs.get(this.tick);
    const mine = this.ops[this.tick - this.from];
    if (!theirs || mine === undefined) return undefined;
    this.theirs.delete(this.tick);
    this.tick++;
    this.trim();
    const own = decode(mine)!;
    return this.seat === 0 ? [own, theirs] : [theirs, own];
  }

  packet(): Packet {
    const from = Math.max(this.from, this.acked);
    return { g: this.id, f: from, ops: this.ops.slice(from - this.from).join(''), a: this.got, m: this.least, ...(this.mark && { h: this.mark }) };
  }

  /** 收到對方的現況。順序顛倒、重複、看不懂的都不會出事 */
  receive(data: unknown): void {
    const p = data as Partial<Packet> | null | undefined;
    if (!p || typeof p !== 'object' || p.g !== this.id || typeof p.ops !== 'string' || !Number.isSafeInteger(p.f) || !Number.isSafeInteger(p.a) || p.ops.length > MOST * SIZE) return;
    // 中間缺一段就先不收，對方會再送
    if (p.f! <= this.got) {
      for (let i = this.got - p.f!; (i + 1) * SIZE <= p.ops.length; i++) {
        const input = decode(p.ops.slice(i * SIZE, (i + 1) * SIZE));
        if (!input) break;
        this.theirs.set(this.got++, input);
      }
    }
    if (p.a! > this.acked && p.a! <= this.from + this.ops.length) {
      this.acked = p.a!;
      this.trim();
    }
    if (typeof p.m === 'number' && Number.isFinite(p.m)) this.margin = p.m;
    if (Array.isArray(p.h) && typeof p.h[0] === 'number' && typeof p.h[1] === 'number') this.theirMark = [p.h[0], p.h[1]];
    this.compare();
  }

  /** 記下這一格的檢查碼，和對方的比 */
  check(code: number): void {
    this.mark = [this.tick, code];
    this.marks.set(this.tick, code);
    for (const tick of this.marks.keys()) if (tick < this.tick - 1200) this.marks.delete(tick);
    this.compare();
  }

  /** 這一台該跑多快：跑在前面的那台放慢一點，兩台才會一起走 */
  get rate(): number {
    if (this.margin === undefined || this.recent.length === 0) return 1;
    return 1 - Math.min(0.06, Math.max(0, (this.margin - this.least) * 0.012));
  }

  /** 對方已經送來、還沒執行的格數 */
  get ready(): number {
    return this.got - this.tick;
  }

  private get least(): number {
    return this.recent.length ? Math.min(...this.recent) : this.got - this.tick;
  }

  /** 對方常常在等我就排遠一點，一直很寬裕就排近一點 */
  private adjust(): void {
    this.changed++;
    if (this.margin === undefined) return;
    if (this.margin < 1 && this.changed >= RAISE && this.delay < DELAY.max) this.delay += this.margin < 0 ? 2 : 1;
    else if (this.margin > 4 && this.changed >= LOWER && this.delay > DELAY.min) this.delay--;
    else return;
    this.delay = Math.min(DELAY.max, this.delay);
    this.changed = 0;
  }

  private compare(): void {
    if (!this.theirMark) return;
    const mine = this.marks.get(this.theirMark[0]);
    if (mine !== undefined && mine !== this.theirMark[1]) this.broken = true;
  }

  /** 執行過、對方也收到了的，就不用再留 */
  private trim(): void {
    const done = Math.min(this.tick, this.acked) - this.from;
    if (done <= 0) return;
    this.ops.splice(0, done);
    this.from += done;
  }
}
