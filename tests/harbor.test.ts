import { describe, expect, it } from 'vitest';
import { CONFIG, SCENES, type GameConfig, type MonsterKind } from '../src/config';
import { Game } from '../src/core/game';
import { isMonster } from '../src/core/geometry';
import { at, idle, of, p, quiet, run } from './helpers';

const HARBOR = SCENES.harbor;
/** 漁港，但不會自己出怪 */
const calm = (over: Partial<GameConfig> = {}) => ({ ...HARBOR, ...quiet(), spawn: { ...HARBOR.spawn, cap: 0 }, mission: HARBOR.mission, boss: HARBOR.boss, ...over });
const kinds = (config: GameConfig) => {
  const seen = new Set<string>();
  const g = new Game({ seed: 3, config });
  for (const e of of(run(g, 90, idle), 'spawn')) if (isMonster(e.kind)) seen.add(e.kind);
  return [...seen].sort();
};

describe('場景', () => {
  it('夜市大街就是原本的設定', () => {
    expect(SCENES.street).toBe(CONFIG);
  });

  it('各場景只出現自己的怪', () => {
    expect(kinds(SCENES.street)).toEqual(['fat', 'gas', 'office', 'rider']);
    expect(kinds(HARBOR)).toEqual(['crab', 'fat', 'office', 'puffer']);
  });

  it('漁港的任務只抽漁港的怪', () => {
    const seen = new Set<MonsterKind>();
    for (let seed = 1; seed <= 60; seed++) for (const it of p(new Game({ seed, config: calm() })).mission.items) {
      seen.add(it.kind);
      expect(it.need).toBe(HARBOR.mission.need[it.kind]);
    }
    expect([...seen].sort()).toEqual(['crab', 'fat', 'office', 'puffer']);
  });

  it('除了怪、任務、魔王，其他數值兩邊相同', () => {
    const { spawn: a, mission: b, boss: c, ...street } = SCENES.street;
    const { spawn: d, mission: e, boss: f, ...harbor } = HARBOR;
    expect(harbor).toEqual(street);
  });
});

describe('螃蟹殭屍', () => {
  it('從一側橫走到另一側，深度不變，走完就離場', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const g = new Game({ seed, config: calm() });
      const t = g.spawn('crab');
      const from = t.x;
      const { dist } = t;
      expect(Math.abs(from)).toBe(CONFIG.side.x);
      run(g, 1, idle);
      expect(Math.abs(t.x)).toBeLessThan(CONFIG.side.x);
      expect(t.dist).toBe(dist);
      const ev = run(g, 5, idle);
      expect(of(ev, 'escape')).toEqual([{ type: 'escape', id: t.id }]);
      expect(t.x).toBe(-from);
      expect(g.targets).toHaveLength(0);
    }
  });

  it('兩側都會出現，都在街道中段', () => {
    const g = new Game({ seed: 5, config: calm() });
    const all = Array.from({ length: 60 }, () => g.spawn('crab'));
    expect(all.filter((t) => t.x > 0).length).toBeGreaterThan(15);
    expect(all.filter((t) => t.x < 0).length).toBeGreaterThan(15);
    for (const t of all) {
      expect(t.dist).toBeGreaterThanOrEqual(CONFIG.side.minDist);
      expect(t.dist).toBeLessThanOrEqual(CONFIG.side.maxDist);
    }
  });

  it('2 槍打倒，得 2 張', () => {
    const g = new Game({ seed: 1, config: calm() });
    const t = g.spawn('crab', { x: 0 });
    const kill = of(run(g, 1, () => (g.targets.includes(t) ? at(t) : idle)), 'kill');
    expect(kill).toMatchObject([{ kind: 'crab', tickets: 2 }]);
    expect(p(g).ledger.bySource('tickets')).toEqual({ crab: 2 });
  });
});

describe('河豚殭屍', () => {
  it('越打越大，也越好打中', () => {
    const g = new Game({ seed: 1, config: calm() });
    const t = g.spawn('puffer', { x: 0, dist: 2 });
    const spec = CONFIG.monsters.puffer;
    const sizes = [t.w];
    expect(t.w).toBeCloseTo(spec.w * spec.grow![0]);
    expect(t.h).toBeCloseTo(spec.h * spec.grow![0]);
    while (t.hp > 1) {
      const { hp } = t;
      run(g, 0.05, () => at(t));
      if (t.hp < hp) sizes.push(t.w);
    }
    expect(sizes).toHaveLength(spec.hp);
    for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeGreaterThan(sizes[i - 1]!);
    expect(t.w).toBeLessThanOrEqual(spec.w * spec.grow![1]);
    expect(t.w).toBeGreaterThan(spec.w);
  });

  it('打倒得 4 張，爆炸波及旁邊的怪', () => {
    const g = new Game({ seed: 1, config: calm() });
    const t = g.spawn('puffer', { x: 0, dist: 1.6 });
    t.hp = 1;
    const near = g.spawn('office', { x: 200, dist: 1.6 });
    const ev = run(g, 0.6, () => (g.targets.includes(t) ? at(t) : idle));
    expect(of(ev, 'explode')).toHaveLength(1);
    expect(of(ev, 'kill').map((e) => [e.kind, e.tickets])).toEqual([['puffer', 4], ['office', 1]]);
    expect(g.targets).not.toContain(near);
  });

  it('其他怪被打不會變大', () => {
    const g = new Game({ seed: 1, config: quiet() });
    const t = g.spawn('fat', { x: 0, dist: 1.6 });
    const { w, h } = t;
    run(g, 1, () => at(t));
    expect(t.hp).toBeLessThan(CONFIG.monsters.fat.hp);
    expect([t.w, t.h]).toEqual([w, h]);
  });
});
