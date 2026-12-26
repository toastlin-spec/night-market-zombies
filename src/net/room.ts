import type { Line, Peer } from './line';

/** 房主開的一局 */
export interface Round { id: number; place: string; seed: number }
export interface Listing { code: string; host: string; /** 版本相同才能一起玩 */ same: boolean }

/** alone：還沒進房間；waiting：開了房間等人；asking：按了加入，等房主答應；together：兩台都到了 */
export type Stage = 'alone' | 'waiting' | 'asking' | 'together';

/** 對方多久沒消息算斷線（毫秒）；短暫重新連線不算 */
const GRACE = 4000;
const ASK = 8000;

/** 每一台的現況。欄位都是別台填的，讀的時候要檢查 */
interface Card { v: string; room: string; seat: 0 | 1; with: string }
function read(peer: Peer | undefined): Card | undefined {
  const { v, room, seat, with: who } = peer?.data ?? {};
  if (typeof v !== 'string' || typeof room !== 'string' || !/^\d{4}$/.test(room) || (seat !== 0 && seat !== 1)) return undefined;
  return { v, room, seat, with: typeof who === 'string' ? who : '' };
}

/** 開房間、加入、等人、斷線。只看每台的現況，不靠一次性的訊息，漏掉也會自己補上。 */
export class Room {
  stage: Stage = 'alone';
  code = '';
  /** 房主是 0（1P），加入的是 1（2P） */
  seat: 0 | 1 = 0;
  /** 正在玩一局；這時斷線要等，不會直接離開 */
  playing = false;
  /** 給選單看的一句話：為什麼回到還沒進房間 */
  why = '';
  private partner = '';
  private missing = 0;
  private asked = 0;
  private seen = 0;

  constructor(private readonly line: Line, private readonly version: string, private readonly now: () => number = () => performance.now()) {
    line.send({ v: version });
  }

  /** 別人開好、還在等人的房間 */
  get rooms(): Listing[] {
    const out: Listing[] = [];
    for (const peer of this.others()) {
      const card = read(peer);
      if (card?.seat === 0 && !card.with) out.push({ code: card.room, host: peer.id, same: card.v === this.version });
    }
    return out.sort((a, b) => a.code.localeCompare(b.code));
  }

  /** 對方現在的狀況；gone 是沒消息 */
  get other(): { gone: boolean; hold: boolean; done: number; net: unknown } {
    const data = this.find(this.partner)?.data;
    return { gone: !data || this.missing > 0, hold: data?.hold === true, done: typeof data?.done === 'number' ? data.done : 0, net: data?.net };
  }

  get dead(): boolean {
    return this.line.dead;
  }

  open(): void {
    const taken = new Set(this.others().map((p) => read(p)?.room));
    do this.code = String(1000 + Math.floor(Math.random() * 9000)); while (taken.has(this.code));
    this.enter(0, '', 'waiting');
  }

  join(code: string): void {
    const found = this.rooms.find((r) => r.code === code && r.same);
    if (!found) return;
    this.code = code;
    this.asked = this.now();
    this.enter(1, found.host, 'asking');
  }

  leave(why = ''): void {
    this.why = why;
    this.stage = 'alone';
    this.partner = '';
    this.playing = false;
    this.line.send({ room: null, seat: null, with: null, game: null, hold: null, done: null, net: null });
  }

  /** 房主開一局 */
  start(place: string, seed: number): Round {
    const round = { id: 1 + Math.floor(Math.random() * 2 ** 30), place, seed };
    this.seen = round.id;
    this.line.send({ game: round, hold: null, net: null });
    return round;
  }

  /** 房主開了新的一局，而且還沒處理過；取用後就不再回傳 */
  invited(): Round | undefined {
    if (this.stage !== 'together' || this.seat !== 1) return undefined;
    const g = this.find(this.partner)?.data.game as Partial<Round> | null | undefined;
    if (!g || !Number.isSafeInteger(g.id) || typeof g.place !== 'string' || !Number.isSafeInteger(g.seed) || g.id === this.seen) return undefined;
    this.seen = g.id!;
    this.line.send({ hold: null, net: null });
    return { id: g.id!, place: g.place, seed: g.seed! };
  }

  /** 這一局的同步資料、有沒有暫停、哪一局已經結束 */
  tell(patch: { net?: unknown; hold?: boolean; done?: number }): void {
    this.line.send(patch);
  }

  /** 每一格畫面呼叫：看看有沒有人加入、對方還在不在 */
  tick(): void {
    if (this.stage === 'alone') return;
    const me = this.line.peers().find((p) => p.mine)?.id;
    if (!me) return;
    if (this.stage === 'waiting') {
      const guest = this.others().find((p) => { const c = read(p); return c?.seat === 1 && c.room === this.code && c.with === me && c.v === this.version; });
      if (!guest) return;
      this.partner = guest.id;
      this.missing = 0;
      this.stage = 'together';
      this.line.send({ with: guest.id, game: null, done: null });
      return;
    }
    const peer = this.find(this.partner);
    const card = read(peer);
    if (this.stage === 'asking') {
      if (card?.room === this.code && card.with === me) {
        this.stage = 'together';
        this.missing = 0;
        // 房主之前開過的局不算
        const old = (peer!.data.game as Partial<Round> | null)?.id;
        if (typeof old === 'number' && this.now() - this.asked < 100) this.seen = old;
      } else if (card?.with) this.leave('那個房間滿了');
      else if (this.now() - this.asked > ASK) this.leave('沒有加入成功，再按一次看看');
      return;
    }
    // 對方自己離開，或換到別的房間
    if (peer && (card?.room !== this.code || (card.with && card.with !== me))) return this.lost();
    if (peer) this.missing = 0;
    else if (!this.missing) this.missing = this.now();
    else if (!this.playing && this.now() - this.missing > GRACE) this.lost();
  }

  /** 對方走了：玩到一半就先算斷線，等這一局結算；房主回去等下一個人 */
  private lost(): void {
    if (this.playing) {
      this.missing ||= this.now();
      return;
    }
    if (this.seat === 1) return this.leave('房間關掉了');
    this.why = '2P 離開了';
    this.enter(0, '', 'waiting');
  }

  private enter(seat: 0 | 1, partner: string, stage: Stage): void {
    this.seat = seat;
    this.partner = partner;
    this.missing = 0;
    this.stage = stage;
    if (stage !== 'waiting' || !this.why.startsWith('2P')) this.why = '';
    this.line.send({ room: this.code, seat, with: partner || null, game: null, hold: null, done: null, net: null });
  }

  private others(): Peer[] {
    return this.line.peers().filter((p) => !p.mine);
  }

  private find(id: string): Peer | undefined {
    return id ? this.others().find((p) => p.id === id) : undefined;
  }
}
