import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { Game } from '../src/core/game';
import type { PlayerInput } from '../src/core/types';
import { at, fire, idle, of, p, quiet, run } from './helpers';

const J = CONFIG.jackpot;
/** 挑戰剛開始可以射擊的一局 */
const opened = (over = {}, seed = 1) => {
  const g = new Game({ seed, config: quiet(over) });
  g.jackpot.lamps = J.lamps;
  run(g, J.pause + J.enterSeconds + 3 / 60, idle);
  expect(g.jackpot.stage).toBe('shoot');
  return g;
};
/** 瞄準第一顆還沒破的氣球 */
const next = (g: Game): PlayerInput => {
  const b = g.jackpot.balloons.find((x) => !x.popped);
  return b ? { ...g.jackpot.spot(b), trigger: true, coin: false } : idle;
};

describe('獎池', () => {
  it('從 100 開始，你或隊友每打倒一隻加 1，最高 300', () => {
    const g = new Game({ seed: 1, config: quiet(), allies: 3 });
    expect(g.jackpot.pot).toBe(100);
    run(g, 1, () => at(g.targets[0] ?? g.spawn('rider', { x: 0, dist: 2 })));
    const kills = 5;
    expect(g.jackpot.pot).toBe(100 + kills);
    g.jackpot.pot = 299;
    run(g, 1, () => at(g.targets[0] ?? g.spawn('rider', { x: 0, dist: 2 })));
    expect(g.jackpot.pot).toBe(300);
    const h = new Game({ seed: 1, allies: 3 });
    const kills2 = of(run(h, 3.9, fire), 'kill');
    expect(kills2.some((e) => e.player > 0)).toBe(true);
    expect(h.jackpot.pot).toBe(100 + kills2.length);
  });

  it('你停火時，隊友打倒的怪不會讓獎池變多', () => {
    const g = new Game({ seed: 1, allies: 3 });
    expect(of(run(g, 30, idle), 'kill').length).toBeGreaterThan(10);
    expect(g.jackpot.pot).toBe(100);
  });
});

describe('點燈', () => {
  it('完成任務亮一盞', () => {
    const g = new Game({ seed: 1, config: quiet({ mission: { ...CONFIG.mission, need: { office: 1, rider: 1, gas: 1, fat: 1 } } }) });
    const ev = p(g).mission.items.flatMap(({ kind }) => {
      const t = g.spawn(kind, { x: 0, dist: 1.5 });
      return run(g, 4, () => (g.targets.includes(t) ? at(t) : idle));
    });
    expect(of(ev, 'mission')).toHaveLength(1);
    expect(of(ev, 'lamp')).toEqual([{ type: 'lamp', player: 0, lamps: 1 }]);
  });

  it.each([[5, 0], [6, 1]])('一發導彈炸到 %i 隻，亮 %i 盞', (count, lamps) => {
    const g = new Game({ seed: 1, config: quiet() });
    for (let i = 0; i < count; i++) g.spawn('office', { x: i * 10, dist: 2.5 });
    p(g).launcher.charge = CONFIG.rocket.need;
    g.step([idle]);
    run(g, 0.6, () => at(g.targets[0]!, { trigger: false }));
    g.step([at(g.targets[0]!, { trigger: false, released: true })]);
    run(g, 1, idle);
    expect(p(g).ledger.tickets).toBe(count);
    expect(g.jackpot.lamps).toBe(lamps);
  });

  it('擊破魔王亮一盞，沒擊破不亮', () => {
    for (const [taps, lamps] of [[30, 1], [29, 0]] as const) {
      const g = new Game({ seed: 1, config: quiet() });
      g.boss.clock = CONFIG.boss.every;
      run(g, 1.6, idle);
      g.step([{ ...idle, taps }]);
      run(g, 6, idle);
      expect(g.boss.active).toBe(false);
      expect(g.jackpot.lamps).toBe(lamps);
    }
  });
});

