import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { Game } from '../src/core/game';
import type { GameEvent } from '../src/core/types';
import { at, fire, GUNS, idle, of, p, quiet, run } from './helpers';

describe('投幣', () => {
  it('開場自動投第一枚：20 發、剩 9 枚', () => {
    const g = new Game({ seed: 1, config: quiet() });
    expect(p(g).ledger.ammo).toBe(20);
    expect(p(g).ledger.coins).toBe(9);
  });

  it('按一下加 20 發；代幣用完後沒有作用', () => {
    const g = new Game({ seed: 1, config: quiet() });
    for (let i = 0; i < 20; i++) g.step([{ ...idle, coin: true }]);
    expect(p(g).ledger.coins).toBe(0);
    expect(p(g).ledger.ammo).toBe(200);
  });
});

describe('射擊', () => {
  it('普通槍每秒 5 發，打空也耗子彈', () => {
    const g = new Game({ seed: 1, config: quiet() });
    const shots = of(run(g, 2, fire), 'shot');
    expect(shots).toHaveLength(10);
    expect(p(g).ledger.ammo).toBe(10);
  });

  it('連點不會比按住更快', () => {
    const g = new Game({ seed: 1, config: quiet() });
    let i = 0;
    const shots = of(run(g, 2, () => (i++ % 2 ? idle : fire)), 'shot');
    expect(shots.length).toBeLessThanOrEqual(10);
  });

  it('沒子彈時不會射擊，也不會變負', () => {
    const g = new Game({ seed: 1, config: quiet() });
    const ev = run(g, 6, fire);
    expect(of(ev, 'shot')).toHaveLength(20);
    expect(of(ev, 'empty').length).toBeGreaterThan(0);
    expect(p(g).ledger.ammo).toBe(0);
  });

  it('上班族殭屍要 2 發，給 1 張彩票', () => {
    const g = new Game({ seed: 1, config: quiet() });
    const t = g.spawn('office', { x: 0, dist: 2 });
    const ev = run(g, 0.3, () => at(t));
    expect(of(ev, 'hit').length).toBe(2);
    expect(of(ev, 'kill')[0]).toMatchObject({ kind: 'office', tickets: 1 });
    expect(p(g).ledger.tickets).toBe(1);
  });
});

describe('機關槍', () => {
  it('每秒 6 次、每次扣 1 發打出 3 顆，8 秒後換回普通槍', () => {
    const g = new Game({ seed: 1, config: quiet() });
    for (let i = 0; i < 3; i++) g.step([{ ...idle, coin: true }]);
    g.giveWeapon(p(g), 'gatling');
    g.drainEvents();
    const before = p(g).ledger.ammo;
    const ev = run(g, 2, fire);
    expect(of(ev, 'shot')).toHaveLength(12);
    expect(of(ev, 'shot')[0]!.bullets).toHaveLength(3);
    expect(p(g).ledger.ammo).toBe(before - 12);
    run(g, 5.9, idle);
    expect(p(g).weapon).toBe('gatling');
    run(g, 0.2, idle);
    expect(p(g).weapon).toBe('pistol');
  });

  it('重複拿到時重設為 8 秒而不累加，仍送 15 發', () => {
    const g = new Game({ seed: 1, config: quiet() });
    g.giveWeapon(p(g), 'gatling');
    run(g, 3, idle);
    const ammo = p(g).ledger.ammo;
    g.giveWeapon(p(g), 'gatling');
    expect(p(g).weaponLeft).toBe(8);
    expect(p(g).ledger.ammo).toBe(ammo + 15);
  });

  it('子彈為 0 時倒數暫停，投幣後繼續', () => {
    const g = new Game({ seed: 1, config: quiet() });
    g.giveWeapon(p(g), 'gatling');
    run(g, 6.5, fire);
    expect(p(g).ledger.ammo).toBe(0);
    const left = p(g).weaponLeft;
    expect(left).toBeGreaterThan(0);
    run(g, 5, fire);
    expect(p(g).weaponLeft).toBe(left);
    g.step([{ ...idle, coin: true }]);
    run(g, 0.5, idle);
    expect(p(g).weaponLeft).toBeLessThan(left);
  });
});

