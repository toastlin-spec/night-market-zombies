import { describe, expect, it } from 'vitest';
import { SCENES, type MonsterKind, type SceneId } from '../src/config';
import { DAILY, dailyOf, RULES, type Daily, type RuleId } from '../src/config/daily';
import { Bot } from '../src/core/bot';
import { Game } from '../src/core/game';
import type { GameEvent } from '../src/core/types';
import { finishDaily, readProfile } from '../src/profile';
import { of, p } from './helpers';

const days = (n: number) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 11, 25 + i)).toISOString().slice(0, 10));
const game = (d: Daily) => new Game({ seed: d.seed, config: d.config, allies: d.allies, fair: true });
/** 用機器人打完一局，回傳全部的事 */
function play(d: Daily, accuracy: number, seconds = 40): { game: Game; events: GameEvent[] } {
  const [g, bot, events] = [game(d), new Bot(7, accuracy), [] as GameEvent[]];
  while (g.phase === 'playing' && g.time < seconds) {
    g.step([bot.input(g, p(g))]);
    events.push(...g.drainEvents());
  }
  return { game: g, events };
}
/** 街上走出來的，和從車門（天燈）出來的；兩邊各有固定的順序，補給和魔王不算。有路線的場景看的是一群一群排進場的順序 */
function walkers(d: Daily, accuracy: number): { street: string[]; door: string[] } {
  const [g, bot, street, door] = [game(d), new Bot(7, accuracy), [] as string[], [] as string[]];
  const line = g['line'].bind(g);
  g['line'] = (kind, size, route, delay, rng) => {
    line(kind, size, route, delay, rng);
    if (kind !== 'crate') (route.door ? door : street).push(`${kind} ${size} ${g['queue'].at(-1)!.t}`);
  };
  while (g.phase === 'playing' && g.time < 40) {
    g.step([bot.input(g, p(g))]);
    for (const e of of(g.drainEvents(), 'spawn')) if (!d.config.routes && e.kind !== 'crate' && e.kind !== 'airdrop') street.push(`${e.kind} ${e.x} ${e.dist}`);
  }
  return { street, door };
}
const day = (rule: RuleId, place: SceneId) => days(56).map(dailyOf).find((d) => d.rule === rule && d.place === place)!;

describe('每天的題目', () => {
  it('同一天一定是同一題，星期決定規則', () => {
    expect(dailyOf('2026-12-25')).toEqual(dailyOf('2026-12-25'));
    expect(days(7).map((d) => dailyOf(d).rule)).toEqual(['combo', 'crowd', 'lonely', 'shotgun', 'rocket', 'giants', 'feast']);
  });

  it('56 天把七種規則和八個場景全部輪過一次，每天的種子都不同', () => {
    const list = days(56).map(dailyOf);
    expect(new Set(list.map((d) => `${d.rule} ${d.place}`)).size).toBe(56);
    expect(new Set(days(400).map((d) => dailyOf(d).seed)).size).toBe(400);
  });

  it('1970 年以前的日期也不會壞', () => {
    expect(dailyOf('1969-12-31')).toMatchObject({ rule: 'giants', place: Object.keys(SCENES).at(-1) });
  });

  it('每一題都有達標張數，而且不會動到原本的場景', () => {
    const before = JSON.stringify(SCENES);
    for (const d of days(56).map(dailyOf)) expect(d.goal).toBeGreaterThanOrEqual(100);
    expect(JSON.stringify(SCENES)).toBe(before);
  });
});

describe('公平：同一天每個人遇到的順序一樣', () => {
  for (const place of Object.keys(SCENES) as SceneId[]) {
    it(`${place}：準的人和不準的人，出怪順序相同`, () => {
      const d = day('combo', place);
      const [good, bad] = [walkers(d, 0.9), walkers(d, 0.3)];
      for (const from of ['street', 'door'] as const) {
        const n = Math.min(good[from].length, bad[from].length);
        expect(n).toBeGreaterThan(from === 'street' ? 15 : d.config.routes?.some((r) => r.door) ? 8 : -1);
        expect(good[from].slice(0, n)).toEqual(bad[from].slice(0, n));
      }
    });
  }

  it('第一張三選一的三張牌也一樣', () => {
    const d = day('rocket', 'street');
    const [a, b] = [play(d, 0.9), play(d, 0.5)].map(({ events }) => of(events, 'offer')[0]!);
    expect(a!.cards).toEqual(b!.cards);
  });
});

