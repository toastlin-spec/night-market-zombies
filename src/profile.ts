import { DEX_IDS, type DexId } from './config/dex';
import { SHOP, type Item, type Slot } from './config/shop';

/** 跨局保留的東西：錢包、外觀、打倒過的怪。純資料，不碰瀏覽器。 */
export interface Profile {
  tickets: number;
  owned: string[];
  worn: Record<Slot, string>;
  beaten: Partial<Record<DexId, number>>;
}

const count = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
const itemOf = (id: unknown): Item | undefined => SHOP.find((item) => item.id === id);
export const owns = ({ owned }: Profile, item: Item): boolean => item.price === 0 || owned.includes(item.id);

/** 讀存檔。沒有存檔就是新的，錢包先放 gift 張；內容壞掉的部分當作沒有，不會打不開遊戲。 */
export function readProfile(raw: string | null, gift = 0): Profile {
  const profile: Profile = { tickets: count(gift), owned: [], worn: { turret: 'turret-classic', reticle: 'reticle-classic', outfit: 'outfit-classic' }, beaten: {} };
  let saved: unknown;
  try {
    saved = JSON.parse(raw ?? 'null');
  } catch {
    return profile;
  }
  if (typeof saved !== 'object' || saved === null) return profile;
  const { tickets, owned, worn, beaten } = saved as Record<string, unknown>;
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