describe('散彈槍', () => {
  it('每秒 2.5 次，每次耗 1 發打出 7 顆，一次掃到並排的怪', () => {
    const g = new Game({ seed: 1, config: quiet() });
    g.giveWeapon(p(g), 'shotgun');
    expect(p(g).ledger.ammo).toBe(30);
    const row = [-110, 0, 110].map((x) => g.spawn('rider', { x, dist: 2 }));
    g.step([at(row[1]!)]);
    const ev = g.drainEvents();
    expect(of(ev, 'shot')[0]!.bullets).toHaveLength(7);
    expect(of(ev, 'kill')).toHaveLength(3);
    expect(of(run(g, 2, fire), 'shot')).toHaveLength(5);
    expect(p(g).ledger.ammo).toBe(24);
  });
});

describe('閃電槍', () => {
  const armed = () => {
    const g = new Game({ seed: 1, config: quiet() });
    g.giveWeapon(p(g), 'lightning');
    g.drainEvents();
    return g;
  };

  it('打中的怪受 2 點，再電到最近的 4 隻各 1 點，不電箱子和遠處的怪', () => {
    const g = armed();
    const main = g.spawn('fat', { x: 0, dist: 1.6 });
    const near = [60, 120, 180, 240, 300].map((x) => g.spawn('fat', { x, dist: 1.7 }));
    const box = g.spawn('crate', { x: -60, dist: 1.7 });
    const far = g.spawn('fat', { x: -420, dist: 1.6 });
    g.step([at(main)]);
    expect(main.hp).toBe(14);
    expect(near.map((t) => t.hp)).toEqual([15, 15, 15, 15, 16]);
    expect([box.hp, far.hp]).toEqual([2, 16]);
    expect(of(g.drainEvents(), 'chain')[0]!.to).toHaveLength(4);
  });

  it('打空或打到箱子都不會連鎖', () => {
    const g = armed();
    const box = g.spawn('crate', { x: 0, dist: 1.6 });
    const t = g.spawn('fat', { x: 160, dist: 1.6 });
    g.step([at(box)]);
    run(g, 1, fire);
    expect(t.hp).toBe(16);
  });

  it('每秒 3 次；換拿別的武器會重設 8 秒', () => {
    const g = armed();
    expect(of(run(g, 2, fire), 'shot')).toHaveLength(6);
    g.giveWeapon(p(g), 'shotgun');
    expect([p(g).weapon, p(g).weaponLeft]).toEqual(['shotgun', 8]);
  });
});

describe('換武器的那一發', () => {
  it('用散彈打開空投後，同一發剩下的子彈不會變成新武器', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const g = new Game({ seed, config: quiet() });
      g.giveWeapon(p(g), 'shotgun');
      const drop = g.spawn('airdrop', { x: 0, y: 60, dist: 1.7 });
      drop.hp = 1;
      g.spawn('fat', { x: 0, dist: 2 });
      g.spawn('fat', { x: 60, dist: 2 });
      g.step([at(drop)]);
      expect(of(g.drainEvents(), 'chain')).toHaveLength(0);
    }
  });
});

describe('大胃王', () => {
  it('血量 16，打倒給 8 張', () => {
    const g = new Game({ seed: 1, config: quiet() });
    const t = g.spawn('fat', { x: 0, dist: 2 });
    const ev = run(g, 3.4, () => (g.targets.includes(t) ? at(t) : idle));
    expect(of(ev, 'hit')).toHaveLength(16);
    expect(p(g).ledger.tickets).toBe(8);
  });
});

