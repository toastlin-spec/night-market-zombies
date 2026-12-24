import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { Game } from '../src/core/game';
import { fire, idle, of, p, quiet, run } from './helpers';

const tap = { ...idle, taps: 1 };
/** 魔王剛登場的一局 */
const visited = (over = {}) => {
  const g = new Game({ seed: 1, config: quiet(over) });
  g.boss.clock = CONFIG.boss.every;
  run(g, 2 / 60, idle);
  return g;
};

describe('魔王登場', () => {
  it('射擊滿 45 秒才出現', () => {
    const g = new Game({ seed: 1, config: quiet({ shotsPerCoin: 1000 }) });
    expect(of(run(g, 44.5, fire), 'boss')).toHaveLength(0);
    expect(of(run(g, 1, fire), 'boss')[0]).toMatchObject({ stage: 'enter' });
  });

  it('停火等再久都不會出現', () => {
    const g = new Game({ seed: 1, config: quiet() });
    run(g, 1, fire);
    expect(of(run(g, 120, idle), 'boss')).toHaveLength(0);
    expect(g.boss.clock).toBeLessThan(2.1);
  });

  it('導彈瞄準或飛行中，魔王先等', () => {
    const g = new Game({ seed: 1, config: quiet() });
    p(g).launcher.charge = CONFIG.rocket.need;
    g.step([idle]);
    g.boss.clock = CONFIG.boss.every;
    run(g, 1, idle);
    expect(g.boss.active).toBe(false);
    g.step([{ ...idle, released: true }]);
    run(g, 0.8, idle);
    expect(g.boss.active).toBe(false);
    run(g, 0.2, idle);
    expect(g.boss.active).toBe(true);
  });
});

describe('打魔王', () => {
  it('街道停住，按住也不耗子彈，武器不倒數', () => {
    const g = new Game({ seed: 1, config: quiet() });
    const t = g.spawn('office', { x: 0 });
    g.giveWeapon(p(g), 'shotgun');
    g.boss.clock = CONFIG.boss.every;
    run(g, 2 / 60, idle);
    const before = [t.dist, p(g).ledger.ammo, p(g).weaponLeft];
    run(g, 4, fire);
    expect([t.dist, p(g).ledger.ammo, p(g).weaponLeft]).toEqual(before);
  });

  it('登場的 1.5 秒內點擊不算', () => {
    const g = visited();
    run(g, 1.3, tap);
    expect(g.boss.hits).toBe(0);
  });

  it('每 2 下 1 張；沒打滿就時間到離場', () => {
    const g = visited();
    run(g, 1.55, idle);
    run(g, 7 / 60, tap);
    expect(p(g).ledger.bySource('tickets')).toEqual({ boss: 3 });
    const ev = run(g, 5, idle);
    expect(of(ev, 'boss').map((e) => e.stage)).toEqual(['gone']);
    expect(p(g).ledger.tickets).toBe(3);
  });

  it('滿 30 下擊破，總共 20 張並立刻結束', () => {
    const g = visited();
    run(g, 1.55, idle);
    const ev = run(g, 40 / 60, tap);
    expect(of(ev, 'boss').map((e) => e.stage)).toEqual(['broken']);
    expect(p(g).ledger.bySource('tickets')).toEqual({ boss: 20 });
    expect(g.boss.active).toBe(false);
  });

  it('一格內點很多下也不會超過 20 張', () => {
    const g = visited();
    run(g, 1.55, idle);
    g.step([{ ...idle, taps: 500 }]);
    run(g, 6, idle);
    expect(p(g).ledger.tickets).toBe(20);
  });

  it('按住不放每秒 3 下；連點時不會重複計算', () => {
    const g = visited();
    run(g, 1.55, idle);
    run(g, 5, fire);
    expect(p(g).ledger.tickets).toBeGreaterThanOrEqual(6);
    expect(p(g).ledger.tickets).toBeLessThanOrEqual(7);
    const h = visited();
    run(h, 1.55, idle);
    let i = 0;
    run(h, 2, () => ({ ...idle, trigger: i % 10 < 5, taps: i++ % 10 === 0 ? 1 : 0 }));
    expect(h.boss.hits).toBe(12);
  });

  it('結束後 0.5 秒內不開槍', () => {
    const g = visited();
    run(g, 1.55, idle);
    g.step([{ ...fire, taps: 30 }]);
    const ammo = p(g).ledger.ammo;
    run(g, 0.45, fire);
    expect(p(g).ledger.ammo).toBe(ammo);
    run(g, 0.2, fire);
    expect(p(g).ledger.ammo).toBeLessThan(ammo);
  });

  it('結束後要再射擊 45 秒才會再來', () => {
    const g = visited({ shotsPerCoin: 1000 });
    run(g, 7, idle);
    expect(of(run(g, 44, fire), 'boss')).toHaveLength(0);
    expect(of(run(g, 2, fire), 'boss')).toHaveLength(1);
  });
});
