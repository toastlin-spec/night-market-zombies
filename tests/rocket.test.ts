import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { Game } from '../src/core/game';
import { landing, project } from '../src/core/geometry';
import { at, fire, idle, of, p, quiet, run } from './helpers';

const R = CONFIG.rocket;
/** 對準街道上某一點的怪 */
const aimAt = (x: number, dist: number) => ({ u: x / dist, v: (470 - 135) / dist });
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
  it('0.9 秒後炸倒半徑 450 內的怪，不碰箱子和空投，也不替下一發充能', () => {
    const g = aiming();
    run(g, 0.6, idle);
    const fat = g.spawn('fat', { x: 0, dist: 2 });
    const gas = g.spawn('gas', { x: 300, dist: 2 });
    const box = g.spawn('crate', { x: 60, dist: 2 });
    const drop = g.spawn('airdrop', { x: 60, y: 200, dist: 2 });
    const chained = g.spawn('office', { x: 560, dist: 2 });
    const far = g.spawn('office', { x: -470, dist: 2 });
    g.step([{ ...idle, ...aimAt(0, 2), released: true }]);
    expect(of(run(g, 0.8, idle), 'impact')).toHaveLength(0);
    const ev = run(g, 0.5, idle);
    expect(of(ev, 'impact')).toHaveLength(1);
    expect(of(ev, 'kill').map((e) => e.id).sort()).toEqual([fat.id, gas.id, chained.id].sort());
    expect(g.targets).toEqual(expect.arrayContaining([box, drop, far]));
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

describe('落點', () => {
  it('瞄準怪的腰部，落點就在那隻怪身上', () => {
    const { u, v } = project(200, 2.4, 135);
    const spot = landing(u, v, CONFIG.street);
    expect(spot.x).toBeCloseTo(200);
    expect(spot.dist).toBeCloseTo(2.4);
  });

  it('瞄準天空或畫面底部時，落點仍在街道範圍內', () => {
    expect(landing(0, -300, CONFIG.street).dist).toBe(CONFIG.street.far);
    expect(landing(0, 5000, CONFIG.street).dist).toBe(CONFIG.street.near);
    expect(Math.abs(landing(900, -300, CONFIG.street).x)).toBeLessThanOrEqual(CONFIG.street.halfWidth);
  });
});
