import { describe, expect, it } from 'vitest';
import { SCENES, type SceneId } from '../src/config';
import { duoOf } from '../src/config/duo';
import { Bot } from '../src/core/bot';
import { cos, hypot, sin } from '../src/core/calc';
import { Game } from '../src/core/game';
import { createRng } from '../src/core/rng';
import type { PlayerInput } from '../src/core/types';
import { decode, encode } from '../src/net/code';
import { digest } from '../src/net/digest';
import { Lockstep } from '../src/net/lockstep';

const idle = (): PlayerInput => ({ u: 0, v: 0, trigger: false, coin: false });

describe('固定的數學', () => {
  it('和內建的函式幾乎一樣', () => {
    for (let x = -40; x < 200; x += 0.137) {
      expect(Math.abs(sin(x) - Math.sin(x))).toBeLessThan(1e-13);
      expect(Math.abs(cos(x) - Math.cos(x))).toBeLessThan(1e-13);
    }
    expect(hypot(3, 4)).toBe(5);
    expect(hypot(2, 3, 6)).toBe(7);
  });
});

describe('操作打包', () => {
  it('還原後和原本一樣，再打包一次也不變', () => {
    const input: PlayerInput = { u: -512.25, v: 318.5, trigger: true, coin: true, released: true, taps: 3, pick: 2 };
    expect(decode(encode(input))).toEqual(input);
    expect(decode(encode({ ...idle(), pick: 0 }))).toMatchObject({ pick: 0 });
    expect(decode(encode(idle()))).not.toHaveProperty('pick');
    const rough = decode(encode({ ...idle(), u: 1.2345, v: -7.77 }))!;
    expect(encode(rough)).toBe(encode({ ...idle(), u: 1.2345, v: -7.77 }));
  });

  it('奇怪的數字和看不懂的字不會出事', () => {
    expect(decode(encode({ ...idle(), u: NaN, v: Infinity, taps: 99 }))).toMatchObject({ u: 0, v: 0, taps: 15 });
    expect(decode(encode({ ...idle(), u: 1e9 }))!.u).toBeLessThan(40000);
    expect(decode('短')).toBeUndefined();
    expect(decode('!!!!!!!!')).toBeUndefined();
  });
});

interface Net { delay: number; jitter: number; loss: number; seconds?: number; place?: SceneId; slow?: number; begin?: number }
/** 兩台裝置透過會延遲、會掉包、順序會亂的網路玩一局 */
function play({ delay, jitter, loss, seconds = 40, place = 'street', slow = 1, begin = 0 }: Net) {
  const rng = createRng(77);
  const sides = ([0, 1] as const).map((seat) => ({
    seat, net: new Lockstep(5, seat), game: new Game({ seed: 9, config: duoOf(SCENES[place]), allies: 1, playerCount: 2 }), bot: new Bot(seat + 3, 0.7), lag: 0, stalled: 0, frames: 0, codes: new Map<number, number>(), late: 0,
  }));
  const wire: { to: number; at: number; data: unknown }[] = [];
  let worst = 0;
  for (let now = 0; now < seconds * 1000; now += 1000 / 60) {
    for (const box of wire.filter((w) => w.at <= now)) sides[box.to]!.net.receive(JSON.parse(JSON.stringify(box.data)));
    for (let i = wire.length - 1; i >= 0; i--) if (wire[i]!.at <= now) wire.splice(i, 1);
    for (const s of sides) {
      if (s.seat === 1 && now < begin) continue;
      s.lag = Math.min(s.lag + (s.seat ? slow : 1) * s.net.rate, 6);
      s.frames++;
      while (s.lag >= 1) {
        s.net.feed(() => s.bot.input(s.game, s.game.players[s.seat]!));
        const inputs = s.net.take();
        if (!inputs) { s.lag = 1; s.stalled++; if (now > 5000) s.late++; break; }
        s.lag--;
        s.game.step(inputs);
        s.game.drainEvents();
        if (s.net.tick % 60 === 0) { const code = digest(s.game); s.codes.set(s.net.tick, code); s.net.check(code); }
      }
      // 每秒最多送三十次
      if (s.frames % 2 === 0) {
        const data = s.net.packet();
        worst = Math.max(worst, JSON.stringify(data).length);
        if (rng() >= loss) wire.push({ to: 1 - s.seat, at: now + delay + rng() * jitter, data });
      }
    }
  }
  return { sides, worst };
}

