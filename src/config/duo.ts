import type { GameConfig } from '.';

/** 雙人同樂和單人不同的數值。兩個人火力是兩倍，隊友少兩位，怪和魔王都要跟著調整。改完跑 `npm run balance -- 600 0 street duo`。 */
export const DUO = {
  /** 出怪多快：單人間隔的幾倍 */
  every: 0.72,
  cap: 30,
  /** 道具箱和空投多久來一次：單人的幾倍。兩個人都打完才結算，不拉長會玩太久 */
  supply: 1.12,
  boss: { breakHits: 50, maxTickets: 25 },
  octopus: { need: 17, lit: 4 },
  dragon: { need: 16, lit: 3 },
  pitcher: { need: 17, lit: 3 },
  storm: { need: 20, holes: 4 },
  tree: { need: 19 },
  egg: { need: 19 },
  seer: 42,
  /** 兩個人一起射，氣球射破兩輪才算全破；燈籠也要多點一盞 */
  jackpot: { boards: 2, lamps: 4 },
  /** 坐在兩個人中間的隊友 */
  seats: [{ accuracy: 0.55, side: 0 }],
};

export const duoOf = (c: GameConfig): GameConfig => ({
  ...c,
  spawn: { ...c.spawn, every: c.spawn.every * DUO.every, cap: DUO.cap },
  crate: { ...c.crate, every: c.crate.every * DUO.supply },
  airdrop: { ...c.airdrop, every: c.airdrop.every * DUO.supply },
  monsters: { ...c.monsters, seer: { ...c.monsters.seer, hp: DUO.seer } },
  boss: { ...c.boss, ...DUO.boss },
  octopus: { ...c.octopus, ...DUO.octopus },
  dragon: { ...c.dragon, ...DUO.dragon },
  pitcher: { ...c.pitcher, ...DUO.pitcher },
  storm: { ...c.storm, ...DUO.storm },
  tree: { ...c.tree, ...DUO.tree },
  egg: { ...c.egg, ...DUO.egg },
  jackpot: { ...c.jackpot, ...DUO.jackpot },
  ally: { ...c.ally, seats: DUO.seats },
  perks: { ...c.perks, cards: c.perks.cards.filter((id) => id !== 'share') },
});
