import { describe, expect, it } from 'vitest';
import { CONFIG, SCENES, type SceneId } from '../src/config';
import { Game } from '../src/core/game';
import { pickTarget, rectOf } from '../src/core/geometry';
import type { PlayerInput } from '../src/core/types';
import { fire, idle, of, p, quiet, run, SKY } from './helpers';

const isSupply = (kind: string) => kind === 'crate' || kind === 'airdrop';

describe('補給', () => {
  it('停火時不會出現箱子和空投', () => {
    const g = new Game({ seed: 1 });
    // 開局前就排好的那一個可以出來
    run(g, 1, idle);
    expect(of(run(g, 300, idle), 'spawn').filter((e) => isSupply(e.kind))).toHaveLength(0);
  });

  it('連續開槍滿 airdrop.every 秒來一次空投', () => {
    const g = new Game({ seed: 1, config: quiet({ shotsPerCoin: 1000, airdrop: CONFIG.airdrop, boss: { ...CONFIG.boss, every: Infinity } }) });
    expect(of(run(g, CONFIG.airdrop.every - 0.5, fire), 'spawn')).toHaveLength(0);
    expect(of(run(g, 1, fire), 'spawn').map((e) => e.kind)).toEqual(['airdrop']);
    expect(of(run(g, CONFIG.airdrop.every, fire), 'spawn')).toHaveLength(1);
  });

  it('連續開槍時箱子平均每 crate.every 秒一個', () => {
    const config = { ...CONFIG, shotsPerCoin: 10000, boss: { ...CONFIG.boss, every: Infinity }, spawn: { ...CONFIG.spawn, cap: 200 } };
    const g = new Game({ seed: 1, config });
    const n = of(run(g, 240, fire), 'spawn').filter((e) => e.kind === 'crate').length;
    expect(n).toBeGreaterThan((240 / CONFIG.crate.every) * 0.85);
    expect(n).toBeLessThan((240 / CONFIG.crate.every) * 1.15);
  });

  it('開局時路上就有箱子', () => {
    const counts = Array.from({ length: 20 }, (_, i) => new Game({ seed: i + 1 }).targets.filter((t) => t.kind === 'crate').length);
    expect(Math.min(...counts)).toBeGreaterThanOrEqual(1);
  });

  // 完美準度只打補給：不管慢慢開槍還是等著，子彈都會用完
  const ways = (Object.keys(SCENES) as SceneId[]).flatMap((scene) => [0, 0.3, 1.1].map((gap) => [scene, gap] as const));
  it.each(ways)('%s：只打補給、每槍間隔至少 %s 秒，一局仍會結束', (scene, gap) => {
    const { camera } = SCENES[scene];
    for (const seed of [1, 2, 3]) {
      const g = new Game({ seed, config: SCENES[scene] });
      let next = 0;
      while (g.phase === 'playing' && g.time < 1800) {
        // 跳出強化時選第一張，不然遊戲會一直等
        let input: PlayerInput = { ...SKY, trigger: false, coin: p(g).ledger.ammo === 0, pick: 0 };
        if (g.time >= next) {
          const aims = g.targets.filter((t) => isSupply(t.kind)).map((t) => ({ t, r: rectOf(t, camera) }))
            .map(({ t, r }) => ({ t, u: (r.left + r.right) / 2, v: (r.top + r.bottom) / 2 }))
            .filter(({ t, u, v }) => pickTarget(g.targets, u, v, 0, camera) === t);
          // 沒有補給可打時，照樣往天上開槍催下一個
          input = { ...input, trigger: true, ...(aims[0] ? { u: aims[0].u, v: aims[0].v } : {}) };
        }
        const { ammo } = p(g).ledger;
        g.step([input]);
        if (p(g).ledger.ammo < ammo) next = g.time + gap;
        g.drainEvents();
      }
      expect(g.phase).toBe('over');
    }
  });
});
