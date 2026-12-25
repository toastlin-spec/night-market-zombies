import { describe, expect, it } from 'vitest';
import { CONFIG, SCENES, type GameConfig, type MonsterKind } from '../src/config';
import { floor } from '../src/config/station';
import { Bot } from '../src/core/bot';
import { Game } from '../src/core/game';
import { centerOf, inCircle, isMonster, pickTarget, project, rectOf } from '../src/core/geometry';
import type { PlayerInput, Target } from '../src/core/types';
import { idle, of, p, plain, run } from './helpers';

const STATION = SCENES.station;
/** 車站，但不會自己出怪，列車也不來 */
const calm = (over: Partial<GameConfig> = {}): GameConfig => ({
  ...STATION, spawn: { ...STATION.spawn, cap: 0 }, airdrop: { ...STATION.airdrop, every: Infinity }, train: undefined, prefillSeconds: 0, ...plain, ...over,
});
const at = (t: Target): PlayerInput => ({ ...centerOf(t, STATION.camera), trigger: true, coin: false });
const quietGame = (over: Partial<GameConfig> = {}, seed = 1) => new Game({ seed, config: calm(over) });

describe('斜上方鏡頭', () => {
  it('正面鏡頭是 eye 470、tilt 0，數字和以前相同', () => {
    expect(CONFIG.camera).toEqual({ eye: 470, tilt: 0 });
    expect(project(200, 2, 100, CONFIG.camera)).toEqual(project(200, 2, 100));
  });

  it('越近越低、越大，前後大小差不到兩倍', () => {
    const [near, far] = [floor(1100, 1100), floor(100, 200)];
    const [a, b] = [project(near.x, near.dist, 0, STATION.camera), project(far.x, far.dist, 0, STATION.camera)];
    expect(a.v).toBeGreaterThan(b.v);
    expect(a.s / b.s).toBeGreaterThan(1.3);
    expect(a.s / b.s).toBeLessThan(2);
  });

  it('月台往右下延伸，樓梯那面牆往左下延伸', () => {
    const seen = (a: number, b: number) => { const s = floor(a, b); return project(s.x, s.dist, s.y, STATION.camera); };
    expect(seen(1200, 0).u).toBeGreaterThan(seen(0, 0).u + 300);
    expect(seen(1200, 0).v).toBeGreaterThan(seen(0, 0).v + 80);
    expect(seen(0, 1200).u).toBeLessThan(seen(0, 0).u - 250);
    expect(seen(0, 1200).v).toBeGreaterThan(seen(0, 0).v + 80);
  });

  it('打得中自己的中心，爆炸圈也用同一個鏡頭', () => {
    const g = quietGame();
    const t = g.spawn('office', floor(700, 700));
    const { u, v } = centerOf(t, STATION.camera);
    const box = rectOf(t, STATION.camera);
    expect(box.top).toBeLessThan(v);
    expect(box.bottom).toBeGreaterThan(v);
    expect(pickTarget(g.targets, u, v, 0, STATION.camera)).toBe(t);
    expect(inCircle(g.targets, u, v, 5, STATION.camera)).toEqual([t]);
    const ev = run(g, 1, () => (g.targets.includes(t) ? at(t) : idle));
    expect(of(ev, 'kill')).toMatchObject([{ kind: 'office', tickets: 1 }]);
  });
});

