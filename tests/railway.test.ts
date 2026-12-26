import { describe, expect, it } from 'vitest';
import { SCENES, type MonsterKind } from '../src/config';
import { RAIL } from '../src/config/railway';
import { Tree } from '../src/core/boss';
import { Game } from '../src/core/game';
import { createRng } from '../src/core/rng';
import { calm, idle, of, p, plain, run } from './helpers';

const LINE = SCENES.railway;
const make = (over = {}) => new Game({ seed: 1, config: calm('railway', { ...plain, ...over }) });

describe('小火車', () => {
  const train = { ...LINE.train!, first: 0.1 };

  it('時間到開過棧橋，每節平台車站一隻，前後間隔一樣，跟著車開到另一邊', () => {
    const g = make({ train });
    const ev = run(g, 0.1 + train.arrive + 5, idle);
    const riders = of(ev, 'spawn');
    expect(riders).toHaveLength(train.crowd);
    const xs = g.targets.map((t) => t.x);
    for (let i = 1; i < xs.length; i++) expect(xs[i - 1]! - xs[i]!).toBeCloseTo(RAIL.car, -1);
    expect(g.targets.every((t) => t.y === RAIL.bridge.y + RAIL.deck && t.dist === RAIL.bridge.dist)).toBe(true);
    run(g, 11, idle);
    expect(g.targets).toHaveLength(0);
  });

  it('車上的怪結冰了，還是跟著車走', () => {
    const g = make({ train });
    run(g, 0.1 + train.arrive + 2, idle);
    const t = g.targets[0]!;
    const { x } = t;
    t.frozen = 1;
    run(g, 0.5, idle);
    expect(t.x - x).toBeCloseTo(RAIL.speed * 0.5, 0);
    expect(t.frozen).toBeCloseTo(0.5);
  });

  it('每種怪和箱子都有路線；飛鼠從樹上滑下來', () => {
    for (const kind of [...Object.keys(LINE.spawn.weights), 'crate'] as (MonsterKind | 'crate')[]) expect(LINE.routes!.some((r) => !r.door && r.kinds.includes(kind))).toBe(true);
    const g = make();
    const t = g.enter('squirrel', LINE.routes!.find((r) => r.kinds.includes('squirrel'))!, 0.5);
    expect(t.y).toBe(RAIL.tree.y);
    run(g, 4.5, idle);
    expect(t.y).toBeLessThan(80);
  });
});

describe('神木魔王', () => {
  const start = (seed = 5) => {
    const boss = new Tree(LINE, createRng(seed));
    boss.begin();
    while (boss.stage !== 'tap') boss.tick(1 / 60);
    return boss;
  };
  const until = (boss: Tree, pose: Tree['pose']) => { while (boss.pose !== pose && boss.active) boss.tick(1 / 60); };

  it('背對和正在轉身時打得到，瞪著看時打不到', () => {
    const boss = start();
    expect(boss.shoot(LINE.tree.at)).toBe(0);
    until(boss, 'turn');
    expect(boss.wary).toBe(false);
    expect(boss.shoot(LINE.tree.at)).toBe(0);
    until(boss, 'watch');
    expect(boss.wary).toBe(true);
    expect(boss.open).toHaveLength(0);
    expect(boss.shoot(LINE.tree.at)).toBeUndefined();
  });

  it('瞪著的時候開槍，少一下、停手一會兒；扣掉再打回來不重複給彩票', () => {
    const g = make({ boss: { ...LINE.boss, every: 0 } });
    run(g, 0.1, idle);
    const boss = g.boss as Tree;
    const shoot = { ...LINE.tree.at, trigger: true, coin: false };
    while (boss.pose !== 'watch') run(g, 1 / 60, boss.stage === 'tap' ? shoot : idle);
    const { hits } = boss;
    const { tickets } = p(g).ledger;
    expect(hits).toBeGreaterThan(2);
    expect(tickets).toBe(hits * LINE.tree.tickets);
    p(g).cooldown = 0;
    const ev = run(g, 0.7, shoot);
    expect(of(ev, 'caught')).toEqual([{ type: 'caught', player: 0, hits: hits - 1 }]);
    until(boss, 'back');
    p(g).cooldown = 0;
    run(g, 0.1, shoot);
    expect(boss.hits).toBe(hits);
    expect(p(g).ledger.tickets).toBe(tickets);
  });

  it('一次登場裡，背對的時間夠打到擊破', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const boss = start(seed);
      let open = 0;
      while (boss.active) { boss.tick(1 / 60); open += Number(!boss.wary && boss.active) / 60; }
      expect(open * LINE.tree.rate).toBeGreaterThan(LINE.tree.need * 1.4);
    }
  });
});
