import { describe, expect, it } from 'vitest';
import { SCENES, type SceneId } from '../src/config';
import { DEX_IDS } from '../src/config/dex';
import { FEAT_IDS, FEATS } from '../src/config/feats';
import { SHOP } from '../src/config/shop';
import { Bot } from '../src/core/bot';
import { Game } from '../src/core/game';
import type { GameEvent } from '../src/core/types';
import { Feats } from '../src/feats';
import { beat, claim, readProfile, tally } from '../src/profile';
import { p, quiet } from './helpers';

const setup = () => {
  const profile = readProfile(null);
  return { profile, feats: new Feats(profile), game: new Game({ seed: 1, config: quiet() }) };
};
const kill = (over: object = {}) => ({ type: 'kill', player: 0, id: 1, kind: 'office', x: 0, y: 0, dist: 1, tickets: 1, rocket: true, ...over }) as unknown as GameEvent;
const impact = (player = 0) => ({ type: 'impact', player, u: 0, v: 0, radius: 1 }) as unknown as GameEvent;

describe('成就', () => {
  it('18 項，名稱不重複；獎勵全部加起來換不完整間兌獎所', () => {
    expect(FEAT_IDS).toHaveLength(18);
    expect(new Set(FEAT_IDS.map((id) => FEATS[id].name)).size).toBe(18);
    const all = FEAT_IDS.reduce((sum, id) => sum + FEATS[id].reward, 0);
    expect(all).toBeLessThan(SHOP.reduce((sum, i) => sum + i.price, 0) / 2);
  });

  it('新玩家一項都沒有；達成就送彩票，只送一次', () => {
    const { profile } = setup();
    expect(claim(profile)).toEqual([]);
    for (let i = 0; i < 100; i++) beat(profile, 'office');
    expect(claim(profile)).toEqual(['opening']);
    expect(claim(profile)).toEqual([]);
    expect(profile.tickets).toBe(FEATS.opening.reward);
  });

  it('導彈：同一發炸倒 10 隻才算，分兩發不算，隊友的不算', () => {
    const { profile, feats, game } = setup();
    const six = Array.from({ length: 6 }, () => kill());
    expect(feats.watch([impact(), ...six], game)).toEqual([]);
    expect(feats.watch([impact(), ...six], game)).toEqual([]);
    expect(feats.watch([impact(1), ...Array.from({ length: 12 }, () => kill({ player: 1 }))], game)).toEqual([]);
    // 被引爆的瓦斯桶晚幾格才炸，也算同一發
    expect(feats.watch(Array.from({ length: 4 }, () => kill()), game)).toEqual(['rocket']);
    expect(profile.stats.rocket).toBe(10);
  });

  it('用槍打倒的不算進導彈', () => {
    const { feats, game } = setup();
    expect(feats.watch([impact(), ...Array.from({ length: 12 }, () => kill({ rocket: undefined }))], game)).toEqual([]);
  });

  it('連擊和一局的彩票看這一局的最高', () => {
    const { profile, feats, game } = setup();
    p(game).combo.best = 30;
    p(game).ledger.add('tickets', 'kill', 500);
    expect(feats.watch([kill({ rocket: undefined })], game).sort()).toEqual(['busy', 'hot']);
    expect([profile.stats.combo, profile.stats.round]).toEqual([30, 500]);
  });

  it('雙人：兩個人打的都算，但不會加在一起', () => {
    const { profile, feats } = setup();
    const game = new Game({ seed: 1, config: quiet(), playerCount: 2, allies: 1 });
    const shots = (player: number, n: number) => Array.from({ length: n }, () => kill({ player }));
    // 兩個人各炸 6 隻不算 10 隻，電腦隊友的也不算
    expect(feats.watch([impact(0), impact(1), ...shots(0, 6), ...shots(1, 6), ...shots(2, 20)], game)).toEqual([]);
    expect(profile.stats.rocket).toBe(6);
    expect(feats.watch(shots(1, 4), game)).toEqual(['rocket']);
    game.players[0]!.ledger.add('tickets', 'kill', 300);
    game.players[1]!.ledger.add('tickets', 'kill', 400);
    expect(feats.watch([kill({ rocket: undefined })], game)).toEqual([]);
    expect(profile.stats.round).toBe(400);
  });

  it('強化每一局重新算；箱子和任務一直累計', () => {
    const { profile, feats, game } = setup();
    const perk = { type: 'perk', player: 0, perk: 'power', level: 1 } as unknown as GameEvent;
    feats.watch([perk, perk, perk, perk], game);
    feats.reset();
    feats.watch([perk, perk, perk], game);
    expect(profile.stats.picks).toBe(4);
    const box = { type: 'open', player: 0, kind: 'crate' } as unknown as GameEvent;
    feats.watch([box, box, { type: 'mission', player: 0 } as unknown as GameEvent], game);
    feats.reset();
    feats.watch([box], game);
    expect([profile.stats.crates, profile.stats.missions]).toEqual([3, 1]);
  });

  it('圖鑑、魔王、場景、兌換和每日挑戰從存檔算', () => {
    const { profile } = setup();
    for (const id of DEX_IDS) beat(profile, id);
    profile.places.push(...(Object.keys(SCENES) as SceneId[]));
    profile.owned.push('turret-lantern');
    tally(profile, 'days', 7);
    expect(claim(profile).sort()).toEqual(['bosses', 'daily', 'dex', 'dress', 'stamps', 'trip']);
  });

  it('真的打一局：事件接得起來，數字和遊戲裡一致', () => {
    const profile = readProfile(null);
    const [feats, g, bot] = [new Feats(profile), new Game({ seed: 5, allies: 3 }), new Bot(5, 0.8)];
    let [crates, won] = [0, 0];
    while (g.phase === 'playing' && g.time < 60) {
      g.step([bot.input(g, p(g))]);
      const events = g.drainEvents();
      crates += events.filter((e) => e.type === 'open' && e.player === 0 && e.kind === 'crate').length;
      won += feats.watch(events, g).length;
    }
    expect([profile.stats.crates, profile.stats.combo, profile.stats.round]).toEqual([crates, p(g).combo.best, p(g).ledger.tickets]);
    expect(crates).toBeGreaterThan(0);
    expect(profile.stats.rocket).toBeGreaterThan(0);
    expect(profile.feats).toHaveLength(won);
  });
});
