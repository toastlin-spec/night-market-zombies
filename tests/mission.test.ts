import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { Game } from '../src/core/game';
import { at, idle, of, p, quiet, run } from './helpers';

describe('收集任務', () => {
  it('每題是兩種不同的怪，數量照設定', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      const { items } = p(new Game({ seed, config: quiet() })).mission;
      expect(items).toHaveLength(2);
      expect(items[0]!.kind).not.toBe(items[1]!.kind);
      for (const it of items) {
        expect(it).toMatchObject({ need: CONFIG.mission.need[it.kind], done: 0 });
        seen.add(it.kind);
      }
    }
    expect([...seen].sort()).toEqual(['fat', 'gas', 'office', 'rider']);
  });

  it('打滿兩種得 10 張，2 秒後換下一題；多打的不會超過', () => {
    const g = new Game({ seed: 1, config: quiet() });
    p(g).mission.items = [{ kind: 'rider', need: 1, done: 0 }, { kind: 'office', need: 1, done: 0 }];
    const kill = (kind: 'rider' | 'office') => {
      const t = g.spawn(kind, { x: 0, dist: 2 });
      return run(g, 0.5, () => (g.targets.includes(t) ? at(t) : idle));
    };
    kill('rider');
    kill('rider');
    expect(p(g).mission.items[0]!.done).toBe(1);
    const ev = kill('office');
    expect(of(ev, 'mission')).toEqual([{ type: 'mission', player: 0, tickets: 10 }]);
    expect(p(g).ledger.bySource('tickets')).toMatchObject({ mission: 10 });
    const old = p(g).mission.items;
    run(g, 1.3, idle);
    expect(p(g).mission.items).toBe(old);
    run(g, 0.8, idle);
    expect(p(g).mission.items).not.toBe(old);
    expect(p(g).mission.items.every((i) => i.done === 0)).toBe(true);
  });

  it('爆炸打倒的也算', () => {
    const g = new Game({ seed: 1, config: quiet() });
    p(g).mission.items = [{ kind: 'gas', need: 3, done: 0 }, { kind: 'office', need: 12, done: 0 }];
    const a = g.spawn('gas', { x: 0, dist: 1.6 });
    a.hp = 1;
    g.spawn('office', { x: 200, dist: 1.6 });
    run(g, 1, () => (g.targets.includes(a) ? at(a) : idle));
    expect(p(g).mission.items.map((i) => i.done)).toEqual([1, 1]);
  });
});
