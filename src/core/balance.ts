import { CONFIG, type GameConfig, type PerkId, type WeaponKind } from '../config';
import { Bot } from './bot';
import { Game } from './game';

export interface Report {
  /** 一局平均秒數，以及第 10、90 百分位 */
  seconds: number;
  shortest: number;
  longest: number;
  /** 以下都是每局平均；雙人時是兩個人的平均，魔王和挑戰次數除外 */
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
  /** 兩個人的彩票差多少（占合計的比例），只有雙人才有意義 */
  gap: number;
  /** 每個隊友平均的彩票 */
  allyTickets: number;
  /** 導彈每發、魔王每次的彩票 */
  perRocket: number;
  perBoss: number;
  /** 各武器射擊時每秒打怪所得的彩票，不含導彈、魔王、任務 */
  rate: Record<WeaponKind, number>;
}

/** people 是 2 時，兩個人的準度都是 accuracy，各顧街道的一邊；config 要先用 duoOf 換成雙人的 */
export function simulate(accuracy: number, games: number, config: GameConfig = CONFIG, likes?: PerkId, people = 1): Report {
  const times: number[] = [];
  const sum = { tickets: 0, guns: 0, rockets: 0, bosses: 0, missions: 0, challenges: 0, wins: 0, reached: 0, jackpotTickets: 0, picks: 0, comboTickets: 0, allyTickets: 0, gap: 0, rocketTickets: 0, bossTickets: 0 };
  const guns = Object.keys(CONFIG.weapons) as WeaponKind[];
  const held = Object.fromEntries(guns.map((w) => [w, { time: 0, won: 0 }])) as Record<WeaponKind, { time: number; won: number }>;
  for (let seed = 1; seed <= games; seed++) {
    const game = new Game({ seed, config, playerCount: people, allies: config.ally.seats.length });
    const { humans } = game;
    const bots = humans.map(({ index }) => new Bot(seed * 7919 + index * 104729, accuracy, likes, people > 1 ? index * 2 - 1 : undefined));
    const before = sum.challenges;
    while (game.phase === 'playing' && game.time < 600) {
      const using = humans.map((p) => held[p.weapon]);
      const shooting = humans.map((p) => !game.boss.active && !game.jackpot.active && !p.launcher.aiming && !game.offer && p.ledger.ammo > 0);
      game.step(humans.map((p, i) => bots[i]!.input(game, p)));
      shooting.forEach((on, i) => { if (on) using[i]!.time += 1 / 60; });
      let impact = false;
      let shock = false;
      for (const e of game.drainEvents()) {
        if ('player' in e && e.player >= people) continue;
        if (e.type === 'weapon' && e.weapon !== 'pistol') sum.guns++;
        else if (e.type === 'impact') [impact, sum.rockets] = [true, sum.rockets + 1];
        else if (e.type === 'shock') shock = true;
        else if (e.type === 'kill') {
          // 算命仙本人和水晶球電倒的，都算魔王給的
          if (e.kind === 'seer' || shock) sum.bossTickets += e.tickets;
          else if (impact) sum.rocketTickets += e.tickets;
          else using[e.player]!.won += e.tickets;
        } else if (e.type === 'boss' && e.stage === 'enter') sum.bosses++;
        else if (e.type === 'bossHit') sum.bossTickets += e.tickets;
        else if (e.type === 'mission') sum.missions++;
        else if (e.type === 'perk') sum.picks++;
        else if (e.type === 'jackpot' && e.stage === 'enter') sum.challenges++;
        else if (e.type === 'jackpot' && e.stage === 'won') sum.wins++;
      }
    }
    times.push(game.time);
    for (const { ledger } of humans) {
      sum.tickets += ledger.tickets;
      const { balloon = 0, jackpot = 0, combo = 0 } = ledger.bySource('tickets');
      sum.jackpotTickets += balloon + jackpot;
      sum.comboTickets += combo;
    }
    const [one, two] = [humans[0]!, humans[people - 1]!].map((p) => p.ledger.tickets) as [number, number];
    sum.gap += Math.abs(one - two) / Math.max(1, one + two);
    if (sum.challenges > before) sum.reached++;
    const mates = game.players.filter((p) => p.ally);
    sum.allyTickets += mates.reduce((n, p) => n + p.ledger.tickets, 0) / mates.length;
  }
  times.sort((a, b) => a - b);
  return {
    seconds: times.reduce((a, b) => a + b, 0) / games,
    shortest: times[Math.floor(games * 0.1)]!,
    longest: times[Math.floor(games * 0.9)]!,
    tickets: sum.tickets / games / people,
    guns: sum.guns / games / people,
    rockets: sum.rockets / games / people,
    bosses: sum.bosses / games,
    missions: sum.missions / games / people,
    challenges: sum.challenges / games,
    winRate: sum.wins / sum.challenges,
    reached: sum.reached / games,
    jackpotTickets: sum.jackpotTickets / games / people,
    picks: sum.picks / games / people,
    comboTickets: sum.comboTickets / games / people,
    gap: sum.gap / games,
    allyTickets: sum.allyTickets / games,
    perRocket: sum.rocketTickets / sum.rockets,
    perBoss: sum.bossTickets / sum.bosses,
    rate: Object.fromEntries(guns.map((w) => [w, held[w].won / held[w].time])) as Record<WeaponKind, number>,
  };
}
