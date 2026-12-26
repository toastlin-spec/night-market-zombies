import { describe, expect, it } from 'vitest';
import { SCENES, type MonsterKind } from '../src/config';
import { Egg } from '../src/core/boss';
import { Game } from '../src/core/game';
import { calm, idle, of, p, plain, run, SKY } from './helpers';

const SPA = SCENES.onsen;
const { need, rest, damage, delay } = SPA.springs!;
const make = (over = {}) => new Game({ seed: 1, config: calm('onsen', { ...plain, ...over }) });

describe('溫泉開關', () => {
  const aim = (g: Game, i: number) => { const { u, v } = g.springs!.spot(i); return { u, v, trigger: true, coin: false }; };

  it('射兩下噴出水柱，炸到旁邊的怪；彩票算射的人的', () => {
    const g = make();
    const vent = SPA.springs!.spots[0]!.vent;
    const near = g.spawn('bather', { x: vent.x + 150, dist: vent.dist });
    const far = g.spawn('bather', { x: vent.x + 900, dist: vent.dist });
    const ev = run(g, need / SPA.weapons.pistol.rate + delay + 0.1, () => aim(g, 0));
    expect(of(ev, 'valve').map((e) => e.stage)).toEqual([...Array(need - 1).fill('hit'), 'open']);
    expect(of(ev, 'explode')).toMatchObject([{ steam: true, x: vent.x }]);
    expect(of(ev, 'kill')).toMatchObject([{ player: 0, id: near.id }]);
    expect(far.hp).toBe(SPA.monsters.bather.hp);
    expect(near.hp).toBe(SPA.monsters.bather.hp - damage);
  });

  it('用過要等一陣子，好了會通知；打開關不會斷連擊', () => {
    const g = make({ combo: { steps: [5, 15] } });
    run(g, 0.5, () => aim(g, 0));
    expect(g.springs!.valves[0]!.rest).toBeGreaterThan(rest - 1);
    expect(p(g).combo.count).toBe(need);
    expect(g.springs!.at(aim(g, 0).u, aim(g, 0).v, 12)).toBeUndefined();
    // 手還按著也不會斷
    expect(g.springs!.covers(aim(g, 0).u, aim(g, 0).v, 0)).toBe(true);
    const ev = run(g, rest, idle);
    expect(of(ev, 'valve')).toEqual([{ type: 'valve', index: 0, stage: 'ready' }]);
  });

  it('前面有怪擋著就先打到怪', () => {
    const g = make();
    const { x, dist } = SPA.springs!.spots[1]!;
    const t = g.spawn('fat', { x, dist: dist - 0.4 });
    t.x = x * (dist - 0.4) / dist;
    const ev = run(g, 0.05, () => aim(g, 1));
    expect(of(ev, 'valve')).toHaveLength(0);
    expect(of(ev, 'hit')).toHaveLength(1);
  });

  it('三個開關在直式手機都看得到，不會重疊', () => {
    const g = make();
    const spots = [0, 1, 2].map((i) => g.springs!.spot(i));
    for (const { u } of spots) expect(Math.abs(u)).toBeLessThan(310);
    for (const [i, a] of spots.entries()) for (const b of spots.slice(i + 1)) expect(Math.hypot(a.u - b.u, a.v - b.v)).toBeGreaterThan(a.r + b.r + 24);
  });

  it('每種怪和箱子都有路線', () => {
    for (const kind of [...Object.keys(SPA.spawn.weights), 'crate'] as (MonsterKind | 'crate')[]) expect(SPA.routes!.some((r) => r.kinds.includes(kind))).toBe(true);
  });
});

describe('溫泉蛋魔王', () => {
  const start = () => {
    const boss = new Egg(SPA);
    boss.begin();
    while (boss.stage !== 'tap') boss.tick(1 / 60);
    return boss;
  };

  it('只打得到正面的蛋殼，打掉就不見了，背面的要等轉過來', () => {
    const boss = start();
    const back = boss.shell.findIndex((_, i) => !boss.facing(i));
    expect(boss.shoot(boss.spot(back))).not.toBe(back);
    const front = boss.shell.findIndex((on, i) => on && boss.facing(i));
    const at = boss.spot(front);
    expect(boss.shoot(at)).toBe(front);
    expect(boss.shell[front]).toBe(false);
    expect(boss.shoot({ u: 400, v: 0 })).toBeUndefined();
    let turned = false;
    for (let i = 0; i < 420; i++) { boss.tick(1 / 60); turned ||= boss.facing(back); }
    expect(turned).toBe(true);
  });

  it('一次登場裡，每一片都會轉到正面', () => {
    const boss = start();
    const seen = new Set<number>();
    while (boss.active) { boss.shell.forEach((_, i) => { if (boss.facing(i)) seen.add(i); }); boss.tick(1 / 60); }
    expect(seen.size).toBe(boss.shell.length);
  });

  it('在遊戲裡把殼打掉就擊破', () => {
    const g = make({ boss: { ...SPA.boss, every: 1 } });
    p(g).ledger.add('ammo', 'test', 50);
    const ev = run(g, 13, () => ({ ...(g.boss instanceof Egg && g.boss.active && g.boss.open[0] || SKY), trigger: true, coin: false }));
    expect(of(ev, 'boss').map((e) => e.stage)).toContain('broken');
    expect(new Set(of(ev, 'bossHit').map((e) => e.arm)).size).toBe(SPA.egg.need);
  });
});