describe('路線', () => {
  const plain: GameConfig['routes'] = [{ rails: [[floor(-500, 200, 400), floor(0, 200), floor(900, 900)], [floor(-500, 300, 400), floor(0, 300), floor(900, 900)]], kinds: ['office', 'lady', 'dog', 'rugby', 'crate'] }];

  it('從樓梯上走下來，高度連續下降到地面，走完就離場', () => {
    const g = quietGame({ routes: plain });
    const t = g.enter('office', plain![0]!, 0.5);
    expect(t.y).toBeCloseTo(floor(0, 0, 400).y);
    const heights = [t.y];
    let gone = 0;
    for (let i = 0; i < 60 * 30 && !gone; i++) {
      gone = of(run(g, 1 / 60, idle), 'escape').length;
      heights.push(t.y);
    }
    expect(gone).toBe(1);
    expect(g.targets).toHaveLength(0);
    for (let i = 1; i < heights.length; i++) {
      expect(heights[i]).toBeLessThanOrEqual(heights[i - 1]!);
      expect(heights[i - 1]! - heights[i]!).toBeLessThan(4);
    }
    expect(t.y).toBe(0);
    expect(t.x).toBeCloseTo(floor(900, 900).x);
  });

  it('每秒走的距離就是設定的步速', () => {
    const g = quietGame({ routes: plain });
    const t = g.enter('office', plain![0]!, 0);
    run(g, 8, idle);
    const a = { ...t };
    run(g, 1, idle);
    expect(Math.hypot(t.x - a.x, (t.dist - a.dist) * STATION.street.depthScale)).toBeCloseTo(STATION.monsters.office.pace!, 0);
  });

  it('三個一排：依序從同一個地方出來，走同一條線', () => {
    const g = quietGame({ routes: plain, spawn: { ...STATION.spawn, cap: 3, weights: { lady: 1 } } });
    const born = of(run(g, 3, idle), 'spawn');
    expect(born.map((e) => e.kind)).toEqual(['lady', 'lady', 'lady']);
    for (const e of born) expect([e.x, e.y, e.dist]).toEqual([born[0]!.x, born[0]!.y, born[0]!.dist]);
    const [a, b, c] = g.targets;
    expect(a!.y).toBeLessThan(b!.y);
    expect(b!.y).toBeLessThan(c!.y);
  });

  it('流浪狗一群四隻，走得比上班族快', () => {
    expect(STATION.monsters.dog.group).toBe(4);
    expect(STATION.monsters.dog.pace!).toBeGreaterThan(STATION.monsters.office.pace! * 1.8);
  });

  it('箱子三個一排，整局的補給量和夜市大街相同', () => {
    const count = (config: GameConfig) => {
      let n = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const g = new Game({ seed, config: { ...config, coins: 200, mission: { ...config.mission, need: { office: 9999, fat: 9999 } }, boss: { ...config.boss, every: Infinity }, rocket: { ...config.rocket, need: Infinity } } });
        // 對著天空開槍 60 秒，只數出現幾個箱子
        n += of(run(g, 60, () => ({ u: 0, v: -900, trigger: true, coin: p(g).ledger.ammo === 0 })), 'spawn').filter((e) => e.kind === 'crate').length;
      }
      return n / 12;
    };
    const [street, station] = [count(SCENES.street), count(STATION)];
    expect(station).toBeGreaterThan(street * 0.8);
    expect(station).toBeLessThan(street * 1.25);
  });

  it('每條路線都從畫面外、樓梯或車門開始，最後走出畫面下緣或兩側', () => {
    for (const { rails, door } of STATION.routes!) for (const rail of rails) {
      const seen = rail.map((s) => project(s.x, s.dist, s.y, STATION.camera));
      const first = seen[0]!;
      expect(door || rail[0]!.y > 0 || Math.abs(first.u) > 640).toBe(true);
      const last = seen.at(-1)!;
      const head = last.v - 268 * last.s;
      expect(head > 440 || Math.abs(last.u) > 640).toBe(true);
      expect(rails[0].length).toBe(rails[1].length);
    }
  });

  it('多數時間走在直式手機看得到的範圍', () => {
    const g = new Game({ seed: 4, config: STATION });
    let [seen, all] = [0, 0];
    for (let i = 0; i < 60; i++) {
      run(g, 1, idle);
      for (const t of g.targets) {
        const { u } = project(t.x, t.dist, t.y, STATION.camera);
        all++;
        if (Math.abs(u) <= 320) seen++;
      }
    }
    expect(seen / all).toBeGreaterThan(0.6);
  });
});

