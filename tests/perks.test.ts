import { describe, expect, it } from 'vitest';
import { CONFIG, type GameConfig, type PerkId } from '../src/config';
import { Game } from '../src/core/game';
import { at, fire, idle, of, p, quiet, run } from './helpers';

const PERKS = CONFIG.perks;
const make = (over: Partial<GameConfig> = {}, seed = 1, allies = 0) => new Game({ seed, allies, config: quiet({ perks: PERKS, combo: CONFIG.combo, ...over }) });
/** 完成一題任務，點亮一盞燈籠 */
const light = (g: Game) => {
  p(g).mission.items = [{ kind: 'office', need: 1, done: 0 }, { kind: 'rider', need: 1, done: 1 }];
  const t = g.spawn('office', { x: 0, dist: 2 });
  t.hp = 1;
  g.step([at(t)]);
  return g.drainEvents();
};
const pick = (g: Game, n = 0) => { g.step([{ ...idle, pick: n }]); return g.drainEvents(); };
const wall = (g: Game, x = 0, dist = 2) => {
  const t = g.spawn('fat', { x, dist });
  t.hp = 1000;
  return t;
};

describe('三選一強化', () => {
  it('燈籠亮後 0.7 秒出現三張不同的牌，街道停住', () => {
    const g = make({}, 1, 3);
    expect(of(light(g), 'lamp')).toHaveLength(1);
    expect(of(run(g, 0.6, idle), 'offer')).toEqual([]);
    const [offer] = of(run(g, 0.2, idle), 'offer');
    expect(new Set(offer!.cards).size).toBe(3);
    const t = wall(g);
    g.drainEvents();
    const before = [g.time, t.dist, p(g).ledger.ammo];
    expect(run(g, 5, fire)).toEqual([]);
    expect([g.time, t.dist, p(g).ledger.ammo]).toEqual(before);
    expect(g.offer!.cards).toEqual(offer!.cards);
  });

  it('剛出現的 0.6 秒不能選；選了不存在的牌不算；選好就繼續', () => {
    const g = make();
    light(g);
    run(g, 0.8, idle);
    const { cards } = g.offer!;
    expect(pick(g, 1)).toEqual([]);
    run(g, PERKS.guard, idle);
    expect(pick(g, 3)).toEqual([]);
    expect(pick(g, 1)).toEqual([{ type: 'perk', player: 0, perk: cards[1], level: 1 }]);
    expect(g.offer).toBeUndefined();
    const { time } = g;
    run(g, 1, idle);
    expect(g.time - time).toBeCloseTo(1);
  });

  it('第三盞先選強化，才輪到射氣球', () => {
    const g = make();
    g.jackpot.lamps = 2;
    light(g);
    run(g, 5, idle);
    expect([!!g.offer, g.jackpot.active]).toEqual([true, false]);
    pick(g);
    run(g, CONFIG.jackpot.pause + 0.1, idle);
    expect(g.jackpot.active).toBe(true);
  });

  it('導彈正在瞄準時先不出現', () => {
    const g = make();
    p(g).launcher.charge = CONFIG.rocket.need;
    light(g);
    run(g, 3, idle);
    expect([p(g).launcher.aiming, g.offer]).toEqual([true, undefined]);
    run(g, 5, idle);
    expect(g.offer).toBeDefined();
  });

  it('子彈和代幣都用完就不發牌，照常結算', () => {
    const g = make({ coins: 1 });
    p(g).ledger.spend('ammo', 'test', p(g).ledger.ammo - 1);
    light(g);
    expect(p(g).ledger.ammo + p(g).ledger.coins).toBe(0);
    const ev = run(g, 4, idle);
    expect(of(ev, 'offer')).toEqual([]);
    expect(g.phase).toBe('over');
  });

  it('同一張選到上限就不再出現；全部選滿後不再打斷', () => {
    const g = make();
    const total = PERKS.cards.reduce((n, id) => n + PERKS[id].max, 0);
    for (let i = 0; i < total; i++) {
      g.jackpot.lamps = 0;
      light(g);
      run(g, 1.5, idle);
      expect(g.offer!.cards.length).toBe(Math.min(3, p(g).perks.open.length));
      expect(pick(g)).toMatchObject([{ type: 'perk' }]);
      p(g).ledger.add('ammo', 'test', 20);
    }
    for (const id of PERKS.cards) expect(p(g).perks.level(id)).toBe(PERKS[id].max);
    g.jackpot.lamps = 0;
    expect(of(light(g), 'lamp')).toHaveLength(1);
    expect(of(run(g, 2, idle), 'offer')).toEqual([]);
  });

  it('發牌不影響出怪：同一個種子，有沒有牌組都出一樣的怪', () => {
    const born = (perks: GameConfig['perks']) => of(run(new Game({ seed: 9, config: { ...CONFIG, perks } }), 20, idle), 'spawn');
    expect(born(PERKS)).toEqual(born({ ...PERKS, cards: [] }));
  });
});

