import { describe, expect, it } from 'vitest';
import { CONFIG, SCENES, type GameConfig, type MonsterKind, type SpecialWeapon } from '../src/config';
import { Bot } from '../src/core/bot';
import { Game } from '../src/core/game';
import { centerOf, facesLeft, pickTarget } from '../src/core/geometry';
import type { Aim, Target } from '../src/core/types';
import { at, idle, of, p, quiet, run, SKY } from './helpers';

const { weak, monsters } = CONFIG;
const BIG = (Object.keys(monsters) as MonsterKind[]).filter((k) => monsters[k].weak);
const make = (over: Partial<GameConfig> = {}) => new Game({ seed: 1, config: quiet({ weak, ...over }) });
const shoot = ({ u, v }: Aim) => ({ u, v, trigger: true, coin: false });
const hits = (g: Game) => of(g.drainEvents(), 'hit');

describe('大怪弱點', () => {
  it('張數標在頭上的大怪和礦工都有弱點，小怪、算命仙和飛很快的招牌沒有', () => {
    for (const [kind, spec] of Object.entries(monsters)) expect(!!spec.weak, kind).toBe(kind !== 'seer' && kind !== 'sign' && spec.hp > 4);
  });

  it.each(BIG)('%s：打中弱點扣兩倍，打中身體中央照舊', (kind) => {
    const g = make();
    const t = g.spawn(kind, { x: 0, dist: 1.6 });
    g.step([shoot(g.weakOf(t)!)]);
    expect(hits(g)).toMatchObject([{ id: t.id, damage: 2, weak: true }]);
    expect(t.hp).toBe(monsters[kind].hp - 2);
    const other = make();
    const body = other.spawn(kind, { x: 0, dist: 1.6 });
    other.step([at(body)]);
    const [hit] = hits(other);
    expect(hit!.damage).toBe(1);
    expect(hit).not.toHaveProperty('weak');
  });

  it.each(['harbor', 'station', 'hill'] as const)('%s：每一種大怪的弱點都打得中，而且在自己身上', (scene) => {
    const config = { ...SCENES[scene], train: undefined, prefillSeconds: 0, spawn: { ...SCENES[scene].spawn, cap: 0 } };
    const kinds = BIG.filter((k) => k in config.spawn.weights);
    expect(kinds.length).toBeGreaterThan(1);
    for (const kind of kinds) {
      const g = new Game({ seed: 1, config });
      const t = config.routes ? g.enter(kind, config.routes.find((r) => r.kinds.includes(kind))!, 0.5) : g.spawn(kind, { x: 0, dist: 2 });
      run(g, 1.5, idle);
      const spot = g.weakOf(t)!;
      expect(pickTarget([t], spot.u, spot.v, 0, config.camera), kind).toBe(t);
      const { hp } = t;
      g.step([shoot(spot)]);
      expect(hits(g).filter((e) => e.player === 0), kind).toMatchObject([{ weak: true }]);
      expect(t.hp, kind).toBe(hp - 2);
    }
  });

  it('圈外不算，圈邊有一點容許誤差', () => {
    const g = make();
    const t = g.spawn('fat', { x: 0, dist: 1.6 });
    const damage = (gap: number) => {
      run(g, 0.3, idle);
      const { u, v, r } = g.weakOf(t)!;
      g.step([shoot({ u, v: v + r + gap })]);
      return hits(g)[0]!.damage;
    };
    expect(damage(weak.slack - 1)).toBe(2);
    expect(damage(weak.slack + 1)).toBe(1);
  });

  it('面向左邊時，弱點換到另一側', () => {
    const face = (toX: number) => {
      const g = make();
      const t: Target = g.spawn('lion', { x: 0, dist: 1.6 });
      t.walk = { path: [{ x: toX, y: 0, dist: 1.6 }], leg: 0 };
      return [facesLeft(t), g.weakOf(t)!.u] as const;
    };
    const [[right, a], [left, b]] = [face(500), face(-500)];
    expect([right, left]).toEqual([false, true]);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeCloseTo(-a);
  });

  it('河豚變大，弱點也跟著變大', () => {
    const g = make();
    const t = g.spawn('puffer', { x: 0, dist: 1.6 });
    const { r } = g.weakOf(t)!;
    while (t.hp > 2) run(g, 0.1, () => at(t));
    expect(g.weakOf(t)!.r).toBeGreaterThan(r * 1.4);
  });

  it('散彈槍只有落在弱點上的那幾顆加倍，其他照算', () => {
    const g = make();
    g.giveWeapon(p(g), 'shotgun');
    const t = g.spawn('fat', { x: 0, dist: 1.6 });
    g.drainEvents();
    g.step([shoot(g.weakOf(t)!)]);
    const ev = hits(g);
    expect(ev.some((e) => e.weak && e.damage === 2)).toBe(true);
    expect(ev.some((e) => !e.weak && e.damage === 1)).toBe(true);
  });

  it('隊友打中弱點不加倍', () => {
    const g = new Game({ seed: 1, allies: 3, config: quiet({ weak }) });
    for (const x of [-300, 0, 300]) g.spawn('fat', { x, dist: 2 });
    const ev = of(run(g, 20, idle), 'hit');
    expect(ev.length).toBeGreaterThan(5);
    expect(ev.every((e) => e.player > 0 && e.damage === 1 && !e.weak)).toBe(true);
  });

  it('越準的玩家越常打中弱點', () => {
    const rate = (accuracy: number) => {
      const g = new Game({ seed: 3 });
      const bot = new Bot(5, accuracy);
      let [n, all] = [0, 0];
      while (g.phase === 'playing' && g.time < 200) {
        g.step([bot.input(g, p(g))]);
        for (const e of of(g.drainEvents(), 'hit')) if (e.player === 0) [n, all] = [n + Number(!!e.weak), all + 1];
      }
      return n / all;
    };
    expect(rate(0.45)).toBeGreaterThan(0.03);
    expect(rate(0.95)).toBeGreaterThan(rate(0.45) * 1.3);
  });
});

