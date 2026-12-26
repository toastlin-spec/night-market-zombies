import { CONFIG, SCENES, type GameConfig, type SceneId } from '../src/config';
import { Game } from '../src/core/game';
import { rectOf } from '../src/core/geometry';
import type { GameEvent, PlayerInput, Target } from '../src/core/types';

export const SKY = { u: 0, v: -400 };
/** 沒有連擊和強化，打中弱點也不加傷；要測這三樣的測試自己打開 */
export const plain = { weak: { times: 1, slack: 0 }, combo: { steps: [] }, perks: { ...CONFIG.perks, cards: [] } } satisfies Partial<GameConfig>;
export const quiet = (over: Partial<GameConfig> = {}): GameConfig => ({
  ...CONFIG,
  spawn: { ...CONFIG.spawn, cap: 0 },
  airdrop: { ...CONFIG.airdrop, every: Infinity },
  ...plain,
  ...over,
});
export const at = (t: Target, over: Partial<PlayerInput> = {}): PlayerInput => {
  const r = rectOf(t);
  return { u: (r.left + r.right) / 2, v: (r.top + r.bottom) / 2, trigger: true, coin: false, ...over };
};
export const idle: PlayerInput = { ...SKY, trigger: false, coin: false };
export const fire: PlayerInput = { ...SKY, trigger: true, coin: false };
export const run = (g: Game, seconds: number, input: PlayerInput | (() => PlayerInput)): GameEvent[] => {
  const out: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    g.step([typeof input === 'function' ? input() : input]);
    out.push(...g.drainEvents());
  }
  return out;
};
export const of = <T extends GameEvent['type']>(ev: GameEvent[], type: T) =>
  ev.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
export const p = (g: Game) => g.players[0]!;
export const GUNS = ['gatling', 'shotgun', 'lightning'] as const;
/** 某個場景，但不會自己出怪，也沒有定時發生的事 */
export const calm = (scene: SceneId, over: Partial<GameConfig> = {}): GameConfig => ({
  ...SCENES[scene], spawn: { ...SCENES[scene].spawn, cap: 0 }, airdrop: { ...CONFIG.airdrop, every: Infinity }, train: undefined, prefillSeconds: 0, ...over,
});
