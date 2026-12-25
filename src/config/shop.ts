/** 彩票兌獎所的商品。只換外觀，不影響規則。 */
export type Slot = 'turret' | 'reticle' | 'outfit';
export interface Item {
  readonly id: string;
  readonly slot: Slot;
  readonly name: string;
  /** 0 是一開始就有的原廠款 */
  readonly price: number;
}

export const SLOTS: Record<Slot, string> = { turret: '砲台', reticle: '準星', outfit: '隊友服裝' };

export const SHOP: readonly Item[] = [
  { id: 'turret-classic', slot: 'turret', name: '原廠砲台', price: 0 },
  { id: 'turret-lantern', slot: 'turret', name: '紅燈籠', price: 400 },
  { id: 'turret-tea', slot: 'turret', name: '珍奶杯', price: 900 },
  { id: 'turret-cat', slot: 'turret', name: '虎斑貓', price: 1600 },
  { id: 'turret-gold', slot: 'turret', name: '黃金砲', price: 3000 },
  { id: 'reticle-classic', slot: 'reticle', name: '原廠準星', price: 0 },
  { id: 'reticle-star', slot: 'reticle', name: '星星', price: 200 },
  { id: 'reticle-paw', slot: 'reticle', name: '貓掌', price: 500 },
  { id: 'reticle-spark', slot: 'reticle', name: '煙火', price: 1000 },
  { id: 'outfit-classic', slot: 'outfit', name: '平常打扮', price: 0 },
  { id: 'outfit-straw', slot: 'outfit', name: '斗笠', price: 600 },
  { id: 'outfit-shades', slot: 'outfit', name: '墨鏡', price: 1000 },
  { id: 'outfit-party', slot: 'outfit', name: '派對帽', price: 1500 },
];