describe('七種規則', () => {
  it('散彈槍之夜：整局都是散彈槍，沒有換槍，卡片也不會出現沒用的', () => {
    const d = day('shotgun', 'street');
    const [g, bot, used] = [game(d), new Bot(7, 0.65), new Set<string>()];
    while (g.phase === 'playing' && g.time < 300) {
      // 射氣球和打魔王本來就用免費的普通槍
      const street = !g.jackpot.active && !g.boss.active;
      g.step([bot.input(g, p(g))]);
      for (const e of of(g.drainEvents(), 'shot')) if (street && e.player === 0) used.add(e.weapon);
      expect(p(g).weapon).toBe('shotgun');
    }
    expect([...used]).toEqual(['shotgun']);
    expect(d.config.perks.cards).not.toContain('long');
  });

  it('加菜日：開場先選兩次', () => {
    const { events } = play(day('feast', 'harbor'), 0.65, 3);
    expect(of(events, 'offer')).toHaveLength(2);
  });

  it('隊友放假：只有自己一個人，每隻多 1 張', () => {
    const d = day('lonely', 'hill');
    expect(game(d).players).toHaveLength(1);
    for (const [kind, m] of Object.entries(d.config.monsters)) expect(m.tickets).toBe(SCENES.hill.monsters[kind as MonsterKind].tickets + 1);
    expect(d.config.perks.cards).not.toContain('share');
  });

  it('大怪出巡：血厚的多三倍，其他不變', () => {
    const { config } = day('giants', 'station');
    expect(config.spawn.weights).toEqual({ ...SCENES.station.spawn.weights, ...Object.fromEntries(Object.entries(SCENES.station.spawn.weights).filter(([k]) => config.monsters[k as MonsterKind].hp >= 8).map(([k, n]) => [k, n! * 3])) });
    expect(config.spawn.weights).not.toEqual(SCENES.station.spawn.weights);
  });

  it('連擊派對：連中 15 發就是 4 倍', () => {
    const { events } = play(day('combo', 'street'), 0.97, 60);
    expect(Math.max(...of(events, 'combo').map((e) => e.times))).toBe(4);
  });

  it('導彈特賣和大塞車：充能減半、出怪更密', () => {
    expect(day('rocket', 'street').config.rocket.need).toBe(SCENES.street.rocket.need / 2);
    expect(day('crowd', 'street').config.spawn.every).toBeLessThan(SCENES.street.spawn.every);
  });

  it('名稱不重複', () => expect(new Set(Object.values(RULES).map((r) => r.name)).size).toBe(7));
});

describe('達標與集點卡', () => {
  const list = days(9).map(dailyOf);

  it('沒到張數不給獎，記下今天最多幾張', () => {
    const p1 = readProfile(null);
    const d = list[0]!;
    expect(finishDaily(p1, d, d.goal - 1)).toEqual({ done: false, reward: 0, full: false });
    expect(finishDaily(p1, d, 3).done).toBe(false);
    expect([p1.daily, p1.tickets, p1.stamps]).toEqual([{ day: d.day, best: d.goal - 1, done: false }, 0, 0]);
  });

  it('同一天只領一次，但最多張數會更新', () => {
    const p1 = readProfile(null);
    const d = list[0]!;
    expect(finishDaily(p1, d, d.goal)).toEqual({ done: true, reward: DAILY.reward, full: false });
    expect(finishDaily(p1, d, d.goal + 500)).toEqual({ done: true, reward: 0, full: false });
    expect([p1.tickets, p1.stamps, p1.stats.days, p1.daily.best]).toEqual([DAILY.reward, 1, 1, d.goal + 500]);
  });

  it('隔天重新開始；集滿 7 格多送 300 張並換新卡，中間可以跳天', () => {
    const p1 = readProfile(null);
    const got = [0, 1, 3, 4, 5, 6, 8].map((i) => finishDaily(p1, list[i]!, 5000));
    expect(got.map((r) => r.reward)).toEqual([100, 100, 100, 100, 100, 100, 400]);
    expect([got.at(-1)!.full, p1.stamps, p1.stats.days, p1.tickets]).toEqual([true, 0, 7, 1000]);
  });
});
