import { simulate } from '../src/core/balance';

const games = Number(process.argv[2] ?? 3000);
const levels: [string, number][] = [['新手 45%', 0.45], ['一般 65%', 0.65], ['高手 85%', 0.85]];
const f = (n: number, d = 0) => n.toFixed(d);
console.log(`每種 ${games} 局`);
for (const [name, accuracy] of levels) {
  const r = simulate(accuracy, games);
  console.log(
    `${name}｜一局 ${f(r.seconds)} 秒（${f(r.shortest)}-${f(r.longest)}）｜彩票 ${f(r.tickets)}｜機關槍 ${f(r.gatlings, 1)} 次｜` +
      `每秒彩票 普通槍 ${f(r.pistolRate, 2)}、機關槍 ${f(r.gatlingRate, 2)}（${f(r.gatlingRate / r.pistolRate, 1)} 倍）`,
  );
}
