import { CONFIG, type BossKind, type MonsterKind } from '../config';
import { DEX, DEX_IDS, PLACES, placesOf, type DexId } from '../config/dex';
import { SHOP, SLOTS, type Item, type Slot } from '../config/shop';
import { buy, owns, wear, type Profile } from '../profile';
import { reticlePreview } from './effects';
import { turretPreview } from './skins';
import { allyIcon, bossIcon, characterIcon, lookIcons } from './sprites';

const $ = (id: string) => document.getElementById(id)!;
const isMonster = (id: DexId): id is MonsterKind => id in CONFIG.monsters;
const iconOf = (id: DexId) => (isMonster(id) ? characterIcon(id) : bossIcon(id as BossKind));
export const amount = (n: number) => n.toLocaleString('en-US');

/** 彩票兌獎所和殭屍圖鑑 */
export class Book {
  /** 按過一次、等著再按一次確認的商品 */
  private asking: string | undefined;
  private open: DexId = 'office';

  /** rocket 是底座中間的導彈圖；changed 在兌換或換裝後呼叫，bought 分辨是哪一種 */
  constructor(private readonly profile: Profile, private readonly rocket: HTMLCanvasElement, private readonly changed: (bought: boolean) => void) {
    $('shop-items').innerHTML = (Object.keys(SLOTS) as Slot[])
      .map((slot) => `<h3>${SLOTS[slot]}</h3><div class="row">${SHOP.filter((i) => i.slot === slot).map((i) => `<button type="button" class="item" id="${i.id}"><span class="icon"></span><strong>${i.name}</strong><span class="state"></span></button>`).join('')}</div>`).join('');
    for (const item of SHOP) {
      const icon = $(item.id).querySelector('.icon')!;
      if (item.slot === 'outfit') icon.innerHTML = [0, 1, 2].map((i) => allyIcon(i, item.id)).join('');
      else icon.append(item.slot === 'turret' ? turretPreview(item.id, this.rocket) : reticlePreview(item.id));
      $(item.id).addEventListener('click', () => this.press(item));
    }
    $('dex-list').innerHTML = DEX_IDS.map((id) => `<button type="button" class="cell" id="dex-${id}">${iconOf(id)}</button>`).join('');
    for (const id of DEX_IDS) $(`dex-${id}`).addEventListener('click', () => { this.open = id; this.dex(); });
    this.entries();
  }

  private press(item: Item): void {
    const { profile } = this;
    if (profile.worn[item.slot] === item.id) this.asking = undefined;
    else if (owns(profile, item)) {
      this.asking = undefined;
      wear(profile, item);
      this.changed(false);
    } else if (profile.tickets < item.price) this.asking = undefined;
    else if (this.asking !== item.id) this.asking = item.id;
    else {
      this.asking = undefined;
      buy(profile, item);
      this.changed(true);
    }
    this.shop(false);
  }

  /** 選單上兩個入口的數字 */
  entries(): void {
    const { profile } = this;
    $('open-shop-note').textContent = `${amount(profile.tickets)} 張`;
    $('open-dex-note').textContent = `${this.found} / ${DEX_IDS.length}`;
    $('open-shop').classList.toggle('ready', this.affordable);
  }

  private get found(): number {
    return DEX_IDS.filter((id) => this.profile.beaten[id]).length;
  }

  /** 有還沒換、而且換得起的 */
  get affordable(): boolean {
    return SHOP.some((item) => !owns(this.profile, item) && item.price <= this.profile.tickets);
  }

  shop(fresh = true): void {
    const { profile } = this;
    if (fresh) {
      this.asking = undefined;
      $('shop-note').textContent = '只換外觀，不影響輸贏。彩票存在這台裝置的瀏覽器裡。';
    }
    $('shop-tickets').textContent = amount(profile.tickets);
    for (const item of SHOP) {
      const el = $(item.id) as HTMLButtonElement;
      const [worn, mine, short] = [profile.worn[item.slot] === item.id, owns(profile, item), item.price - profile.tickets];
      el.className = `item ${worn ? 'worn' : mine ? 'mine' : this.asking === item.id ? 'asking' : short > 0 ? 'short' : ''}`;
      el.setAttribute('aria-pressed', String(worn));
      el.querySelector('.state')!.textContent = worn ? '使用中' : mine ? '換上' : this.asking === item.id ? '再按一次兌換' : short > 0 ? `還差 ${amount(short)} 張` : `${amount(item.price)} 張`;
    }
    this.entries();
  }

  dex(): void {
    const { beaten } = this.profile;
    $('dex-count').textContent = `${this.found} / ${DEX_IDS.length}`;
    for (const id of DEX_IDS) {
      const el = $(`dex-${id}`);
      el.classList.toggle('locked', !beaten[id]);
      el.setAttribute('aria-label', beaten[id] ? DEX[id].name : '還沒打倒過');
      el.setAttribute('aria-pressed', String(id === this.open));
    }
    const id = this.open;
    const times = beaten[id] ?? 0;
    const where = placesOf(id).map((place) => PLACES[place]).join('、');
    const worth = isMonster(id) ? `${CONFIG.monsters[id].tickets} 張` : '魔王';
    $('dex-page').classList.toggle('locked', !times);
    $('dex-looks').innerHTML = isMonster(id) ? lookIcons(id).join('') : bossIcon(id as BossKind);
    $('dex-name').textContent = times ? DEX[id].name : '？？？';
    $('dex-facts').textContent = times ? `${worth}　打倒 ${amount(times)} 次　出沒：${where}` : `出沒：${where}`;
    $('dex-text').textContent = times ? DEX[id].text + (DEX[id].weak ? `弱點是${DEX[id].weak}。` : '') : '還沒打倒過，先去會會牠。';
  }
}
