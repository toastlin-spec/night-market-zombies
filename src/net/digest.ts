import type { Game } from '../core/game';

/** 整條街的摘要：兩台只要有一隻怪的位置差一點點，數字就會不同 */
export function digest({ time, targets, players, jackpot, boss }: Game): number {
  const text = JSON.stringify([time, jackpot.lamps, jackpot.pot, boss.stage, targets.map((t) => [t.id, t.hp, t.x, t.y, t.dist]), players.map((p) => [p.ledger.ammo, p.ledger.coins, p.ledger.tickets, p.combo.count])]);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
