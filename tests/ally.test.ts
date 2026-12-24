import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { Game } from '../src/core/game';
import { inCircle } from '../src/core/geometry';
import type { GameEvent } from '../src/core/types';
import { at, fire, idle, of, p, quiet, run } from './helpers';

const mates = (g: Game) => {
  expect(g.players).toHaveLength(4);
  return g.players.slice(1);
};
const team = (seed: number, config = quiet()) => new Game({ seed, config, allies: 3 });
/** 只有真人才有的來源 */
const own = (ev: GameEvent[], type: 'kill' | 'open' | 'shot') => of(ev, type).filter((e) => e.player > 0);

describe('隊友', () => {
  it('三個隊友會打倒怪，彩票算在自己的座位', () => {
    const g = new Game({ seed: 1, allies: 3 });
    const ev = run(g, 60, idle);
    for (const mate of mates(g)) {
      const won = of(ev, 'kill').filter((e) => e.player === mate.index).reduce((n, e) => n + e.tickets, 0);
      expect(mate.ledger.tickets).toBe(won);
      expect(won).toBeGreaterThan(3);
    }
    expect(p(g).ledger.tickets).toBe(0);
  });

  it('大約每 0.7 秒開一槍，子彈不會用完', () => {
    const g = new Game({ seed: 2, allies: 3 });
    const ev = run(g, 70, idle);
    for (const mate of mates(g)) {
      const shots = of(ev, 'shot').filter((e) => e.player === mate.index).length;
      expect(shots).toBeGreaterThan(80);
      expect(shots).toBeLessThan(105);
    }
    expect(of(ev, 'empty')).toHaveLength(0);
  });

  it('從不打中箱子和空投，打偏也不會', () => {
    for (const seed of [1, 2, 3, 4]) {
      const g = new Game({ seed, allies: 3 });
      let hits = 0;
      for (let i = 0; i < 60 * 60; i++) {
        if (i % 120 === 0) g.spawn('crate');
        if (i % 600 === 0) g.spawn('airdrop');
        const kinds = new Map(g.targets.map((t) => [t.id, t.kind]));
        g.step([idle]);
        for (const e of of(g.drainEvents(), 'shot')) {
          for (const b of e.bullets) {
            if (b.hit === undefined) continue;
            hits++;
            expect(['crate', 'airdrop']).not.toContain(kinds.get(b.hit));
          }
        }
      }
      expect(hits).toBeGreaterThan(40);
    }
  });

  it('不碰你正在瞄準的怪', () => {
    const g = team(1);
    const mine = g.spawn('fat', { x: 0, dist: 2 });
    run(g, 6, () => at(mine, { trigger: false }));
    expect(mine.hp).toBe(CONFIG.monsters.fat.hp);
    run(g, 6, idle);
    expect(mine.hp).toBeLessThan(CONFIG.monsters.fat.hp);
  });

  it('你打中過的怪，1.5 秒內不碰', () => {
    const g = team(1);
    const mine = g.spawn('fat', { x: 0, dist: 2 });
    g.step([at(mine)]);
    const left = mine.hp;
    run(g, 1.4, idle);
    expect(mine.hp).toBe(left);
    run(g, 5, idle);
    expect(mine.hp).toBeLessThan(left);
  });

  it('瞄準導彈時不搶圈內的怪', () => {
    const g = team(3);
    const crowd = [-60, 0, 60].map((x) => g.spawn('fat', { x, dist: 2.4 }));
    p(g).launcher.charge = CONFIG.rocket.need;
    g.step([idle]);
    const aim = at(crowd[1]!);
    expect(inCircle(g.targets, aim.u, aim.v, CONFIG.rocket.radius)).toHaveLength(3);
    run(g, 4, () => at(crowd[1]!));
    expect(p(g).launcher.aiming).toBe(true);
    expect(crowd.map((t) => t.hp)).toEqual([16, 16, 16]);
  });

  it('不幫你充導彈、不算你的任務，也不打魔王', () => {
    const g = new Game({ seed: 1, allies: 3 });
    run(g, 40, idle);
    expect(p(g).launcher.charge).toBe(0);
    expect(p(g).mission.items.map((i) => i.done)).toEqual([0, 0]);
    expect(mates(g).every((m) => m.launcher.charge === 0 && !('mission' in m.ledger.bySource('tickets')))).toBe(true);
    expect(g.boss.clock).toBe(0);
    g.boss.clock = CONFIG.boss.every;
    const ev = run(g, 8, idle);
    expect(of(ev, 'boss').map((e) => e.stage)).toEqual(['enter', 'tap', 'gone']);
    expect(of(ev, 'bossHit')).toHaveLength(0);
  });

  it('隊友開槍不會帶來補給', () => {
    const g = new Game({ seed: 1, allies: 3 });
    const ev = run(g, 90, idle);
    expect(own(ev, 'shot').length).toBeGreaterThan(200);
    expect(of(ev, 'spawn').filter((e) => e.kind === 'crate' || e.kind === 'airdrop')).toHaveLength(0);
  });

  it('你的子彈和代幣用完就結束，不管隊友', () => {
    const g = team(1, quiet({ coins: 1, shotsPerCoin: 3 }));
    const ev = run(g, 3, fire);
    expect(of(ev, 'over')).toHaveLength(1);
  });

  it('沒有要求隊友時，只有一個座位', () => {
    expect(new Game({ seed: 1 }).players).toHaveLength(1);
  });
});