describe('車站的怪', () => {
  it('只出現這一關的怪，任務也只抽這些', () => {
    const seen = new Set<string>();
    const g = new Game({ seed: 3, config: STATION });
    for (const e of of(run(g, 150, idle), 'spawn')) if (isMonster(e.kind)) seen.add(e.kind);
    const own = ['bomb', 'dog', 'fat', 'lady', 'office', 'rugby', 'taxi'];
    expect([...seen].sort()).toEqual(own);
    const wanted = new Set<MonsterKind>();
    for (let seed = 1; seed <= 80; seed++) for (const it of p(new Game({ seed, config: calm() })).mission.items) wanted.add(it.kind);
    // 橄欖球員太少見，抽到會卡住
    expect([...wanted].sort()).toEqual(own.filter((k) => k !== 'rugby'));
  });

  it.each([['lady', 1], ['dog', 1], ['bomb', 4], ['taxi', 4], ['rugby', 5], ['fat', 8]] as const)('%s 打倒得 %i 張', (kind, tickets) => {
    const g = quietGame();
    const t = g.spawn(kind, floor(700, 700));
    const ev = run(g, 6, () => (g.targets.includes(t) ? at(t) : idle));
    expect(of(ev, 'kill')).toMatchObject([{ kind, tickets }]);
  });

  it('炸彈頭打倒時爆炸，波及旁邊的怪', () => {
    const g = quietGame();
    const t = g.spawn('bomb', floor(700, 700));
    t.hp = 1;
    g.spawn('office', floor(850, 700));
    const ev = run(g, 0.6, () => (g.targets.includes(t) ? at(t) : idle));
    expect(of(ev, 'explode')).toHaveLength(1);
    expect(of(ev, 'kill').map((e) => e.kind)).toEqual(['bomb', 'office']);
  });

  it('橄欖球員越打衝越快', () => {
    const g = quietGame();
    const route = STATION.routes!.find((r) => !r.door && r.kinds.includes('rugby'))!;
    const gap = (hp: number) => {
      const t = g.enter('rugby', route, 0.5);
      t.hp = hp;
      const from = { ...t };
      run(g, 0.5, idle);
      return Math.hypot(t.x - from.x, t.y - from.y, (t.dist - from.dist) * STATION.street.depthScale);
    };
    const slow = gap(STATION.monsters.rugby.hp);
    expect(gap(1)).toBeGreaterThan(slow * 2);
  });
});

describe('列車', () => {
  const only = (kinds: MonsterKind[]) => STATION.routes!.filter((r) => r.door).map((r) => ({ ...r, kinds }));
  const doors = (over: Partial<GameConfig> = {}) => quietGame({ train: { ...STATION.train!, first: 1 }, routes: only(['office']), spawn: { ...STATION.spawn, cap: 0 }, ...over });

  it('進站、開門、關門開走，然後再來一班', () => {
    const g = doors();
    const { first, arrive, open, leave, away } = STATION.train!;
    const stages = of(run(g, 1 + arrive + open + leave + away + arrive + 0.5, idle), 'train').map((e) => e.stage);
    expect(first).toBeGreaterThan(0);
    expect(stages).toEqual(['arrive', 'open', 'leave', 'away', 'arrive', 'open']);
  });

  it('只有開門時才有怪從車門出來，每個門都有', () => {
    const g = doors();
    const born: { stage: string; x: number }[] = [];
    for (let i = 0; i < 60 * 12; i++) for (const e of of(run(g, 1 / 60, idle), 'spawn')) born.push({ stage: g.train!.stage, x: e.x });
    expect(born.length).toBe(STATION.train!.crowd * STATION.routes!.filter((r) => r.door).length);
    expect(new Set(born.map((b) => b.stage))).toEqual(new Set(['open']));
  });

  it('大獎挑戰時列車和怪一起停住', () => {
    const g = doors();
    run(g, 1.5, idle);
    const { stage, left } = g.train!;
    g.jackpot.lamps = 3;
    run(g, 1.2, idle);
    expect(g.jackpot.active).toBe(true);
    const now = [g.train!.stage, g.train!.left];
    run(g, 1, idle);
    expect([g.train!.stage, g.train!.left]).toEqual(now);
    expect([stage, left]).not.toEqual(now);
  });

  it('前兩關沒有列車，也沒有路線', () => {
    for (const id of ['street', 'harbor'] as const) {
      expect(SCENES[id].train).toBeUndefined();
      expect(SCENES[id].routes).toBeUndefined();
      expect(new Game({ seed: 1, config: SCENES[id] }).train).toBeUndefined();
    }
  });
});

