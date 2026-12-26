import { describe, expect, it } from 'vitest';
import { SCENES, type GameConfig, type MonsterKind } from '../src/config';
import { SLOPE } from '../src/config/hill';
import { Dragon } from '../src/core/boss';
import { Game } from '../src/core/game';
import { centerOf, project } from '../src/core/geometry';
import { createRng } from '../src/core/rng';
import type { Aim, PlayerInput, Target } from '../src/core/types';
import { fire, idle, of, p, run, SKY } from './helpers';

const HILL = SCENES.hill;
/** 山城，但不會自己出怪，天燈也不齊放 */
const calm = (over: Partial<GameConfig> = {}): GameConfig => ({
  ...HILL, spawn: { ...HILL.spawn, cap: 0 }, airdrop: { ...HILL.airdrop, every: Infinity }, train: undefined, prefillSeconds: 0, ...over,
});
const quietGame = (over: Partial<GameConfig> = {}, seed = 1) => new Game({ seed, config: calm(over) });
const at = (t: Target): PlayerInput => ({ ...centerOf(t, HILL.camera), trigger: true, coin: false });
const routeOf = (kind: MonsterKind | 'crate', door = false) => HILL.routes!.find((r) => !!r.door === door && r.kinds.includes(kind))!;
/** 一直打到牠倒下，回傳過程中的事件 */
const beat = (g: Game, t: Target) => run(g, 6, () => (g.targets.includes(t) ? at(t) : { ...SKY, trigger: false, coin: false }));

describe('山城的路線', () => {
  it('從石階頂端一路走到廣場，中途不會往上走', () => {
    const g = quietGame();
    const t = g.enter('tourist', HILL.routes![0]!, 0.5);
    expect([t.y, t.dist]).toEqual([SLOPE.top.y, SLOPE.top.dist]);
    let [y, dist] = [t.y, t.dist];
    let seconds = 0;
    while (g.targets.includes(t) && seconds < 40) {
      run(g, 1 / 60, idle);
      expect(t.y).toBeLessThanOrEqual(y + 1e-9);
      expect(t.dist).toBeLessThanOrEqual(dist + 1e-9);
      [y, dist] = [t.y, t.dist];
      seconds += 1 / 60;
    }
    expect(t.y).toBe(0);
    expect(seconds).toBeGreaterThan(12);
    expect(seconds).toBeLessThan(20);
  });

  it('除了天燈，走過石階時腳都踩在階面上', () => {
    const { foot, ledge, back, top } = SLOPE;
    const ground = (d: number) => (d <= foot.dist ? 0 : d <= ledge.dist ? ((d - foot.dist) / (ledge.dist - foot.dist)) * ledge.y : d <= back.dist ? ledge.y : ledge.y + ((d - back.dist) / (top.dist - back.dist)) * (top.y - ledge.y));
    for (const r of HILL.routes!) {
      if (r.kinds.includes('lantern')) continue;
      for (const rail of r.rails) for (const s of rail) if (Math.abs(s.x) <= SLOPE.half || s.y > 0) expect(s.y).toBeCloseTo(ground(s.dist), 6);
    }
  });

  it('礦車從左邊坑口開到右邊坑口，直式手機也有一大段看得到', () => {
    const [rail] = routeOf('crate').rails;
    const [from, to] = [rail[0]!, rail.at(-1)!].map((s) => project(s.x, s.dist, s.y, HILL.camera));
    expect(from!.u).toBeLessThan(-320);
    expect(to!.u).toBeGreaterThan(320);
    expect(from!.v).toBeCloseTo(to!.v);
    // 看得到的時間
    expect((640 * rail[0]!.dist) / HILL.crate.pace).toBeGreaterThan(4);
  });

  it('每種會出現的怪和箱子都有路線可走', () => {
    for (const kind of [...Object.keys(HILL.spawn.weights), 'crate'] as (MonsterKind | 'crate')[]) expect(routeOf(kind)).toBeDefined();
  });
});

