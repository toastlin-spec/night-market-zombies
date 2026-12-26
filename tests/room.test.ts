import { describe, expect, it } from 'vitest';
import type { Line } from '../src/net/line';
import { Room } from '../src/net/room';

/** 假的連線：幾台裝置共用一份現況 */
function world() {
  const all = new Map<string, Record<string, unknown>>();
  let clock = 0;
  const add = (id: string, version = '1'): Room => {
    all.set(id, {});
    const line: Line = {
      dead: false,
      peers: () => [...all].map(([key, data]) => ({ id: key, mine: key === id, data })),
      send: (patch) => { const data = { ...all.get(id), ...patch }; for (const [k, v] of Object.entries(data)) if (v === null) delete data[k]; if (all.has(id)) all.set(id, data); },
    };
    return new Room(line, version, () => clock);
  };
  return { all, add, pass: (ms: number) => { clock += ms; } };
}
const tick = (...rooms: Room[]) => { for (let i = 0; i < 3; i++) for (const r of rooms) r.tick(); };

describe('房間', () => {
  it('開房間、另一台看到、按下去就加入', () => {
    const { add } = world();
    const [a, b] = [add('a'), add('b')];
    expect(b.rooms).toEqual([]);
    a.open();
    expect(a.stage).toBe('waiting');
    expect(a.code).toMatch(/^\d{4}$/);
    expect(b.rooms).toEqual([{ code: a.code, host: 'a', same: true }]);
    b.join(a.code);
    tick(a, b);
    expect([a.stage, b.stage]).toEqual(['together', 'together']);
    expect([a.seat, b.seat]).toEqual([0, 1]);
    // 滿了就不再列出來
    expect(b.rooms).toEqual([]);
  });

  it('房主選場景，另一台只會收到一次；同一局不會重來', () => {
    const { add } = world();
    const [a, b] = [add('a'), add('b')];
    a.open(); b.join(a.code); tick(a, b);
    expect(b.invited()).toBeUndefined();
    const round = a.start('hill', 123);
    expect(b.invited()).toEqual(round);
    expect(b.invited()).toBeUndefined();
    expect(a.invited()).toBeUndefined();
    const next = a.start('street', 5);
    expect(b.invited()).toEqual(next);
  });

  it('第三台進不來', () => {
    const { add } = world();
    const [a, b, c] = [add('a'), add('b'), add('c')];
    a.open();
    b.join(a.code);
    c.join(a.code);
    tick(a, b, c);
    const stages = [b.stage, c.stage].sort();
    expect(stages).toEqual(['alone', 'together']);
    expect(c.why || b.why).toBe('那個房間滿了');
  });

  it('加入的人離開，房主回去等下一個；房主離開，加入的人回到選單', () => {
    const { add } = world();
    const [a, b] = [add('a'), add('b')];
    a.open(); b.join(a.code); tick(a, b);
    b.leave();
    tick(a);
    expect([a.stage, a.why]).toEqual(['waiting', '2P 離開了']);
    b.join(a.code); tick(a, b);
    expect(a.stage).toBe('together');
    a.leave();
    tick(b);
    expect([b.stage, b.why]).toEqual(['alone', '房間關掉了']);
  });

  it('短暫斷線不會散，太久才會；玩到一半不會自己離開', () => {
    const { all, add, pass } = world();
    const [a, b] = [add('a'), add('b')];
    a.open(); b.join(a.code); tick(a, b);
    const saved = all.get('b')!;
    all.delete('b');
    tick(a);
    expect(a.other.gone).toBe(true);
    pass(2000);
    all.set('b', saved);
    tick(a);
    expect([a.stage, a.other.gone]).toEqual(['together', false]);
    a.playing = true;
    all.delete('b');
    tick(a); pass(60000); tick(a);
    expect([a.stage, a.other.gone]).toEqual(['together', true]);
    a.playing = false;
    tick(a);
    expect(a.stage).toBe('waiting');
  });

  it('版本不同看得到但不能加入', () => {
    const { add } = world();
    const [a, b] = [add('a', '1'), add('b', '2')];
    a.open();
    expect(b.rooms[0]!.same).toBe(false);
    b.join(a.code);
    expect(b.stage).toBe('alone');
  });

  it('沒人答應就放棄；別人亂填的資料不會出事', () => {
    const { all, add, pass } = world();
    const b = add('b');
    all.set('x', { v: '1', room: '<b>', seat: 0 });
    all.set('y', { v: '1', room: '1234', seat: 0 });
    all.set('z', { v: 3, room: 7, seat: 'q', with: {}, game: 'x', net: [] });
    expect(b.rooms.map((r) => r.code)).toEqual(['1234']);
    b.join('1234');
    tick(b);
    expect(b.stage).toBe('asking');
    pass(9000);
    tick(b);
    expect(b.stage).toBe('alone');
    b.join('1234');
    all.set('y', { v: '1', room: '1234', seat: 0, with: 'b', game: { id: 'no', place: 3, seed: 1.5 } });
    tick(b);
    expect(b.stage).toBe('together');
    expect(b.invited()).toBeUndefined();
  });
});
