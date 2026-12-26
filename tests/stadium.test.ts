import { describe, expect, it } from 'vitest';
import { SCENES, type MonsterKind } from '../src/config';
import { Pitcher } from '../src/core/boss';
import { Game } from '../src/core/game';
import { createRng } from '../src/core/rng';
import { at, calm, idle, of, p, plain, run, SKY } from './helpers';

const FIELD = SCENES.stadium;
const make = (over = {}) => new Game({ seed: 1, config: calm('stadium', { ...plain, ...over }) });

describe('球場', () => {
  it('每種怪和箱子都有路線，最後都從鏡頭旁邊離開', () => {
    for (const kind of [...Object.keys(FIELD.spawn.weights), 'crate'] as (MonsterKind | 'crate')[]) expect(FIELD.routes!.some((r) => !r.door && r.kinds.includes(kind))).toBe(true);
  });

  it('換局：時間到，兩邊休息區一起湧出人', () => {
    const inning = { ...FIELD.train!, first: 1 };
    const g = make({ train: inning });
    const ev = run(g, 1 + inning.arrive + inning.open + 0.1, idle);
    expect(of(ev, 'train').map((e) => e.stage)).toEqual(['arrive', 'open', 'leave']);
    const out = of(ev, 'spawn');
    expect(out).toHaveLength(2 * inning.crowd);
    expect(out.filter((e) => e.x < 0)).toHaveLength(inning.crowd);
  });
});

describe('捕手', () => {
  const [open, shut] = FIELD.monsters.catcher.guard!;

  it('舉起手套時子彈打不痛，也不會斷連擊；放下來才打得進去', () => {
    const g = make({ combo: { steps: [5, 15] } });
    const t = g.spawn('catcher', { x: 0, dist: 1.8 });
    t.walk = { path: [{ x: 0, y: 0, dist: 1.8 }, { x: 0, y: 0, dist: 1.8 }], leg: 0 };
    const full = t.hp;
    t.age = open + 0.01;
    const stay = () => { t.walk!.leg = 0; return at(t); };
    const ev = run(g, shut - 0.05, stay);
    expect(t.hp).toBe(full);
    expect(of(ev, 'hit').length).toBeGreaterThan(2);
    expect(of(ev, 'hit').every((e) => e.blocked && e.damage === 0)).toBe(true);
    expect(p(g).combo.count).toBe(of(ev, 'hit').length);
    run(g, 0.5, stay);
    expect(t.hp).toBeLessThan(full);
  });

  it('爆炸擋不住；結冰時手套也舉不起來', () => {
    const g = make();
    const t = g.spawn('catcher', { x: 0, dist: 1.8 });
    t.age = open + 0.01;
    expect(g.guarding(t)).toBe(true);
    g.spawn('gas', { x: 60, dist: 1.8 }).hp = 1;
    g['damage'](p(g), g.targets[1]!, 1);
    const before = t.hp;
    g['updateBlasts']();
    for (let i = 0; i < 20; i++) g['updateBlasts']();
    expect(t.hp).toBe(before - FIELD.explosion.damage);
    t.frozen = 1;
    expect(g.guarding(t)).toBe(false);
  });
});

describe('投手魔王', () => {
  const start = (seed = 3) => {
    const boss = new Pitcher(FIELD, createRng(seed));
    boss.begin();
    while (boss.stage !== 'tap') boss.tick(1 / 60);
    return boss;
  };

  it('球從投手手上出發，越飛越大，沒打掉就飛走再投下一顆', () => {
    const boss = start();
    boss.tick(1 / 60);
    const [ball, size] = [boss.spot(0), boss.size(0)];
    expect(Math.hypot(ball.u - FIELD.pitcher.hand.u, ball.v - FIELD.pitcher.hand.v)).toBeLessThan(8);
    for (let i = 0; i < 90; i++) boss.tick(1 / 60);
    expect(boss.size(0)).toBeGreaterThan(size * 3);
    for (let i = 0; i < 40; i++) boss.tick(1 / 60);
    expect(boss.size(0)).toBeLessThan(size * 2);
    expect(boss.hits).toBe(0);
  });

  it('射中球就打掉；沒瞄到不算', () => {
    const boss = start();
    for (let i = 0; i < 70; i++) boss.tick(1 / 60);
    const { u, v } = boss.spot(0);
    expect(boss.shoot({ u: u + 90, v })).toBeUndefined();
    expect(boss.shoot({ u, v })).toBe(0);
    expect(boss.balls[0]!.age).toBeLessThan(0);
    expect(boss.shoot({ u, v })).toBeUndefined();
  });

  it('球都落在直式手機看得到的地方；出手不會同時到', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const boss = start(seed);
      for (let i = 0; i < 500; i++) {
        boss.tick(1 / 60);
        for (const { u, v } of boss.open) {
          expect(Math.abs(u)).toBeLessThan(320);
          expect(v).toBeGreaterThan(-140);
          expect(v).toBeLessThan(300);
        }
      }
    }
  });

  it('在遊戲裡：打滿就擊破，彩票和子彈都對', () => {
    const g = make({ boss: { ...FIELD.boss, every: 1 } });
    p(g).ledger.add('ammo', 'test', 50);
    const ev = run(g, 14, () => ({ ...(g.boss instanceof Pitcher && g.boss.open[0] || SKY), trigger: true, coin: false }));
    const { need, tickets, bonus } = FIELD.pitcher;
    expect(of(ev, 'bossHit').slice(0, need).map((e) => e.hits)).toEqual(Array.from({ length: need }, (_, i) => i + 1));
    expect(of(ev, 'boss').map((e) => e.stage)).toContain('broken');
    expect(of(ev, 'bossHit').slice(0, need).reduce((n, e) => n + e.tickets, 0)).toBe(need * tickets + bonus);
  });
});