describe('瓦斯桶爆炸', () => {
  it('炸到附近的怪、可連鎖，遠處不受影響，彩票歸開槍的人', () => {
    const g = new Game({ seed: 1, config: quiet() });
    const a = g.spawn('gas', { x: 0, dist: 1.6 });
    const b = g.spawn('gas', { x: 200, dist: 1.6 });
    const c = g.spawn('office', { x: 400, dist: 1.6 });
    const far = g.spawn('office', { x: 0, dist: 3.4 });
    a.hp = 1;
    b.hp = 4;
    const ev = run(g, 1, () => (g.targets.includes(a) ? at(a) : idle));
    expect(of(ev, 'explode')).toHaveLength(2);
    expect(of(ev, 'kill').map((e) => e.id).sort()).toEqual([a.id, b.id, c.id].sort());
    expect(g.targets).toContain(far);
    expect(p(g).ledger.tickets).toBe(9);
  });

  it('不會炸開道具箱', () => {
    const g = new Game({ seed: 1, config: quiet() });
    const a = g.spawn('gas', { x: 0, dist: 1.6 });
    const box = g.spawn('crate', { x: 150, dist: 1.6 });
    a.hp = 1;
    run(g, 1, () => (g.targets.includes(a) ? at(a) : idle));
    expect(g.targets).toContain(box);
  });
});

describe('道具箱', () => {
  it('空投必給一種強力武器和附贈子彈', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const g = new Game({ seed, config: quiet() });
      const t = g.spawn('airdrop', { x: 0, dist: 1.7 });
      const ev = run(g, 1, () => (g.targets.includes(t) ? at(t) : idle));
      const { reward } = of(ev, 'open')[0]!;
      expect(GUNS).toContain(reward);
      expect(p(g).weapon).toBe(reward);
      expect(p(g).ledger.bySource('ammo')[reward]).toBe(reward === 'gatling' ? 15 : 10);
    }
  });

  it('路上的箱子約 5% 給強力武器，其餘給 5 發', () => {
    const g = new Game({ seed: 3, config: quiet() });
    let guns = 0;
    for (let i = 0; i < 4000; i++) if (g.rollCrate() !== 'ammo') guns++;
    expect(guns / 4000).toBeGreaterThan(0.035);
    expect(guns / 4000).toBeLessThan(0.065);
  });

  it('三種強力武器出現的機率相近', () => {
    const g = new Game({ seed: 3, config: quiet() });
    const seen: Record<string, number> = {};
    for (let i = 0; i < 3000; i++) { const gun = g.rollGun(); seen[gun] = (seen[gun] ?? 0) + 1; }
    for (const gun of GUNS) expect(Math.abs(seen[gun]! / 3000 - 1 / 3)).toBeLessThan(0.04);
  });

  it('空投沒打破會飄走', () => {
    const g = new Game({ seed: 1, config: quiet() });
    const t = g.spawn('airdrop', { x: 0, dist: 1.7 });
    const ev = run(g, CONFIG.airdrop.life + 0.1, idle);
    expect(g.targets).not.toContain(t);
    expect(of(ev, 'escape')).toHaveLength(1);
  });
});

describe('出怪', () => {
  it('每 25 秒一次空投，場上地面目標不超過 24', () => {
    const g = new Game({ seed: 5 });
    let drops = 0;
    let most = 0;
    for (let i = 0; i < 60 * 76; i++) {
      g.step([idle]);
      drops += of(g.drainEvents(), 'spawn').filter((e) => e.kind === 'airdrop').length;
      most = Math.max(most, g.targets.filter((t) => t.kind !== 'airdrop').length);
    }
    expect(drops).toBe(3);
    expect(most).toBeGreaterThan(15);
    expect(most).toBeLessThanOrEqual(24);
  });

  it('走到最前面就離場，不給彩票', () => {
    const g = new Game({ seed: 1, config: quiet() });
    g.spawn('rider', { x: 0 });
    const ev = run(g, 7.1, idle);
    expect(of(ev, 'escape')).toHaveLength(1);
    expect(g.targets).toHaveLength(0);
    expect(p(g).ledger.tickets).toBe(0);
  });
});