describe('天燈怪', () => {
  it('往天上飄，飄出畫面才離場', () => {
    const g = quietGame();
    const t = g.enter('lantern', routeOf('lantern'), 0.5);
    const start = t.y;
    run(g, 3, idle);
    expect(t.y).toBeGreaterThan(start + 300);
    run(g, 20, idle);
    expect(g.targets).toHaveLength(0);
    // 離場的高度在 16:9 畫面的上緣（v = -262）之外
    expect(project(t.x, t.dist, t.y, HILL.camera).v).toBeLessThan(-262);
  });

  it('打下來會著火掉落，燒到正下方的怪，不會燒到天上的', () => {
    const g = quietGame();
    const t = g.spawn('lantern', { x: 0, y: 700, dist: 1.6 });
    t.walk = { path: [{ x: 0, y: 0, dist: 1.6 }, { x: 0, y: 1200, dist: 1.6 }], leg: 1 };
    const below = g.spawn('miner', { x: 60, y: 0, dist: 1.7 });
    const above = g.spawn('miner', { x: 60, y: 900, dist: 1.7 });
    const ev = run(g, 0.7, () => (g.targets.includes(t) ? at(t) : idle));
    expect(of(ev, 'kill')).toMatchObject([{ kind: 'lantern', tickets: HILL.monsters.lantern.tickets }]);
    const [fall] = of(ev, 'fall');
    expect(fall).toMatchObject({ ground: 0 });
    expect(fall!.seconds).toBeCloseTo(fall!.y / HILL.drop.speed);
    ev.push(...run(g, 1.5, idle));
    expect(of(ev, 'explode')).toMatchObject([{ y: 0, small: HILL.drop.radius }]);
    expect(below.hp).toBe(HILL.monsters.miner.hp - HILL.drop.damage);
    expect(above.hp).toBe(HILL.monsters.miner.hp);
  });

  it('從平台升空的，掉回平台的高度', () => {
    const g = quietGame();
    const route = HILL.routes!.find((r) => r.kinds.includes('lantern') && r.rails[0][0]!.y > 0)!;
    const t = g.enter('lantern', route, 0.5);
    run(g, 1.5, idle);
    const ev = beat(g, t);
    expect(of(ev, 'explode')[0]!.y).toBe(SLOPE.ledge.y);
  });

  it('天燈齊放：時間到才從每個地方一起升空，之後會再來', () => {
    const lit = { ...HILL.train!, first: 1 };
    const g = quietGame({ train: lit });
    const doors = HILL.routes!.filter((r) => r.door).length;
    const ev = run(g, 1 + lit.arrive + lit.open + 0.2, idle);
    expect(of(ev, 'train').map((e) => e.stage)).toEqual(['arrive', 'open', 'leave']);
    expect(of(ev, 'spawn').map((e) => e.kind)).toEqual(Array(doors * lit.crowd).fill('lantern'));
    expect(of(run(g, lit.leave + lit.away + lit.arrive + lit.open, idle), 'spawn')).toHaveLength(doors * lit.crowd);
  });
});

describe('鞭炮人', () => {
  it('倒下後連炸三次，一次比一次遠', () => {
    // 大胃王站著不動，距離才固定
    const g = quietGame({ monsters: { ...HILL.monsters, fat: { ...HILL.monsters.fat, cross: Infinity } } });
    const t = g.spawn('cracker', { x: 0, y: 0, dist: 1.5 });
    const [near, mid, far] = HILL.crackle.radius.map((r, i) => g.spawn('fat', { x: (i % 2 ? 1 : -1) * (r - 10), y: 0, dist: 1.5 }));
    const out = g.spawn('fat', { x: HILL.crackle.radius[2]! + 20, y: 0, dist: 1.5 });
    const ev = beat(g, t);
    expect(of(ev, 'explode').map((e) => e.small)).toEqual(HILL.crackle.radius);
    const lost = (m: Target) => HILL.monsters.fat.hp - m.hp;
    expect([near, mid, far, out].map((m) => lost(m!))).toEqual([6, 4, 2, 0]);
  });
});

