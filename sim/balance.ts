import { SCENES, type SceneId } from '../src/config';
import { duoOf } from '../src/config/duo';
import { simulate } from '../src/core/balance';

// npm run balance -- [局數] [只跑哪種命中率，0 是全部] [場景 street、harbor、station 或 hill] [duo 是雙人]

const games = Number(process.argv[2] ?? 3000);
const only = Number(process.argv[3] ?? 0);
const scene = (process.argv[4] ?? 'street') as SceneId;
const duo = process.argv[5] === 'duo';
const levels: [string, number][] = [['新手 45%', 0.45], ['一般 65%', 0.65], ['高手 85%', 0.85]];
const f = (n: number, d = 0) => n.toFixed(d);
for (const [name, accuracy] of levels) {
  if (only && accuracy !== only) continue;
  const r = simulate(accuracy, games, duo ? duoOf(SCENES[scene]) : SCENES[scene], undefined, duo ? 2 : 1);
  console.log(
    `${{ street: '夜市', harbor: '漁港', station: '車站', hill: '山城' }[scene]} ${duo ? '雙人，每人平均 ' : ''}${name}（${games} 局）｜一局 ${f(r.seconds)} 秒（${f(r.shortest)}-${f(r.longest)}）｜彩票 ${f(r.tickets)}｜` +
      `武器 ${f(r.guns, 1)} 次｜導彈 ${f(r.rockets, 1)} 次，每發 ${f(r.perRocket)} 張｜魔王 ${f(r.bosses, 1)} 次，每次 ${f(r.perBoss)} 張｜任務 ${f(r.missions, 1)} 個｜` +
      `挑戰 ${f(r.challenges, 1)} 次（${f(r.reached * 100)}% 的局遇到），全破 ${f(r.winRate * 100)}%，每局大獎 ${f(r.jackpotTickets)} 張｜強化 ${f(r.picks, 1)} 次，連擊多賺 ${f(r.comboTickets)} 張｜隊友各 ${f(r.allyTickets)} 張｜${duo ? `兩人差 ${f(r.gap * 100)}%｜` : ''}` +
      `每秒彩票 普通槍 ${f(r.rate.pistol, 2)}、機關槍 ${f(r.rate.gatling, 2)}、散彈槍 ${f(r.rate.shotgun, 2)}、閃電槍 ${f(r.rate.lightning, 2)}${r.rate.ice ? `、冰爆槍 ${f(r.rate.ice, 2)}` : ''}${r.rate.firework ? `、煙火砲 ${f(r.rate.firework, 2)}` : ''}`,
  );
}