describe('街道的熱鬧程度', () => {
  it('開局街上已經有怪，而且時間、子彈都還沒開始算', () => {
    const g = new Game({ seed: 9 });
    expect(g.targets.length).toBeGreaterThan(8);
    expect(g.targets.length).toBeLessThanOrEqual(24);
    expect([g.time, p(g).ledger.ammo]).toEqual([0, 20]);
  });

  it('從攤位間鑽出來的怪會走進街道，不會卡在路邊', () => {
    const g = new Game({ seed: 1, config: quiet() });
    const t = g.spawn('office', { from: 'side' });
    expect(Math.abs(t.x)).toBeGreaterThan(CONFIG.street.halfWidth);
    expect(t.dist).toBeLessThan(CONFIG.street.far);
    run(g, 3, idle);
    expect(Math.abs(t.x)).toBeLessThanOrEqual(CONFIG.street.halfWidth);
  });
});

describe('結算', () => {
  it('還有代幣就不結算；全部用完才結算，之後不再變動', () => {
    const g = new Game({ seed: 1, config: quiet({ coins: 2 }) });
    run(g, 10, fire);
    expect(g.phase).toBe('playing');
    g.step([{ ...idle, coin: true }]);
    const ev = run(g, 8, fire);
    expect(g.phase).toBe('over');
    expect(of(ev, 'over')).toHaveLength(1);
    const time = g.time;
    run(g, 1, { ...fire, coin: true });
    expect(g.time).toBe(time);
    expect(p(g).ledger.ammo).toBe(0);
  });

  it('等爆炸結束後才結算', () => {
    const g = new Game({ seed: 1, config: quiet({ coins: 1, shotsPerCoin: 1 }) });
    const a = g.spawn('gas', { x: 0, dist: 1.6 });
    const b = g.spawn('office', { x: 200, dist: 1.6 });
    a.hp = 1;
    const ev = run(g, 3, () => (g.targets.includes(a) ? at(a) : idle));
    expect(g.phase).toBe('over');
    expect(of(ev, 'kill').map((e) => e.id)).toContain(b.id);
    expect(p(g).ledger.tickets).toBe(5);
  });
});

describe('整體性質', () => {
  const play = (seed: number) => {
    const g = new Game({ seed });
    const log: string[] = [];
    let n = 0;
    while (g.phase === 'playing' && n++ < 60 * 400) {
      const t = g.targets[0];
      const empty = p(g).ledger.ammo === 0;
      g.step([t ? at(t, { coin: empty }) : { ...fire, coin: empty }]);
      for (const e of g.drainEvents()) log.push(JSON.stringify(e));
    }
    return { g, log };
  };

  it('同樣的種子和操作，結果完全相同；不同種子則不同', () => {
    expect(play(42).log).toEqual(play(42).log);
    expect(play(42).log).not.toEqual(play(43).log);
  });

  it('整局下來帳本總數等於各來源加總，且彩票等於打怪、任務、魔王所得', () => {
    for (const seed of [1, 2, 3]) {
      const { g, log } = play(seed);
      expect(g.phase).toBe('over');
      const l = p(g).ledger;
      const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
      expect(sum(l.bySource('ammo'))).toBe(l.ammo);
      expect(sum(l.bySource('tickets'))).toBe(l.tickets);
      const won = log.map((s) => JSON.parse(s) as GameEvent);
      const gains = [...of(won, 'kill'), ...of(won, 'mission'), ...of(won, 'bossHit')];
      expect(gains.reduce((a, e) => a + e.tickets, 0)).toBe(l.tickets);
      expect(Object.keys(l.bySource('tickets'))).toEqual(expect.arrayContaining(['office', 'mission', 'boss']));
    }
  });
});