describe('武器進化', () => {
  const guns = Object.keys(CONFIG.evolve.weapons) as SpecialWeapon[];

  it.each(guns)('%s：第二次拿到就變成特別版，之後每次都是', (gun) => {
    const g = make();
    const got = () => { g.giveWeapon(p(g), gun); return of(g.drainEvents(), 'weapon')[0]!; };
    expect(got()).toEqual({ type: 'weapon', player: 0, weapon: gun });
    expect(g.evolved(p(g))).toBe(false);
    expect(got()).toEqual({ type: 'weapon', player: 0, weapon: gun, evolved: true, now: true });
    expect(g.evolved(p(g))).toBe(true);
    expect(got()).toEqual({ type: 'weapon', player: 0, weapon: gun, evolved: true });
  });

  it('不同的武器分開算；時間到換回普通槍，下次拿到仍是特別版', () => {
    const g = make({ shotsPerCoin: 1000 });
    g.giveWeapon(p(g), 'gatling');
    g.giveWeapon(p(g), 'shotgun');
    expect(g.evolved(p(g))).toBe(false);
    g.giveWeapon(p(g), 'gatling');
    expect(g.evolved(p(g))).toBe(true);
    run(g, CONFIG.special.seconds + 0.1, { ...SKY, trigger: true, coin: false });
    expect([p(g).weapon, g.evolved(p(g))]).toEqual(['pistol', false]);
    g.giveWeapon(p(g), 'gatling');
    expect(g.evolved(p(g))).toBe(true);
  });

  it('特別版送的子彈和時間不變，每一槍仍然只用一發', () => {
    const g = make();
    g.giveWeapon(p(g), 'gatling');
    const before = p(g).ledger.ammo;
    g.giveWeapon(p(g), 'gatling');
    expect(p(g).ledger.ammo - before).toBe(CONFIG.special.ammo.gatling);
    expect(p(g).weaponLeft).toBe(CONFIG.special.seconds);
    const { ammo } = p(g).ledger;
    const shots = of(run(g, 1, { ...SKY, trigger: true, coin: false }), 'shot');
    expect(shots[0]).toMatchObject({ evolved: true });
    expect(shots[0]!.bullets).toHaveLength(5);
    expect(ammo - p(g).ledger.ammo).toBe(shots.length);
  });

  it('閃電槍電到 7 隻、冰爆槍凍 8 隻、煙火砲的圈更大', () => {
    const wall = (gun: SpecialWeapon, times: number) => {
      const g = make({ monsters: { ...monsters, fat: { ...monsters.fat, hp: 1000 } } });
      const main = g.spawn('fat', { x: 0, dist: 1.6 });
      for (let i = 1; i <= 12; i++) g.spawn('fat', { x: (i % 2 ? 1 : -1) * i * 14, dist: 1.6 + i / 100 });
      for (let i = 0; i < times; i++) g.giveWeapon(p(g), gun);
      g.drainEvents();
      g.step([at(main)]);
      return { g, ev: g.drainEvents() };
    };
    expect(of(wall('lightning', 1).ev, 'chain')[0]!.to).toHaveLength(4);
    expect(of(wall('lightning', 2).ev, 'chain')[0]!.to).toHaveLength(7);
    const cold = wall('ice', 2);
    expect(of(cold.ev, 'freeze')[0]).toMatchObject({ evolved: true });
    expect(cold.g.targets.filter((t) => t.frozen).length).toBeGreaterThan(wall('ice', 1).g.targets.filter((t) => t.frozen).length);
    expect(of(wall('firework', 2).ev, 'firework')[0]).toMatchObject({ evolved: true });
    expect(CONFIG.evolve.firework.radius).toBeGreaterThan(CONFIG.firework.radius);
    expect(CONFIG.evolve.chain.count).toBeGreaterThan(CONFIG.chain.count);
  });

  it('整晚只用散彈槍的規則：手上那把就算一次，第一次補給就進化', () => {
    const g = make({ only: 'shotgun' });
    expect(g.evolved(p(g))).toBe(false);
    g.giveWeapon(p(g), 'shotgun');
    expect(g.evolved(p(g))).toBe(true);
    run(g, 30, idle);
    expect([p(g).weapon, g.evolved(p(g))]).toEqual(['shotgun', true]);
  });

  it('每一局重新算；隊友不受影響', () => {
    const g = new Game({ seed: 1, allies: 3, config: quiet({ only: 'shotgun' }) });
    g.giveWeapon(p(g), 'shotgun');
    expect(g.players.slice(1).every((m) => !g.evolved(m) && m.guns.size === 0)).toBe(true);
    expect(make().players[0]!.guns.size).toBe(0);
  });

  it('特別版打得比較快倒：站在同一群怪前面，傷害都比原版高', () => {
    const power = (gun: SpecialWeapon, times: number) => {
      const g = make({ shotsPerCoin: 1000, monsters: { ...monsters, fat: { ...monsters.fat, hp: 100000 } } });
      const main = g.spawn('fat', { x: 0, dist: 1.8 });
      for (let i = 1; i <= 10; i++) g.spawn('fat', { x: (i % 2 ? 1 : -1) * i * 45, dist: 1.8 + i / 50 });
      for (let i = 0; i < times; i++) g.giveWeapon(p(g), gun);
      g.drainEvents();
      return of(run(g, 3, () => shoot(centerOf(main))), 'hit').reduce((n, e) => n + e.damage, 0);
    };
    for (const gun of guns) {
      const ratio = power(gun, 2) / power(gun, 1);
      expect(ratio, gun).toBeGreaterThan(1.2);
      expect(ratio, gun).toBeLessThan(2.6);
    }
  });
});