describe('兩台同步', () => {
  it.each([
    ['同一個家裡', { delay: 15, jitter: 10, loss: 0 }],
    ['一般網路', { delay: 60, jitter: 40, loss: 0.05 }],
    ['很慢又常掉', { delay: 150, jitter: 150, loss: 0.3 }],
  ] as [string, Net][])('%s：每一刻都一樣，玩得下去', (_, net) => {
    const { sides: [a, b], worst } = play(net);
    const both = [...a!.codes].filter(([tick]) => b!.codes.has(tick));
    expect(both.length).toBeGreaterThan(20);
    for (const [tick, code] of both) expect(b!.codes.get(tick), `第 ${tick} 格`).toBe(code);
    expect(a!.net.broken || b!.net.broken).toBe(false);
    expect(Math.abs(a!.net.tick - b!.net.tick)).toBeLessThan(40);
    expect(worst).toBeLessThan(1500);
  });

  it('一般網路：開始五秒後幾乎不用等，延遲不到 0.25 秒', () => {
    const { sides } = play({ delay: 60, jitter: 40, loss: 0.05 });
    for (const s of sides) {
      expect(s.late / s.frames).toBeLessThan(0.02);
      expect(s.net.delay).toBeLessThan(15);
      expect(s.net.tick).toBeGreaterThan(40 * 60 * 0.95);
    }
  });

  it('家裡的網路：延遲會自己縮短', () => {
    const { sides } = play({ delay: 15, jitter: 10, loss: 0, seconds: 60 });
    for (const s of sides) expect(s.net.delay).toBeLessThan(8);
  });

  it('四個場景都一樣', () => {
    for (const place of Object.keys(SCENES) as SceneId[]) {
      const { sides: [a, b] } = play({ delay: 40, jitter: 30, loss: 0.1, place, seconds: 30 });
      for (const [tick, code] of a!.codes) if (b!.codes.has(tick)) expect(b!.codes.get(tick)).toBe(code);
      expect(a!.codes.size).toBeGreaterThan(20);
    }
  });

  it('一台比較慢、晚一點才開始，另一台會配合', () => {
    const { sides: [a, b] } = play({ delay: 40, jitter: 20, loss: 0, slow: 0.8, begin: 1500 });
    expect(Math.abs(a!.net.tick - b!.net.tick)).toBeLessThan(30);
    expect(b!.net.tick).toBeGreaterThan(38 * 60 * 0.75);
    expect(a!.net.broken).toBe(false);
  });

  it('對方沒消息就停住，不會自己亂跑', () => {
    const net = new Lockstep(1, 0);
    net.feed(idle);
    expect(net.take()).toBeUndefined();
    expect(net.tick).toBe(0);
    expect(net.packet().ops.length).toBe(9 * 8);
  });

  it('延遲拉長時，投幣不會重複算', () => {
    const [a, b] = [new Lockstep(1, 0), new Lockstep(1, 1)];
    a.delay = 3;
    a.feed(() => ({ ...idle(), coin: true }));
    a.delay = 9;
    a.feed(() => ({ ...idle(), coin: true, taps: 2 }));
    b.feed(idle);
    a.receive(b.packet());
    b.receive(a.packet());
    let [coins, taps] = [0, 0];
    for (let i = 0; i < 9; i++) { const got = b.take(); if (got?.[0].coin) coins++; taps += got?.[0].taps ?? 0; }
    expect(coins).toBe(2);
    expect(taps).toBe(2);
  });

  it('亂送的資料不會當掉，也不會被當成操作', () => {
    const net = new Lockstep(1, 0);
    for (const bad of [null, undefined, 7, 'x', [], {}, { g: 1 }, { g: 2, f: 0, ops: 'AAAAAAAA', a: 0 }, { g: 1, f: 0, ops: 'AAA', a: 0 }, { g: 1, f: 5, ops: 'AAAAAAAA', a: 0 }, { g: 1, f: -3, ops: 'AAAAAAAA', a: 999 }, { g: 1, f: 0, ops: '????????', a: 0, m: 'x', h: 3 }, { g: 1, f: 0, ops: 'A'.repeat(99999), a: 0 }]) net.receive(bad);
    expect(net.ready).toBe(0);
    net.receive({ g: 1, f: 0, ops: 'AAAAAAAA', a: 0, m: 0 });
    expect(net.ready).toBe(1);
  });

  it('兩台不一樣時會發現', () => {
    const [a, b] = [new Lockstep(1, 0), new Lockstep(1, 1)];
    a.check(111);
    b.check(222);
    a.receive(b.packet());
    expect(a.broken).toBe(true);
  });
});