describe('冰爆槍', () => {
  const freezeOne = () => {
    const g = quietGame({ routes: STATION.routes });
    const route = STATION.routes!.find((r) => !r.door && r.kinds.includes('fat'))!;
    const t = g.enter('fat', route, 0.5);
    run(g, 5, idle);
    g.giveWeapon(p(g), 'ice');
    return { g, t };
  };

  it('打中就結冰，時間到才繼續走', () => {
    const { g, t } = freezeOne();
    const ev = run(g, 1 / 60, () => at(t));
    expect(of(ev, 'freeze')).toMatchObject([{ player: 0, ids: [t.id] }]);
    const { x, dist } = t;
    run(g, STATION.ice.seconds - 0.1, idle);
    expect([t.x, t.dist]).toEqual([x, dist]);
    run(g, 0.5, idle);
    expect([t.x, t.dist]).not.toEqual([x, dist]);
  });

  it('波及附近的怪，數量和範圍都有限', () => {
    const g = quietGame();
    const t = g.spawn('fat', floor(700, 700));
    const near = Array.from({ length: 8 }, (_, i) => g.spawn('taxi', floor(700 + 25 * (i + 1), 700)));
    const far = g.spawn('fat', floor(700, 700 + STATION.ice.radius + 60));
    g.giveWeapon(p(g), 'ice');
    const seen = { ...centerOf(t, STATION.camera) };
    // 大胃王被擋住，直接從範圍算
    const ev = run(g, 1 / 60, { ...seen, trigger: true, coin: false });
    const { ids } = of(ev, 'freeze')[0]!;
    expect(ids).toHaveLength(STATION.ice.count + 1);
    expect(ids).not.toContain(far.id);
    expect([t, ...near].filter((m) => m.frozen).map((m) => m.id).sort()).toEqual([...ids].sort());
  });

  it('空投有一半是冰爆槍；前兩關抽不到', () => {
    const roll = (id: 'street' | 'harbor' | 'station') => {
      const g = new Game({ seed: 9, config: SCENES[id] });
      return Array.from({ length: 600 }, () => g.rollGun()).filter((w) => w === 'ice').length / 600;
    };
    expect(roll('street')).toBe(0);
    expect(roll('harbor')).toBe(0);
    expect(roll('station')).toBeGreaterThan(0.42);
    expect(roll('station')).toBeLessThan(0.58);
  });
});

