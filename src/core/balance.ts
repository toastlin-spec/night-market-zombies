import { CONFIG, type GameConfig, type PerkId, type WeaponKind } from '../config';
import { Bot } from './bot';
import { Game } from './game';

export interface Report {
  /** 一局平均秒數，以及第 10、90 百分位 */
  seconds: number;
  shortest: number;
  longest: number;
  /** 以下都是每局平均 */
  tickets: number;
  guns: number;
  rockets: number;
  bosses: number;
  missions: number;
  /** 大獎挑戰：每局次數、全破的比例、至少遇到一次的局數比例、每局從挑戰得到的彩票 */
  challenges: number;
  winRate: number;
  reached: number;
  jackpotTickets: number;
  /** 每局選幾次強化、連擊倍數多賺幾張 */
  picks: number;
  comboTickets: number;
  /** 三個隊友平均每人的彩票 */
  allyTickets: number;
  /** 導彈每發、魔王每次的彩票 */
  perRocket: number;
  perBoss: number;
  /** 各武器射擊時每秒打怪所得的彩票，不含導彈、魔王、任務 */
  rate: Record<WeaponKind, number>;
}

export function simulate(accuracy: number, games: number, config?: GameConfig, likes?: PerkId): Report {
  const times: number[] = [];
  const sum = { tickets: 0, guns: 0, rockets: 0, bosses: 0, missions: 0, challenges: 0, wins: 0, reached: 0, jackpotTickets: 0, picks: 0, comboTickets: 0, allyTickets: 0, rocketTickets: 0, bossTickets: 0 };
  const guns = Object.keys(CONFIG.weapons) as WeaponKind[];
  const held = Object.fromEntries(guns.map((w) => [w, { time: 0, won: 0 }])) as Record<WeaponKind, { time: number; won: number }>;
  for (let seed = 1; seed <= games; seed++) {
    const game = new Game({ seed, allies: 3, ...(config && { config }) });
    const player = game.players[0]!;
    const bot = new Bot(seed * 7919, accuracy, likes);
    const before = sum.challenges;
    while (game.phase === 'playing' && game.time < 600) {
      const gun = held[player.weapon];
      const shooting = !game.boss.active && !game.jackpot.active && !player.launcher.aiming && !game.offer;
      game.step([bot.input(game, player)]);
      if (shooting) gun.time += 1 / 60;
      let impact = false;
      let shock = false;
      for (const e of game.drainEvents()) {
        if ('player' in e && e.player !== player.index) continue;
        if (e.type === 'weapon' && e.weapon !== 'pistol') sum.guns++;
        else if (e.type === 'impact') [impact, sum.rockets] = [true, sum.rockets + 1];
        else if (e.type === 'shock') shock = true;
        else if (e.type === 'kill') {
          // 算命仙本人和水晶球電倒的，都算魔王給的
          if (e.kind === 'seer' || shock) sum.bossTickets += e.tickets;
          else if (impact) sum.rocketTickets += e.tickets;
          else gun.won += e.tickets;
        } else if (e.type === 'boss' && e.stage === 'enter') sum.bosses++;
        else if (e.type === 'bossHit') sum.bossTickets += e.tickets;
        else if (e.type === 'mission') sum.missions++;
        else if (e.type === 'perk') sum.picks++;
        else if (e.type === 'jackpot' && e.stage === 'enter') sum.challenges++;
        else if (e.type === 'jackpot' && e.stage === 'won') sum.wins++;
      }
    }
    times.push(game.time);
    sum.tickets += player.ledger.tickets;
    const { balloon = 0, jackpot = 0, combo = 0 } = player.ledger.bySource('tickets');
    sum.jackpotTickets += balloon + jackpot;
    sum.comboTickets += combo;
    if (sum.challenges > before) sum.reached++;
    const mates = game.players.filter((p) => p.ally);
    sum.allyTickets += mates.reduce((n, p) => n + p.ledger.tickets, 0) / mates.length;
  }
  times.sort((a, b) => a - b);
  return {
    seconds: times.reduce((a, b) => a + b, 0) / games,
    shortest: times[Math.floor(games * 0.1)]!,
    longest: times[Math.floor(games * 0.9)]!,
    tickets: sum.tickets / games,
    guns: sum.guns / games,
    rockets: sum.rockets / games,
    bosses: sum.bosses / games,
    missions: sum.missions / games,
    challenges: sum.challenges / games,
    winRate: sum.wins / sum.challenges,
    reached: sum.reached / games,
    jackpotTickets: sum.jackpotTickets / games,
    picks: sum.picks / games,
    comboTickets: sum.comboTickets / games,
    allyTickets: sum.allyTickets / games,
    perRocket: sum.rocketTickets / sum.rockets,
    perBoss: sum.bossTickets / sum.bosses,
    rate: Object.fromEntries(guns.map((w) => [w, held[w].won / held[w].time])) as Record<WeaponKind, number>,
  };
}
