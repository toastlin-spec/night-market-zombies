import { describe, expect, it } from 'vitest';
import { CONFIG, SCENES, type GameConfig, type SceneId } from '../src/config';
import { duoOf } from '../src/config/duo';
import { TeaBoss } from '../src/core/boss';
import { Game } from '../src/core/game';
import type { GameEvent, PlayerInput } from '../src/core/types';
import { at, fire, idle, of, quiet } from './helpers';

const make = (over: Partial<GameConfig> = {}, seed = 1) => new Game({ seed, playerCount: 2, config: quiet(over) });
const run2 = (g: Game, seconds: number, a: PlayerInput | (() => PlayerInput), b: PlayerInput | (() => PlayerInput)): GameEvent[] => {
  const out: GameEvent[] = [];
  const now = (x: PlayerInput | (() => PlayerInput)) => (typeof x === 'function' ? x() : x);
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    g.step([now(a), now(b)]);
    out.push(...g.drainEvents());
  }
  return out;
};
const coin = { ...idle, coin: true };
const [ONE, TWO] = [0, 1];
const drain = (g: Game, i: number, coins = 0) => {
  const { ledger } = g.players[i]!;
  ledger.spend('ammo', 'test', ledger.ammo);
  ledger.spend('coins', 'test', ledger.coins - coins);
};

describe('雙人：各打各的', () => {
  it('子彈、代幣、彩票、連擊分開算', () => {
    const g = make({ combo: CONFIG.combo });
    const t = g.spawn('office', { x: 0, dist: 1.5 });
    const ev = run2(g, 1, () => (g.targets.includes(t) ? at(t) : idle), idle);
    expect(of(ev, 'kill').map((e) => e.player)).toEqual([ONE]);
    const [a, b] = g.players as [Game['players'][0], Game['players'][0]];
    expect(a.ledger.tickets).toBe(1);
    expect(b.ledger.tickets).toBe(0);
    expect(a.ledger.ammo).toBeLessThan(b.ledger.ammo);
    expect(a.combo.best).toBeGreaterThan(0);
    expect(b.combo.best).toBe(0);
  });

  it('補給看兩個人合計的射擊時間', () => {
    const count = (b: PlayerInput) => {
      const g = make({ crate: { ...CONFIG.crate, every: 1.5 }, spawn: { ...CONFIG.spawn, weights: { rider: 1 } } });
      for (const p of g.players) p.ledger.add('ammo', 'test', 500);
      return of(run2(g, 20, fire, b), 'spawn').filter((e) => e.kind === 'crate').length;
    };
    expect(count(fire)).toBeGreaterThan(count(idle) * 1.6);
  });

  it('一個人先打完，另一個人可以繼續，都打完才結算', () => {
    const g = make();
    drain(g, ONE);
    drain(g, TWO);
    g.players[TWO]!.ledger.add('ammo', 'test', 10);
    run2(g, 1.5, fire, idle);
    expect(g.phase).toBe('playing');
    expect(g.players[TWO]!.ledger.ammo).toBe(10);
    const ev = run2(g, 5, idle, fire);
    expect(g.phase).toBe('over');
    expect(of(ev, 'over')).toHaveLength(1);
  });

  it('按住打珍奶魔王，兩個人各自累積，不會互相打斷', () => {
    const boss = new TeaBoss(CONFIG);
    boss.begin();
    boss.stage = 'tap';
    let [one, two] = [0, 0];
    for (let i = 0; i < 120; i++) {
      one += boss.strikes({ ...fire }, 1 / 60, ONE);
      two += boss.strikes({ ...idle, taps: i % 30 === 0 ? 1 : 0 }, 1 / 60, TWO);
    }
    expect(one).toBe(CONFIG.boss.holdRate * 2);
    expect(two).toBe(4);
  });
});

describe('雙人：借代幣', () => {
  it('自己沒代幣、子彈快用完時，投幣改用對方的一枚', () => {
    const g = make();
    drain(g, ONE);
    const { coins } = g.players[TWO]!.ledger;
    const ev = run2(g, 1 / 60, coin, idle);
    expect(of(ev, 'lend')).toEqual([{ type: 'lend', player: TWO, to: ONE }]);
    expect(of(ev, 'coin').map((e) => e.player)).toEqual([ONE]);
    expect(g.players[ONE]!.ledger.ammo).toBe(CONFIG.shotsPerCoin);
    expect(g.players[ONE]!.ledger.coins).toBe(0);
    expect(g.players[TWO]!.ledger.coins).toBe(coins - 1);
  });

  it('自己還有代幣就用自己的', () => {
    const g = make();
    drain(g, ONE, 1);
    const { coins } = g.players[TWO]!.ledger;
    expect(of(run2(g, 1 / 60, coin, idle), 'lend')).toHaveLength(0);
    expect(g.players[TWO]!.ledger.coins).toBe(coins);
  });

  it('子彈還夠時不能借，才不會一口氣拿光', () => {
    const g = make();
    drain(g, ONE);
    g.players[ONE]!.ledger.add('ammo', 'test', CONFIG.lowAmmo + 1);
    const { coins } = g.players[TWO]!.ledger;
    run2(g, 1 / 60, coin, idle);
    expect(g.players[TWO]!.ledger.coins).toBe(coins);
  });

  it('對方也沒有，或只有一個人玩時，什麼都不會發生', () => {
    const g = make();
    drain(g, ONE);
    drain(g, TWO);
    expect(run2(g, 1 / 60, coin, idle).filter((e) => e.type === 'coin' || e.type === 'lend')).toEqual([]);
    const solo = new Game({ seed: 1, config: quiet(), allies: 3 });
    drain(solo, ONE);
    solo.step([coin]);
    expect(solo.players[ONE]!.ledger.ammo).toBe(0);
  });
});