describe('舞獅', () => {
  it('停一下再往前撲，平均速度等於設定值', () => {
    const g = quietGame();
    const t = g.enter('lion', HILL.routes![0]!, 0.5);
    const [rest, leap] = HILL.monsters.lion.pounce!;
    const moved: number[] = [];
    let far = 0;
    const cycle = Math.round((rest + leap) * 60);
    for (let i = 0; i < cycle * 4; i++) {
      const [x, y, dist] = [t.x, t.y, t.dist];
      run(g, 1 / 60, idle);
      const d = Math.hypot(t.x - x, t.y - y, (t.dist - dist) * HILL.street.depthScale);
      moved.push(d);
      far += d;
    }
    expect(moved.filter((d) => d === 0).length / moved.length).toBeCloseTo(rest / (rest + leap), 1);
    expect(far / ((cycle * 4) / 60)).toBeCloseTo(HILL.monsters.lion.pace!, -1);
  });
});

describe('煙火砲', () => {
  const armed = () => {
    const g = quietGame();
    g.giveWeapon(p(g), 'firework');
    return g;
  };

  it('打中的扣滿，圈內其他的各扣一點，圈外不受影響', () => {
    const g = armed();
    const hit = g.spawn('fat', { x: 0, y: 0, dist: 1.5 });
    const near = g.spawn('fat', { x: 150, y: 0, dist: 1.6 });
    const far = g.spawn('fat', { x: 480, y: 0, dist: 1.6 });
    const ev = run(g, 1 / 60, () => at(hit));
    expect(of(ev, 'firework')).toHaveLength(1);
    expect([hit, near, far].map((t) => HILL.monsters.fat.hp - t.hp)).toEqual([HILL.weapons.firework.damage, HILL.firework.damage, 0]);
  });

  it('沒打中怪也會炸開，擦邊的照樣受傷', () => {
    const g = armed();
    const t = g.spawn('fat', { x: 0, y: 0, dist: 1.5 });
    const { u, v } = centerOf(t, HILL.camera);
    const beside = u + (t.w / 2) / t.dist + HILL.aimRadius + 20;
    const ev = run(g, 1 / 60, { u: beside, v, trigger: true, coin: false });
    expect(of(ev, 'shot')[0]!.bullets[0]!.hit).toBeUndefined();
    expect(t.hp).toBe(HILL.monsters.fat.hp - HILL.firework.damage);
  });

  it('山城最常拿到，別的場景最多一份', () => {
    for (const [id, { special }] of Object.entries(SCENES)) expect(special.guns.filter((g) => g === 'firework').length).toBeLessThanOrEqual(id === 'hill' ? 3 : 1);
    expect(HILL.special.guns.filter((g) => g === 'firework')).toHaveLength(3);
  });
});

