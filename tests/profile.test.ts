import { describe, expect, it } from 'vitest';
import { SCENES, type SceneId } from '../src/config';
import { DEX_IDS, placesOf } from '../src/config/dex';
import { SHOP, SLOTS, type Item } from '../src/config/shop';
import { beat, buy, owns, readProfile, wear } from '../src/profile';

const item = (id: string): Item => SHOP.find((i) => i.id === id)!;
const CLASSIC = { turret: 'turret-classic', reticle: 'reticle-classic', outfit: 'outfit-classic' };
const EMPTY = { tickets: 0, owned: [], worn: CLASSIC, beaten: {}, places: [], stats: {}, feats: [], daily: { day: '', best: 0, done: false }, stamps: 0 };

describe('兌獎所', () => {
  it('每一類都有一款免費的原廠款，編號不重複', () => {
    for (const slot of Object.keys(SLOTS)) expect(SHOP.filter((i) => i.slot === slot && i.price === 0).map((i) => i.id)).toEqual([`${slot}-classic`]);
    expect(new Set(SHOP.map((i) => i.id)).size).toBe(SHOP.length);
  });

  it('夠張數才能換，換了直接穿上；不會重複扣', () => {
    const p = readProfile(null, 450);
    expect(buy(p, item('turret-tea'))).toBe(false);
    expect(buy(p, item('turret-lantern'))).toBe(true);
    expect(buy(p, item('turret-lantern'))).toBe(false);
    expect([p.tickets, p.owned, p.worn.turret]).toEqual([50, ['turret-lantern'], 'turret-lantern']);
  });

  it('可以換回原廠款，不能穿沒有的', () => {
    const p = readProfile(null, 400);
    buy(p, item('turret-lantern'));
    expect(wear(p, item('turret-classic'))).toBe(true);
    expect(wear(p, item('turret-gold'))).toBe(false);
    expect([p.worn.turret, owns(p, item('turret-lantern'))]).toEqual(['turret-classic', true]);
  });
});

describe('存檔', () => {
  it('存了再讀，一模一樣；有存檔就不再送開戶禮', () => {
    const p = readProfile(null, 2000);
    buy(p, item('reticle-paw'));
    beat(p, 'crab');
    beat(p, 'crab');
    expect(readProfile(JSON.stringify(p), 9999)).toEqual(p);
    p.tickets = 0;
    expect(readProfile(JSON.stringify(p), 9999).tickets).toBe(0);
  });

  it.each([['空字串', ''], ['不是 JSON', '{oops'], ['數字', '5'], ['陣列', '[1,2]'], ['欄位都不對', '{"tickets":"9","owned":3,"worn":null,"beaten":[1]}'], ['負數與無限大', '{"tickets":-5,"beaten":{"crab":-1,"fat":1e999}}']])('%s：照樣能玩', (_, raw) => {
    const p = readProfile(raw);
    expect(p).toEqual(EMPTY);
  });

  it('不認得的商品和怪會略過；穿著沒買的就換回原廠款', () => {
    const p = readProfile('{"tickets":12.7,"owned":["turret-lantern","turret-classic","hack"],"worn":{"turret":"turret-gold","reticle":"nope"},"beaten":{"crab":3,"dino":4}}');
    expect(p).toEqual({ ...EMPTY, tickets: 12, owned: ['turret-lantern'], beaten: { crab: 3 } });
  });
});

describe('第八階段加的存檔', () => {
  it('第七階段的存檔照樣能讀，新的部分從零開始；以前玩過的場景算進去', () => {
    const old = { tickets: 700, owned: ['turret-lantern'], worn: { ...CLASSIC, turret: 'turret-lantern' }, beaten: { office: 12 } };
    expect(readProfile(JSON.stringify(old), 0, ['street', 'hill'])).toEqual({
      ...EMPTY, ...old, places: ['street', 'hill'],
    });
  });

  it('新的部分壞掉也打得開，亂填的數字和名稱會略過', () => {
    for (const bad of [null, 5, 'x', [], {}]) {
      expect(readProfile(JSON.stringify({ places: bad, stats: bad, feats: bad, daily: bad, stamps: bad }))).toEqual({ ...EMPTY, stamps: bad === 5 ? 5 : 0 });
    }
    const odd = readProfile(JSON.stringify({ places: ['moon', 'hill'], stats: { combo: -3, rocket: 'a', round: 12, x: 5 }, feats: ['nope', 'dex', 'dex'], daily: { day: '2026-12-25', best: 'x', done: 'yes' }, stamps: 7 }));
    expect(odd).toEqual({ ...EMPTY, places: ['hill'], stats: { round: 12 }, feats: ['dex'], daily: { day: '2026-12-25', best: 0, done: false }, stamps: 0 });
  });
});

describe('圖鑑', () => {
  it('共 33 頁，每一頁都在某個場景遇得到；每個場景的怪和魔王都有一頁', () => {
    expect(DEX_IDS).toHaveLength(33);
    for (const id of DEX_IDS) expect(placesOf(id).length, id).toBeGreaterThan(0);
    for (const place of Object.keys(SCENES) as SceneId[]) for (const id of [...Object.keys(SCENES[place].spawn.weights), SCENES[place].boss.kind]) expect(DEX_IDS).toContain(id);
  });

  it('第一次打倒才算新發現', () => {
    const p = readProfile(null);
    expect([beat(p, 'lion'), beat(p, 'lion'), p.beaten.lion]).toEqual([true, false, 2]);
  });
});