describe('雙人：一起得到的', () => {
  /** 直接把氣球全破前的狀態擺好 */
  const lastBalloon = (g: Game) => {
    while (!g.jackpot.ready) g.jackpot.light();
    while (g.jackpot.stage !== 'shoot') g.step([idle, idle]);
    g.jackpot.balloons.forEach((b, i) => { b.popped = i > 0; });
    const { u, v } = g.jackpot.spot(g.jackpot.balloons[0]!);
    g.drainEvents();
    return { ...fire, u, v };
  };

  it('氣球射破一輪會補滿，兩輪都破才有大獎', () => {
    const g = make({ jackpot: duoOf(CONFIG).jackpot });
    const shot = lastBalloon(g);
    const n = g.jackpot.balloons.length;
    expect(g.jackpot.total).toBe(n * 2);
    const ev = run2(g, 0.1, idle, shot);
    expect(of(ev, 'pop')).toHaveLength(1);
    expect(of(ev, 'jackpot')).toHaveLength(0);
    expect(g.jackpot.popped).toBe(n);
    expect(g.jackpot.balloons.some((b) => b.popped)).toBe(false);
    g.jackpot.balloons.forEach((b, i) => { b.popped = i > 0; });
    expect(of(run2(g, 0.5, idle, shot), 'jackpot').map((e) => e.stage)).toEqual(['won']);
    // 下一次挑戰從頭算
    while (!g.jackpot.ready) g.jackpot.light();
    while (g.jackpot.stage !== 'shoot') g.step([idle, idle]);
    expect(g.jackpot.popped).toBe(0);
  });

  it('大獎兩個人平分，不是最後射破的人全拿', () => {
    const g = make();
    g.jackpot.pot = 201;
    const ev = run2(g, 0.5, idle, lastBalloon(g));
    expect(of(ev, 'jackpot').filter((e) => e.stage === 'won')).toEqual([{ type: 'jackpot', stage: 'won', tickets: 202 }]);
    expect(g.players.map((p) => p.ledger.bySource('tickets').jackpot)).toEqual([101, 101]);
    expect(g.players.map((p) => p.ledger.bySource('tickets').balloon ?? 0)).toEqual([0, 1]);
  });

  it('擊破魔王的強化給選過最少的人，一樣多就給 1P', () => {
    const lamp = (setup: (g: Game) => void) => {
      const g = make({ boss: { ...CONFIG.boss, every: 0, breakHits: 1 }, perks: CONFIG.perks });
      setup(g);
      const ev = run2(g, 6, { ...fire, taps: 1 }, { ...fire, taps: 1 });
      return of(ev, 'lamp')[0]?.player;
    };
    expect(lamp(() => undefined)).toBe(ONE);
    expect(lamp((g) => g.givePerk(g.players[ONE]!, 'ammo'))).toBe(TWO);
  });

  it('只有輪到的人選牌才算', () => {
    const g = make({ perks: { ...CONFIG.perks, opening: 1 } });
    while (!g.offer) g.step([idle, idle]);
    expect(g.offer.player).toBe(ONE);
    run2(g, 1, idle, { ...idle, pick: 0 });
    expect(g.offer).toBeDefined();
    run2(g, 1 / 60, { ...idle, pick: 0 }, idle);
    expect(g.players[ONE]!.perks.taken.size).toBe(1);
    expect(g.players[TWO]!.perks.taken.size).toBe(0);
  });
});

describe('雙人的設定', () => {
  it.each(Object.keys(SCENES) as SceneId[])('%s：一位隊友、怪比較多、魔王比較耐打', (id) => {
    const [solo, duo] = [SCENES[id], duoOf(SCENES[id])];
    expect(duo.ally.seats).toHaveLength(1);
    expect(duo.spawn.every).toBeLessThan(solo.spawn.every);
    expect(duo.spawn.cap).toBeGreaterThan(solo.spawn.cap);
    expect(duo.boss.breakHits).toBeGreaterThan(solo.boss.breakHits);
    expect(duo.octopus.need).toBeGreaterThan(solo.octopus.need);
    expect(duo.dragon.need).toBeGreaterThan(solo.dragon.need);
    expect(duo.monsters.seer.hp).toBeGreaterThan(solo.monsters.seer.hp);
    expect(duo.perks.cards).not.toContain('share');
    // 只改雙人這份，單人的設定不能跟著變
    expect(solo.perks.cards).toContain('share');
    expect(solo.boss.breakHits).toBe(30);
    // 其他怪的血量和彩票一樣
    expect({ ...duo.monsters, seer: solo.monsters.seer }).toEqual(solo.monsters);
  });

  it('按得快就打得倒：珍奶魔王兩個人每秒各點 6 下，時間內夠', () => {
    const { boss } = duoOf(CONFIG);
    expect(boss.breakHits).toBeLessThanOrEqual(boss.tapSeconds * 6 * 2);
  });

  it('章魚燒同時亮的顆數比位置少兩顆以上，才換得了位置', () => {
    const { octopus, dragon } = duoOf(CONFIG);
    expect(octopus.spots.length - octopus.lit).toBeGreaterThanOrEqual(2);
    // 龍換一節亮時會避開前後兩節，要還有節可以亮
    expect(dragon.segments - dragon.lit).toBeGreaterThanOrEqual(4);
  });
});
