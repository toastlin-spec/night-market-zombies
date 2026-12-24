import type { GameConfig } from '../config';
import { Bot } from './bot';
import { Game } from './game';

export interface Report {
  seconds: number;
  tickets: number;
  gatlings: number;
  /** 每秒賺到的彩票 */
  pistolRate: number;
  gatlingRate: number;
  shortest: number;
  longest: number;
}

export function simulate(accuracy: number, games: number, config?: GameConfig): Report {
  const times: number[] = [];
  const total = { tickets: 0, gatlings: 0, gunTime: 0, gunTickets: 0 };
  for (let seed = 1; seed <= games; seed++) {
    const game = new Game(config ? { seed, config } : { seed });
    const player = game.players[0]!;
    const bot = new Bot(seed * 7919, accuracy);
    while (game.phase === 'playing' && game.time < 600) {
      const armed = player.weapon === 'gatling';
      const before = player.ledger.tickets;
      game.step([bot.input(game, player)]);
      if (armed) {
        total.gunTime += 1 / 60;
        total.gunTickets += player.ledger.tickets - before;
      }
      for (const e of game.drainEvents()) if (e.type === 'weapon' && e.weapon === 'gatling') total.gatlings++;
    }
    times.push(game.time);
    total.tickets += player.ledger.tickets;
  }
  times.sort((a, b) => a - b);
  const played = times.reduce((a, b) => a + b, 0);
  return {
    seconds: played / games,
    tickets: total.tickets / games,
    gatlings: total.gatlings / games,
    pistolRate: (total.tickets - total.gunTickets) / (played - total.gunTime),
    gatlingRate: total.gunTickets / total.gunTime,
    shortest: times[Math.floor(games * 0.1)]!,
    longest: times[Math.floor(games * 0.9)]!,
  };
}
