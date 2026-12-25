import { CONFIG, type PerkId } from '../config';
import { INK } from './characters';

/** 三選一強化的牌：名稱、說明和圖示。說明裡的數字直接取自設定，改平衡時不會對不上。 */
const P = CONFIG.perks;
const percent = (n: number) => `${Math.round(n * 100)}%`;
/** level 是選了之後的等級 */
const CARDS: Record<PerkId, { name: string; text: (level: number) => string; color: string; icon: string }> = {
  ammo: {
    name: '加菜子彈', text: () => `立刻多 ${P.ammo.bullets} 發子彈`, color: '#ffc53d',
    icon: [14, 32, 50].map((x, i) => `<path d="M${x - 7} ${50 - i % 2 * 5}V${24 - i % 2 * 5}Q${x - 6} ${12 - i % 2 * 5} ${x} ${8 - i % 2 * 5}Q${x + 6} ${12 - i % 2 * 5} ${x + 7} ${24 - i % 2 * 5}V${50 - i % 2 * 5}Z" fill="#ffc53d" LINE/><path d="M${x - 8} ${44 - i % 2 * 5}h16v10h-16Z" fill="#d98e1f" LINE/>`).join(''),
  },
  pierce: {
    name: '竹籤穿透', text: () => `普通槍打中後，再打中後面 ${P.pierce.extra} 隻`, color: '#ff9d5a',
    icon: `<path d="M6 58L58 6" stroke="INK" stroke-width="9" stroke-linecap="round"/><path d="M6 58L58 6" stroke="#e8c27a" stroke-width="4" stroke-linecap="round"/><circle cx="22" cy="42" r="11" fill="#fff3dc" LINE/><circle cx="41" cy="23" r="11" fill="#ff9d5a" LINE/><path d="M17 40q2-5 6-5M36 21q2-5 6-5" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none"/>`,
  },
  chain: {
    name: '漏電延長線', text: (n) => `普通槍每打中 ${P.chain.every[n - 1]} 次，電到旁邊 ${P.chain.count} 隻`, color: '#c79bff',
    icon: `<path d="M8 56Q4 38 18 36" stroke="INK" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M8 56Q4 38 18 36" stroke="#a45cff" stroke-width="5" fill="none" stroke-linecap="round"/><rect x="14" y="24" width="24" height="22" rx="6" fill="#e9dcff" LINE/><path d="M20 24v-9M32 24v-9" stroke="INK" stroke-width="6" stroke-linecap="round"/><path d="M50 14L38 34h9l-5 18 16-24h-9l6-14Z" fill="#ffe14a" LINE/>`,
  },
  long: {
    name: '強力續攤', text: () => `之後拿到的強力武器多用 ${P.long.seconds} 秒`, color: '#ffb52e',
    icon: `<path d="M8 20h30v8H8ZM8 32h30v8H8Z" fill="#ffb52e" LINE/><path d="M32 14h12v32H32Z" fill="#ff5a3c" LINE/><circle cx="46" cy="44" r="14" fill="#fff8e0" LINE/><path d="M46 36v8l6 4" stroke="INK" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  },
  charge: {
    name: '導彈外送', text: () => `導彈充能快 ${percent(P.charge.faster)}`, color: '#7fe3ff',
    icon: `<path d="M6 24h14M4 34h14M8 44h14" stroke="#7fe3ff" stroke-width="5" stroke-linecap="round"/><g transform="translate(40 33) rotate(48) scale(.32)"><path d="M-26 40L-54 74V26L-26-6ZM26 40L54 74V26L26-6Z" fill="#ffb52e" BOLD/><path d="M-28 50V-22Q-28-70 0-92 28-70 28-22V50Z" fill="#ff5a3c" BOLD/><path d="M-24-40Q-18-72 0-92 18-72 24-40Z" fill="#fff8e0" BOLD/></g>`,
  },
  blast: {
    name: '特大份導彈', text: () => `爆炸圈大 ${percent(P.blast.wider - 1)}，炸倒的每隻多 ${P.blast.tip} 張`, color: '#ff7a5c',
    icon: `<path d="M32 3l7 13 14-6-4 15 12 7-12 7 4 15-14-6-7 13-7-13-14 6 4-15L3 32l12-7-4-15 14 6Z" fill="#ff5a3c" LINE/><path d="M32 17l4 8 8-2-3 8 6 3-7 4 1 8-8-4-6 5-1-8-8-2 6-5-3-8 8 1Z" fill="#ffe14a"/>`,
  },
  steady: {
    name: '老手感', text: () => `打空不會斷連擊，每 ${P.steady.every} 秒一次`, color: '#9dff8a',
    icon: `<path d="M32 5L54 13V31Q53 49 32 59 11 49 10 31V13Z" fill="#3ecf6a" LINE/><path d="M32 11V53Q48 45 49 31V16Z" fill="#9dff8a" opacity=".55"/><path d="M21 32l8 9 15-18" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  },
  share: {
    name: '隊友請客', text: (n) => `隊友每打倒 ${P.share.every} 隻，請你 ${P.share.tickets[n - 1]} 張彩票`, color: '#ff9fd0',
    icon: `<g transform="rotate(-10 32 30)"><path d="M5 14H59V25a6 6 0 0 0 0 12V48H5V37a6 6 0 0 0 0-12Z" fill="#7fe3ff" LINE/></g><path d="M32 47Q12 33 17 21 22 13 32 22 42 13 47 21 52 33 32 47Z" fill="#ff5a7c" LINE/>`,
  },
};

const LINE = `stroke="${INK}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"`;
export const perkName = (id: PerkId) => CARDS[id].name;
export const perkText = (id: PerkId, level: number) => CARDS[id].text(level);
export const perkIcon = (id: PerkId) =>
  `<svg viewBox="0 0 64 64" aria-hidden="true">${CARDS[id].icon.replaceAll('LINE', LINE).replaceAll('BOLD', LINE.replace('3.5', '10')).replaceAll('INK', INK)}</svg>`;

/** 手機上一行放不下時，只在逗號後面換行；數字也不和單位拆開 */
const phrases = (text: string) => text.replaceAll(' ', '\u00a0').split(/(?<=，)/).map((s) => `<span>${s}</span>`).join('');
/** 三張牌。owned 是已經選過幾次 */
export const cardsHtml = (cards: readonly PerkId[], owned: (id: PerkId) => number) =>
  cards.map((id, i) => {
    const { name, color } = CARDS[id];
    const level = owned(id) + 1;
    const pips = P[id].max > 1 ? `<span class="pips" aria-label="第 ${level} 張，最多 ${P[id].max} 張">${Array.from({ length: P[id].max }, (_, n) => `<i class="${n < level ? 'on' : ''}"></i>`).join('')}</span>` : '';
    return `<button type="button" class="perk" data-pick="${i}" style="--tone:${color}"><kbd>${i + 1}</kbd><span class="icon">${perkIcon(id)}</span><strong>${name}</strong><span class="text">${phrases(perkText(id, level))}</span>${pips}</button>`;
  }).join('');
