import { describe, expect, it } from 'vitest';
import { SCENES } from '../src/config';
import { Storm } from '../src/core/boss';
import { Game } from '../src/core/game';
import { calm, idle, of, p, plain, run, SKY } from './helpers';

const NIGHT = SCENES.typhoon;
const gust = { ...NIGHT.train!, first: 0.1 };
const make = (over = {}) => new Game({ seed: 1, config: calm('typhoon', { ...plain, train: gust, ...over }) });

describe('陣風', () => {
  it('第一陣往右、下一陣往左；沒吹的時候沒有風', () => {
    const g = make();
    expect(g.wind).toBe(0);
    run(g, 0.1 + gust.arrive + 0.1, idle);
    expect(g.wind).toBe(1);
    run(g, gust.open, idle);
    expect(g.wind).toBe(0);
    run(g, gust.leave + gust.away + gust.arrive + 0.1, idle);
    expect(g.wind).toBe(-1);
  });

  it('怪被吹到同一邊擠成一堆，但不會疊在一起或吹出街道；風停了慢慢走回來', () => {
    const g = make();
    const all = [-400, -250, -100, 50, 200, 380].map((x) => g.spawn('office', { x, dist: 3 }));
    const width = () => Math.max(...all.map((t) => t.x)) - Math.min(...all.map((t) => t.x));
    const before = width();
    run(g, 0.1 + gust.arrive + gust.open, idle);
    expect(all.every((t) => t.x > 0 && t.x <= NIGHT.street.halfWidth)).toBe(true);
    expect(width()).toBeLessThan(before * 0.5);
    expect(new Set(all.map((t) => Math.round(t.x))).size).toBe(all.length);
    run(g, 6, idle);
    expect(all[0]!.x).toBeLessThan(0);
  });

  it('雨傘人飄起來，這時不往前走；風停了落地', () => {
    const g = make();
    const t = g.spawn('umbrella', { x: 0, dist: 3 });
    run(g, gust.arrive, idle);
    expect(t.y).toBe(0);
    expect(g.breeze).toBe(1);
    run(g, 0.3, idle);
    const { dist } = t;
    run(g, 1.5, idle);
    expect(t.y).toBe(NIGHT.monsters.umbrella.float);
    expect(t.dist).toBeCloseTo(dist);
    run(g, 4, idle);
    expect(t.y).toBe(0);
    expect(t.dist).toBeLessThan(dist);
  });

  it('飛天招牌橫越半空，起風時更快；不會被吹走', () => {
    const g = make({ train: undefined });
    const t = g.spawn('sign');
    const [low, high] = NIGHT.monsters.sign.aloft!;
    expect(t.y).toBeGreaterThanOrEqual(low);
    expect(t.y).toBeLessThanOrEqual(high);
    const from = t.x;
    run(g, 1, idle);
    expect(Math.abs(t.x - from)).toBeCloseTo(NIGHT.monsters.sign.sidle!, 0);
    run(g, 6, idle);
    expect(g.targets).not.toContain(t);
  });

  it('其他場景沒有風', () => {
    for (const id of ['street', 'harbor', 'station', 'hill'] as const) expect(new Game({ seed: 1, config: SCENES[id] }).wind).toBe(0);
  });
});

describe('颱風眼', () => {
  const start = () => {
    const boss = new Storm(NIGHT);
    boss.begin();
    while (boss.stage !== 'tap') boss.tick(1 / 60);
    return boss;
  };

  it('從空隙射得進去，打中的空隙會關一下；雲擋住的地方射不進去', () => {
    const boss = start();
    const [a, b] = [boss.spot(0), boss.spot(1)];
    expect(boss.shoot({ u: (a.u + b.u) / 2, v: (a.v + b.v) / 2 })).toBeUndefined();
    expect(boss.shoot(boss.eye)).toBeUndefined();
    expect(boss.shoot(a)).toBe(0);
    expect(boss.shoot(a)).toBeUndefined();
    expect(boss.open).toHaveLength(NIGHT.storm.holes - 1);
    for (let i = 0; i < NIGHT.storm.shut * 60 + 1; i++) boss.tick(1 / 60);
    expect(boss.open).toHaveLength(NIGHT.storm.holes);
  });

  it('越打轉越快，每幾下就反方向', () => {
    const boss = start();
    const first = boss.pace;
    boss.hit();
    expect(boss.pace).toBeGreaterThan(first);
    for (let i = 1; i < NIGHT.storm.turn; i++) boss.hit();
    expect(boss.pace).toBeLessThan(0);
  });

  it('空隙一直都在直式手機看得到的範圍', () => {
    const boss = start();
    for (let i = 0; i < 520; i++) {
      boss.tick(1 / 60);
      for (const { u, v } of boss.open) {
        expect(Math.abs(u)).toBeLessThan(290);
        expect(v).toBeGreaterThan(-120);
        expect(v).toBeLessThan(290);
      }
    }
  });

  it('在遊戲裡跟著空隙打，擊破後亮一盞燈', () => {
    const g = make({ train: undefined, boss: { ...NIGHT.boss, every: 1 } });
    p(g).ledger.add('ammo', 'test', 50);
    const ev = run(g, 8, () => ({ ...(g.boss instanceof Storm && g.boss.active && g.boss.open[0] || SKY), trigger: true, coin: false }));
    expect(of(ev, 'boss').map((e) => e.stage)).toContain('broken');
    expect(of(ev, 'lamp')).toHaveLength(1);
  });
});