describe('算命仙', () => {
  const summon = (over: Partial<GameConfig> = {}) => {
    const g = quietGame({ boss: { ...STATION.boss, every: 1.5 }, ...over });
    const ev = run(g, 1.6, { u: 0, v: -900, trigger: true, coin: false });
    return { g, ev, seer: g.targets.find((t) => t.kind === 'seer')! };
  };

  it('射擊時間到就登場，街道不停，照常耗子彈', () => {
    const { g, ev, seer } = summon();
    expect(of(ev, 'boss')).toEqual([{ type: 'boss', stage: 'enter' }]);
    expect(seer).toBeDefined();
    expect(g.boss.active).toBe(false);
    const walker = g.enter('office', STATION.routes!.find((r) => !r.door)!, 0.5);
    const [from, { ammo }] = [walker.x, p(g).ledger];
    run(g, 0.5, { u: 0, v: -900, trigger: true, coin: false });
    expect(walker.x).not.toBe(from);
    expect(p(g).ledger.ammo).toBeLessThan(ammo);
  });

  it('每一槍打中他，水晶球放電一次，電到附近最多三隻', () => {
    const { g, seer } = summon();
    for (let i = 0; i < 5; i++) g.spawn('fat', { x: seer.x + 150 + i * 40, dist: seer.dist });
    g.giveWeapon(p(g), 'gatling');
    const ev = run(g, 1 / 60, () => at(seer));
    expect(of(ev, 'shot')[0]!.bullets.filter((b) => b.hit === seer.id).length).toBeGreaterThan(1);
    const shocks = of(ev, 'shock');
    expect(shocks).toHaveLength(1);
    expect(shocks[0]!.to).toHaveLength(STATION.seer.count);
  });

  it('電倒的怪算你的彩票', () => {
    const { g, seer } = summon();
    const t = g.spawn('dog', { x: seer.x + 200, dist: seer.dist });
    const ev = run(g, 1 / 60, () => at(seer));
    expect(of(ev, 'kill')).toMatchObject([{ player: 0, id: t.id, tickets: 1 }]);
  });

  it('打倒他得 12 張，點亮一盞燈籠', () => {
    const { g, seer } = summon();
    seer.hp = 1;
    const ev = run(g, 0.5, () => (g.targets.includes(seer) ? at(seer) : idle));
    expect(of(ev, 'kill')).toMatchObject([{ kind: 'seer', tickets: 12 }]);
    expect(of(ev, 'boss')).toEqual([{ type: 'boss', stage: 'broken' }]);
    expect(of(ev, 'lamp')).toHaveLength(1);
  });

  it('時間到沒打倒就消失，沒有燈籠', () => {
    const { g, seer } = summon();
    const ev = run(g, STATION.seer.stay, idle);
    expect(of(ev, 'boss')).toEqual([{ type: 'boss', stage: 'gone' }]);
    expect(of(ev, 'escape')).toEqual([{ type: 'escape', id: seer.id }]);
    expect(of(ev, 'lamp')).toHaveLength(0);
  });

  it('隊友不打他，波及也不算', () => {
    const g = new Game({ seed: 2, allies: 3, config: calm({ boss: { ...STATION.boss, every: 1 } }) });
    run(g, 1.2, { u: 0, v: -900, trigger: true, coin: false });
    const seer = g.targets.find((t) => t.kind === 'seer')!;
    const bomb = g.spawn('bomb', { x: seer.x + 260, dist: seer.dist });
    bomb.hp = 1;
    run(g, 6, idle);
    expect(g.targets).not.toContain(bomb);
    expect(seer.hp).toBe(STATION.monsters.seer.hp);
  });

  it('前兩關不會出現', () => {
    for (const id of ['street', 'harbor'] as const) expect(SCENES[id].boss.kind).not.toBe('seer');
  });
});

describe('任務獎勵', () => {
  it('兩種都是大隻的給 20 張，其他 10 張', () => {
    const { big } = STATION.mission;
    const seen = new Set<number>();
    for (let seed = 1; seed <= 60; seed++) {
      const g = quietGame({}, seed);
      const { mission } = p(g);
      const want = mission.items.every((i) => big.includes(i.kind)) ? 20 : 10;
      expect(mission.reward).toBe(want);
      seen.add(want);
      for (const it of mission.items) it.done = it.need;
      const [one] = mission.items;
      one!.done--;
      const t = g.spawn(one!.kind, floor(700, 700));
      t.hp = 1;
      const ev = run(g, 0.4, () => (g.targets.includes(t) ? at(t) : idle));
      expect(of(ev, 'mission')).toEqual([{ type: 'mission', player: 0, tickets: want }]);
      expect(p(g).ledger.bySource('tickets').mission).toBe(want);
    }
    expect(seen).toEqual(new Set([10, 20]));
  });

  it('前兩關永遠是 10 張', () => {
    for (const id of ['street', 'harbor'] as const) for (let seed = 1; seed <= 40; seed++) expect(p(new Game({ seed, config: SCENES[id] })).mission.reward).toBe(10);
  });
});

describe('整局', () => {
  it('三個隊友加機器人，每一局都會結束，也打得中', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const g = new Game({ seed, allies: 3, config: STATION });
      const bot = new Bot(seed, 0.65);
      while (g.phase === 'playing' && g.time < 600) g.step([bot.input(g, p(g))]);
      expect(g.phase).toBe('over');
      expect(p(g).ledger.tickets).toBeGreaterThan(60);
      for (const mate of g.players.slice(1)) expect(mate.ledger.tickets).toBeGreaterThan(5);
    }
  });
});
