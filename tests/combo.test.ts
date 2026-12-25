import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { Game } from '../src/core/game';
import type { Target } from '../src/core/types';
import { at, fire, idle, of, p, quiet, run } from './helpers';

const game = (allies = 0) => new Game({ seed: 1, allies, config: quiet({ combo: CONFIG.combo }) });
/** 開一槍，並等到可以再開下一槍 */
const shoot = (g: Game, t?: Target) => {
  g.step([t ? at(t) : fire]);
  const ev = g.drainEvents();
  return [...ev, ...run(g, 0.25, idle)];
};
const wall = (g: Game) => {
  const t = g.spawn('fat', { x: 0, dist: 2 });
  t.hp = 1000;
  return t;
};

describe('連擊', () => {
  it('連中 5 發變 2 倍、15 發變 3 倍，升級的那一發就發出通知', () => {
    const g = game();
    const t = wall(g);
    const ups = Array.from({ length: 16 }, () => of(shoot(g, t), 'combo')).flat();
    expect(ups).toEqual([{ type: 'combo', player: 0, times: 2, count: 5 }, { type: 'combo', player: 0, times: 3, count: 15 }]);
    expect([p(g).combo.count, p(g).combo.times, p(g).combo.next, p(g).combo.best]).toEqual([16, 3, undefined, 16]);
  });

  it('打空就歸零；倍數有升過才通知斷掉，最長紀錄留著', () => {
    const g = game();
    const t = wall(g);
    for (let i = 0; i < 3; i++) shoot(g, t);
    expect(of(shoot(g), 'combo')).toEqual([]);
    expect(p(g).combo.count).toBe(0);
    for (let i = 0; i < 6; i++) shoot(g, t);
    expect(of(shoot(g), 'combo')).toEqual([{ type: 'combo', player: 0, times: 1, count: 6 }]);
    expect([p(g).combo.count, p(g).combo.best]).toEqual([0, 6]);
  });

  it('第 5 發打倒的怪就給 2 倍，多的部分另外記帳；導彈充能仍照原本的張數', () => {
    const g = game();
    const t = wall(g);
    for (let i = 0; i < 4; i++) shoot(g, t);
    const gas = g.spawn('gas', { x: 300, dist: 1.2 });
    gas.hp = 1;
    expect(of(shoot(g, gas), 'kill')).toMatchObject([{ kind: 'gas', tickets: 8 }]);
    expect(p(g).ledger.bySource('tickets')).toEqual({ gas: 4, combo: 4 });
    expect(p(g).launcher.charge).toBe(4);
  });

  it('散彈槍一次七顆，有一顆打中就只算一發', () => {
    const g = game();
    const t = wall(g);
    g.giveWeapon(p(g), 'shotgun');
    g.step([at(t)]);
    expect(p(g).combo.count).toBe(1);
  });

  it('停火、投幣、沒子彈都不會斷', () => {
    const g = game();
    const t = wall(g);
    for (let i = 0; i < 5; i++) shoot(g, t);
    run(g, 5, idle);
    g.step([{ ...idle, coin: true }]);
    p(g).ledger.spend('ammo', 'test', p(g).ledger.ammo);
    expect(of(shoot(g), 'empty')).toHaveLength(1);
    expect(p(g).combo.count).toBe(5);
  });

  it('隊友沒有連擊，打倒的怪照原本的張數', () => {
    const g = game(3);
    for (let i = 0; i < 6; i++) g.spawn('fat', { x: -300 + i * 100, dist: 2 }).hp = 1;
    const ev = run(g, 20, idle);
    expect(of(ev, 'combo')).toEqual([]);
    expect(of(ev, 'kill').length).toBeGreaterThan(2);
    expect(of(ev, 'kill').every((e) => e.player > 0 && e.tickets === 8)).toBe(true);
  });

  it('打魔王不算，結束後接著原本的連擊', () => {
    const g = new Game({ seed: 1, config: quiet({ combo: CONFIG.combo, boss: { ...CONFIG.boss, kind: 'octopus' } }) });
    const t = wall(g);
    for (let i = 0; i < 5; i++) shoot(g, t);
    g.boss.clock = CONFIG.boss.every;
    run(g, 14, fire);
    expect(g.boss.active).toBe(false);
    // 魔王離場後按著不放會打空，所以只比到離場那一刻之前
    expect(p(g).combo.best).toBe(5);
  });
});
