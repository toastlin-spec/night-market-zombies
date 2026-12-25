import { CONFIG, SCENES, type SceneId } from '../src/config';
import { RULES, type RuleId } from '../src/config/daily';
import { Bot } from '../src/core/bot';
import { Game } from '../src/core/game';

// npm run daily -- [局數] [只跑哪個場景]：每種規則一局幾秒、幾張彩票，用來訂達標張數

const games = Number(process.argv[2] ?? 60);
const places = process.argv[3] ? [process.argv[3] as SceneId] : (Object.keys(SCENES) as SceneId[]);
const at = (list: number[], p: number) => list.sort((a, b) => a - b)[Math.floor(list.length * p)]!;
for (const place of places) {
  for (const id of Object.keys(RULES) as RuleId[]) {
    const { tweak, allies = CONFIG.ally.seats.length, name, goal } = RULES[id];
    const config = tweak(SCENES[place]);
    const parts = [0.45, 0.65, 0.85].map((accuracy) => {
      const [seconds, tickets]: number[][] = [[], []];
      for (let seed = 1; seed <= games; seed++) {
        const game = new Game({ seed: seed * 104729, config, allies, fair: true });
        const bot = new Bot(seed * 7919, accuracy);
        while (game.phase === 'playing' && game.time < 600) { game.step([bot.input(game, game.players[0]!)]); game.drainEvents(); }
        seconds!.push(game.time);
        tickets!.push(game.players[0]!.ledger.tickets);
      }
      const passed = tickets!.filter((n) => n >= goal[place]).length / games;
      return `${accuracy * 100}%：${at(seconds!, 0.5).toFixed(0)} 秒（最長 ${at(seconds!, 0.95).toFixed(0)}），彩票 ${at(tickets!, 0.3)}／${at(tickets!, 0.5)}，達標 ${(passed * 100).toFixed(0)}%`;
    });
    console.log(`${place} ${name}（${goal[place]} 張）｜${parts.join('｜')}`);
  }
}
