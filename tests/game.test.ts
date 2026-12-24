import { describe, expect, it } from 'vitest';
import { CONFIG, type GameConfig } from '../src/config';
import { Game } from '../src/core/game';
import { rectOf } from '../src/core/geometry';
import type { GameEvent, PlayerInput, Target } from '../src/core/types';

const SKY = { u: 0, v: -400 };
const quiet = (over: Partial<GameConfig> = {}): GameConfig => ({
  ...CONFIG,
  spawn: { ...CONFIG.spawn, cap: 0 },
  airdrop: { ...CONFIG.airdrop, every: Infinity },
  ...over,
});
const at = (t: Target, over: Partial<PlayerInput> = {}): PlayerInput => {
  const r = rectOf(t);
  return { u: (r.left + r.right) / 2, v: (r.top + r.bottom) / 2, trigger: true, coin: false, ...over };
};
const idle: PlayerInput = { ...SKY, trigger: false, coin: false };
const fire: PlayerInput = { ...SKY, trigger: true, coin: false };
const run = (g: Game, seconds: number, input: PlayerInput | (() => PlayerInput)): GameEvent[] => {
  const out: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    g.step([typeof input === 'function' ? input() : input]);
    out.push(...g.drainEvents());
  }
  return out;
};
const of = <T extends GameEvent['type']>(ev: GameEvent[], type: T) =>
  ev.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
const p = (g: Game) => g.players[0]!;

describe('投幣', () => {
  it('開場自動投第一枚：20 發、剩 11 枚', () => {
    const g = new Game({ seed: 1, config: quiet() });
    expect(p(g).ledger.ammo).toBe(20);
    expect(p(g).ledger.coins).toBe(11);
  });

  it('按一下加 20 發；代幣用完後沒有作用', () => {
    const g = new Game({ seed: 1, config: quiet() });
    for (let i = 0; i < 20; i++) g.step([{ ...idle, coin: true }]);
    expect(p(g).ledger.coins).toBe(0);
    expect(p(g).ledger.ammo).toBe(240);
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

  it('重複拿到時重設為 8 秒而不累加，仍送 20 發', () => {
    const g = new Game({ seed: 1, config: quiet() });
    g.giveWeapon(p(g), 'gatling');
    run(g, 3, idle);
    const ammo = p(g).ledger.ammo;
    g.giveWeapon(p(g), 'gatling');
    expect(p(g).weaponLeft).toBe(8);
    expect(p(g).ledger.ammo).toBe(ammo + 20);
  });

  it('子彈為 0 時倒數暫停，投幣後繼續', () => {
    const g = new Game({ seed: 1, config: quiet() });
    g.giveWeapon(p(g), 'gatling');
    run(g, 7.5, fire);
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
  it('空投必給機關槍和 20 發', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const g = new Game({ seed, config: quiet() });
      const t = g.spawn('airdrop', { x: 0, dist: 1.7 });
      const ev = run(g, 1, () => (g.targets.includes(t) ? at(t) : idle));
      expect(of(ev, 'open')[0]).toMatchObject({ kind: 'airdrop', reward: 'gatling' });
      expect(p(g).weapon).toBe('gatling');
      expect(p(g).ledger.ammo).toBe(20 - 3 + 20);
    }
  });

  it('路上的箱子約 5% 給機關槍，其餘給 5 發', () => {
    const g = new Game({ seed: 3, config: quiet() });
    let guns = 0;
    let ammo = 0;
    for (let i = 0; i < 4000; i++) {
      const r = g.rollCrate();
      if (r === 'gatling') guns++;
      else ammo++;
    }
    expect(guns / (guns + ammo)).toBeGreaterThan(0.035);
    expect(guns / (guns + ammo)).toBeLessThan(0.065);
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

  it('整局下來帳本總數等於各來源加總，且彩票等於擊殺所得', () => {
    for (const seed of [1, 2, 3]) {
      const { g, log } = play(seed);
      expect(g.phase).toBe('over');
      const l = p(g).ledger;
      const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
      expect(sum(l.bySource('ammo'))).toBe(l.ammo);
      expect(sum(l.bySource('tickets'))).toBe(l.tickets);
      const won = log.map((s) => JSON.parse(s) as GameEvent);
      expect(of(won, 'kill').reduce((a, e) => a + e.tickets, 0)).toBe(l.tickets);
    }
  });
});