describe('挑戰', () => {
  it('三盞全亮才開始，兩盞不會', () => {
    const g = new Game({ seed: 1, config: quiet() });
    g.jackpot.lamps = 2;
    expect(of(run(g, 5, idle), 'jackpot')).toHaveLength(0);
    g.jackpot.lamps = 3;
    expect(of(run(g, 3, idle), 'jackpot').map((e) => e.stage)).toEqual(['enter', 'shoot']);
    expect(g.jackpot.balloons).toHaveLength(24);
  });

  it('先等導彈處理完；魔王也不會同時出現', () => {
    const g = new Game({ seed: 1, config: quiet() });
    p(g).launcher.charge = CONFIG.rocket.need;
    g.step([idle]);
    g.jackpot.lamps = 3;
    g.boss.clock = CONFIG.boss.every;
    run(g, 4, idle);
    expect([g.jackpot.active, g.boss.active]).toEqual([false, false]);
    const ev = run(g, 25, idle);
    const order = ev.flatMap((e) => (e.type === 'boss' || e.type === 'jackpot' ? [`${e.type}-${e.stage}`] : []));
    expect(order).toEqual(['jackpot-enter', 'jackpot-shoot', 'jackpot-gone', 'boss-enter', 'boss-tap', 'boss-gone']);
  });

  it('魔王在場時點亮第三盞，等魔王離場才開始', () => {
    const g = new Game({ seed: 1, config: quiet() });
    g.jackpot.lamps = 2;
    g.boss.clock = CONFIG.boss.every;
    run(g, 1.6, idle);
    g.step([{ ...idle, taps: 30 }]);
    expect([g.jackpot.lamps, g.jackpot.active, g.boss.active]).toEqual([3, false, false]);
    run(g, J.pause + 0.1, idle);
    expect(g.jackpot.active).toBe(true);
  });

  it('街道停住，不耗子彈，武器不倒數，隊友停手', () => {
    const g = new Game({ seed: 1, config: quiet(), allies: 3 });
    const t = g.spawn('fat', { x: 0 });
    g.giveWeapon(p(g), 'shotgun');
    g.jackpot.lamps = 3;
    run(g, J.pause + 0.1, idle);
    const before = [t.dist, t.hp, p(g).ledger.ammo, p(g).weaponLeft];
    const ev = run(g, 9, fire);
    expect([t.dist, t.hp, p(g).ledger.ammo, p(g).weaponLeft]).toEqual(before);
    expect(of(ev, 'shot').every((e) => e.player === 0 && e.weapon === 'pistol')).toBe(true);
  });

  it('登場時不能射擊；開始後每秒 4 發，10 秒結束', () => {
    const g = new Game({ seed: 1, config: quiet() });
    g.jackpot.lamps = 3;
    run(g, J.pause + 0.1, idle);
    expect(of(run(g, 1.3, fire), 'shot')).toHaveLength(0);
    run(g, 0.2, idle);
    const ev = run(g, 11, fire);
    expect(of(ev, 'jackpot').map((e) => e.stage)).toEqual(['gone']);
    const shots = ev.slice(0, ev.findIndex((e) => e.type === 'jackpot')).filter((e) => e.type === 'shot');
    expect(shots.length).toBeGreaterThanOrEqual(39);
    expect(shots.length).toBeLessThanOrEqual(41);
  });

  it('每顆 1 張；沒全破，獎池保留、燈籠熄滅', () => {
    const g = opened();
    g.jackpot.pot = 180;
    run(g, 2.5, () => next(g));
    expect(g.jackpot.popped).toBe(10);
    const ev = run(g, 9, idle);
    expect(of(ev, 'jackpot')).toEqual([{ type: 'jackpot', stage: 'gone', tickets: 0 }]);
    expect(p(g).ledger.bySource('tickets')).toEqual({ balloon: 10 });
    expect([g.jackpot.pot, g.jackpot.lamps, g.jackpot.active]).toEqual([180, 0, false]);
  });

  it('24 顆全破，拿走整個獎池並立刻結束，獎池回到 100', () => {
    const g = opened();
    g.jackpot.pot = 180;
    const ev = run(g, 7, () => (g.jackpot.active ? next(g) : idle));
    expect(of(ev, 'pop')).toHaveLength(24);
    expect(of(ev, 'jackpot')).toEqual([{ type: 'jackpot', stage: 'won', tickets: 180 }]);
    expect(p(g).ledger.bySource('tickets')).toEqual({ balloon: 24, jackpot: 180 });
    expect([g.jackpot.pot, g.jackpot.lamps, g.jackpot.active]).toEqual([100, 0, false]);
  });

  it('已經破掉的氣球不能再算一次', () => {
    const g = opened();
    const spot = g.jackpot.spot(g.jackpot.balloons[0]!);
    run(g, 3, { ...spot, trigger: true, coin: false });
    expect(g.jackpot.popped).toBe(1);
  });

  it('只有最上排會動，而且一直在直式手機看得到的範圍內', () => {
    const g = opened();
    const rows = [0, 1, 2].map((row) => g.jackpot.balloons.filter((b) => b.row === row));
    expect(rows.map((r) => r.length)).toEqual([8, 8, 8]);
    const sizes = rows.map((r) => r[0]!.r);
    expect(sizes[0]).toBeGreaterThan(sizes[1]!);
    expect(sizes[1]).toBeGreaterThan(sizes[2]!);
    const start = g.jackpot.balloons.map((b) => g.jackpot.spot(b).u);
    const moved = new Set<number>();
    run(g, 9, () => {
      for (const [i, b] of g.jackpot.balloons.entries()) {
        const { u } = g.jackpot.spot(b);
        if (Math.abs(u - start[i]!) > 5) moved.add(b.row);
        expect(Math.abs(u) + b.r).toBeLessThan(320);
      }
      return idle;
    });
    expect([...moved]).toEqual([2]);
  });

  it('結束後 0.5 秒內不開槍', () => {
    const g = opened();
    run(g, J.seconds, idle);
    expect(g.jackpot.active).toBe(false);
    const { ammo } = p(g).ledger;
    run(g, 0.4, fire);
    expect(p(g).ledger.ammo).toBe(ammo);
    run(g, 0.3, fire);
    expect(p(g).ledger.ammo).toBeLessThan(ammo);
  });

  it('子彈和代幣都用完時點亮第三盞，先玩完挑戰才結算', () => {
    const g = new Game({ seed: 1, config: quiet({ coins: 1, shotsPerCoin: 1 }) });
    g.step([fire]);
    expect(p(g).ledger.ammo + p(g).ledger.coins).toBe(0);
    g.jackpot.lamps = 3;
    const ev = run(g, 20, () => (g.jackpot.stage === 'shoot' ? next(g) : fire));
    const order = ev.flatMap((e) => (e.type === 'jackpot' ? [e.stage] : e.type === 'over' ? ['over'] : []));
    expect(order).toEqual(['enter', 'shoot', 'won', 'over']);
  });
});