describe('每一張強化', () => {
  const give = (g: Game, ...ids: PerkId[]) => { for (const id of ids) g.givePerk(p(g), id); g.drainEvents(); };

  it('加菜子彈：立刻多 12 發', () => {
    const g = make();
    give(g, 'ammo');
    expect(p(g).ledger.ammo).toBe(CONFIG.shotsPerCoin + 12);
  });

  it('竹籤穿透：普通槍打中前面的怪，後面一隻也扣血；別的槍不會', () => {
    const g = make();
    const [front, back, last] = [wall(g, 0, 1.6), wall(g, 0, 2), wall(g, 0, 2.4)];
    const aim = at(last);
    g.step([aim]);
    expect([front.hp, back.hp]).toEqual([999, 1000]);
    give(g, 'pierce');
    run(g, 0.3, idle);
    g.step([aim]);
    expect([front.hp, back.hp, last.hp]).toEqual([998, 999, 1000]);
    g.giveWeapon(p(g), 'lightning');
    p(g).perks.taken.delete('chain');
    const chained = run(g, 0.1, aim).filter((e) => e.type === 'hit' && e.damage === CONFIG.weapons.lightning.damage);
    expect(chained).toHaveLength(1);
  });

  it('漏電延長線：打中 4 次電到旁邊 2 隻，升級後 2 次；旁邊沒有怪就先存著', () => {
    const g = make();
    give(g, 'chain');
    const t = wall(g);
    const shots = (n: number) => Array.from({ length: n }, () => { g.step([at(t)]); return [...g.drainEvents(), ...run(g, 0.25, idle)]; }).flat();
    expect(of(shots(6), 'chain')).toEqual([]);
    const near = [wall(g, 100), wall(g, 180), wall(g, 250)];
    expect(of(shots(1), 'chain')).toHaveLength(1);
    expect(near.map((n) => n.hp)).toEqual([999, 999, 1000]);
    expect(of(shots(3), 'chain')).toEqual([]);
    expect(of(shots(1), 'chain')).toHaveLength(1);
    give(g, 'chain');
    expect(of(shots(4), 'chain')).toHaveLength(2);
  });

  it('強力續攤：之後拿到的強力武器多用 2 秒，再選一次多 4 秒', () => {
    const g = make();
    give(g, 'long');
    g.giveWeapon(p(g), 'ice');
    expect(p(g).weaponLeft).toBe(CONFIG.special.seconds + 2);
    give(g, 'long');
    g.giveWeapon(p(g), 'ice');
    expect([p(g).weaponLeft, p(g).weaponSeconds]).toEqual([CONFIG.special.seconds + 4, CONFIG.special.seconds + 4]);
  });

  it('導彈外送：充能快四成', () => {
    const g = make({ combo: { steps: [] } });
    give(g, 'charge');
    const t = g.spawn('fat', { x: 0, dist: 2 });
    t.hp = 1;
    g.step([at(t)]);
    expect(p(g).launcher.charge).toBeCloseTo(8 * 1.4);
  });

  it('特大份導彈：圈子大一半，炸倒的每隻多 1 張', () => {
    const g = make();
    give(g, 'blast');
    expect(p(g).launcher.radius).toBe(CONFIG.rocket.radius * 1.5);
    const t = g.spawn('office', { x: 0, dist: 2 });
    p(g).launcher.flight = { ...at(t), left: 0.01 };
    g.step([idle]);
    expect(of(g.drainEvents(), 'kill')).toMatchObject([{ kind: 'office', tickets: 2 }]);
    expect(p(g).ledger.bySource('tickets')).toEqual({ office: 1, blast: 1 });
  });

  it('老手感：打空一次不斷，3 秒後才能再擋', () => {
    const g = make();
    give(g, 'steady');
    const t = wall(g);
    const shot = (aim = at(t)) => { g.step([aim]); run(g, 0.25, idle); };
    for (let i = 0; i < 3; i++) shot();
    shot(fire);
    expect([p(g).combo.count, p(g).combo.guard! > 2]).toEqual([3, true]);
    shot(fire);
    expect(p(g).combo.count).toBe(0);
    // 沒有連擊時打空，不會浪費擋下的機會
    run(g, 3, idle);
    shot(fire);
    expect(p(g).combo.guard).toBe(0);
  });

  it('隊友請客：隊友合計打倒 5 隻給 2 張，升級後 4 張', () => {
    const g = make({}, 1, 3);
    give(g, 'share');
    const feed = () => { for (let i = 0; i < 12; i++) g.spawn('office', { x: -330 + i * 60, dist: 2 }).hp = 1; };
    feed();
    const ev = run(g, 12, idle);
    const kills = of(ev, 'kill').length;
    expect(kills).toBeGreaterThanOrEqual(5);
    expect(of(ev, 'treat')).toHaveLength(Math.floor(kills / 5));
    expect(p(g).ledger.bySource('tickets')).toEqual({ share: 2 * Math.floor(kills / 5) });
    give(g, 'share');
    feed();
    expect(of(run(g, 12, idle), 'treat').every((e) => e.tickets === 4)).toBe(true);
  });
});
