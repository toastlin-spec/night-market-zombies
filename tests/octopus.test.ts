import { describe, expect, it } from 'vitest';
import { SCENES, type GameConfig } from '../src/config';
import { Octopus } from '../src/core/boss';
import { Game } from '../src/core/game';
import type { PlayerInput } from '../src/core/types';
import { fire, idle, of, p, quiet, run } from './helpers';

const HARBOR = SCENES.harbor;
const O = HARBOR.octopus;
const calm = (over: Partial<GameConfig> = {}): GameConfig => ({ ...quiet(), mission: HARBOR.mission, boss: HARBOR.boss, spawn: { ...HARBOR.spawn, cap: 0 }, ...over });
/** 章魚燒魔王已經開打的一局 */
const fight = (over: Partial<GameConfig> = {}, seed = 1) => {
  const g = new Game({ seed, config: calm(over), allies: 3 });
  g.boss.clock = HARBOR.boss.every;
  run(g, HARBOR.boss.enterSeconds + 3 / 60, idle);
  expect(g.boss.stage).toBe('tap');
  return { g, boss: g.boss as Octopus };
};
const lit = (boss: Octopus) => boss.arms.flatMap((a, i) => (a.left > 0 ? [i] : []));
const aimed = (boss: Octopus) => (): PlayerInput => {
  const a = boss.arms.find((x) => x.left > 0);
  return a ? { ...fire, u: a.u, v: a.v } : idle;
};

describe('章魚燒魔王', () => {
  it('只在漁港出現，夜市大街還是珍奶魔王', () => {
    expect(new Game({ seed: 1, config: HARBOR }).boss).toBeInstanceOf(Octopus);
    expect(new Game({ seed: 1 }).boss).not.toBeInstanceOf(Octopus);
  });

  it('同時亮 3 顆，亮 1.6 秒就換到別的位置', () => {
    const { g, boss } = fight();
    const first = lit(boss);
    expect(first).toHaveLength(3);
    run(g, O.up - 0.2, idle);
    expect(lit(boss)).toEqual(first);
    run(g, 0.3, idle);
    expect(lit(boss)).toHaveLength(3);
    expect(lit(boss)).not.toEqual(first);
  });

  it('射中亮的得 2 張，換別顆亮；不耗子彈，街道停住', () => {
    const { g, boss } = fight();
    const t = g.spawn('office', { x: 0 });
    const { ammo } = p(g).ledger;
    const { dist } = t;
    const i = lit(boss)[0]!;
    g.step([{ ...fire, u: boss.arms[i]!.u, v: boss.arms[i]!.v }]);
    expect(of(g.drainEvents(), 'bossHit')).toEqual([{ type: 'bossHit', player: 0, hits: 1, tickets: 2, arm: i }]);
    expect(p(g).ledger.bySource('tickets')).toEqual({ boss: 2 });
    expect(lit(boss)).toHaveLength(3);
    expect(lit(boss)).not.toContain(i);
    expect([p(g).ledger.ammo, t.dist]).toEqual([ammo, dist]);
  });

  it('射暗的、射偏、連點都不算', () => {
    const { g, boss } = fight();
    const dark = boss.arms.findIndex((a) => a.left <= 0);
    g.step([{ ...fire, u: boss.arms[dark]!.u, v: boss.arms[dark]!.v }]);
    run(g, 0.3, idle);
    g.step([{ ...fire, u: 0, v: 160 }]);
    run(g, 0.3, idle);
    g.step([{ ...idle, taps: 20 }]);
    expect(boss.hits).toBe(0);
    expect(p(g).ledger.tickets).toBe(0);
  });

  it('按住連發每秒 4 發；一直按著同一點沒辦法擊破', () => {
    const { g, boss } = fight();
    const { u, v } = boss.arms[lit(boss)[0]!]!;
    const ev = run(g, 2, { ...fire, u, v });
    expect(of(ev, 'shot').filter((e) => e.player === 0)).toHaveLength(8);
    let total = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const f = fight({}, seed);
      const a = f.boss.arms[lit(f.boss)[0]!]!;
      run(f.g, O.seconds + 0.1, { ...fire, u: a.u, v: a.v });
      expect(f.boss.hits).toBeLessThan(O.need);
      total += f.boss.hits;
    }
    expect(total / 100).toBeLessThan(O.need / 2);
  });

  it('射中 10 顆擊破，共 25 張，點亮一盞燈', () => {
    const { g, boss } = fight();
    const ev = run(g, 4, () => (boss.active ? aimed(boss)() : idle));
    expect(of(ev, 'boss').map((e) => e.stage)).toEqual(['broken']);
    expect(boss.hits).toBe(10);
    expect(p(g).ledger.bySource('tickets')).toEqual({ boss: 25 });
    expect(of(ev, 'lamp')).toEqual([{ type: 'lamp', player: 0, lamps: 1 }]);
    expect(g.boss.active).toBe(false);
  });

  it('8 秒打不完就離場，不點燈；停 0.5 秒才會再開槍', () => {
    const { g } = fight();
    const ev = run(g, O.seconds + 0.05, idle);
    expect(of(ev, 'boss').map((e) => e.stage)).toEqual(['gone']);
    expect(of(ev, 'lamp')).toHaveLength(0);
    const { ammo } = p(g).ledger;
    run(g, 0.4, fire);
    expect(p(g).ledger.ammo).toBe(ammo);
    run(g, 0.3, fire);
    expect(p(g).ledger.ammo).toBeLessThan(ammo);
  });

  it('登場時開槍不算；下一次重新開始', () => {
    const g = new Game({ seed: 1, config: calm() });
    const boss = g.boss as Octopus;
    boss.clock = HARBOR.boss.every;
    const ev = run(g, HARBOR.boss.enterSeconds, () => (boss.active ? { ...fire, u: O.spots[0]!.u, v: O.spots[0]!.v } : idle));
    expect(of(ev, 'bossHit')).toHaveLength(0);
    run(g, 1, aimed(boss));
    expect(boss.hits).toBeGreaterThan(0);
    run(g, O.seconds, idle);
    boss.clock = HARBOR.boss.every;
    run(g, HARBOR.boss.enterSeconds + 0.1, idle);
    expect(boss.hits).toBe(0);
    expect(lit(boss)).toHaveLength(3);
  });

  it('最後一發子彈時遇到魔王，先打完才結算', () => {
    const { g } = fight({ overDelay: 0.1 });
    p(g).ledger.spend('ammo', 'test', p(g).ledger.ammo);
    p(g).ledger.spend('coins', 'test', p(g).ledger.coins);
    run(g, 5, idle);
    expect(g.phase).toBe('playing');
    run(g, 4, idle);
    expect(g.phase).toBe('over');
  });

  it('所有位置在直式手機的畫面內，而且彼此不重疊', () => {
    for (const { u } of O.spots) expect(Math.abs(u) + O.r).toBeLessThan(320);
    O.spots.forEach((a, i) => O.spots.slice(i + 1).forEach((b) => expect(Math.hypot(a.u - b.u, a.v - b.v)).toBeGreaterThan(2 * (O.r + HARBOR.aimRadius))));
  });
});
