import { SCENES, type SceneId } from './config';
import { DAILY, type Daily } from './config/daily';
import { DEX_IDS, type DexId } from './config/dex';
import { FEAT_IDS, FEATS, STATS, type FeatId, type StatId } from './config/feats';
import { SHOP, type Item, type Slot } from './config/shop';

/** 跨局保留的東西：錢包、外觀、打倒過的怪、成就和每日挑戰。純資料，不碰瀏覽器。 */
export interface Profile {
  tickets: number;
  owned: string[];
  worn: Record<Slot, string>;
  beaten: Partial<Record<DexId, number>>;
  /** 玩完過一局的場景 */
  places: SceneId[];
  stats: Partial<Record<StatId, number>>;
  /** 已經達成、領過獎的成就 */
  feats: FeatId[];
  /** 最近一次每日挑戰：哪一天、當天最多幾張、是否達標過 */
  daily: { day: string; best: number; done: boolean };
  /** 集點卡上有幾格，集滿就換一張新的 */
  stamps: number;
}

const count = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
const itemOf = (id: unknown): Item | undefined => SHOP.find((item) => item.id === id);
export const owns = ({ owned }: Profile, item: Item): boolean => item.price === 0 || owned.includes(item.id);

/** 讀存檔。沒有存檔就是新的，錢包先放 gift 張；內容壞掉的部分當作沒有，不會打不開遊戲。played 是以前就有紀錄的場景 */
export function readProfile(raw: string | null, gift = 0, played: SceneId[] = []): Profile {
  const profile: Profile = { tickets: count(gift), owned: [], worn: { turret: 'turret-classic', reticle: 'reticle-classic', outfit: 'outfit-classic' }, beaten: {}, places: [...played], stats: {}, feats: [], daily: { day: '', best: 0, done: false }, stamps: 0 };
  let saved: unknown;
  try {
    saved = JSON.parse(raw ?? 'null');
  } catch {
    return profile;
  }
  if (typeof saved !== 'object' || saved === null) return profile;
  const { tickets, owned, worn, beaten, places, stats, feats, daily, stamps } = saved as Record<string, unknown>;
  profile.tickets = count(tickets);
  if (Array.isArray(owned)) profile.owned = SHOP.filter((item) => item.price > 0 && owned.includes(item.id)).map((item) => item.id);
  for (const id of Object.values(worn ?? {})) {
    const item = itemOf(id);
    if (item) wear(profile, item);
  }
  for (const id of DEX_IDS) {
    const n = count((beaten as Record<string, unknown> | undefined)?.[id]);
    if (n) profile.beaten[id] = n;
  }
  if (Array.isArray(places)) profile.places = (Object.keys(SCENES) as SceneId[]).filter((id) => played.includes(id) || places.includes(id));
  for (const id of STATS) {
    const n = count((stats as Record<string, unknown> | undefined)?.[id]);
    if (n) profile.stats[id] = n;
  }
  if (Array.isArray(feats)) profile.feats = FEAT_IDS.filter((id) => feats.includes(id));
  const { day, best, done } = (daily ?? {}) as Record<string, unknown>;
  if (typeof day === 'string') profile.daily = { day, best: count(best), done: done === true };
  profile.stamps = count(stamps) % DAILY.stamps;
  return profile;
}

/** 換上已經有的外觀 */
export function wear(profile: Profile, item: Item): boolean {
  if (!owns(profile, item)) return false;
  profile.worn[item.slot] = item.id;
  return true;
}

/** 用彩票兌換，並直接換上；不夠或已經有了就不動 */
export function buy(profile: Profile, item: Item): boolean {
  if (owns(profile, item) || profile.tickets < item.price) return false;
  profile.tickets -= item.price;
  profile.owned.push(item.id);
  return wear(profile, item);
}

/** 記一次打倒，第一次打倒時回傳 true */
export function beat(profile: Profile, id: DexId): boolean {
  const n = profile.beaten[id] ?? 0;
  profile.beaten[id] = n + 1;
  return n === 0;
}

/** 累計加 n */
export function tally(profile: Profile, id: StatId, n = 1): void {
  profile.stats[id] = (profile.stats[id] ?? 0) + n;
}

/** 只留最高的一次 */
export function peak(profile: Profile, id: StatId, n: number): void {
  if (n > (profile.stats[id] ?? 0)) profile.stats[id] = n;
}

/** 把剛達成的成就記下來並領獎，回傳這次新達成的 */
export function claim(profile: Profile): FeatId[] {
  const won = FEAT_IDS.filter((id) => !profile.feats.includes(id) && FEATS[id].now(profile) >= FEATS[id].goal);
  for (const id of won) {
    profile.feats.push(id);
    profile.tickets += FEATS[id].reward;
  }
  return won;
}

/** 每日挑戰打完一局。reward 是這次領到的彩票；full 是剛好集滿一張卡 */
export function finishDaily(profile: Profile, { day, goal }: Daily, tickets: number): { done: boolean; reward: number; full: boolean } {
  if (profile.daily.day !== day) profile.daily = { day, best: 0, done: false };
  const { daily } = profile;
  daily.best = Math.max(daily.best, tickets);
  if (daily.done || tickets < goal) return { done: daily.done, reward: 0, full: false };
  daily.done = true;
  tally(profile, 'days');
  profile.stamps++;
  const full = profile.stamps === DAILY.stamps;
  if (full) profile.stamps = 0;
  const reward = DAILY.reward + (full ? DAILY.bonus : 0);
  profile.tickets += reward;
  return { done: true, reward, full };
}
