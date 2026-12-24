import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { Game } from '../src/core/game';
import { at, fire, idle, of, p, quiet, run } from './helpers';

const R = CONFIG.rocket;
/** 火箭環剛滿、進入瞄準的一局 */
const aiming = (over = {}) => {
  const g = new Game({ seed: 1, config: quiet(over) });
  p(g).launcher.charge = R.need;
  g.step([idle]);
  return g;
};

describe('火箭環', () => {
  it('打怪的彩票會累積，任務獎勵不算', () => {
    const g = new Game({ seed: 1, config: quiet() });
    p(g).mission.items = [{ kind: 'gas', need: 1, done: 0 }];
    const t = g.spawn('gas', { x: 0, dist: 2 });
    t.hp = 1;
    run(g, 0.3, () => (g.targets.includes(t) ? at(t) : idle));
    expect(p(g).ledger.tickets).toBe(14);
    expect(p(g).launcher.charge).toBe(4);
  });

  it('滿 50 張就進入瞄準', () => {
    const g = new Game({ seed: 1, config: quiet() });
    p(g).launcher.charge = 49;
    const t = g.spawn('rider', { x: 0, dist: 2 });
    const ev = run(g, 0.1, at(t));
    expect(of(ev, 'aim')).toHaveLength(1);
    expect(p(g).launcher.aiming).toBe(true);
  });
});

describe('瞄準導彈', () => {
  it('不耗子彈、武器不倒數，街道照常前進，仍可投幣', () => {
    const g = aiming();
    g.giveWeapon(p(g), 'gatling');
    const ammo = p(g).ledger.ammo;
    const t = g.spawn('office', { x: 0 });
    run(g, 2, fire);
    expect([p(g).ledger.ammo, p(g).weaponLeft]).toEqual([ammo, 8]);
    expect(t.dist).toBeLessThan(3.3);
    g.step([{ ...fire, coin: true }]);
    expect(p(g).ledger.ammo).toBe(ammo + 20);
  });

  it('前 0.5 秒放開不算，之後放開才發射', () => {
    const g = aiming();
    run(g, 0.3, fire);
    g.step([{ ...idle, released: true }]);
    expect(p(g).launcher.aiming).toBe(true);
    run(g, 0.3, idle);
    g.step([{ ...idle, released: true }]);
    expect(p(g).launcher.aiming).toBe(false);
    expect(of(g.drainEvents(), 'launch')).toHaveLength(1);
  });

  it('停火但不是正常放開（例如觸控被中斷），留在瞄準', () => {
    const g = aiming();
    run(g, 1, fire);
    expect(of(run(g, 1, idle), 'launch')).toHaveLength(0);
    expect(p(g).launcher.aiming).toBe(true);
  });

  it('5 秒沒動作就自動發射', () => {
    const g = aiming();
    expect(of(run(g, 4.9, fire), 'launch')).toHaveLength(0);
    expect(of(run(g, 0.2, fire), 'launch')).toHaveLength(1);
  });
});

describe('導彈爆炸', () => {
  it('0.9 秒後，碰到圈的怪不分遠近全倒；圈外、箱子和空投不受影響，也不替下一發充能', () => {
    const g = aiming();
    run(g, 0.6, idle);
    // 圈心對準街道中央，圈的邊緣剛好碰到或碰不到
    const v = 180;
    const nearFat = g.spawn('fat', { x: 0, dist: 1.6 });
    const farOffice = g.spawn('office', { x: 0, dist: 3 });
    const edge = g.spawn('office', { x: (R.radius + 20) * 2, dist: 2 });
    const outside = g.spawn('office', { x: -(R.radius + 60) * 2, dist: 2 });
    const box = g.spawn('crate', { x: 60, dist: 2 });
    const drop = g.spawn('airdrop', { x: 60, y: 200, dist: 2 });
    g.step([{ ...idle, u: 0, v, released: true }]);
    expect(of(run(g, 0.8, idle), 'impact')).toHaveLength(0);
    const ev = run(g, 0.2, idle);
    expect(of(ev, 'impact')).toEqual([{ type: 'impact', player: 0, u: 0, v }]);
    expect(of(ev, 'kill').map((e) => e.id).sort()).toEqual([nearFat.id, farOffice.id, edge.id].sort());
    expect(g.targets).toEqual(expect.arrayContaining([box, drop, outside]));
    expect(p(g).launcher.charge).toBe(0);
  });

  it('導彈引爆的瓦斯桶也不替下一發充能', () => {
    const g = aiming();
    run(g, 0.6, idle);
    g.spawn('gas', { x: 0, dist: 2 });
    const chained = g.spawn('office', { x: 300, dist: 2 });
    g.step([{ ...idle, u: -R.radius, v: 180, released: true }]);
    const ev = run(g, 1.3, idle);
    expect(of(ev, 'explode')).toHaveLength(1);
    expect(of(ev, 'kill').map((e) => e.id)).toContain(chained.id);
    expect(p(g).launcher.charge).toBe(0);
  });

  it('最後一發子彈打滿火箭環時，先射完導彈才結算', () => {
    const g = new Game({ seed: 1, config: quiet({ coins: 1, shotsPerCoin: 1 }) });
    p(g).launcher.charge = 49;
    const t = g.spawn('rider', { x: 0, dist: 2 });
    run(g, 3, at(t));
    expect(g.phase).toBe('playing');
    g.step([{ ...idle, released: true }]);
    run(g, 0.85, idle);
    expect(g.phase).toBe('playing');
    run(g, 1.5, idle);
    expect(g.phase).toBe('over');
  });
});