describe('花燈龍', () => {
  const summon = (over: Partial<GameConfig> = {}) => {
    const g = quietGame({ boss: { ...HILL.boss, every: 1 }, ...over });
    run(g, 1.1, fire);
    const boss = g.boss as Dragon;
    expect(boss).toBeInstanceOf(Dragon);
    expect(boss.stage).toBe('enter');
    run(g, HILL.boss.enterSeconds, idle);
    expect(boss.stage).toBe('tap');
    return { g, boss };
  };
  const aimAt = (boss: Dragon): PlayerInput => ({ ...(boss.open[0] ?? SKY), trigger: true, coin: false });

  it('只有亮的燈籠打得中；射中就熄掉，換隔開的另一節亮', () => {
    const { g, boss } = summon();
    const { ammo } = p(g).ledger;
    for (let i = 0; i < HILL.dragon.need - 1; i++) {
      expect(boss.lit.filter(Boolean)).toHaveLength(HILL.dragon.lit);
      const was = [...boss.lit];
      const [hit] = of(run(g, 1 / HILL.dragon.rate, () => aimAt(boss)), 'bossHit');
      expect(hit).toMatchObject({ hits: i + 1, tickets: HILL.dragon.tickets });
      expect(was[hit!.arm!]).toBe(true);
      expect(boss.lit[hit!.arm!]).toBe(false);
      expect(Math.abs(boss.lit.findIndex((on, j) => on && !was[j]) - hit!.arm!)).toBeGreaterThan(2);
    }
    expect(p(g).ledger.ammo).toBe(ammo);
  });

  it('暗的燈籠射不中', () => {
    const { g, boss } = summon();
    boss.lit.fill(false);
    boss.lit[0] = true;
    const last = HILL.dragon.segments - 1;
    const clear = () => Math.hypot(boss.spot(0).u - boss.spot(last).u, boss.spot(0).v - boss.spot(last).v) > HILL.dragon.r + HILL.aimRadius;
    const ev = run(g, 2, () => ({ ...boss.spot(last), trigger: clear(), coin: false }));
    expect(of(ev, 'shot').length).toBeGreaterThan(3);
    expect(of(ev, 'bossHit')).toHaveLength(0);
  });

  it('準星停著不動打不倒，一定要追著射', () => {
    const hits = (aim: (b: Dragon) => Aim, seed: number) => {
      const boss = new Dragon(HILL, createRng(seed));
      boss.begin();
      for (let i = 0; boss.active; i++) {
        boss.tick(1 / 60);
        if (boss.stage === 'tap' && i % (60 / boss.rate) === 0 && boss.shoot(aim(boss)) !== undefined) boss.hit();
      }
      return boss.hits;
    };
    const seeds = Array.from({ length: 12 }, (_, i) => i + 1);
    for (let u = -270; u <= 270; u += 30) {
      for (let v = -60; v <= 240; v += 30) {
        const each = seeds.map((s) => hits(() => ({ u, v }), s));
        expect(each.reduce((a, b) => a + b) / each.length, `${u},${v}`).toBeLessThan(HILL.dragon.need * 0.75);
      }
    }
    for (const s of seeds) expect(hits((b) => b.open[0]!, s)).toBe(HILL.dragon.need);
  });

  it('射龍頭沒有用', () => {
    const { g, boss } = summon();
    // 只留龍頭附近沒有燈籠的時候才射
    const away = () => boss.open.every((s) => Math.hypot(s.u - boss.spot(-1).u, s.v - boss.spot(-1).v) > HILL.dragon.r + HILL.aimRadius);
    const ev = run(g, 3, () => ({ ...boss.spot(-1), trigger: away(), coin: false }));
    expect(of(ev, 'shot').length).toBeGreaterThan(3);
    expect(of(ev, 'bossHit')).toHaveLength(0);
  });

  it('打滿十節擊破，多拿彩票並點亮一盞燈；街道從頭到尾停住', () => {
    const { g, boss } = summon();
    const t = g.spawn('tourist', { x: 0, y: 0, dist: 1.5 });
    t.walk = { path: [{ x: 0, y: 0, dist: 1 }], leg: 0 };
    const before = p(g).ledger.tickets;
    const ev = run(g, 5, () => (boss.active ? aimAt(boss) : idle));
    expect(of(ev, 'boss').map((e) => e.stage)).toEqual(['broken']);
    expect(p(g).ledger.tickets - before).toBe(HILL.dragon.need * HILL.dragon.tickets + HILL.dragon.bonus);
    expect(g.jackpot.lamps).toBe(1);
  });

  it('越打游得越快，時間到就飛走', () => {
    const { g, boss } = summon();
    const slow = boss.pace;
    run(g, 0.6, () => aimAt(boss));
    expect(boss.hits).toBeGreaterThan(1);
    expect(boss.pace).toBeGreaterThan(slow);
    const ev = run(g, HILL.dragon.seconds, idle);
    expect(of(ev, 'boss').map((e) => e.stage)).toEqual(['gone']);
  });

  it('每一節全程都在直式手機看得到的範圍內，不會躲到計分板後面', () => {
    const { boss } = summon();
    const { r } = HILL.dragon;
    for (let i = 0; i < 6000; i++) {
      boss.swum = i / 50;
      const { u, v } = boss.spot(-1);
      expect(Math.abs(u) + r).toBeLessThan(320);
      expect(v - r).toBeGreaterThan(-100);
      expect(v + r).toBeLessThan(305);
    }
  });
});
